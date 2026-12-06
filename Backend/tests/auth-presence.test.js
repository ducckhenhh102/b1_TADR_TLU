import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { PresenceStore, presenceStore } from '../src/lib/presence.js';
import { authorize } from '../src/middleware/authorize.js';

const TEST_EMAIL_PREFIX = 't4-test-';

async function cleanupTestUsers() {
  const users = await prisma.user.findMany({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  await prisma.loginLog.deleteMany({
    where: {
      OR: [
        { identifier: { startsWith: TEST_EMAIL_PREFIX } },
        { identifier: { startsWith: 'T4SV' } },
        ...(userIds.length ? [{ userId: { in: userIds } }] : []),
      ],
    },
  });

  if (userIds.length) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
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

describe('Task 4: Auth, Access Control, Protected /assets/* & Real-time Presence', () => {
  const app = createApp();

  beforeAll(async () => {
    await cleanupTestUsers();
    await restoreDefaultSettings();
    presenceStore.clear();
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

  describe('1. Protected /assets/* static serving', () => {
    it('returns 401 unauthenticated and 200 (audio/mpeg) with access_token cookie', async () => {
      const unauthRes = await request(app).get('/assets/audio/ket-5/test-1-part-1.mp3');
      expect(unauthRes.status).toBe(401);

      const email = `${TEST_EMAIL_PREFIX}assets@tlu.edu.vn`;
      const regRes = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Asset Test Student',
        password: 'Password123',
      });
      expect(regRes.status).toBe(201);
      const cookies = regRes.headers['set-cookie'];
      expect(cookies).toBeDefined();

      const authRes = await request(app)
        .get('/assets/audio/ket-5/test-1-part-1.mp3')
        .set('Cookie', cookies);
      expect(authRes.status).toBe(200);
      expect(authRes.headers['content-type']).toMatch(/audio\/mpeg/);
    });
  });

  describe('2. POST /api/auth/register & Settings flags', () => {
    it('creates ACTIVE user and sets cookies when require_user_approval="false"', async () => {
      const email = `${TEST_EMAIL_PREFIX}reg-active@tlu.edu.vn`;
      const res = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Active Student',
        studentCode: 'T4SV001',
        password: 'Password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        email,
        fullName: 'Active Student',
        studentCode: 'T4SV001',
        role: 'USER',
        status: 'ACTIVE',
      });
      expect(res.body.accessToken).toBeTruthy();
      expect(res.body.user.passwordHash).toBeUndefined();

      const cookies = res.headers['set-cookie'] || [];
      expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);
      expect(cookies.some((c) => c.startsWith('refresh_token=') && c.includes('HttpOnly'))).toBe(true);
    });

    it('creates PENDING user without cookies when require_user_approval="true"', async () => {
      await prisma.setting.update({
        where: { key: 'require_user_approval' },
        data: { value: 'true' },
      });

      const email = `${TEST_EMAIL_PREFIX}reg-pending@tlu.edu.vn`;
      const res = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Pending Student',
        studentCode: '',
        password: 'Password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.pendingApproval).toBe(true);
      expect(res.body.user.status).toBe('PENDING');
      expect(res.body.user.studentCode).toBeNull();
      expect(res.body.accessToken).toBeUndefined();
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('returns 403 when allow_self_registration="false"', async () => {
      await prisma.setting.update({
        where: { key: 'allow_self_registration' },
        data: { value: 'false' },
      });

      const email = `${TEST_EMAIL_PREFIX}reg-disabled@tlu.edu.vn`;
      const res = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Blocked Reg Student',
        password: 'Password123',
      });

      expect(res.status).toBe(403);
    });
  });

  describe('3. POST /api/auth/login (email or studentCode, LoginLog, status enforcement)', () => {
    it('succeeds with email or studentCode, sets HttpOnly cookies, and writes LoginLog(SUCCESS)', async () => {
      const email = `${TEST_EMAIL_PREFIX}login@tlu.edu.vn`;
      const studentCode = 'T4SV100';

      await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Login Student',
        studentCode,
        password: 'Password123',
      });

      const emailLogin = await request(app).post('/api/auth/login').send({
        identifier: email,
        password: 'Password123',
      });
      expect(emailLogin.status).toBe(200);
      expect(emailLogin.body.accessToken).toBeTruthy();
      expect(emailLogin.body.user.email).toBe(email);
      const emailCookies = emailLogin.headers['set-cookie'] || [];
      expect(emailCookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);

      const codeLogin = await request(app).post('/api/auth/login').send({
        identifier: studentCode,
        password: 'Password123',
      });
      expect(codeLogin.status).toBe(200);
      expect(codeLogin.body.user.studentCode).toBe(studentCode);

      const logs = await prisma.loginLog.findMany({
        where: { identifier: { in: [email, studentCode] }, status: 'SUCCESS' },
      });
      expect(logs.length).toBeGreaterThanOrEqual(2);
    });

    it('rejects PENDING and SUSPENDED users with 403 and writes LoginLog(BLOCKED)', async () => {
      const email = `${TEST_EMAIL_PREFIX}blocked@tlu.edu.vn`;
      const reg = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Blocked Student',
        password: 'Password123',
      });
      const userId = reg.body.user.id;

      await prisma.user.update({ where: { id: userId }, data: { status: 'PENDING' } });
      const pendingRes = await request(app).post('/api/auth/login').send({
        identifier: email,
        password: 'Password123',
      });
      expect(pendingRes.status).toBe(403);

      await prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
      const suspendedRes = await request(app).post('/api/auth/login').send({
        identifier: email,
        password: 'Password123',
      });
      expect(suspendedRes.status).toBe(403);

      const blockedLogs = await prisma.loginLog.findMany({
        where: { userId, status: 'BLOCKED' },
      });
      expect(blockedLogs.length).toBe(2);
    });
  });

  describe('4. Mid-session suspension immediately blocks existing valid JWT', () => {
    it('returns 403 on GET /api/auth/me and POST /api/auth/heartbeat after DB status becomes SUSPENDED', async () => {
      const email = `${TEST_EMAIL_PREFIX}suspend@tlu.edu.vn`;
      const reg = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'MidSession Student',
        password: 'Password123',
      });
      const token = reg.body.accessToken;
      const userId = reg.body.user.id;

      const meOk = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meOk.status).toBe(200);
      expect(meOk.body.user.id).toBe(userId);

      const hbOk = await request(app)
        .post('/api/auth/heartbeat')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPath: '/stages/1' });
      expect(hbOk.status).toBe(200);
      expect(hbOk.body.ok).toBe(true);
      expect(hbOk.body.onlineCount).toBeGreaterThanOrEqual(1);

      await prisma.user.update({
        where: { id: userId },
        data: { status: 'SUSPENDED' },
      });

      const meBlocked = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meBlocked.status).toBe(403);

      const hbBlocked = await request(app)
        .post('/api/auth/heartbeat')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPath: '/stages/1' });
      expect(hbBlocked.status).toBe(403);
    });
  });

  describe('5. Refresh token rotation & Logout revocation + presence removal', () => {
    it('rotates refresh token on /refresh and revokes + clears cookies + removes presence on /logout', async () => {
      const email = `${TEST_EMAIL_PREFIX}refresh@tlu.edu.vn`;
      await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Refresh Student',
        password: 'Password123',
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        identifier: email,
        password: 'Password123',
      });
      expect(loginRes.status).toBe(200);
      const userId = loginRes.body.user.id;
      const loginCookies = loginRes.headers['set-cookie'];

      expect(presenceStore.getSnapshot().users.some((u) => u.userId === userId)).toBe(true);

      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', loginCookies);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.accessToken).toBeTruthy();
      const rotatedCookies = refreshRes.headers['set-cookie'];
      expect(rotatedCookies).toBeDefined();

      // Reusing old refresh token should now fail with 401
      const reuseRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', loginCookies);
      expect(reuseRes.status).toBe(401);

      // Logout with rotated cookies
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', rotatedCookies);
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body).toEqual({ ok: true });

      const clearedCookies = logoutRes.headers['set-cookie'] || [];
      expect(clearedCookies.some((c) => c.startsWith('access_token=;'))).toBe(true);
      expect(clearedCookies.some((c) => c.startsWith('refresh_token=;'))).toBe(true);

      // Presence removed immediately
      expect(presenceStore.getSnapshot().users.some((u) => u.userId === userId)).toBe(false);

      // Refresh with revoked rotated cookie should fail
      const afterLogoutRefresh = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', rotatedCookies);
      expect(afterLogoutRefresh.status).toBe(401);
    });

    it('handles concurrent refresh requests atomically (only one succeeds, duplicate fails with 401)', async () => {
      const email = `${TEST_EMAIL_PREFIX}concurrent-refresh@tlu.edu.vn`;
      const regRes = await request(app).post('/api/auth/register').send({
        email,
        fullName: 'Concurrent Refresh Student',
        password: 'Password123',
      });
      expect(regRes.status).toBe(201);
      const userId = regRes.body.user.id;
      const cookies = regRes.headers['set-cookie'];

      const [resA, resB] = await Promise.all([
        request(app).post('/api/auth/refresh').set('Cookie', cookies),
        request(app).post('/api/auth/refresh').set('Cookie', cookies),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 401]);

      const activeTokens = await prisma.refreshToken.count({
        where: { userId, revokedAt: null },
      });
      expect(activeTokens).toBe(1);
    });
  });

  describe('6. PresenceStore unit tests & authorize middleware', () => {
    it('touch() increments onlineCount, remove() drops immediately, sweep(now + 61000) evicts stale entries', () => {
      const store = new PresenceStore(60_000);
      const user1 = {
        id: 'u1',
        fullName: 'User One',
        email: 'u1@tlu.edu.vn',
        studentCode: 'SV01',
        role: 'USER',
      };
      const user2 = {
        id: 'u2',
        fullName: 'User Two',
        email: 'u2@tlu.edu.vn',
        studentCode: null,
        role: 'ADMIN',
      };

      store.touch(user1, '/dashboard');
      store.touch(user2, '/admin');
      let snap = store.getSnapshot();
      expect(snap.onlineCount).toBe(2);
      expect(snap.users).toHaveLength(2);
      expect(snap.users[0]._ts).toBeUndefined();

      store.remove('u1');
      snap = store.getSnapshot();
      expect(snap.onlineCount).toBe(1);
      expect(snap.users[0].userId).toBe('u2');

      store.sweep(Date.now() + 61_000);
      snap = store.getSnapshot();
      expect(snap.onlineCount).toBe(0);
      expect(snap.users).toHaveLength(0);
    });

    it('authorize(...roles) allows matching roles and rejects others with 403', () => {
      const mw = authorize('ADMIN');
      let nextErr;
      mw({ user: { role: 'USER' } }, {}, (err) => {
        nextErr = err;
      });
      expect(nextErr).toBeDefined();
      expect(nextErr.statusCode).toBe(403);

      let okCalled = false;
      mw({ user: { role: 'ADMIN' } }, {}, (err) => {
        if (!err) okCalled = true;
      });
      expect(okCalled).toBe(true);
    });
  });
});
