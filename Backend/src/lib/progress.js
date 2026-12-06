export function markSelfPracticeCompleted(db, userId, lessonId, now = new Date()) {
  return db.userLessonProgress.upsert({
    where: {
      userId_lessonId: {
        userId,
        lessonId,
      },
    },
    create: {
      userId,
      lessonId,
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
}
