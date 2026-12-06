import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { checkDbHealth } from './config/db.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  const logger = pino({
    level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );

  app.use(pinoHttp({ logger }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use('/assets', express.static(path.resolve(__dirname, '../../assets')));

  const healthHandler = async (_req, res) => {
    const dbUp = await checkDbHealth();
    if (!dbUp) {
      return res.status(503).json({ status: 'error', db: 'down' });
    }
    return res.status(200).json({ status: 'ok', db: 'up' });
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
