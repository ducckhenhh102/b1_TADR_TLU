import { prisma } from '../../config/db.js';
import { computeStageProgress } from '../../lib/grading.js';

const MOCK_EXAM_PASS_SCORE = 42;

export async function getUserRoadmap(userId) {
  const [stages, progressRecords, mockExams, submittedMockAttempts] = await Promise.all([
    prisma.stage.findMany({
      orderBy: { order: 'asc' },
      include: {
        lessons: {
          orderBy: { order: 'asc' },
          include: {
            _count: {
              select: {
                questions: true,
                passages: true,
              },
            },
          },
        },
      },
    }),
    prisma.userLessonProgress.findMany({
      where: { userId },
    }),
    prisma.mockExam.findMany({
      select: { id: true, slug: true, title: true },
      orderBy: { slug: 'asc' },
    }),
    prisma.attempt.findMany({
      where: {
        userId,
        mockExamId: { not: null },
        submittedAt: { not: null },
      },
      select: {
        id: true,
        mockExamId: true,
        autoScore: true,
        maxAutoScore: true,
        submittedAt: true,
      },
    }),
  ]);

  const progressMap = new Map(progressRecords.map((p) => [p.lessonId, p]));

  const mockExamCount = mockExams.length;
  const passedMockExamIds = new Set(
    submittedMockAttempts
      .filter((a) => (a.autoScore ?? 0) >= MOCK_EXAM_PASS_SCORE)
      .map((a) => a.mockExamId)
  );
  const passedMockExamCount = passedMockExamIds.size;
  const stage5Passed = passedMockExamCount >= 1;

  return stages.map((stage) => {
    const mappedLessons = stage.lessons.map((lesson) => {
      const progress = progressMap.get(lesson.id);
      return {
        id: lesson.id,
        slug: lesson.slug,
        order: lesson.order,
        type: lesson.type,
        title: lesson.title,
        metadataJson: lesson.metadataJson,
        questionCount: lesson._count.questions,
        passageCount: lesson._count.passages,
        progress: progress
          ? {
              status: progress.status,
              bestScore: progress.bestScore,
              attemptsCount: progress.attemptsCount,
              lastPracticedAt: progress.lastPracticedAt,
            }
          : {
              status: 'NOT_STARTED',
              bestScore: 0,
              attemptsCount: 0,
              lastPracticedAt: null,
            },
      };
    });

    if (stage.order === 5) {
      const completionPct = stage5Passed
        ? 100
        : mockExamCount > 0
          ? Math.round((passedMockExamCount / mockExamCount) * 100)
          : 0;

      return {
        id: stage.id,
        order: stage.order,
        slug: stage.slug,
        title: stage.title,
        description: stage.description,
        passThreshold: stage.passThreshold,
        totalLessons: mockExamCount,
        completedLessons: passedMockExamCount,
        completionPct,
        passed: stage5Passed,
        mockExamCount,
        passedMockExamCount,
        lessons: mappedLessons,
      };
    }

    const stats = computeStageProgress(stage.lessons, progressMap, stage.passThreshold);

    return {
      id: stage.id,
      order: stage.order,
      slug: stage.slug,
      title: stage.title,
      description: stage.description,
      passThreshold: stage.passThreshold,
      ...stats,
      lessons: mappedLessons,
    };
  });
}

export async function getUserDashboard(userId) {
  const [stages, unresolvedWrongCount, mockAttempts, recentAttempts] = await Promise.all([
    getUserRoadmap(userId),
    prisma.wrongQuestion.count({
      where: {
        userId,
        resolvedAt: null,
      },
    }),
    prisma.attempt.findMany({
      where: {
        userId,
        mockExamId: { not: null },
        submittedAt: { not: null },
      },
      select: {
        autoScore: true,
      },
    }),
    prisma.attempt.findMany({
      where: {
        userId,
        submittedAt: { not: null },
      },
      orderBy: { submittedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        mode: true,
        autoScore: true,
        maxAutoScore: true,
        durationSeconds: true,
        submittedAt: true,
        lessonId: true,
        mockExamId: true,
        lesson: {
          select: {
            id: true,
            slug: true,
            title: true,
            type: true,
            stageId: true,
          },
        },
        mockExam: {
          select: {
            id: true,
            slug: true,
            title: true,
          },
        },
      },
    }),
  ]);

  const stages1To4 = stages.filter((s) => s.order !== 5);
  const totalLessonsCount = stages1To4.reduce((sum, s) => sum + s.totalLessons, 0);
  const completedLessonsCount = stages1To4.reduce((sum, s) => sum + s.completedLessons, 0);
  const overallCompletionPct =
    totalLessonsCount === 0 ? 0 : Math.round((completedLessonsCount / totalLessonsCount) * 100);

  const mockExamsTaken = mockAttempts.length;
  const averageMockScore =
    mockExamsTaken > 0
      ? Math.round(
          (mockAttempts.reduce((sum, a) => sum + (a.autoScore ?? 0), 0) / mockExamsTaken) * 10
        ) / 10
      : 0;

  const stagesSummary = stages.map(({ lessons: _lessons, ...summary }) => summary);

  return {
    stagesSummary,
    overallCompletionPct,
    completedLessonsCount,
    totalLessonsCount,
    unresolvedWrongCount,
    mockExamsTaken,
    averageMockScore,
    recentAttempts,
  };
}
