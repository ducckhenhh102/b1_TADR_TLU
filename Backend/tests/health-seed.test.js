import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../prisma/seed.js';

describe('Backend foundation: idempotent seed & health endpoints', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('seedDatabase(prisma) is idempotent and seeds expected curriculum, admin, and settings', async () => {
    await seedDatabase(prisma);
    await seedDatabase(prisma);

    const stageCount = await prisma.stage.count();
    expect(stageCount).toBe(5);

    const mockExamCount = await prisma.mockExam.count();
    expect(mockExamCount).toBeGreaterThanOrEqual(3);

    const defaultAdminEmail = process.env.ADMIN_DEFAULT_EMAIL || 'admin@tlu.edu.vn';
    const admin = await prisma.user.findUnique({ where: { email: defaultAdminEmail } });
    expect(admin).not.toBeNull();
    expect(admin.role).toBe('ADMIN');
    expect(admin.status).toBe('ACTIVE');

    const requireApproval = await prisma.setting.findUnique({
      where: { key: 'require_user_approval' },
    });
    const allowSelfReg = await prisma.setting.findUnique({
      where: { key: 'allow_self_registration' },
    });
    expect(requireApproval?.value).toBe('false');
    expect(allowSelfReg?.value).toBe('true');

    const stage1QuizQuestions = await prisma.question.count({
      where: {
        lesson: {
          stage: { order: 1 },
          type: 'QUIZ',
        },
      },
    });
    expect(stage1QuizQuestions).toBe(200);

    const stage3ListeningQuestions = await prisma.question.count({
      where: {
        lesson: {
          stage: { order: 3 },
          type: 'LISTENING',
        },
      },
    });
    expect(stage3ListeningQuestions).toBe(180);
  }, 60000);

  it('GET /health and GET /api/health return 200 { status: "ok", db: "up" }', async () => {
    const app = createApp();

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });

    const apiRes = await request(app).get('/api/health');
    expect(apiRes.status).toBe(200);
    expect(apiRes.body).toEqual({ status: 'ok', db: 'up' });
  });
});
