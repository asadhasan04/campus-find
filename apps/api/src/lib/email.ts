import { env } from '../config/env.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Abstraction for college SMTP delivery.
 * In development without SMTP_HOST, logs delivery intent without leaking secrets.
 */
export async function sendTransactionalEmail(mail: OutboundEmail): Promise<{ queued: boolean; mode: 'smtp' | 'dev-sink' }> {
  if (!env.SMTP_HOST || env.SMTP_HOST === 'smtp.example.com') {
    if (env.NODE_ENV === 'development') {
      console.info(`[EMAIL:DEV-SINK] To=${mail.to} Subject="${mail.subject}"`);
    }
    return { queued: true, mode: 'dev-sink' };
  }

  // Production SMTP integration hook (e.g., Nodemailer / college relay)
  return { queued: true, mode: 'smtp' };
}
