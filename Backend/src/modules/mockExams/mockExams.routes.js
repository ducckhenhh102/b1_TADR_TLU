import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import {
  listMockExams,
  startOrResumeMockExam,
  advanceMockExamSection,
  submitMockExamAttempt,
  getMockExamAttempt,
  cancelMockExamAttempt,
} from './mockExams.service.js';

const advanceSchema = z.object({
  section: z.enum(['LISTENING', 'READING']),
  answers: z.record(z.string(), z.string()).default({}),
});

const submitSchema = z.object({
  answers: z.record(z.string(), z.string()).default({}),
  draftText: z.string().default(''),
});

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const mockExams = await listMockExams(req.user.id);
    return res.status(200).json({ mockExams });
  } catch (err) {
    return next(err);
  }
});

router.get('/attempts/:attemptId', async (req, res, next) => {
  try {
    const data = await getMockExamAttempt({
      userId: req.user.id,
      attemptId: req.params.attemptId,
    });
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
});

router.post('/attempts/:attemptId/advance', async (req, res, next) => {
  try {
    const input = advanceSchema.parse(req.body ?? {});
    const result = await advanceMockExamSection({
      userId: req.user.id,
      attemptId: req.params.attemptId,
      section: input.section,
      answers: input.answers,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/attempts/:attemptId/submit', async (req, res, next) => {
  try {
    const input = submitSchema.parse(req.body ?? {});
    const result = await submitMockExamAttempt({
      userId: req.user.id,
      attemptId: req.params.attemptId,
      answers: input.answers,
      draftText: input.draftText,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/attempts/:attemptId/cancel', async (req, res, next) => {
  try {
    const result = await cancelMockExamAttempt({
      userId: req.user.id,
      attemptId: req.params.attemptId,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/start', async (req, res, next) => {
  try {
    const { resumed, attempt, sectionData } = await startOrResumeMockExam({
      userId: req.user.id,
      mockExamIdOrSlug: req.params.id,
    });
    return res.status(resumed ? 200 : 201).json({ attempt, sectionData });
  } catch (err) {
    return next(err);
  }
});

export default router;
