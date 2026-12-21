/**
 * Silent MultiProfile - Auth Routes
 */

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDb } from '../../database/index';
import {
  AuthenticatedRequest,
  createSession,
  destroySession,
  generateOtp,
  generateSecureToken,
  hashToken,
  logAudit,
  requireAuth,
} from '../../services/auth';
import { sendEmail } from '../../services/email';

export const authRouter = Router();

// Register
authRouter.post('/register', async (req, res) => {
  try {
    const db = await getDb();
    const { email, password, fullName } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || typeof fullName !== 'string') {
      return res.status(400).json({ error: 'Enter a name, email address and password.' });
    }
    const trimmedEmail = email.trim().toLowerCase(), displayName = fullName.trim();
    if (trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || !displayName || displayName.length > 140) {
      return res.status(400).json({ error: 'Enter a valid name and email address.' });
    }
    if (password.length < 8 || Buffer.byteLength(password,'utf8') > 72) {
      return res.status(400).json({ error: 'Use at least 8 characters and no more than 72 UTF-8 bytes for the password.' });
    }

    // Check registration allowed
    const allowReg = await db.get<{ value: string }>(
      `SELECT value FROM system_settings WHERE \`key\` = 'allow_registration'`
    );
    if (allowReg && allowReg.value === 'false') {
      return res.status(403).json({ error: 'Public user registration is currently disabled.' });
    }

    // Check existing
    const existing = await db.get<{ id: number }>(`SELECT id FROM users WHERE email = ?`, [trimmedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    // Check require_email_verification
    const reqVerif = await db.get<{ value: string }>(
      `SELECT value FROM system_settings WHERE \`key\` = 'require_email_verification'`
    );
    const requireVerification = reqVerif ? reqVerif.value !== 'false' : true;
    const initialStatus = requireVerification ? 'pending' : 'active';

    const hashedPassword = await bcrypt.hash(password, 10);
    const userUuid = crypto.randomUUID();

    const verificationToken = generateSecureToken(32);
    const otpCode = generateOtp(6);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const userId = await db.transaction(async tx => {
      const user = await tx.run(
        "INSERT INTO users (uuid,email,password_hash,full_name,role_id,status,created_at,updated_at) VALUES (?,?,?,?,3,?,NOW(),NOW())",
        [userUuid,trimmedEmail,hashedPassword,displayName,initialStatus]
      );
      const id = user.lastID;
      await tx.run("INSERT INTO user_roles (user_id,role_id) VALUES (?,3)",[id]);
      if (requireVerification) {
        await tx.run(
          "INSERT INTO email_verifications (user_id,email,token,code,type,expires_at,created_at) VALUES (?,?,?,?,'registration',?,NOW())",
          [id,trimmedEmail,verificationToken,otpCode,expiresAt]
        );
      }
      await tx.run(
        "INSERT INTO notifications (user_id,title,message,type,created_at) VALUES (?,'Welcome to Silent MultiProfile!','Your account has been created successfully.','success',NOW())",
        [id]
      );
      return id;
    });

    // Send emails
    const appUrlRow = await db.get<{ value: string }>(`SELECT value FROM system_settings WHERE \`key\` = 'app_url'`);
    const appUrl = appUrlRow?.value || 'https://multiprofile.silentbot.online';
    const verifyUrl = `${appUrl}/verify-email?token=${verificationToken}`;
    const loginUrl = `${appUrl}/login`;

    await sendEmail({
      to: trimmedEmail,
      templateSlug: 'welcome',
      variables: { name: fullName.trim(), login_url: loginUrl },
      userId,
    });

    let verificationDispatched = false;
    if (requireVerification) {
      const verificationDelivery = await sendEmail({
        to: trimmedEmail,
        templateSlug: 'verify_email',
        variables: { name: fullName.trim(), verify_url: verifyUrl, code: otpCode },
        userId,
      });
      verificationDispatched = verificationDelivery.ok;
    }

    await logAudit({
      userId,
      event: 'auth.register',
      action: 'User registration created',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      newValues: { email: trimmedEmail, status: initialStatus },
    });

    res.status(201).json({
      success: true,
      requireVerification,
      message: requireVerification
        ? (verificationDispatched ? 'Account created. Please check your email to verify.' : 'Account created, but verification email could not be sent. Request a new code later.')
        : 'Account created successfully! You may now log in.',
    });
  } catch (err: unknown) {
    if ((err as {code?:string})?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }
    console.error('Registration error');
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

// Login
authRouter.post('/login', async (req, res) => {
  try {
    const db = await getDb();
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const trimmedEmail = email.trim().toLowerCase();

    const user = await db.get<{
      id: number;
      uuid: string;
      email: string;
      password_hash: string;
      full_name: string;
      role_id: number;
      status: string;
      role_name: string;
    }>(
      `SELECT u.id, u.uuid, u.email, u.password_hash, u.full_name, u.role_id, u.status, r.name AS role_name
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.email = ?`,
      [trimmedEmail]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      await logAudit({
        userId: user.id,
        event: 'auth.login_failed',
        action: 'Failed login attempt: incorrect password',
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.role_name === 'super_admin' || user.role_name === 'admin') { return res.status(403).json({error:'Administrator sign-in is not enabled in this test build.'}); }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    }

    if (user.status === 'pending') {
      return res.status(403).json({
        error: 'Your email address is not verified yet. Please check your inbox or request a new verification code.',
        requiresVerification: true,
        email: user.email,
      });
    }

    const { sessionToken, expiresAt } = await createSession(user.id, req);

    await logAudit({
      userId: user.id,
      event: 'auth.login_success',
      action: 'User successfully logged in',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Set cookie
    res.cookie('silent_session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      expires: expiresAt,
    });

    res.json({
      success: true,
      token: sessionToken,
      user: {
        id: user.id,
        uuid: user.uuid,
        email: user.email,
        fullName: user.full_name,
        roleId: user.role_id,
        roleName: user.role_name,
        status: user.status,
      },
    });
  } catch (err: unknown) {
    console.error('Login error:');
    res.status(500).json({ error: 'Internal login error: ' });
  }
});

// Logout
authRouter.post('/logout', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user?.sessionId) {
      await destroySession(req.user.sessionId);
      await logAudit({
        userId: req.user.userId,
        event: 'auth.logout',
        action: 'User logged out',
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }
    res.clearCookie('silent_session');
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Me (Session validation & User Info)
authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = await getDb();
    const user = await db.get<{
      id: number;
      uuid: string;
      email: string;
      full_name: string;
      role_id: number;
      status: string;
      role_name: string;
      role_label: string;
      avatar_url: string;
      last_login_at: string;
    }>(
      `SELECT u.id, u.uuid, u.email, u.full_name, u.role_id, u.status, u.avatar_url, u.last_login_at,
              r.name AS role_name, r.label AS role_label
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.id = ?`,
      [req.user!.userId]
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const perms = await db.all<{ slug: string }>(
      `SELECT p.slug
       FROM role_permissions rp
       JOIN permissions p ON rp.permission_id = p.id
       WHERE rp.role_id = ?`,
      [user.role_id]
    );

    res.json({
      user: {
        id: user.id,
        uuid: user.uuid,
        email: user.email,
        fullName: user.full_name,
        roleId: user.role_id,
        roleName: user.role_name,
        roleLabel: user.role_label,
        status: user.status,
        avatarUrl: user.avatar_url,
        lastLoginAt: user.last_login_at,
        permissions: perms.map((p) => p.slug),
      },
    });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Verify Email
authRouter.post('/verify-email', async (req, res) => {
  try {
    const db = await getDb();
    const { token, code, email } = req.body;

    let verif = null;
    if (token) {
      verif = await db.get<{ id: number; user_id: number; email: string }>(
        `SELECT id, user_id, email FROM email_verifications
         WHERE token = ? AND is_used = 0 AND expires_at > NOW()`,
        [token.trim()]
      );
    } else if (code && email) {
      verif = await db.get<{ id: number; user_id: number; email: string }>(
        `SELECT id, user_id, email FROM email_verifications
         WHERE code = ? AND email = ? AND is_used = 0 AND expires_at > NOW()`,
        [code.trim(), email.trim().toLowerCase()]
      );
    }

    if (!verif) {
      return res.status(400).json({ error: 'Invalid or expired verification token/code.' });
    }

    const activated = await db.transaction(async tx => {
      const consumed = await tx.run('UPDATE email_verifications SET is_used = 1 WHERE id = ? AND is_used = 0 AND expires_at > NOW()', [verif.id]);
      if (!consumed.changes) return false;
      const active = await tx.run("UPDATE users SET status = 'active' WHERE id = ? AND status = 'pending'", [verif.user_id]);
      if (!active.changes) return false;
      await tx.run(
        "INSERT INTO notifications (user_id,title,message,type,created_at) VALUES (?,'Email Verified','Your email address has been verified successfully!','success',NOW())",
        [verif.user_id]
      );
      return true;
    });
    if (!activated) return res.status(400).json({ error: 'Invalid or expired verification token/code.' });

    await logAudit({
      userId: verif.user_id,
      event: 'auth.verify_email',
      action: 'Email verified successfully',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Email verified successfully! You can now log in.' });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Resend Verification
authRouter.post('/resend-verification', async (req, res) => {
  try {
    const db = await getDb();
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const trimmedEmail = email.trim().toLowerCase();
    const user = await db.get<{ id: number; full_name: string; status: string }>(
      `SELECT id, full_name, status FROM users WHERE email = ?`,
      [trimmedEmail]
    );

    if (!user) {
      return res.json({ success: true, message: 'If an account exists with this email, a verification link has been sent.' });
    }

    if (user.status === 'active') {
      return res.status(400).json({ error: 'This account is already verified. Please log in.' });
    }

    const verificationToken = generateSecureToken(32);
    const otpCode = generateOtp(6);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.run(
      `INSERT INTO email_verifications (user_id, email, token, code, type, expires_at, created_at)
       VALUES (?, ?, ?, ?, 'registration', ?, NOW())`,
      [user.id, trimmedEmail, verificationToken, otpCode, expiresAt]
    );

    const appUrlRow = await db.get<{ value: string }>(`SELECT value FROM system_settings WHERE \`key\` = 'app_url'`);
    const appUrl = appUrlRow?.value || 'https://multiprofile.silentbot.online';
    const verifyUrl = `${appUrl}/verify-email?token=${verificationToken}`;

    await sendEmail({
      to: trimmedEmail,
      templateSlug: 'verify_email',
      variables: { name: user.full_name, verify_url: verifyUrl, code: otpCode },
      userId: user.id,
    });

    res.json({ success: true, message: 'A fresh verification email has been sent.' });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Forgot Password
authRouter.post('/forgot-password', async (req, res) => {
  try {
    const db = await getDb();
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email address is required.' });

    const trimmedEmail = email.trim().toLowerCase();
    const user = await db.get<{ id: number; full_name: string }>(
      `SELECT id, full_name FROM users WHERE email = ? AND status != 'suspended'`,
      [trimmedEmail]
    );

    if (user) {
      const resetToken = generateSecureToken(32);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db.run(
        `INSERT INTO password_resets (user_id, email, token, expires_at, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [user.id, trimmedEmail, resetToken, expiresAt]
      );

      const appUrlRow = await db.get<{ value: string }>(`SELECT value FROM system_settings WHERE \`key\` = 'app_url'`);
      const appUrl = appUrlRow?.value || 'https://multiprofile.silentbot.online';
      const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;

      await sendEmail({
        to: trimmedEmail,
        templateSlug: 'reset_password',
        variables: { name: user.full_name, reset_url: resetUrl },
        userId: user.id,
      });

      await logAudit({
        userId: user.id,
        event: 'auth.forgot_password',
        action: 'Password reset link requested',
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }

    res.json({
      success: true,
      message: 'If an account exists with this email address, you will receive password reset instructions.',
    });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Reset Password
authRouter.post('/reset-password', async (req, res) => {
  try {
    const db = await getDb();
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ error: 'Token and new password are required.' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const resetRow = await db.get<{ id: number; user_id: number; email: string }>(
      `SELECT id, user_id, email FROM password_resets
       WHERE token = ? AND is_used = 0 AND expires_at > NOW()`,
      [token.trim()]
    );

    if (!resetRow) {
      return res.status(400).json({ error: 'Invalid or expired password reset link.' });
    }

    const newHashed = await bcrypt.hash(newPassword, 10);

    // Update password & invalidate reset token
    await db.run(`UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?`, [newHashed, resetRow.user_id]);
    await db.run(`UPDATE password_resets SET is_used = 1 WHERE id = ?`, [resetRow.id]);

    // Invalidate all active user sessions for security
    await db.run(`DELETE FROM sessions WHERE user_id = ?`, [resetRow.user_id]);

    await db.run(
      `INSERT INTO notifications (user_id, title, message, type, created_at)
       VALUES (?, 'Password Changed', 'Your account password was successfully updated.', 'info', NOW())`,
      [resetRow.user_id]
    );

    await logAudit({
      userId: resetRow.user_id,
      event: 'auth.reset_password',
      action: 'Password reset completed',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Password has been reset successfully. Please log in with your new password.' });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Active Sessions
authRouter.get('/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = await getDb();
    const sessions = await db.all<{
      id: string;
      ip_address: string;
      user_agent: string;
      last_activity: string;
      created_at: string;
    }>(
      `SELECT id, ip_address, user_agent, last_activity, created_at
       FROM sessions
       WHERE user_id = ? AND expires_at > NOW()
       ORDER BY last_activity DESC`,
      [req.user!.userId]
    );

    res.json({
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === req.user!.sessionId,
      })),
    });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});

// Revoke Session
authRouter.delete('/sessions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = await getDb();
    const sessionId = req.params.id;

    await db.run(`DELETE FROM sessions WHERE id = ? AND user_id = ?`, [sessionId, req.user!.userId]);

    await logAudit({
      userId: req.user!.userId,
      event: 'auth.session_revoked',
      action: `Session revoked: ${sessionId}`,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Session revoked.' });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Unable to complete request.' });
  }
});
