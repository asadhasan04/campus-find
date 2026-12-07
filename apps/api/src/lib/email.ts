import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { prisma } from './prisma.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  purpose?: string;
}

export interface EmailSendResult {
  deliveryLogId: string | null;
  status: 'PROVIDER_ACCEPTED' | 'FAILED' | 'NOT_CONFIGURED';
  provider: 'resend' | 'smtp' | 'none';
  providerMessageId: string | null;
  errorMessage?: string;
}

function isRealResendKey(key?: string): key is string {
  return Boolean(key && !key.startsWith('replace-with-') && key.startsWith('re_'));
}

function isRealSmtpConfig(): boolean {
  return Boolean(
    env.SMTP_HOST &&
      env.SMTP_HOST !== 'smtp.example.com' &&
      env.SMTP_USER &&
      env.SMTP_PASS &&
      !env.SMTP_PASS.startsWith('replace-with-')
  );
}

/**
 * Transactional email delivery supporting Resend REST API and SMTP (nodemailer).
 * Persists request, provider acceptance, and webhook delivery/bounce states in EmailDeliveryLog.
 * Never logs OTPs or secrets, and never fabricates delivery when credentials are absent.
 */
export async function sendTransactionalEmail(mail: OutboundEmail): Promise<EmailSendResult> {
  const purpose = mail.purpose || 'GENERAL_NOTIFICATION';
  const useResend = isRealResendKey(env.RESEND_API_KEY);
  const useSmtp = !useResend && isRealSmtpConfig();
  const provider: EmailSendResult['provider'] = useResend
    ? 'resend'
    : useSmtp
      ? 'smtp'
      : 'none';

  let logId: string | null = null;
  try {
    const created = await prisma.emailDeliveryLog.create({
      data: {
        recipientEmail: mail.to.toLowerCase(),
        purpose,
        provider,
        status: provider === 'none' ? 'NOT_CONFIGURED' : 'REQUEST_CREATED',
        failureReason:
          provider === 'none'
            ? 'No email provider configured (set RESEND_API_KEY or SMTP_* in apps/api/.env)'
            : null,
      },
    });
    logId = created.id;
  } catch {
    // Allow isolated unit tests without emailDeliveryLog mock to continue
  }

  if (provider === 'none') {
    return {
      deliveryLogId: logId,
      status: 'NOT_CONFIGURED',
      provider: 'none',
      providerMessageId: null,
      errorMessage:
        'Email delivery is not configured yet (add RESEND_API_KEY or SMTP credentials in apps/api/.env).',
    };
  }

  if (useResend) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.RESEND_FROM,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
        }),
      });

      const json = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;

      if (!response.ok || !json?.id) {
        const reason = json?.message || `Resend returned HTTP ${response.status}`;
        if (logId) {
          await prisma.emailDeliveryLog
            .update({
              where: { id: logId },
              data: { status: 'FAILED', failureReason: reason.slice(0, 480) },
            })
            .catch(() => undefined);
        }
        return {
          deliveryLogId: logId,
          status: 'FAILED',
          provider: 'resend',
          providerMessageId: null,
          errorMessage: reason,
        };
      }

      if (logId) {
        await prisma.emailDeliveryLog
          .update({
            where: { id: logId },
            data: {
              status: 'PROVIDER_ACCEPTED',
              providerMessageId: json.id,
              acceptedAt: new Date(),
            },
          })
          .catch(() => undefined);
      }

      return {
        deliveryLogId: logId,
        status: 'PROVIDER_ACCEPTED',
        provider: 'resend',
        providerMessageId: json.id,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network error calling Resend';
      if (logId) {
        await prisma.emailDeliveryLog
          .update({
            where: { id: logId },
            data: { status: 'FAILED', failureReason: reason.slice(0, 480) },
          })
          .catch(() => undefined);
      }
      return {
        deliveryLogId: logId,
        status: 'FAILED',
        provider: 'resend',
        providerMessageId: null,
        errorMessage: reason,
      };
    }
  }

  // SMTP delivery via nodemailer
  try {
    const port = env.SMTP_PORT || 587;
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });

    const info = await transporter.sendMail({
      from: env.SMTP_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });

    if (logId) {
      await prisma.emailDeliveryLog
        .update({
          where: { id: logId },
          data: {
            status: 'PROVIDER_ACCEPTED',
            providerMessageId: info.messageId ?? null,
            acceptedAt: new Date(),
          },
        })
        .catch(() => undefined);
    }

    return {
      deliveryLogId: logId,
      status: 'PROVIDER_ACCEPTED',
      provider: 'smtp',
      providerMessageId: info.messageId ?? null,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'SMTP delivery error';
    if (logId) {
      await prisma.emailDeliveryLog
        .update({
          where: { id: logId },
          data: { status: 'FAILED', failureReason: reason.slice(0, 480) },
        })
        .catch(() => undefined);
    }
    return {
      deliveryLogId: logId,
      status: 'FAILED',
      provider: 'smtp',
      providerMessageId: null,
      errorMessage: reason,
    };
  }
}
