import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import {
  registerController,
  loginController,
  refreshController,
  logoutController,
  meController,
  heartbeatController,
} from './auth.controller.js';

const router = Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.identifier || req.body?.email || '').toLowerCase()}`,
  message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Quá nhiều yêu cầu đăng ký từ địa chỉ này. Vui lòng thử lại sau.',
});

router.post('/register', registerLimiter, registerController);
router.post('/login', loginLimiter, loginController);
router.post('/refresh', refreshController);
router.post('/logout', logoutController);
router.get('/me', authenticate, meController);
router.post('/heartbeat', authenticate, heartbeatController);

export default router;
