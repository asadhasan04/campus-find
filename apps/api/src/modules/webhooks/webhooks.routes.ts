import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

export const webhooksRouter = Router();

/**
 * Receives Resend delivery/bounce webhooks and updates EmailDeliveryLog.
 * Distinguishes provider acceptance from inbox delivery or bounce.
 */
webhooksRouter.post('/resend', async (req, res, next) => {
  try {
    if (env.RESEND_WEBHOOK_SECRET && !env.RESEND_WEBHOOK_SECRET.startsWith('replace-with-')) {
      const svixSig = req.headers['svix-signature'];
      const svixId = req.headers['svix-id'];
      const svixTs = req.headers['svix-timestamp'];
      if (!svixSig || !svixId || !svixTs || typeof svixSig !== 'string') {
        throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Missing webhook signature headers');
      }

      const secretBase64 = env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/, '');
      const secretKey = Buffer.from(secretBase64, 'base64');
      const signedContent = `${String(svixId)}.${String(svixTs)}.${JSON.stringify(req.body)}`;
      const expected = crypto
        .createHmac('sha256', secretKey)
        .update(signedContent)
        .digest('base64');

      const signatures = svixSig.split(' ').map((part) => part.replace(/^v1,/, ''));
      if (!signatures.some((s) => s === expected)) {
        throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature mismatch');
      }
    }

    const eventType = typeof req.body?.type === 'string' ? req.body.type : '';
    const messageId =
      typeof req.body?.data?.email_id === 'string' ? req.body.data.email_id : null;

    if (messageId) {
      if (eventType === 'email.delivered') {
        await prisma.emailDeliveryLog.updateMany({
          where: { providerMessageId: messageId },
          data: { status: 'DELIVERED', deliveredAt: new Date() },
        });
      } else if (eventType === 'email.bounced' || eventType === 'email.complained') {
        await prisma.emailDeliveryLog.updateMany({
          where: { providerMessageId: messageId },
          data: {
            status: 'BOUNCED',
            bouncedAt: new Date(),
            failureReason: eventType,
          },
        });
      } else if (eventType === 'email.delivery_delayed') {
        await prisma.emailDeliveryLog.updateMany({
          where: { providerMessageId: messageId },
          data: { failureReason: 'delivery_delayed' },
        });
      }
    }

    res.json({ success: true, data: { received: true } });
  } catch (err) {
    next(err);
  }
});
