import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const TEST_EMAIL_PREFIX = 't6-mock-test-';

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
      fullName: `Task 6 Student ${suffix}`,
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
  };
}

function assertNoSensitiveFields(sectionData) {
  expect(sectionData).toBeTruthy();
  expect(Array.isArray(sectionData.parts)).toBe(true);
  for (const part of sectionData.parts) {
    expect(part.transcript).toBeUndefined();
    for (const q of part.questions) {
      expect(q.correctAnswer).toBeUndefined();
      expect(q.acceptedAnswersJson).toBeUndefined();
      expect(q.explanation).toBeUndefined();
      expect(q.modelAnswer).toBeUndefined();
      expect(q.transcript).toBeUndefined();
    }
  }
}

describe('Task 6: Strict 75-Minute Mock Exam Engine API (Chặng 5)', () => {
  const app = createApp();
  let mockExam1;

  beforeAll(async () => {
    await cleanupTestUsers();
    mockExam1 = await prisma.mockExam.findUnique({
      where: { slug: 'mock-exam-1-tlu-sample' },
    });
    expect(mockExam1).toBeTruthy();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await prisma.$disconnect();
  });

  it('1. Rejects unauthenticated GET /api/mock-exams with 401', async () => {
    const res = await request(app).get('/api/mock-exams');
    expect(res.status).toBe(401);
  });

  it('2. Lists seeded mock exams with user stats, starts attempt with +15/+45/+75m deadlines, strips answers, and resumes on repeated /start', async () => {
    const { token } = await registerStudent(app, 'start-resume');

    const listRes = await request(app)
      .get('/api/mock-exams')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.mockExams.length).toBeGreaterThanOrEqual(3);

    const first = listRes.body.mockExams.find((m) => m.id === mockExam1.id);
    expect(first).toBeTruthy();
    expect(first.totalPoints).toBe(80);
    expect(first.maxAutoScore).toBe(60);
    expect(first.durationMinutes).toBe(75);
    expect(first.passed).toBe(false);
    expect(first.attemptsCount).toBe(0);
    expect(first.activeAttemptId).toBeNull();

    const beforeStart = Date.now();
    const startRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    const afterStart = Date.now();

    expect(startRes.status).toBe(201);
    const { attempt, sectionData } = startRes.body;
    expect(attempt.id).toBeTruthy();
    expect(attempt.mockExamId).toBe(mockExam1.id);
    expect(attempt.currentSection).toBe('LISTENING');
    expect(attempt.serverNow).toBeTruthy();

    const listeningMs = new Date(attempt.sectionDeadlines.LISTENING).getTime();
    const readingMs = new Date(attempt.sectionDeadlines.READING).getTime();
    const writingMs = new Date(attempt.sectionDeadlines.WRITING).getTime();

    expect(listeningMs).toBeGreaterThanOrEqual(beforeStart + 15 * 60 * 1000 - 2000);
    expect(listeningMs).toBeLessThanOrEqual(afterStart + 15 * 60 * 1000 + 2000);
    expect(readingMs - listeningMs).toBe(30 * 60 * 1000);
    expect(writingMs - readingMs).toBe(30 * 60 * 1000);

    expect(sectionData.key).toBe('LISTENING');
    assertNoSensitiveFields(sectionData);

    // Calling /start again resumes the same attempt with 200
    const resumeRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.attempt.id).toBe(attempt.id);
    expect(resumeRes.body.attempt.currentSection).toBe('LISTENING');
    assertNoSensitiveFields(resumeRes.body.sectionData);

    // Reloading via GET /attempts/:attemptId restores state without leaking answers
    const reloadRes = await request(app)
      .get(`/api/mock-exams/attempts/${attempt.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.status).toBe('IN_PROGRESS');
    expect(reloadRes.body.attempt.id).toBe(attempt.id);
    expect(reloadRes.body.attempt.currentSection).toBe('LISTENING');
    expect(reloadRes.body.attempt.remainingSeconds).toBeGreaterThan(0);
    assertNoSensitiveFields(reloadRes.body.sectionData);
  });

  it('3. Enforces strict sequential locking: LISTENING -> READING succeeds, backward re-submission of LISTENING returns 409', async () => {
    const { token } = await registerStudent(app, 'seq-lock');

    const startRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.attempt.id;

    // Cannot skip ahead to READING while in LISTENING
    const skipRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'READING', answers: { READING_1: 'C' } });
    expect(skipRes.status).toBe(409);
    expect(skipRes.body.error.code).toBe('SECTION_LOCKED');

    // Cannot submit directly while in LISTENING
    const earlySubmitRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: {}, draftText: 'Hello' });
    expect(earlySubmitRes.status).toBe(409);
    expect(earlySubmitRes.body.error.code).toBe('SECTION_LOCKED');

    // Advance LISTENING -> READING
    const advRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'LISTENING', answers: { LISTENING_1: 'A' } });
    expect(advRes.status).toBe(200);
    expect(advRes.body.attempt.currentSection).toBe('READING');
    expect(advRes.body.sectionData.key).toBe('READING');
    assertNoSensitiveFields(advRes.body.sectionData);

    // Attempting to go back and re-submit LISTENING returns 409 SECTION_LOCKED
    const backRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'LISTENING', answers: { LISTENING_1: 'B' } });
    expect(backRes.status).toBe(409);
    expect(backRes.body.error.code).toBe('SECTION_LOCKED');
  });

  it('4. Rejects advancing or submitting a section whose server deadline expired (> 5s grace) with 409 SECTION_EXPIRED', async () => {
    const { token } = await registerStudent(app, 'expired-deadline');

    const startRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.attempt.id;

    // Force LISTENING deadline 10 seconds in the past (> 5s grace)
    const now = Date.now();
    await prisma.attempt.update({
      where: { id: attemptId },
      data: {
        sectionDeadlinesJson: {
          LISTENING: new Date(now - 10_000).toISOString(),
          READING: new Date(now + 30 * 60 * 1000).toISOString(),
          WRITING: new Date(now + 60 * 60 * 1000).toISOString(),
        },
      },
    });

    const expiredAdvRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'LISTENING', answers: { LISTENING_1: 'A' } });
    expect(expiredAdvRes.status).toBe(409);
    expect(expiredAdvRes.body.error.code).toBe('SECTION_EXPIRED');

    // Reloading via /start auto-advances past expired LISTENING to READING
    const resumeRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.attempt.id).toBe(attemptId);
    expect(resumeRes.body.attempt.currentSection).toBe('READING');

    // Now test expired WRITING deadline on submit
    await prisma.attempt.update({
      where: { id: attemptId },
      data: {
        currentSection: 'WRITING',
        sectionDeadlinesJson: {
          LISTENING: new Date(now - 75 * 60 * 1000).toISOString(),
          READING: new Date(now - 45 * 60 * 1000).toISOString(),
          WRITING: new Date(now - 10_000).toISOString(),
        },
      },
    });

    const expiredSubmitRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: {}, draftText: 'Late letter' });
    expect(expiredSubmitRes.status).toBe(409);
    expect(expiredSubmitRes.body.error.code).toBe('SECTION_EXPIRED');
  });

  it('5. Full LISTENING -> READING -> WRITING completion with all correct answers scores 60/60, reveals modelAnswer on GET review, and marks Stage 5 passed in GET /api/roadmap', async () => {
    const { token } = await registerStudent(app, 'full-pass');

    // Build all correct answers from seeded mockExam1.sectionsJson
    const sections = mockExam1.sectionsJson;
    const listeningAnswers = {};
    const readingAnswers = {};
    const writingAnswers = {};

    for (const section of sections) {
      for (const part of section.parts) {
        for (const q of part.questions) {
          const key = `${section.key}_${q.order}`;
          if (section.key === 'LISTENING') {
            listeningAnswers[key] = q.correctAnswer;
          } else if (section.key === 'READING') {
            readingAnswers[key] = q.correctAnswer;
          } else if (section.key === 'WRITING' && q.partType === 'WRITING_PART_1') {
            // Test contraction/case flexibility on at least one transform question
            writingAnswers[key] = q.correctAnswer;
          }
        }
      }
    }

    // Start exam
    const startRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.attempt.id;

    // Advance LISTENING -> READING
    const advReading = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'LISTENING', answers: listeningAnswers });
    expect(advReading.status).toBe(200);
    expect(advReading.body.attempt.currentSection).toBe('READING');

    // Advance READING -> WRITING
    const advWriting = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'READING', answers: readingAnswers });
    expect(advWriting.status).toBe(200);
    expect(advWriting.body.attempt.currentSection).toBe('WRITING');
    expect(advWriting.body.sectionData.key).toBe('WRITING');
    assertNoSensitiveFields(advWriting.body.sectionData);

    // Submit WRITING
    const draftLetter =
      'Hi Amber, thanks for your letter! I prefer eating at home during the week because it is healthy and affordable, but at weekends I enjoy visiting my favourite local restaurant near my house. Best wishes, Minh';
    const submitRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: writingAnswers, draftText: draftLetter });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.attemptId).toBe(attemptId);
    expect(submitRes.body.autoScore).toBe(60);
    expect(submitRes.body.maxAutoScore).toBe(60);
    expect(submitRes.body.passed).toBe(true);
    expect(submitRes.body.sectionBreakdown).toEqual({
      listeningScore: 20,
      readingScore: 30,
      writingPart1Score: 10,
    });
    expect(submitRes.body.draftText).toBe(draftLetter);
    expect(submitRes.body.writingPart2WordCount).toBe(36);
    expect(submitRes.body.results).toHaveLength(50); // 15 Listening + 30 Reading + 5 Writing Part 1
    expect(submitRes.body.writingPart2Prompt).toBeTruthy();
    expect(submitRes.body.writingPart2Prompt.modelAnswer).toBeTruthy();

    // GET review reveals modelAnswer, transcripts, and per-question explanations
    const reviewRes = await request(app)
      .get(`/api/mock-exams/attempts/${attemptId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.status).toBe('SUBMITTED');
    expect(reviewRes.body.autoScore).toBe(60);
    expect(reviewRes.body.writingPart2Prompt.modelAnswer).toBeTruthy();
    expect(reviewRes.body.draftText).toBe(draftLetter);
    expect(reviewRes.body.listeningTranscripts).toHaveLength(3);
    expect(reviewRes.body.results[0].correctAnswer).toBeTruthy();
    expect(reviewRes.body.results[0].explanation).toBeTruthy();

    // GET /api/mock-exams reflects bestAutoScore = 60, passed = true, attemptsCount = 1
    const listAfterRes = await request(app)
      .get('/api/mock-exams')
      .set('Authorization', `Bearer ${token}`);
    expect(listAfterRes.status).toBe(200);
    const updatedExam = listAfterRes.body.mockExams.find((m) => m.id === mockExam1.id);
    expect(updatedExam.bestAutoScore).toBe(60);
    expect(updatedExam.passed).toBe(true);
    expect(updatedExam.attemptsCount).toBe(1);
    expect(updatedExam.activeAttemptId).toBeNull();
    expect(updatedExam.recentAttempts).toHaveLength(1);

    // GET /api/roadmap marks Stage 5 as passed: true
    const roadmapRes = await request(app)
      .get('/api/roadmap')
      .set('Authorization', `Bearer ${token}`);
    expect(roadmapRes.status).toBe(200);
    const stage5 = roadmapRes.body.stages.find((s) => s.order === 5);
    expect(stage5).toBeTruthy();
    expect(stage5.passed).toBe(true);
    expect(stage5.passedMockExamCount).toBe(1);
  });

  it('6. Enforces attempt ownership (403 for other users) and starts a fresh attempt (201) if previous unsubmitted attempt expired past WRITING deadline', async () => {
    const owner = await registerStudent(app, 'owner-user');
    const intruder = await registerStudent(app, 'intruder-user');

    const startRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.attempt.id;

    // Intruder cannot read, advance, or submit owner's attempt
    const getRes = await request(app)
      .get(`/api/mock-exams/attempts/${attemptId}`)
      .set('Authorization', `Bearer ${intruder.token}`);
    expect(getRes.status).toBe(403);

    const advRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/advance`)
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ section: 'LISTENING', answers: {} });
    expect(advRes.status).toBe(403);

    const subRes = await request(app)
      .post(`/api/mock-exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ answers: {}, draftText: '' });
    expect(subRes.status).toBe(403);

    // Expire owner's attempt past WRITING deadline -> calling /start creates a new 201 attempt
    const now = Date.now();
    await prisma.attempt.update({
      where: { id: attemptId },
      data: {
        sectionDeadlinesJson: {
          LISTENING: new Date(now - 90 * 60 * 1000).toISOString(),
          READING: new Date(now - 60 * 60 * 1000).toISOString(),
          WRITING: new Date(now - 30 * 60 * 1000).toISOString(),
        },
      },
    });

    const freshRes = await request(app)
      .post(`/api/mock-exams/${mockExam1.id}/start`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(freshRes.status).toBe(201);
    expect(freshRes.body.attempt.id).not.toBe(attemptId);
    expect(freshRes.body.attempt.currentSection).toBe('LISTENING');
  });
});
