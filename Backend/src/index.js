import pino from 'pino';
import { env } from './config/env.js';
import { prisma } from './config/db.js';
import { createApp } from './app.js';

const logger = pino({ level: env.NODE_ENV === 'test' ? 'silent' : 'info' });
const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'TLU B1 Backend server started');
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down server');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
