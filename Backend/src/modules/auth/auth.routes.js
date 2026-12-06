import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import {
  registerController,
  loginController,
  refreshController,
  logoutController,
  meController,
  heartbeatController,
} from './auth.controller.js';

const router = Router();

router.post('/register', registerController);
router.post('/login', loginController);
router.post('/refresh', refreshController);
router.post('/logout', logoutController);
router.get('/me', authenticate, meController);
router.post('/heartbeat', authenticate, heartbeatController);

export default router;
