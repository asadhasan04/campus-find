import { env } from './config/env.js';
import { createApp } from './app.js';
import { prisma } from './lib/prisma.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.info(`CAMPUS FIND API running on ${env.API_BASE_URL} (env=${env.NODE_ENV})`);
  console.info(`OpenAPI docs available at ${env.API_BASE_URL}/api/docs`);
});

async function shutdown(signal: string) {
  console.info(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
