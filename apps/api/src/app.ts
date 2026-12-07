import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './docs/openapi.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { generalApiLimiter } from './middleware/rateLimiter.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { claimsRouter } from './modules/claims/claims.routes.js';
import { custodyRouter } from './modules/custody/custody.routes.js';
import { itemsRouter } from './modules/items/items.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';
import { messagesRouter } from './modules/messages/messages.routes.js';
import { misconductRouter } from './modules/misconduct/misconduct.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { taxonomyRouter } from './modules/taxonomy/taxonomy.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { webhooksRouter } from './modules/webhooks/webhooks.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', generalApiLimiter);

  app.get('/api/v1/health', async (_req, res) => {
    let dbConnected = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      data: {
        service: 'campus-find-api',
        version: '0.1.0',
        environment: env.NODE_ENV,
        database: dbConnected ? 'connected' : 'unavailable',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/taxonomy', taxonomyRouter);
  app.use('/api/v1/items', itemsRouter);
  app.use('/api/v1/claims', claimsRouter);
  app.use('/api/v1/custody', custodyRouter);
  app.use('/api/v1/misconduct', misconductRouter);
  app.use('/api/v1', messagesRouter);
  app.use('/api/v1/media', mediaRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/webhooks', webhooksRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
