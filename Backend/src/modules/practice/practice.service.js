import { prisma } from '../../config/db.js';
import { AppError } from '../../middleware/errorHandler.js';
import { gradeObjectiveQuestion } from '../../lib/grading.js';

const LESSON_PASS_THRESHOLD = 70;

export async function submitLessonPractice({ userId, lessonId, answers, durationSeconds }) {
  const lesson = await prisma.lesson.findFirst({
    where: {
      OR: [{ id: lessonId }, { slug: lessonId }],
    },
    include: {
      questions: {
        orderBy: { order: 'asc' },
      },
      passages: {
        orderBy: { slug: 'asc' },
      },
    },
  });

  if (!lesson) {
    throw new AppError('Lesson not found', 404, 'LESSON_NOT_FOUND');
  }

  if (lesson.questions.length === 0) {
    throw new AppError('This lesson has no auto-gradable questions', 400, 'NO_QUESTIONS');
  }

  let score = 0;
  let maxScore = 0;
  const results = [];
  const missedQuestionIds = [];

  for (const question of lesson.questions) {
    const rawAnswer = answers?.[question.id];
    const userAnswer = typeof rawAnswer === 'string' ? rawAnswer : '';
    const isCorrect = gradeObjectiveQuestion(
      { ...question, lessonType: lesson.type },
      userAnswer
    );
    const points = question.points ?? 1;
    maxScore += points;
    if (isCorrect) {
      score += points;
    } else {
      missedQuestionIds.push(question.id);
    }

    results.push({
      questionId: question.id,
      userAnswer,
      isCorrect,
      correctAnswer: question.correctAnswer,
      acceptedAnswersJson: question.acceptedAnswersJson,
      explanation: question.explanation,
    });
  }

  const scorePct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const passed = scorePct >= LESSON_PASS_THRESHOLD;
  const now = new Date();

  const { attempt, progress } = await prisma.$transaction(async (tx) => {
    const createdAttempt = await tx.attempt.create({
      data: {
        userId,
        lessonId: lesson.id,
        mode: 'PRACTICE',
        autoScore: score,
        maxAutoScore: maxScore,
        answersJson: answers ?? {},
        durationSeconds: durationSeconds ?? null,
        submittedAt: now,
      },
    });

    const existingProgress = await tx.userLessonProgress.findUnique({
      where: {
        userId_lessonId: {
          userId,
          lessonId: lesson.id,
        },
      },
    });

    const bestScore = Math.max(existingProgress?.bestScore ?? 0, scorePct);
    const status =
      existingProgress?.status === 'COMPLETED' || bestScore >= LESSON_PASS_THRESHOLD
        ? 'COMPLETED'
        : 'IN_PROGRESS';

    const updatedProgress = await tx.userLessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId,
          lessonId: lesson.id,
        },
      },
      create: {
        userId,
        lessonId: lesson.id,
        status,
        bestScore,
        attemptsCount: 1,
        lastPracticedAt: now,
      },
      update: {
        status,
        bestScore,
        attemptsCount: { increment: 1 },
        lastPracticedAt: now,
      },
    });

    for (const questionId of missedQuestionIds) {
      await tx.wrongQuestion.upsert({
        where: {
          userId_questionId: {
            userId,
            questionId,
          },
        },
        create: {
          userId,
          questionId,
          wrongCount: 1,
          lastWrongAt: now,
          resolvedAt: null,
        },
        update: {
          wrongCount: { increment: 1 },
          lastWrongAt: now,
          resolvedAt: null,
        },
      });
    }

    return { attempt: createdAttempt, progress: updatedProgress };
  });

  return {
    attemptId: attempt.id,
    score,
    maxScore,
    scorePct,
    passed,
    progress,
    results,
    passages: lesson.passages.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      transcript: p.transcript ?? null,
    })),
  };
}

export async function submitLetterDraft({ userId, lessonId, draftText, durationSeconds }) {
  const lesson = await prisma.lesson.findFirst({
    where: {
      OR: [{ id: lessonId }, { slug: lessonId }],
    },
    select: { id: true, type: true },
  });

  if (!lesson) {
    throw new AppError('Lesson not found', 404, 'LESSON_NOT_FOUND');
  }

  const trimmed = draftText.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const now = new Date();

  const { attempt, progress } = await prisma.$transaction(async (tx) => {
    const createdAttempt = await tx.attempt.create({
      data: {
        userId,
        lessonId: lesson.id,
        mode: 'PRACTICE_LETTER',
        draftText,
        durationSeconds: durationSeconds ?? null,
        submittedAt: now,
      },
    });

    const updatedProgress = await tx.userLessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId,
          lessonId: lesson.id,
        },
      },
      create: {
        userId,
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

  return {
    attemptId: attempt.id,
    wordCount,
    progress,
  };
}

export async function listUnresolvedWrongQuestions(userId) {
  const rows = await prisma.wrongQuestion.findMany({
    where: {
      userId,
      resolvedAt: null,
    },
    orderBy: { lastWrongAt: 'desc' },
    include: {
      question: {
        select: {
          id: true,
          lessonId: true,
          passageId: true,
          partType: true,
          order: true,
          prompt: true,
          mediaUrl: true,
          optionsJson: true,
          points: true,
          lesson: {
            select: {
              id: true,
              slug: true,
              title: true,
              type: true,
              stageId: true,
            },
          },
          passage: {
            select: {
              id: true,
              slug: true,
              title: true,
              content: true,
              audioUrl: true,
              maxPlays: true,
            },
          },
        },
      },
    },
  });

  return rows.map((row) => {
    const { lesson, passage, ...questionData } = row.question;
    return {
      id: row.id,
      questionId: row.questionId,
      wrongCount: row.wrongCount,
      lastWrongAt: row.lastWrongAt,
      question: questionData,
      lesson,
      passage: passage ?? null,
    };
  });
}

export async function retryWrongQuestions({ userId, answers }) {
  const questionIds = Object.keys(answers ?? {});

  if (questionIds.length === 0) {
    const remainingWrongCount = await prisma.wrongQuestion.count({
      where: { userId, resolvedAt: null },
    });
    return { results: [], remainingWrongCount };
  }

  const wrongRows = await prisma.wrongQuestion.findMany({
    where: {
      userId,
      questionId: { in: questionIds },
    },
    include: {
      question: {
        include: {
          lesson: {
            select: { type: true },
          },
        },
      },
    },
  });

  const now = new Date();
  const results = [];
  const resolvedIds = [];

  for (const row of wrongRows) {
    const userAnswer = typeof answers[row.questionId] === 'string' ? answers[row.questionId] : '';
    const isCorrect = gradeObjectiveQuestion(
      { ...row.question, lessonType: row.question.lesson?.type },
      userAnswer
    );

    if (isCorrect) {
      resolvedIds.push(row.id);
    }

    results.push({
      questionId: row.questionId,
      isCorrect,
      correctAnswer: row.question.correctAnswer,
      acceptedAnswersJson: row.question.acceptedAnswersJson,
      explanation: row.question.explanation,
      resolved: isCorrect,
    });
  }

  if (resolvedIds.length > 0) {
    await prisma.wrongQuestion.updateMany({
      where: { id: { in: resolvedIds } },
      data: { resolvedAt: now },
    });
  }

  const remainingWrongCount = await prisma.wrongQuestion.count({
    where: { userId, resolvedAt: null },
  });

  return {
    results,
    remainingWrongCount,
  };
}
