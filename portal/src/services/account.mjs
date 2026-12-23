import {verifyFactor,cancelPending} from './mfa.mjs';
import {sql, transaction} from '../database/db.mjs';
import {hashPassword, safeEq, verifyPassword} from '../middleware/security.mjs';

export function accountName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().normalize('NFC');
  if (name.length > 120 || [...name].length < 2 || !/[\p{L}\p{N}]/u.test(name)) return null;
  if (/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)) return null;
  return name;
}

export function passwordChangeError(currentPassword, password) {
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 256) {
    return 'Enter your current password.';
  }
  if (typeof password !== 'string' || [...password].length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72 || !password.isWellFormed()) {
    return 'Use at least 12 characters and at most 72 UTF-8 bytes for your new password.';
  }
  return safeEq(currentPassword, password) ? 'Choose a different password.' : null;
}

// Lock in the same order as sign-in and recovery. Recheck the session after
// waiting for the user lock so that concurrent sign-out wins over stale edits.
async function lockAccount(tx, user) {
  const [owner] = await tx.sql(
    "SELECT id,uuid,full_name,password_hash,two_factor_enabled FROM users WHERE id=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",
    [user.user_id,Number(!!user.two_factor_enabled)]);
  if (!owner) return null;
  const [session] = await tx.sql(
    'SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',
    [user.id, user.user_id]);
  return session ? owner : null;
}

const historyPageSize = 25;
// Only action names emitted by this portal can leave the audit store.
const historyActions = new Set([
  'terms.accepted.2026-12-22', 'account.created', 'account.verified', 'account.login', 'account.logout',
  'account.profile_tools_changed', 'account.network_reference_changed', 'account.preferences_changed', 'account.name_changed', 'account.password_changed', 'account.password_reset',
  'account.mfa_enabled', 'account.mfa_disabled', 'account.mfa_recovered', 'account.mfa_setup',
  'account.backup_used', 'account.mfa_failed', 'device.renamed', 'device.revoked', 'device.revoked_others',
  'account.team_invite','account.team_accept','account.team_revoke','account.team_leave','account.team_role','account.team_note',
  'profile.created', 'profile.updated', 'profile.archived', 'profile.restored', 'profile.deleted', 'profile.selected', 'profile.deselected'
]);

export function historyParams(params = new URLSearchParams()) {
  const category = params.get('category') ?? 'all';
  const cursor = params.get('cursor');
  if (!['all','profiles','security'].includes(category) || params.getAll('category').length > 1 ||
      params.getAll('cursor').length > 1 || [...params.keys()].some(k => k !== 'cursor' && k !== 'category')) return null;
  if (cursor !== null && (!/^[1-9][0-9]{0,19}$/.test(cursor) || BigInt(cursor) > 18446744073709551615n)) return null;
  return {category, cursor};
}

async function loadHistory(owner, {category, cursor}) {
  // Re-resolve the boundary under the authenticated user's account. The same
  // timestamp may cover many actions from one transaction, so break ties by ID.
  const after = cursor !== null;
  const anchor = after ? "JOIN audit_logs boundary ON boundary.id=CAST(? AS UNSIGNED) AND boundary.user_id=a.user_id AND boundary.event=a.event" : '';
  const older = after ? 'AND (a.created_at<boundary.created_at OR (a.created_at=boundary.created_at AND a.id<boundary.id))' : '';
  const filter = category === 'profiles' ? "AND a.action LIKE 'profile.%'" :
    category === 'security' ? "AND (a.action LIKE 'account.%' OR a.action LIKE 'device.%')" : '';
  const rows = await sql(
    "SELECT CAST(a.id AS CHAR) AS id,a.action,a.created_at FROM audit_logs a " + anchor +
    " WHERE a.user_id=? AND a.event='portal' " + filter + ' ' + older +
    ' ORDER BY a.created_at DESC,a.id DESC LIMIT 26',
    after ? [cursor, owner] : [owner]);
  const activity = rows.slice(0, historyPageSize).map(row => ({
    id: row.id, created_at: row.created_at, action: historyActions.has(row.action) ? row.action : 'portal.event'
  }));
  return {activity, nextCursor: rows.length > historyPageSize ? activity.at(-1).id : null};
}

export async function handleAccount({p, method, req, res, user, url, readJson, response, clearSession}) {
  const denied = () => response(res, 401, {error:'Please sign in again.'});
  if (!user?.user_id || !user.id) return denied();
  const id = user.user_id;

  if (p === '/api/account/activity' && method === 'GET') {
    const params = historyParams(url?.searchParams);
    if (!params) return response(res, 400, {error:'Choose a valid activity category and page.'});
    return response(res, 200, await loadHistory(id, params));
  }

  if (p === '/api/account' && method === 'PUT') {
    const name = accountName((await readJson(req)).name);
    if (!name) return response(res, 400, {error:'Enter a name of 2 to 120 characters including a letter or number.'});
    const saved = await transaction(async tx => {
      const owner = await lockAccount(tx, user);
      if (!owner) return false;
      if (owner.full_name !== name) {
        await tx.sql('UPDATE users SET full_name=? WHERE id=?', [name, id]);
        await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.name_changed')", [id]);
      }
      return true;
    });
    if (!saved) return denied();
    return response(res, 200, {ok:true, name, user:{id, name, email:user.email, role:user.role}});
  }

  if (p === '/api/account/password' && method === 'POST') {
    const {currentPassword, password, code} = await readJson(req);
    const error = passwordChangeError(currentPassword, password);
    if (error) return response(res, 400, {error});
    const [prior] = await sql(
      "SELECT password_hash FROM users WHERE id=? AND status='active' AND COALESCE(two_factor_enabled,0)=?", [id,Number(!!user.two_factor_enabled)]);
    if (!prior) return denied();
    if (!await verifyPassword(currentPassword, prior.password_hash)) {
      return response(res, 403, {error:'Current password is incorrect.'});
    }
    // Keep the CPU-intensive password operations outside the transaction.
    const hash = await hashPassword(password);
    const saved = await transaction(async tx => {
      const owner = await lockAccount(tx, user);
      if (!owner || !safeEq(owner.password_hash, prior.password_hash)) return false;
      const factor=await verifyFactor(tx,owner,code,currentPassword,'password',password);
      if(factor.status!==200)return factor;
      if(!owner.two_factor_enabled)await cancelPending(tx,id);
      await tx.sql('UPDATE users SET password_hash=? WHERE id=?', [hash, id]);
      await tx.sql('DELETE FROM sessions WHERE user_id=?', [id]);
      await tx.sql('UPDATE password_resets SET is_used=1 WHERE user_id=? AND is_used=0', [id]);
      await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.password_changed')", [id]);
      return true;
    });
    if (!saved) return denied();
    if (saved!==true) return response(res,saved.status,{error:saved.status===429?saved.error:'Enter a new authenticator code to change your password.'});
    clearSession(res);
    return response(res, 200, {ok:true, reauthenticate:true, message:'Password changed. Sign in again on each device.'});
  }
  return response(res, 404, {error:'Unknown endpoint'});
}
