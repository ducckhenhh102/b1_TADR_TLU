import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import {
  normalizeTransformAnswer,
  gradeTransformQuestion,
  gradeObjectiveQuestion,
  computeStageProgress,
} from '../src/lib/grading.js';

const TEST_EMAIL_PREFIX = 't5-test-';

async function cleanupTestUsers() {
  const users = await prisma.user.findMany({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  await prisma.loginLog.deleteMany({
    where: {
      OR: [
        { identifier: { startsWith: TEST_EMAIL_PREFIX } },
        ...(userIds.length ? [{ userId: { in: userIds } }] : []),
      ],
    },
  });

  if (userIds.length) {
    await prisma.wrongQuestion.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.attempt.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userLessonProgress.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
}

let cachedPasswordHash = null;

async function registerStudent(app, suffix) {
  if (!cachedPasswordHash) {
    cachedPasswordHash = await bcrypt.hash('Password123', 4);
  }
  const email = `${TEST_EMAIL_PREFIX}${suffix}@tlu.edu.vn`;
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `Task 5 Student ${suffix}`,
      passwordHash: cachedPasswordHash,
      role: 'USER',
      status: 'ACTIVE',
    },
  });

  const res = await request(app).post('/api/auth/login').send({
    identifier: email,
    password: 'Password123',
  });
  expect(res.status).toBe(200);
  return {
    user,
    token: res.body.accessToken,
    cookies: res.headers['set-cookie'],
  };
}

