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
import { authenticate } from './middleware/authenticate.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import roadmapRoutes from './modules/roadmap/roadmap.routes.js';
import lessonsRoutes from './modules/lessons/lessons.routes.js';
import practiceRoutes from './modules/practice/practice.routes.js';
import speakingRoutes from './modules/speaking/speaking.routes.js';
import mockExamsRoutes from './modules/mockExams/mockExams.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const logger = pino({
    level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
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

  const assetsDir = path.resolve(__dirname, '../assets');
  const r2Base = env.R2_PUBLIC_URL.trim().replace(/\/+$/, '');
  if (r2Base) {
    app.use('/assets', authenticate, (req, res) => {
      const cleanPath = req.path.startsWith('/') ? req.path : `/${req.path}`;
      return res.redirect(302, `${r2Base}${cleanPath}`);
    });
  } else {
    app.use('/assets', authenticate, express.static(assetsDir));
  }

  const healthHandler = async (_req, res) => {
    const dbUp = await checkDbHealth();
    if (!dbUp) {
      return res.status(503).json({ status: 'error', db: 'down' });
    }
    return res.status(200).json({ status: 'ok', db: 'up' });
  };

  const pingHandler = (_req, res) => res.status(200).json({ status: 'ok' });
  app.get('/ping', pingHandler);
  app.get('/api/ping', pingHandler);

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);
  app.use('/api/auth', authRoutes);
  app.use('/api/roadmap', roadmapRoutes);
  app.use('/api/lessons', lessonsRoutes);
  app.use('/api/practice', practiceRoutes);
  app.use('/api/speaking', speakingRoutes);
  app.use('/api/mock-exams', mockExamsRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
