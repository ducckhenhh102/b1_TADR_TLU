import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { adminIpAllowlist, adminSecurityHeaders, createRateLimiter } from '../../middleware/rateLimit.js';
import { presenceStore } from '../../lib/presence.js';
import {
  listUsersQuerySchema,
  createUserSchema,
  updateUserStatusSchema,
  resetPasswordSchema,
  updateSettingsSchema,
} from './admin.schema.js';
import {
  getAdminDashboard,
  listUsers,
  createAdminUser,
  getUserDetail,
  updateUserStatus,
  resetUserPassword,
  deleteUser,
  getAdminSettings,
  updateAdminSettings,
} from './admin.service.js';

const router = Router();

const adminLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Quá nhiều yêu cầu quản trị. Vui lòng chậm lại.',
});

router.use(adminSecurityHeaders, adminIpAllowlist, adminLimiter, authenticate, authorize('ADMIN'));

router.get('/dashboard', async (_req, res, next) => {
  try {
    const data = await getAdminDashboard();
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.get('/realtime/presence', (_req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  presenceStore.subscribe(res);
});

router.get('/users', async (req, res, next) => {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const data = await listUsers(query);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const payload = createUserSchema.parse(req.body);
    const data = await createAdminUser(payload);
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const data = await getUserDetail(req.params.id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id/status', async (req, res, next) => {
  try {
    const { status } = updateUserStatusSchema.parse(req.body);
    const data = await updateUserStatus(req.params.id, status, req.user.id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.post('/users/:id/reset-password', async (req, res, next) => {
  try {
    const { newPassword } = resetPasswordSchema.parse(req.body);
    const data = await resetUserPassword(req.params.id, newPassword);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const data = await deleteUser(req.params.id, req.user.id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.get('/settings', async (_req, res, next) => {
  try {
    const data = await getAdminSettings();
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.patch('/settings', async (req, res, next) => {
  try {
    const payload = updateSettingsSchema.parse(req.body);
    const data = await updateAdminSettings(payload);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

export default router;
