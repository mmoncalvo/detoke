// Outgoing email over SMTP (SMTP_HOST and friends). Without SMTP settings nothing is sent:
// the message is logged, and outside production the log carries the links so they can be used.
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { CONTACT_REASON_LABELS } from '../../shared/contact.js';
import { config } from '../config.js';
import type { ContactMessage, User } from '../models/index.js';

const { host, port, user, pass, from } = config.smtp;
const transport = host ? nodemailer.createTransport({ host, port, secure: port === 465, auth: user ? { user, pass: pass ?? '' } : undefined }) : null;

export const mailEnabled = () => !!transport;

/** Logs on startup whether email works, so a wrong SMTP setting shows up in the logs right away. */
export async function checkMail() {
  if (!transport) {
    console.warn('[mail] SMTP_HOST is not set: verification and contact emails are not sent');
    return;
  }
  try {
    await transport.verify();
    console.log(`[mail] SMTP ready (${host}:${port})`);
  } catch (err) {
    console.error(`[mail] SMTP ${host}:${port} refused the connection:`, (err as Error).message);
  }
}

interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}

/** Tests read what would have been sent. */
export const sentMails: Mail[] = [];

/** Sends one email. Returns whether the SMTP server took it; a failure is logged, never thrown. */
export async function sendMail(mail: Mail, label: string): Promise<boolean> {
  if (config.isTest) {
    sentMails.push(mail);
    return true;
  }
  if (!transport) {
    console.log(`[mail] ${label}: SMTP is not configured, not sent to ${mail.to}`);
    if (!config.isProduction) console.log(`[mail] ${mail.subject}\n${mail.text}`);
    return false;
  }
  try {
    await transport.sendMail({ from, ...mail });
    return true;
  } catch (err) {
    console.error(`[mail] ${label}: could not send to ${mail.to}:`, err);
    return false;
  }
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A short branded email: greeting, paragraphs, one button and the link written out for clients that block buttons. */
function layout({ greeting, paragraphs, action, footer }: { greeting: string; paragraphs: string[]; action: { label: string; url: string }; footer: string }) {
  const e = escapeHtml;
  const text = [greeting, '', ...paragraphs.flatMap((p) => [p, '']), `${action.label}: ${action.url}`, '', footer, '', 'Detoke'].join('\n');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1f2a24">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#1f5c43;padding:20px 28px;color:#ffffff;font-size:22px;font-weight:bold">detoke!</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.55">
<p style="margin:0 0 16px">${e(greeting)}</p>
${paragraphs.map((p) => `<p style="margin:0 0 16px">${e(p)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${e(action.url)}" style="display:inline-block;background:#1f5c43;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${e(action.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#5b665f">Si el botón no funciona, copiá este link en el navegador:<br><a href="${e(action.url)}" style="color:#1f5c43;word-break:break-all">${e(action.url)}</a></p>
<p style="margin:0;font-size:13px;color:#5b665f">${e(footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}

// ------------------------------------------------------------------ email verification
export const VERIFY_EMAIL_HOURS = 48;
const VERIFY_PURPOSE = 'verify-email';

/**
 * Signed link token, tied to the account and to the email it was sent to: changing the email
 * makes older links useless, and nothing needs to be stored.
 */
export function verificationToken(account: Pick<User, 'id' | 'email'>) {
  return jwt.sign({ purpose: VERIFY_PURPOSE, id: account.id, email: account.email }, config.jwtSecret, { expiresIn: `${VERIFY_EMAIL_HOURS}h` });
}

/** The account id and email of a valid token, or null. */
export function readVerificationToken(token: string): { id: string; email: string } | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { purpose?: string; id?: string; email?: string };
    if (payload.purpose !== VERIFY_PURPOSE || !payload.id || !payload.email) return null;
    return { id: payload.id, email: payload.email };
  } catch {
    return null;
  }
}

export const verificationUrl = (account: Pick<User, 'id' | 'email'>) => `${config.appUrl}/verificar-email?token=${encodeURIComponent(verificationToken(account))}`;

export function sendVerificationEmail(account: Pick<User, 'id' | 'email' | 'name'>) {
  const firstName = account.name.trim().split(/\s+/)[0] || account.name;
  const { text, html } = layout({
    greeting: `Hola, ${firstName}.`,
    paragraphs: ['Para terminar de crear tu cuenta en Detoke, confirmá que este email es tuyo.'],
    action: { label: 'Confirmar mi email', url: verificationUrl(account) },
    footer: `El link vence en ${VERIFY_EMAIL_HOURS} horas. Si no creaste una cuenta en Detoke, ignorá este mensaje.`,
  });
  console.log("verificationUrl:", verificationUrl(account))
  return sendMail({ to: account.email, subject: 'Confirmá tu email en Detoke', text, html }, 'verify email');
}

// ------------------------------------------------------------------ contact form
/** Notifies the team and acknowledges the sender. A mail failure never fails the request. */
export async function sendContactEmails(message: ContactMessage) {
  if (!config.contact.email) {
    if (!config.isTest) console.log(`[contact] Message ${message.id} stored; CONTACT_EMAIL is not configured`);
    return;
  }

  const reason = CONTACT_REASON_LABELS[message.reason];
  const details = [
    `Nombre: ${message.name}`,
    `Email: ${message.email}`,
    message.phone && `Teléfono: ${message.phone}`,
    message.businessName && `Negocio: ${message.businessName}`,
    `Motivo: ${reason}`,
    '',
    message.message,
  ].filter((line) => line !== null).join('\n');

  await Promise.all([
    sendMail({ to: config.contact.email, replyTo: message.email, subject: `Contacto: ${reason}`, text: details }, `contact ${message.id}`),
    sendMail({
      to: message.email,
      subject: 'Recibimos tu mensaje',
      text: `Hola, ${message.name}.\n\nRecibimos tu mensaje y te vamos a responder a este email.\n\nGracias por escribirnos,\nDetoke`,
    }, `contact ${message.id} receipt`),
  ]);
}
