import http from 'node:http';
import bcrypt from 'bcryptjs';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { presenceStore } from '../src/lib/presence.js';

const TEST_EMAIL_PREFIX = 't7-admin-';
const TEST_CODE_PREFIX = 'T7SV';

async function cleanupTestUsers() {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: { startsWith: TEST_EMAIL_PREFIX } },
        { studentCode: { startsWith: TEST_CODE_PREFIX } },
      ],
    },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  await prisma.loginLog.deleteMany({
    where: {
      OR: [
        { identifier: { startsWith: TEST_EMAIL_PREFIX } },
        { identifier: { startsWith: TEST_CODE_PREFIX } },
        ...(userIds.length ? [{ userId: { in: userIds } }] : []),
      ],
    },
  });

  if (userIds.length) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.attempt.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userLessonProgress.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.wrongQuestion.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
}

async function restoreDefaultSettings() {
  await prisma.setting.upsert({
    where: { key: 'allow_self_registration' },
    update: { value: 'true' },
    create: { key: 'allow_self_registration', value: 'true' },
  });
  await prisma.setting.upsert({
    where: { key: 'require_user_approval' },
    update: { value: 'false' },
    create: { key: 'require_user_approval', value: 'false' },
  });
}

describe('Task 7: Admin User Control, Settings & Real-time SSE Presence API', () => {
  const app = createApp();
  let adminUser;
  let adminToken;
  let regularUser;
  let regularToken;

  beforeAll(async () => {
    await cleanupTestUsers();
    await restoreDefaultSettings();
    presenceStore.clear();

    const adminPasswordHash = await bcrypt.hash('AdminPass123', 10);
    adminUser = await prisma.user.create({
      data: {
        email: `${TEST_EMAIL_PREFIX}root@tlu.edu.vn`,
        fullName: 'Task 7 Admin',
        studentCode: `${TEST_CODE_PREFIX}ADMIN`,
        passwordHash: adminPasswordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });

    const adminLoginRes = await request(app).post('/api/auth/login').send({
      identifier: adminUser.email,
      password: 'AdminPass123',
    });
    expect(adminLoginRes.status).toBe(200);
    adminToken = adminLoginRes.body.accessToken;

    const studentRegRes = await request(app).post('/api/auth/register').send({
      email: `${TEST_EMAIL_PREFIX}student@tlu.edu.vn`,
      fullName: 'Task 7 Regular Student',
      studentCode: `${TEST_CODE_PREFIX}001`,
      password: 'Password123',
    });
    expect(studentRegRes.status).toBe(201);
    regularUser = studentRegRes.body.user;
    regularToken = studentRegRes.body.accessToken;
  });

  beforeEach(async () => {
    await restoreDefaultSettings();
    presenceStore.clear();
  });

  afterAll(async () => {
    presenceStore.clear();
    await cleanupTestUsers();
    await restoreDefaultSettings();
    await prisma.$disconnect();
  });

  describe('1. Authorization & Access Control', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/admin/dashboard');
      expect(res.status).toBe(401);
    });

    it('returns 403 when a regular USER calls /api/admin/dashboard', async () => {
      const res = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('2. GET /api/admin/dashboard', () => {
    it('returns accurate KPI counts, onlineCount, onlineUsers, and 5-stage stageProgressStats', async () => {
      presenceStore.touch(regularUser, '/roadmap');

      const [expectedTotal, expectedActive, expectedPending, expectedSuspended] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { status: 'ACTIVE' } }),
        prisma.user.count({ where: { status: 'PENDING' } }),
        prisma.user.count({ where: { status: 'SUSPENDED' } }),
      ]);

      const res = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.kpis).toBeDefined();
      expect(res.body.kpis.totalUsers).toBe(expectedTotal);
      expect(res.body.kpis.activeUsers).toBe(expectedActive);
      expect(res.body.kpis.pendingUsers).toBe(expectedPending);
      expect(res.body.kpis.suspendedUsers).toBe(expectedSuspended);
      expect(res.body.kpis.newUsersLast7Days).toBeGreaterThanOrEqual(2);
      expect(res.body.kpis.onlineCount).toBe(1);
      expect(typeof res.body.kpis.totalAttempts).toBe('number');
      expect(typeof res.body.kpis.totalMockAttempts).toBe('number');
      expect(typeof res.body.kpis.avgMockScore).toBe('number');

      expect(Array.isArray(res.body.onlineUsers)).toBe(true);
      expect(res.body.onlineUsers.length).toBe(1);
      expect(res.body.onlineUsers[0].userId).toBe(regularUser.id);

      expect(Array.isArray(res.body.stageProgressStats)).toBe(true);
      expect(res.body.stageProgressStats).toHaveLength(5);
      expect(res.body.stageProgressStats.map((s) => s.stageOrder)).toEqual([1, 2, 3, 4, 5]);
      for (const stage of res.body.stageProgressStats) {
        expect(typeof stage.stageTitle).toBe('string');
        expect(typeof stage.avgCompletionPct).toBe('number');
        expect(typeof stage.passedUsersCount).toBe('number');
      }
    });
  });

  describe('3. GET /api/admin/users & POST /api/admin/users', () => {
    it('creates a user via POST /api/admin/users without leaking passwordHash and supports search/status/role/pagination', async () => {
      const createRes = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: `${TEST_EMAIL_PREFIX}created@tlu.edu.vn`,
          fullName: 'Nguyen Van Pending',
          studentCode: `${TEST_CODE_PREFIX}002`,
          password: 'CreatedPass123',
          role: 'USER',
          status: 'PENDING',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.user).toMatchObject({
        email: `${TEST_EMAIL_PREFIX}created@tlu.edu.vn`,
        fullName: 'Nguyen Van Pending',
        studentCode: `${TEST_CODE_PREFIX}002`,
        role: 'USER',
        status: 'PENDING',
      });
      expect(createRes.body.user.passwordHash).toBeUndefined();

      presenceStore.touch(regularUser, '/lessons/1');

      const searchRes = await request(app)
        .get('/api/admin/users')
        .query({ search: 'van pending', status: 'PENDING', role: 'USER', page: 1, limit: 10 })
        .set('Authorization', `Bearer ${adminToken}`);

      expect(searchRes.status).toBe(200);
      expect(searchRes.body.items.length).toBe(1);
      expect(searchRes.body.items[0].email).toBe(`${TEST_EMAIL_PREFIX}created@tlu.edu.vn`);
      expect(searchRes.body.items[0].passwordHash).toBeUndefined();
      expect(searchRes.body.items[0].isOnline).toBe(false);
      expect(searchRes.body.pagination).toMatchObject({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });

      const onlineListRes = await request(app)
        .get('/api/admin/users')
        .query({ search: `${TEST_CODE_PREFIX}001` })
        .set('Authorization', `Bearer ${adminToken}`);

      expect(onlineListRes.status).toBe(200);
      expect(onlineListRes.body.items.length).toBe(1);
      expect(onlineListRes.body.items[0].id).toBe(regularUser.id);
      expect(onlineListRes.body.items[0].isOnline).toBe(true);
    });
  });

  describe('4. PATCH /api/admin/users/:id/status (Approve, Suspend & Self-Protection)', () => {
    it('approves PENDING -> ACTIVE, suspends an online user (revoking tokens, evicting presence, 403 on /me), and blocks self-modification', async () => {
      const createdRes = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: `${TEST_EMAIL_PREFIX}lifecycle@tlu.edu.vn`,
          fullName: 'Lifecycle Student',
          studentCode: `${TEST_CODE_PREFIX}003`,
          password: 'Lifecycle123',
          role: 'USER',
          status: 'PENDING',
        });
      expect(createdRes.status).toBe(201);
      const targetId = createdRes.body.user.id;

      // Approve PENDING -> ACTIVE
      const approveRes = await request(app)
        .patch(`/api/admin/users/${targetId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'ACTIVE' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.user.status).toBe('ACTIVE');
      expect(approveRes.body.user.passwordHash).toBeUndefined();

      // Target user logs in (gets tokens & enters presenceStore)
      const loginRes = await request(app).post('/api/auth/login').send({
        identifier: `${TEST_EMAIL_PREFIX}lifecycle@tlu.edu.vn`,
        password: 'Lifecycle123',
      });
      expect(loginRes.status).toBe(200);
      const targetAccessToken = loginRes.body.accessToken;

      expect(presenceStore.getSnapshot().users.some((u) => u.userId === targetId)).toBe(true);

      const activeTokensBefore = await prisma.refreshToken.count({
        where: { userId: targetId, revokedAt: null },
      });
      expect(activeTokensBefore).toBeGreaterThanOrEqual(1);

      // Suspend user
      const suspendRes = await request(app)
        .patch(`/api/admin/users/${targetId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SUSPENDED' });
      expect(suspendRes.status).toBe(200);
      expect(suspendRes.body.user.status).toBe('SUSPENDED');

      // Refresh tokens revoked in DB
      const activeTokensAfter = await prisma.refreshToken.count({
        where: { userId: targetId, revokedAt: null },
      });
      expect(activeTokensAfter).toBe(0);

      // Evicted from presenceStore immediately
      expect(presenceStore.getSnapshot().users.some((u) => u.userId === targetId)).toBe(false);

      // Next API request (/api/auth/me) returns 403
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${targetAccessToken}`);
      expect(meRes.status).toBe(403);

      // Admin cannot suspend or delete self
      const selfSuspendRes = await request(app)
        .patch(`/api/admin/users/${adminUser.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SUSPENDED' });
      expect(selfSuspendRes.status).toBe(400);
      expect(selfSuspendRes.body.error.code).toBe('CANNOT_MODIFY_SELF');

      const selfDeleteRes = await request(app)
        .delete(`/api/admin/users/${adminUser.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(selfDeleteRes.status).toBe(400);
      expect(selfDeleteRes.body.error.code).toBe('CANNOT_MODIFY_SELF');
    });
  });

  describe('5. GET /api/admin/users/:id, POST /reset-password & DELETE /users/:id', () => {
    it('returns user detail with loginLogs, 5-stage roadmap & mockAttempts, resets password, and deletes user', async () => {
      const createRes = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: `${TEST_EMAIL_PREFIX}detail@tlu.edu.vn`,
          fullName: 'Detail Student',
          studentCode: `${TEST_CODE_PREFIX}004`,
          password: 'OldPassword123',
          role: 'USER',
          status: 'ACTIVE',
        });
      expect(createRes.status).toBe(201);
      const userId = createRes.body.user.id;

      // Login to generate a LoginLog and RefreshToken
      const loginRes = await request(app).post('/api/auth/login').send({
        identifier: `${TEST_EMAIL_PREFIX}detail@tlu.edu.vn`,
        password: 'OldPassword123',
      });
      expect(loginRes.status).toBe(200);
      const oldCookies = loginRes.headers['set-cookie'];

      // GET /api/admin/users/:id
      const detailRes = await request(app)
        .get(`/api/admin/users/${userId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.user.id).toBe(userId);
      expect(detailRes.body.user.passwordHash).toBeUndefined();
      expect(detailRes.body.isOnline).toBe(true);
      expect(Array.isArray(detailRes.body.loginLogs)).toBe(true);
      expect(detailRes.body.loginLogs.length).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(detailRes.body.roadmap)).toBe(true);
      expect(detailRes.body.roadmap).toHaveLength(5);
      expect(Array.isArray(detailRes.body.mockAttempts)).toBe(true);

      // POST /api/admin/users/:id/reset-password
      const resetRes = await request(app)
        .post(`/api/admin/users/${userId}/reset-password`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ newPassword: 'NewPassword456' });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body).toEqual({ ok: true });

      // Old refresh token is revoked
      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', oldCookies);
      expect(refreshRes.status).toBe(401);

      // Old password fails, new password succeeds
      const oldLoginRes = await request(app).post('/api/auth/login').send({
        identifier: `${TEST_EMAIL_PREFIX}detail@tlu.edu.vn`,
        password: 'OldPassword123',
      });
      expect(oldLoginRes.status).toBe(401);

      const newLoginRes = await request(app).post('/api/auth/login').send({
        identifier: `${TEST_EMAIL_PREFIX}detail@tlu.edu.vn`,
        password: 'NewPassword456',
      });
      expect(newLoginRes.status).toBe(200);

      // DELETE /api/admin/users/:id
      const deleteRes = await request(app)
        .delete(`/api/admin/users/${userId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body).toEqual({ ok: true });

      const deletedInDb = await prisma.user.findUnique({ where: { id: userId } });
      expect(deletedInDb).toBeNull();
      expect(presenceStore.getSnapshot().users.some((u) => u.userId === userId)).toBe(false);
    });
  });

  describe('6. GET /api/admin/settings & PATCH /api/admin/settings', () => {
    it('reads and toggles require_user_approval and allow_self_registration cleanly', async () => {
      const getInitial = await request(app)
        .get('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(getInitial.status).toBe(200);
      expect(getInitial.body).toEqual({
        require_user_approval: false,
        allow_self_registration: true,
      });

      const patchRes = await request(app)
        .patch('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          require_user_approval: true,
          allow_self_registration: false,
        });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body).toEqual({
        require_user_approval: true,
        allow_self_registration: false,
      });

      const getAfter = await request(app)
        .get('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(getAfter.status).toBe(200);
      expect(getAfter.body).toEqual({
        require_user_approval: true,
        allow_self_registration: false,
      });
    });
  });

  describe('7. GET /api/admin/realtime/presence (SSE)', () => {
    it('streams initial snapshot and pushes live updates when presenceStore.touch() is called', async () => {
      const server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();

      try {
        const events = [];
        let contentType = '';

        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            req.destroy();
            reject(new Error(`SSE test timed out. Received ${events.length} events`));
          }, 5000);

          const req = http.get(
            {
              hostname: '127.0.0.1',
              port,
              path: '/api/admin/realtime/presence',
              headers: {
                Authorization: `Bearer ${adminToken}`,
              },
            },
            (res) => {
              contentType = res.headers['content-type'] || '';
              if (res.statusCode !== 200) {
                clearTimeout(timeout);
                res.resume();
                reject(new Error(`Expected 200, got ${res.statusCode}`));
                return;
              }

              let buffer = '';
              res.on('data', (chunk) => {
                buffer += chunk.toString('utf8');
                const parts = buffer.split('\n\n');
                buffer = parts.pop() || '';

                for (const frame of parts) {
                  const dataLine = frame
                    .split('\n')
                    .find((line) => line.startsWith('data: '));
                  if (dataLine) {
                    const parsed = JSON.parse(dataLine.slice(6));
                    events.push(parsed);

                    if (events.length === 1) {
                      presenceStore.touch(regularUser, '/mock-exams');
                    } else if (events.length >= 2) {
                      clearTimeout(timeout);
                      req.destroy();
                      resolve();
                    }
                  }
                }
              });

              res.on('error', (err) => {
                if (events.length < 2) {
                  clearTimeout(timeout);
                  reject(err);
                }
              });
            }
          );

          req.on('error', (err) => {
            if (events.length < 2) {
              clearTimeout(timeout);
              reject(err);
            }
          });
        });

        expect(contentType).toMatch(/text\/event-stream/);
        expect(events.length).toBeGreaterThanOrEqual(2);
        expect(events[0]).toEqual({ onlineCount: 0, users: [] });
        expect(events[1].onlineCount).toBe(1);
        expect(events[1].users[0].userId).toBe(regularUser.id);
        expect(events[1].users[0].currentPath).toBe('/mock-exams');
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    });
  });
});
