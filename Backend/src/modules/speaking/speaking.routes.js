import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { authenticate } from '../../middleware/authenticate.js';
import { AppError } from '../../middleware/errorHandler.js';

const completeSpeakingSchema = z.object({
  topicNo: z.number().int().min(1).max(10).optional(),
  durationSeconds: z.number().int().min(0).optional(),
});

const router = Router();

router.use(authenticate);

router.get('/topics', async (req, res, next) => {
  try {
    const lesson = await prisma.lesson.findFirst({
      where: { type: 'SPEAKING' },
      orderBy: { order: 'asc' },
    });

    if (!lesson) {
      throw new AppError('Speaking lesson not found', 404, 'LESSON_NOT_FOUND');
    }

    const progress = await prisma.userLessonProgress.findUnique({
      where: {
        userId_lessonId: {
          userId: req.user.id,
          lessonId: lesson.id,
        },
      },
    });

    const topics = Array.isArray(lesson.metadataJson?.topics) ? lesson.metadataJson.topics : [];

    return res.status(200).json({
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
      contentMarkdown: lesson.contentMarkdown,
      topics,
      progress: progress ?? {
        status: 'NOT_STARTED',
        bestScore: 0,
        attemptsCount: 0,
        lastPracticedAt: null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/topics/:lessonId/complete', async (req, res, next) => {
  try {
    const input = completeSpeakingSchema.parse(req.body ?? {});
    const idOrSlug = req.params.lessonId;

    const lesson = await prisma.lesson.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      select: { id: true, type: true },
    });

    if (!lesson) {
      throw new AppError('Speaking lesson not found', 404, 'LESSON_NOT_FOUND');
    }

    const now = new Date();
    const { attempt, progress } = await prisma.$transaction(async (tx) => {
      const createdAttempt = await tx.attempt.create({
        data: {
          userId: req.user.id,
          lessonId: lesson.id,
          mode: 'PRACTICE_SPEAKING',
          answersJson: input.topicNo != null ? { topicNo: input.topicNo } : undefined,
          durationSeconds: input.durationSeconds ?? null,
          submittedAt: now,
        },
      });

      const updatedProgress = await tx.userLessonProgress.upsert({
        where: {
          userId_lessonId: {
            userId: req.user.id,
            lessonId: lesson.id,
          },
        },
        create: {
          userId: req.user.id,
          lessonId: lesson.id,
          status: 'COMPLETED',
          bestScore: 100,
          attemptsCount: 1,
          lastPracticedAt: now,
        },
        update: {
          status: 'COMPLETED',
          bestScore: 100,
          attemptsCount: { increment: 1 },
          lastPracticedAt: now,
        },
      });

      return { attempt: createdAttempt, progress: updatedProgress };
    });

    return res.status(200).json({
      attemptId: attempt.id,
      progress,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