describe('Task 5: Roadmap, Lessons, Practice Grading, Speaking & Wrong-Answer Notebook', () => {
  const app = createApp();

  beforeAll(async () => {
    await cleanupTestUsers();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await prisma.$disconnect();
  });

  describe('1. Unit tests: normalizeTransformAnswer, gradeTransformQuestion, gradeObjectiveQuestion, computeStageProgress', () => {
    it('normalizes case, extra whitespace, trailing punctuation, and English contractions', () => {
      expect(normalizeTransformAnswer("  I   don't   like  rain.  ")).toBe('i do not like rain');
      expect(normalizeTransformAnswer("She hasn't finished yet!")).toBe('she has not finished yet');
      expect(normalizeTransformAnswer("They haven't visited me for 5 years?")).toBe(
        'they have not visited me for 5 years'
      );
      expect(normalizeTransformAnswer("I'm sure he'll say he's busy and can't come.")).toBe(
        'i am sure he will say he is busy and cannot come'
      );
      expect(normalizeTransformAnswer("We've tried, but we won't give up.")).toBe(
        'we have tried, but we will not give up'
      );
    });

    it('grades transform answers flexibly across contractions, case, spacing, and trailing periods', () => {
      const accepted = [
        "They haven't visited me for 5 years.",
        'They have not visited me for five years.',
      ];

      expect(gradeTransformQuestion('they have not visited me for 5 years', accepted)).toBe(true);
      expect(gradeTransformQuestion("  THEY  haven't   visited me for 5 years. ", accepted)).toBe(
        true
      );
      expect(gradeTransformQuestion("They haven't visited me for five years", accepted)).toBe(true);
      expect(gradeTransformQuestion('', accepted)).toBe(false);
      expect(gradeTransformQuestion('   ', accepted)).toBe(false);
      expect(gradeTransformQuestion('They visited me 5 years ago.', accepted)).toBe(false);
    });

    it('grades MCQ and transform questions via gradeObjectiveQuestion', () => {
      const mcq = { partType: 'GRAMMAR_VOCAB_MCQ', correctAnswer: 'B' };
      expect(gradeObjectiveQuestion(mcq, 'b')).toBe(true);
      expect(gradeObjectiveQuestion(mcq, '  B  ')).toBe(true);
      expect(gradeObjectiveQuestion(mcq, 'A')).toBe(false);
      expect(gradeObjectiveQuestion(mcq, '')).toBe(false);

      const transform = {
        partType: 'WRITING_PART_1',
        correctAnswer: "I don't have enough money.",
        acceptedAnswersJson: ["I don't have enough money."],
      };
      expect(gradeObjectiveQuestion(transform, 'i do not have enough money')).toBe(true);
      expect(gradeObjectiveQuestion(transform, 'I have enough money')).toBe(false);
    });

    it('computes stage progress and pass threshold accurately', () => {
      const lessons = [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }, { id: 'l4' }, { id: 'l5' }];
      const progressMap = new Map([
        ['l1', { status: 'COMPLETED' }],
        ['l2', { status: 'COMPLETED' }],
        ['l3', { status: 'COMPLETED' }],
        ['l4', { status: 'IN_PROGRESS' }],
      ]);

      const below = computeStageProgress(lessons, progressMap, 70);
      expect(below).toEqual({
        totalLessons: 5,
        completedLessons: 3,
        completionPct: 60,
        passed: false,
      });

      progressMap.set('l4', { status: 'COMPLETED' });
      const passed = computeStageProgress(lessons, progressMap, 70);
      expect(passed).toEqual({
        totalLessons: 5,
        completedLessons: 4,
        completionPct: 80,
        passed: true,
      });
    });
  });

  describe('2. Authentication enforcement', () => {
    it('returns 401 for unauthenticated requests to roadmap, lessons, practice, and speaking', async () => {
      const roadmapRes = await request(app).get('/api/roadmap');
      expect(roadmapRes.status).toBe(401);

      const dashboardRes = await request(app).get('/api/roadmap/dashboard');
      expect(dashboardRes.status).toBe(401);

      const wrongRes = await request(app).get('/api/practice/wrong-questions');
      expect(wrongRes.status).toBe(401);

      const speakingRes = await request(app).get('/api/speaking/topics');
      expect(speakingRes.status).toBe(401);
    });
  });

  describe('3. Stage 1 quiz submission (60% -> IN_PROGRESS, >=70% -> COMPLETED) & roadmap progress', () => {
    it('updates UserLessonProgress and Stage 1 completionPct based on 70% threshold', async () => {
      const { cookies } = await registerStudent(app, 'stage1');

      const lesson = await prisma.lesson.findUnique({
        where: { slug: 'stage1-quiz-10-do-make-go-have-word-form' },
        include: { questions: { orderBy: { order: 'asc' } } },
      });
      expect(lesson).not.toBeNull();
      expect(lesson.questions.length).toBe(20);

      // Submit 12/20 correct (60%)
      const answers60 = {};
      lesson.questions.forEach((q, idx) => {
        answers60[q.id] = idx < 12 ? q.correctAnswer : 'WRONG_OPTION';
      });

      const submit60 = await request(app)
        .post(`/api/practice/${lesson.id}/submit`)
        .set('Cookie', cookies)
        .send({ answers: answers60, durationSeconds: 120 });

      expect(submit60.status).toBe(200);
      expect(submit60.body.scorePct).toBe(60);
      expect(submit60.body.passed).toBe(false);
      expect(submit60.body.results).toHaveLength(20);

      const roadmapAfter60 = await request(app).get('/api/roadmap').set('Cookie', cookies);
      expect(roadmapAfter60.status).toBe(200);
      expect(roadmapAfter60.body.stages).toHaveLength(5);

      const stage1Before = roadmapAfter60.body.stages.find((s) => s.order === 1);
      const lessonInStage1 = stage1Before.lessons.find((l) => l.id === lesson.id);
      expect(lessonInStage1.progress.status).toBe('IN_PROGRESS');
      expect(lessonInStage1.progress.bestScore).toBe(60);
      expect(stage1Before.completedLessons).toBe(0);
      expect(stage1Before.completionPct).toBe(0);

      // Resubmit 16/20 correct (80% >= 70%)
      const answers80 = {};
      lesson.questions.forEach((q, idx) => {
        answers80[q.id] = idx < 16 ? q.correctAnswer : 'WRONG_OPTION';
      });

      const submit80 = await request(app)
        .post(`/api/practice/${lesson.id}/submit`)
        .set('Cookie', cookies)
        .send({ answers: answers80, durationSeconds: 95 });

      expect(submit80.status).toBe(200);
      expect(submit80.body.scorePct).toBe(80);
      expect(submit80.body.passed).toBe(true);

      const roadmapAfter80 = await request(app).get('/api/roadmap').set('Cookie', cookies);
      const stage1After = roadmapAfter80.body.stages.find((s) => s.order === 1);
      const lessonAfter = stage1After.lessons.find((l) => l.id === lesson.id);
      expect(lessonAfter.progress.status).toBe('COMPLETED');
      expect(lessonAfter.progress.bestScore).toBe(80);
      expect(stage1After.completedLessons).toBe(1);
      expect(stage1After.completionPct).toBeGreaterThan(0);

      // Dashboard also reflects progress
      const dashRes = await request(app).get('/api/roadmap/dashboard').set('Cookie', cookies);
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.stagesSummary).toHaveLength(5);
      expect(dashRes.body.completedLessonsCount).toBe(1);
      expect(dashRes.body.recentAttempts.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('4. Wrong-Answer Notebook (record missed questions & resolve on retry)', () => {
    it('records missed questions and resolves them when answered correctly on retry', async () => {
      const { cookies } = await registerStudent(app, 'wrong');

      const lesson = await prisma.lesson.findUnique({
        where: { slug: 'stage4-transform-01-past-to-present-perfect' },
        include: { questions: { orderBy: { order: 'asc' } } },
      });
      expect(lesson).not.toBeNull();
      expect(lesson.questions.length).toBeGreaterThanOrEqual(5);

      // Miss the first 2 questions, answer the rest correctly
      const answers = {};
      lesson.questions.forEach((q, idx) => {
        answers[q.id] = idx < 2 ? 'completely wrong answer' : q.correctAnswer;
      });

      const submitRes = await request(app)
        .post(`/api/practice/${lesson.id}/submit`)
        .set('Cookie', cookies)
        .send({ answers });
      expect(submitRes.status).toBe(200);

      const wrongRes = await request(app)
        .get('/api/practice/wrong-questions')
        .set('Cookie', cookies);
      expect(wrongRes.status).toBe(200);
      expect(wrongRes.body.wrongQuestions).toHaveLength(2);
      // Must not leak correctAnswer in wrong-questions list
      for (const item of wrongRes.body.wrongQuestions) {
        expect(item.question.correctAnswer).toBeUndefined();
        expect(item.lesson).toBeDefined();
      }

      const q0 = lesson.questions[0];
      const q1 = lesson.questions[1];

      // Retry: answer q0 correctly (with expanded contraction), q1 still wrong
      const retryRes = await request(app)
        .post('/api/practice/wrong-questions/retry')
        .set('Cookie', cookies)
        .send({
          answers: {
            [q0.id]: q0.correctAnswer.replace("hasn't", 'has not').replace('.', ''),
            [q1.id]: 'still wrong',
          },
        });

      expect(retryRes.status).toBe(200);
      expect(retryRes.body.remainingWrongCount).toBe(1);

      const r0 = retryRes.body.results.find((r) => r.questionId === q0.id);
      const r1 = retryRes.body.results.find((r) => r.questionId === q1.id);
      expect(r0.isCorrect).toBe(true);
      expect(r0.resolved).toBe(true);
      expect(r1.isCorrect).toBe(false);
      expect(r1.resolved).toBe(false);

      // Active wrong-questions list now only has q1
      const wrongAfterRes = await request(app)
        .get('/api/practice/wrong-questions')
        .set('Cookie', cookies);
      expect(wrongAfterRes.status).toBe(200);
      expect(wrongAfterRes.body.wrongQuestions).toHaveLength(1);
      expect(wrongAfterRes.body.wrongQuestions[0].questionId).toBe(q1.id);
    });
  });

  describe('5. Writing Part 2 letter draft submission', () => {
    it('saves draftText, computes wordCount, and marks lesson COMPLETED', async () => {
      const { cookies } = await registerStudent(app, 'letter');

      const letterLesson = await prisma.lesson.findUnique({
        where: { slug: 'stage4-writing-letter-guide-and-prompts' },
      });
      expect(letterLesson).not.toBeNull();

      const draftText =
        'Dear Sarah, Thank you for your letter. I am very excited to visit London next month and spend time together.';

      const res = await request(app)
        .post(`/api/practice/${letterLesson.id}/draft`)
        .set('Cookie', cookies)
        .send({ draftText, durationSeconds: 300 });

      expect(res.status).toBe(200);
      expect(res.body.attemptId).toBeTruthy();
      expect(res.body.wordCount).toBe(20);
      expect(res.body.progress.status).toBe('COMPLETED');

      // Fetching lesson returns lastDraftText
      const lessonRes = await request(app)
        .get(`/api/lessons/${letterLesson.id}`)
        .set('Cookie', cookies);
      expect(lessonRes.status).toBe(200);
      expect(lessonRes.body.lastDraftText).toBe(draftText);

      // Rejects non-WRITING_LETTER lessons with 400 INVALID_LESSON_TYPE
      const quizLesson = await prisma.lesson.findUnique({
        where: { slug: 'stage1-quiz-01-past-tenses' },
      });
      const badDraftRes = await request(app)
        .post(`/api/practice/${quizLesson.id}/draft`)
        .set('Cookie', cookies)
        .send({ draftText: 'Attempting to complete a quiz via draft endpoint' });
      expect(badDraftRes.status).toBe(400);
      expect(badDraftRes.body.error.code).toBe('INVALID_LESSON_TYPE');
    });
  });

  describe('6. Speaking topics & completion', () => {
    it('returns all 10 official speaking topics and marks speaking lesson COMPLETED', async () => {
      const { cookies } = await registerStudent(app, 'speaking');

      const topicsRes = await request(app).get('/api/speaking/topics').set('Cookie', cookies);
      expect(topicsRes.status).toBe(200);
      expect(topicsRes.body.id).toBeTruthy();
      expect(Array.isArray(topicsRes.body.topics)).toBe(true);
      expect(topicsRes.body.topics).toHaveLength(10);

      const completeRes = await request(app)
        .post(`/api/speaking/topics/${topicsRes.body.id}/complete`)
        .set('Cookie', cookies)
        .send({ topicNo: 3, durationSeconds: 180 });

      expect(completeRes.status).toBe(200);
      expect(completeRes.body.progress.status).toBe('COMPLETED');

      // Rejects non-SPEAKING lessons with 400 INVALID_LESSON_TYPE
      const quizLesson = await prisma.lesson.findUnique({
        where: { slug: 'stage1-quiz-01-past-tenses' },
      });
      const badSpeakingRes = await request(app)
        .post(`/api/speaking/topics/${quizLesson.id}/complete`)
        .set('Cookie', cookies)
        .send({ topicNo: 1 });
      expect(badSpeakingRes.status).toBe(400);
      expect(badSpeakingRes.body.error.code).toBe('INVALID_LESSON_TYPE');
    });
  });

  describe('7. Lesson answer & transcript hiding before submit, revealing after (with KET 5 null transcript)', () => {
    it('strips correctAnswer and transcript prior to submit, and reveals them on submit/review while keeping KET 5 missing transcripts null', async () => {
      const { cookies } = await registerStudent(app, 'ket5');

      const ket5Test1 = await prisma.lesson.findUnique({
        where: { slug: 'stage3-ket-5-test-1' },
        include: {
          passages: true,
          questions: { orderBy: { order: 'asc' } },
        },
      });
      expect(ket5Test1).not.toBeNull();

      // Before submission: even with ?review=1, user has no Attempt so answers & transcripts stay hidden
      const beforeRes = await request(app)
        .get(`/api/lessons/${ket5Test1.id}?review=1`)
        .set('Cookie', cookies);
      expect(beforeRes.status).toBe(200);
      expect(beforeRes.body.questions.length).toBe(15);
      for (const q of beforeRes.body.questions) {
        expect(q.correctAnswer).toBeUndefined();
        expect(q.acceptedAnswersJson).toBeUndefined();
        expect(q.explanation).toBeUndefined();
      }
      expect(beforeRes.body.passages.length).toBe(3);
      for (const p of beforeRes.body.passages) {
        expect(p.transcript).toBeUndefined();
      }

      // Submit answers
      const answers = {};
      for (const q of ket5Test1.questions) {
        answers[q.id] = q.correctAnswer;
      }

      const submitRes = await request(app)
        .post(`/api/practice/${ket5Test1.id}/submit`)
        .set('Cookie', cookies)
        .send({ answers });
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.scorePct).toBe(100);
      expect(submitRes.body.passages).toHaveLength(3);

      const nonNullSubmitTranscripts = submitRes.body.passages.filter(
        (p) => typeof p.transcript === 'string' && p.transcript.length > 0
      );
      const nullSubmitTranscripts = submitRes.body.passages.filter((p) => p.transcript === null);
      expect(nonNullSubmitTranscripts.length).toBe(1);
      expect(nullSubmitTranscripts.length).toBe(2);

      // After submission with ?review=1: answers and transcripts are revealed (null transcripts remain null)
      const reviewRes = await request(app)
        .get(`/api/lessons/${ket5Test1.id}?review=1`)
        .set('Cookie', cookies);
      expect(reviewRes.status).toBe(200);
      for (const q of reviewRes.body.questions) {
        expect(q.correctAnswer).toBeDefined();
      }
      const nonNullReviewTranscripts = reviewRes.body.passages.filter(
        (p) => typeof p.transcript === 'string' && p.transcript.length > 0
      );
      const nullReviewTranscripts = reviewRes.body.passages.filter((p) => p.transcript === null);
      expect(nonNullReviewTranscripts.length).toBe(1);
      expect(nullReviewTranscripts.length).toBe(2);
    });
  });
});
