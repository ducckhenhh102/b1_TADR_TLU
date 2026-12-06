import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { getUserRoadmap, getUserDashboard } from './roadmap.service.js';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const stages = await getUserRoadmap(req.user.id);
    return res.status(200).json({ stages });
  } catch (err) {
    return next(err);
  }
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const dashboard = await getUserDashboard(req.user.id);
    return res.status(200).json(dashboard);
  } catch (err) {
    return next(err);
  }
});

export default router;
