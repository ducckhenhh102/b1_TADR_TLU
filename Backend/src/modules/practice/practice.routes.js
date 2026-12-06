import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import {
  submitLessonPractice,
  submitLetterDraft,
  listUnresolvedWrongQuestions,
  retryWrongQuestions,
} from './practice.service.js';

const answersRecordSchema = z.record(
  z.string(),
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (typeof v === 'string' ? v : ''))
);

const submitPracticeSchema = z.object({
  answers: answersRecordSchema.default({}),
  durationSeconds: z.number().int().min(0).optional(),
});

const submitDraftSchema = z.object({
  draftText: z.string(),
  durationSeconds: z.number().int().min(0).optional(),
});

const retryWrongSchema = z.object({
  answers: answersRecordSchema,
});

const router = Router();

router.use(authenticate);

router.get('/wrong-questions', async (req, res, next) => {
  try {
    const wrongQuestions = await listUnresolvedWrongQuestions(req.user.id);
    return res.status(200).json({
      wrongQuestions,
      total: wrongQuestions.length,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/wrong-questions/retry', async (req, res, next) => {
  try {
    const input = retryWrongSchema.parse(req.body);
    const result = await retryWrongQuestions({
      userId: req.user.id,
      answers: input.answers,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:lessonId/submit', async (req, res, next) => {
  try {
    const input = submitPracticeSchema.parse(req.body);
    const result = await submitLessonPractice({
      userId: req.user.id,
      lessonId: req.params.lessonId,
      answers: input.answers,
      durationSeconds: input.durationSeconds,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:lessonId/draft', async (req, res, next) => {
  try {
    const input = submitDraftSchema.parse(req.body);
    const result = await submitLetterDraft({
      userId: req.user.id,
      lessonId: req.params.lessonId,
      draftText: input.draftText,
      durationSeconds: input.durationSeconds,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
