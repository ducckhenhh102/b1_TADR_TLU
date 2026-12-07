import { Router } from 'express';
import { prisma } from '../../config/db.js';
import { authenticate } from '../../middleware/authenticate.js';
import { AppError } from '../../middleware/errorHandler.js';
import { markSelfPracticeCompleted } from '../../lib/progress.js';

const SELF_PRACTICE_TYPES = new Set(['THEORY', 'VOCAB', 'WRITING_LETTER', 'SPEAKING']);

const router = Router();

router.use(authenticate);

router.get('/:id', async (req, res, next) => {
  try {
    const idOrSlug = req.params.id;
    const lesson = await prisma.lesson.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        stage: {
          select: {
            id: true,
            order: true,
            slug: true,
            title: true,
            passThreshold: true,
          },
        },
        passages: {
          orderBy: { slug: 'asc' },
        },
        questions: {
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!lesson) {
      throw new AppError('Lesson not found', 404, 'LESSON_NOT_FOUND');
    }

    const [progress, submittedAttemptCount, lastDraftAttempt] = await Promise.all([
      prisma.userLessonProgress.findUnique({
        where: {
          userId_lessonId: {
            userId: req.user.id,
            lessonId: lesson.id,
          },
        },
      }),
      prisma.attempt.count({
        where: {
          userId: req.user.id,
          lessonId: lesson.id,
          submittedAt: { not: null },
        },
      }),
      prisma.attempt.findFirst({
        where: {
          userId: req.user.id,
          lessonId: lesson.id,
          draftText: { not: null },
        },
        orderBy: { createdAt: 'desc' },
        select: { draftText: true },
      }),
    ]);

    const hasAttempt = submittedAttemptCount > 0;
    const reviewRequested = req.query.review === '1' || req.query.review === 'true';
    const allowReview = reviewRequested && hasAttempt;

    const passages = lesson.passages.map((p) => {
      const base = {
        id: p.id,
        lessonId: p.lessonId,
        slug: p.slug,
        title: p.title,
        content: p.content,
        audioUrl: p.audioUrl,
        maxPlays: p.maxPlays,
      };
      if (hasAttempt) {
        base.transcript = p.transcript ?? null;
      }
      return base;
    });

    const questions = lesson.questions.map((q) => {
      const base = {
        id: q.id,
        lessonId: q.lessonId,
        passageId: q.passageId,
        partType: q.partType,
        order: q.order,
        prompt: q.prompt,
        mediaUrl: q.mediaUrl,
        optionsJson: q.optionsJson,
        points: q.points,
      };
      if (allowReview) {
        base.correctAnswer = q.correctAnswer;
        base.acceptedAnswersJson = q.acceptedAnswersJson;
        base.explanation = q.explanation;
      }
      return base;
    });

    const { passages: _p, questions: _q, ...lessonInfo } = lesson;

    return res.status(200).json({
      lesson: lessonInfo,
      progress: progress ?? {
        status: 'NOT_STARTED',
        bestScore: 0,
        attemptsCount: 0,
        lastPracticedAt: null,
      },
      lastDraftText: lastDraftAttempt?.draftText ?? null,
      passages,
      questions,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/complete', async (req, res, next) => {
  try {
    const idOrSlug = req.params.id;
    const lesson = await prisma.lesson.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      select: { id: true, type: true },
    });

    if (!lesson) {
      throw new AppError('Lesson not found', 404, 'LESSON_NOT_FOUND');
    }

    if (!SELF_PRACTICE_TYPES.has(lesson.type)) {
      throw new AppError(
        'Auto-graded lessons must be completed via practice submission',
        400,
        'INVALID_LESSON_TYPE'
      );
    }

    const progress = await markSelfPracticeCompleted(prisma, req.user.id, lesson.id);

    return res.status(200).json({ progress });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/passages/:passageId/transcript', async (req, res, next) => {
  try {
    const { id, passageId } = req.params;
    const passage = await prisma.passage.findFirst({
      where: {
        id: passageId,
        lesson: {
          OR: [{ id }, { slug: id }],
        },
      },
      select: {
        id: true,
        title: true,
        transcript: true,
      },
    });

    if (!passage) {
      throw new AppError('Không tìm thấy phần bài nghe này', 404, 'PASSAGE_NOT_FOUND');
    }

    return res.status(200).json({
      passageId: passage.id,
      title: passage.title,
      transcript: passage.transcript ?? null,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
