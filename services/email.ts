/**
 * Silent MultiProfile - Hostinger Mail & SMTP Email Delivery Service
 */

import nodemailer from 'nodemailer';
import { getDb } from '../database/index';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
}

export function smtpConfigured(): boolean {
  const p=Number(process.env.SMTP_PORT || 465);
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER &&
    process.env.SMTP_PASS && process.env.SMTP_FROM_EMAIL &&
    Number.isInteger(p) && p > 0 && p <= 65535);
}
export async function getSmtpConfig(): Promise<SmtpConfig> {
  return {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 465),
    secure: (process.env.SMTP_SECURE || 'true') === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    fromName: process.env.SMTP_FROM_NAME || 'Silent MultiProfile',
    fromEmail: process.env.SMTP_FROM_EMAIL || '',
  };
}

export async function createTransporter() {
  const config = await getSmtpConfig();
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    tls: {
      rejectUnauthorized: true,
    },
  });
}

export async function sendEmail({
  to,
  templateSlug,
  subjectOverride,
  variables = {},
  userId,
}: {
  to: string;
  templateSlug?: string;
  subjectOverride?: string;
  variables?: Record<string, string>;
  userId?: number;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const db = await getDb();
  let subject = subjectOverride || 'Notification from Silent MultiProfile';
  let html = `<p>Notification from Silent MultiProfile</p>`;
  let text = 'Notification from Silent MultiProfile';

  if (templateSlug) {
    const tpl = await db.get<{ subject: string; body_html: string; body_text: string }>(
      `SELECT subject, body_html, body_text FROM email_templates WHERE slug = ? AND is_active = 1`,
      [templateSlug]
    );
    if (tpl) {
      subject = tpl.subject;
      html = tpl.body_html;
      text = tpl.body_text || '';

      // Replace {{key}} placeholders
      for (const [key, val] of Object.entries(variables)) {
        const regex = new RegExp(`{{${key}}}`, 'g');
        subject = subject.replace(regex, val);
        html = html.replace(regex, val);
        text = text.replace(regex, val);
      }
    }
  }

  const config = await getSmtpConfig();
  const from = `"${config.fromName}" <${config.fromEmail}>`;

  if (!smtpConfigured()) return { ok: false, error: 'Mail delivery is not configured' };

  try {
    const transporter = await createTransporter();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    await db.run(
      `INSERT INTO email_logs (user_id, recipient, template_slug, subject, status, sent_at)
       VALUES (?, ?, ?, ?, 'sent', NOW())`,
      [userId || null, to, templateSlug || null, subject]
    );

    return { ok: true, messageId: info.messageId };
  } catch (err: unknown) {
    const errMsg = (err as Error).message || 'Unknown SMTP error';

    await db.run(
      `INSERT INTO email_logs (user_id, recipient, template_slug, subject, status, error_message, sent_at)
       VALUES (?, ?, ?, ?, 'failed', ?, NOW())`,
      [userId || null, to, templateSlug || null, subject, errMsg]
    );

    return { ok: false, error: errMsg };
  }
}

export async function testSmtpConnection(testRecipient: string): Promise<{ ok: boolean; message: string }> {
  try {
    const config = await getSmtpConfig();
    const transporter = await createTransporter();
    await transporter.verify();

    const sendRes = await sendEmail({
      to: testRecipient,
      subjectOverride: 'Test Email from Silent MultiProfile',
      variables: {},
      templateSlug: undefined,
    });

    if (sendRes.ok) {
      return { ok: true, message: `SMTP connection verified and test email sent to ${testRecipient}` };
    }
    return { ok: false, message: sendRes.error || 'Failed to dispatch test email' };
  } catch (err: unknown) {
    return { ok: false, message: (err as Error).message || 'SMTP Verification failed' };
  }
}
