import { prisma } from '../../config/db.js';
import { AppError } from '../../middleware/errorHandler.js';
import { gradeObjectiveQuestion, gradeTransformQuestion } from '../../lib/grading.js';

const MOCK_EXAM_PASS_SCORE = 42;
const MOCK_EXAM_MAX_AUTO_SCORE = 60;
const DEADLINE_GRACE_MS = 5000;

const LISTENING_OFFSET_MS = 15 * 60 * 1000;
const READING_OFFSET_MS = 45 * 60 * 1000;
const WRITING_OFFSET_MS = 75 * 60 * 1000;

function round2(value) {
  return Math.round(value * 100) / 100;
}

function countWords(text) {
  if (typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function parseTimestamp(iso) {
  if (!iso) return Number.NaN;
  return new Date(iso).getTime();
}

function buildQuestionId(sectionKey, order) {
  return `${sectionKey}_${order}`;
}

function getSectionsArray(mockExam) {
  return Array.isArray(mockExam?.sectionsJson) ? mockExam.sectionsJson : [];
}

function findSection(mockExam, sectionKey) {
  return getSectionsArray(mockExam).find((s) => s.key === sectionKey) ?? null;
}

function stripSectionForClient(section) {
  if (!section) return null;

  return {
    key: section.key,
    title: section.title,
    durationMinutes: section.durationMinutes,
    maxPoints: section.maxPoints,
    maxAutoScore: section.maxAutoScore,
    parts: (section.parts || []).map((part) => {
      const strippedPart = {
        partNumber: part.partNumber,
        title: part.title,
      };
      if (part.instructions !== undefined) strippedPart.instructions = part.instructions;
      if (part.audioUrl !== undefined) strippedPart.audioUrl = part.audioUrl;
      if (part.maxPlays !== undefined) strippedPart.maxPlays = part.maxPlays;
      if (part.passageTitle !== undefined) strippedPart.passageTitle = part.passageTitle;
      if (part.passageContent !== undefined) strippedPart.passageContent = part.passageContent;

      strippedPart.questions = (part.questions || []).map((q) => {
        const strippedQuestion = {
          id: buildQuestionId(section.key, q.order),
          order: q.order,
          partType: q.partType,
          prompt: q.prompt,
          points: q.points,
        };
        if (q.optionsJson !== undefined) strippedQuestion.optionsJson = q.optionsJson;
        if (q.mediaUrl !== undefined) strippedQuestion.mediaUrl = q.mediaUrl;
        if (q.passageSlug !== undefined) strippedQuestion.passageSlug = q.passageSlug;
        return strippedQuestion;
      });

      return strippedPart;
    }),
  };
}

function resolveAutoAdvancedSection(currentSection, deadlines, nowMs) {
  let active = currentSection || 'LISTENING';
  const listeningMs = parseTimestamp(deadlines?.LISTENING);
  const readingMs = parseTimestamp(deadlines?.READING);

  if (active === 'LISTENING' && Number.isFinite(listeningMs) && nowMs > listeningMs) {
    active = 'READING';
  }
  if (active === 'READING' && Number.isFinite(readingMs) && nowMs > readingMs) {
    active = 'WRITING';
  }

  return active;
}

function computeRemainingSeconds(currentSection, deadlines, nowMs) {
  const deadlineMs = parseTimestamp(deadlines?.[currentSection]);
  if (!Number.isFinite(deadlineMs)) return 0;
  return Math.max(0, Math.floor((deadlineMs - nowMs) / 1000));
}

function formatActiveAttempt(attempt, mockExam, nowMs) {
  const deadlines = attempt.sectionDeadlinesJson || {};
  const currentSection = attempt.currentSection || 'LISTENING';
  const savedAnswers =
    attempt.answersJson && typeof attempt.answersJson === 'object' ? attempt.answersJson : {};

  return {
    id: attempt.id,
    mockExamId: attempt.mockExamId,
    mockExamTitle: mockExam?.title ?? null,
    currentSection,
    sectionDeadlines: deadlines,
    serverNow: new Date(nowMs).toISOString(),
    remainingSeconds: computeRemainingSeconds(currentSection, deadlines, nowMs),
    savedAnswers,
    draftText: attempt.draftText ?? '',
  };
}

function gradeMockExam(mockExam, answersJson, draftText) {
  const sections = getSectionsArray(mockExam);
  const safeAnswers = answersJson && typeof answersJson === 'object' ? answersJson : {};

  let listeningScore = 0;
  let readingScore = 0;
  let writingPart1Score = 0;

  const results = [];
  const listeningTranscripts = [];
  let writingPart2Prompt = null;

  for (const section of sections) {
    const sectionAnswers =
      safeAnswers[section.key] && typeof safeAnswers[section.key] === 'object'
        ? safeAnswers[section.key]
        : {};

    for (const part of section.parts || []) {
      if (section.key === 'LISTENING') {
        listeningTranscripts.push({
          partNumber: part.partNumber,
          title: part.title,
          audioUrl: part.audioUrl ?? null,
          transcript: part.transcript ?? null,
        });
      }

      for (const q of part.questions || []) {
        const questionId = buildQuestionId(section.key, q.order);

        if (q.partType === 'WRITING_PART_2') {
          writingPart2Prompt = {
            id: questionId,
            order: q.order,
            partType: q.partType,
            prompt: q.prompt,
            modelAnswer: q.modelAnswer ?? null,
            explanation: q.explanation ?? null,
            points: Number(q.points) || 20,
          };
          continue;
        }

        const rawUserAnswer = sectionAnswers[questionId] ?? sectionAnswers[String(q.order)] ?? '';
        const userAnswer = typeof rawUserAnswer === 'string' ? rawUserAnswer : '';

        let isCorrect = false;
        if (q.partType === 'WRITING_PART_1' || Array.isArray(q.acceptedAnswersJson)) {
          const candidates = [];
          if (Array.isArray(q.acceptedAnswersJson)) {
            candidates.push(...q.acceptedAnswersJson);
          }
          if (typeof q.correctAnswer === 'string' && q.correctAnswer.trim()) {
            candidates.push(q.correctAnswer);
          }
          isCorrect = gradeTransformQuestion(userAnswer, candidates);
        } else {
          isCorrect = gradeObjectiveQuestion(q, userAnswer);
        }

        const points = Number(q.points) || 0;
        const earnedPoints = isCorrect ? points : 0;

        if (section.key === 'LISTENING') {
          listeningScore += earnedPoints;
        } else if (section.key === 'READING') {
          readingScore += earnedPoints;
        } else if (section.key === 'WRITING') {
          writingPart1Score += earnedPoints;
        }

        results.push({
          id: questionId,
          section: section.key,
          partNumber: part.partNumber,
          order: q.order,
          partType: q.partType,
          prompt: q.prompt,
          optionsJson: q.optionsJson ?? null,
          mediaUrl: q.mediaUrl ?? null,
          points,
          userAnswer,
          isCorrect,
          earnedPoints,
          correctAnswer: q.correctAnswer ?? null,
          acceptedAnswersJson: q.acceptedAnswersJson ?? null,
          explanation: q.explanation ?? null,
        });
      }
    }
  }

  listeningScore = round2(listeningScore);
  readingScore = round2(readingScore);
  writingPart1Score = round2(writingPart1Score);
  const autoScore = round2(listeningScore + readingScore + writingPart1Score);

  return {
    autoScore,
    maxAutoScore: mockExam?.maxAutoScore ?? MOCK_EXAM_MAX_AUTO_SCORE,
    passed: autoScore >= MOCK_EXAM_PASS_SCORE,
    sectionBreakdown: {
      listeningScore,
      readingScore,
      writingPart1Score,
    },
    writingPart2WordCount: countWords(draftText),
    results,
    listeningTranscripts,
    writingPart2Prompt,
  };
}

async function loadOwnedMockAttempt(userId, attemptId) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { mockExam: true },
  });

  if (!attempt || attempt.mode !== 'MOCK_EXAM' || !attempt.mockExam) {
    throw new AppError('Mock exam attempt not found', 404, 'ATTEMPT_NOT_FOUND');
  }

  if (attempt.userId !== userId) {
    throw new AppError('You do not have access to this attempt', 403, 'FORBIDDEN');
  }

  return attempt;
}

export async function listMockExams(userId) {
  const nowMs = Date.now();
  const [exams, attempts] = await Promise.all([
    prisma.mockExam.findMany({
      orderBy: { slug: 'asc' },
      select: {
        id: true,
        slug: true,
        title: true,
        totalPoints: true,
        maxAutoScore: true,
        durationMinutes: true,
      },
    }),
    prisma.attempt.findMany({
      where: {
        userId,
        mockExamId: { not: null },
        mode: 'MOCK_EXAM',
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        mockExamId: true,
        autoScore: true,
        maxAutoScore: true,
        durationSeconds: true,
        sectionDeadlinesJson: true,
        submittedAt: true,
        createdAt: true,
      },
    }),
  ]);

  const attemptsByExam = new Map();
  for (const attempt of attempts) {
    const list = attemptsByExam.get(attempt.mockExamId) ?? [];
    list.push(attempt);
    attemptsByExam.set(attempt.mockExamId, list);
  }

  return exams.map((exam) => {
    const examAttempts = attemptsByExam.get(exam.id) ?? [];
    const submitted = examAttempts
      .filter((a) => a.submittedAt !== null)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    const activeAttempt = examAttempts.find((a) => {
      if (a.submittedAt !== null) return false;
      const writingDeadlineMs = parseTimestamp(a.sectionDeadlinesJson?.WRITING);
      return Number.isFinite(writingDeadlineMs) && nowMs <= writingDeadlineMs;
    });

    const bestAutoScore =
      submitted.length > 0 ? Math.max(...submitted.map((a) => a.autoScore ?? 0)) : null;

    return {
      id: exam.id,
      slug: exam.slug,
      title: exam.title,
      totalPoints: exam.totalPoints,
      maxAutoScore: exam.maxAutoScore,
      durationMinutes: exam.durationMinutes,
      bestAutoScore,
      passed: (bestAutoScore ?? 0) >= MOCK_EXAM_PASS_SCORE,
      attemptsCount: submitted.length,
      activeAttemptId: activeAttempt?.id ?? null,
      recentAttempts: submitted.slice(0, 5).map((a) => ({
        id: a.id,
        autoScore: a.autoScore ?? 0,
        maxAutoScore: a.maxAutoScore ?? MOCK_EXAM_MAX_AUTO_SCORE,
        passed: (a.autoScore ?? 0) >= MOCK_EXAM_PASS_SCORE,
        durationSeconds: a.durationSeconds,
        submittedAt: a.submittedAt,
      })),
    };
  });
}

export async function startOrResumeMockExam({ userId, mockExamIdOrSlug }) {
  const mockExam = await prisma.mockExam.findFirst({
    where: {
      OR: [{ id: mockExamIdOrSlug }, { slug: mockExamIdOrSlug }],
    },
  });

  if (!mockExam) {
    throw new AppError('Mock exam not found', 404, 'MOCK_EXAM_NOT_FOUND');
  }

  const nowMs = Date.now();

  const existingUnsubmitted = await prisma.attempt.findFirst({
    where: {
      userId,
      mockExamId: mockExam.id,
      mode: 'MOCK_EXAM',
      submittedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingUnsubmitted) {
    const deadlines = existingUnsubmitted.sectionDeadlinesJson || {};
    const writingDeadlineMs = parseTimestamp(deadlines.WRITING);

    if (Number.isFinite(writingDeadlineMs) && nowMs <= writingDeadlineMs) {
      const resolvedSection = resolveAutoAdvancedSection(
        existingUnsubmitted.currentSection,
        deadlines,
        nowMs
      );

      let activeAttempt = existingUnsubmitted;
      if (resolvedSection !== existingUnsubmitted.currentSection) {
        activeAttempt = await prisma.attempt.update({
          where: { id: existingUnsubmitted.id },
          data: { currentSection: resolvedSection },
        });
      }

      const sectionObj = findSection(mockExam, activeAttempt.currentSection);
      return {
        resumed: true,
        attempt: formatActiveAttempt(activeAttempt, mockExam, nowMs),
        sectionData: stripSectionForClient(sectionObj),
      };
    }
  }

  const sectionDeadlinesJson = {
    LISTENING: new Date(nowMs + LISTENING_OFFSET_MS).toISOString(),
    READING: new Date(nowMs + READING_OFFSET_MS).toISOString(),
    WRITING: new Date(nowMs + WRITING_OFFSET_MS).toISOString(),
  };

  const created = await prisma.attempt.create({
    data: {
      userId,
      mockExamId: mockExam.id,
      mode: 'MOCK_EXAM',
      currentSection: 'LISTENING',
      sectionDeadlinesJson,
      maxAutoScore: mockExam.maxAutoScore ?? MOCK_EXAM_MAX_AUTO_SCORE,
      answersJson: {},
    },
  });

  const listeningSection = findSection(mockExam, 'LISTENING');

  return {
    resumed: false,
    attempt: formatActiveAttempt(created, mockExam, nowMs),
    sectionData: stripSectionForClient(listeningSection),
  };
}

export async function advanceMockExamSection({ userId, attemptId, section, answers }) {
  const attempt = await loadOwnedMockAttempt(userId, attemptId);

  if (attempt.submittedAt !== null) {
    throw new AppError('This mock exam attempt has already been submitted', 409, 'ATTEMPT_ALREADY_SUBMITTED');
  }

  if (section !== attempt.currentSection) {
    throw new AppError(
      `Section ${section} is locked; current active section is ${attempt.currentSection}`,
      409,
      'SECTION_LOCKED'
    );
  }

  const nowMs = Date.now();
  const deadlines = attempt.sectionDeadlinesJson || {};
  const deadlineMs = parseTimestamp(deadlines[section]);

  if (!Number.isFinite(deadlineMs) || nowMs > deadlineMs + DEADLINE_GRACE_MS) {
    throw new AppError(`Deadline for ${section} has expired`, 409, 'SECTION_EXPIRED');
  }

  const nextSection = section === 'LISTENING' ? 'READING' : 'WRITING';
  const prevAnswers =
    attempt.answersJson && typeof attempt.answersJson === 'object' ? attempt.answersJson : {};
  const updatedAnswersJson = {
    ...prevAnswers,
    [section]: {
      ...(prevAnswers[section] && typeof prevAnswers[section] === 'object'
        ? prevAnswers[section]
        : {}),
      ...answers,
    },
  };

  const updated = await prisma.attempt.update({
    where: { id: attempt.id },
    data: {
      currentSection: nextSection,
      answersJson: updatedAnswersJson,
    },
  });

  const nextSectionObj = findSection(attempt.mockExam, nextSection);

  return {
    attempt: formatActiveAttempt(updated, attempt.mockExam, nowMs),
    sectionData: stripSectionForClient(nextSectionObj),
  };
}

export async function submitMockExamAttempt({ userId, attemptId, answers, draftText }) {
  const attempt = await loadOwnedMockAttempt(userId, attemptId);

  if (attempt.submittedAt !== null) {
    throw new AppError('This mock exam attempt has already been submitted', 409, 'ATTEMPT_ALREADY_SUBMITTED');
  }

  if (attempt.currentSection !== 'WRITING') {
    throw new AppError(
      `Cannot submit exam from ${attempt.currentSection}; complete sequential sections up to WRITING first`,
      409,
      'SECTION_LOCKED'
    );
  }

  const now = new Date();
  const nowMs = now.getTime();
  const deadlines = attempt.sectionDeadlinesJson || {};
  const writingDeadlineMs = parseTimestamp(deadlines.WRITING);

  if (!Number.isFinite(writingDeadlineMs) || nowMs > writingDeadlineMs + DEADLINE_GRACE_MS) {
    throw new AppError('Deadline for WRITING has expired', 409, 'SECTION_EXPIRED');
  }

  const prevAnswers =
    attempt.answersJson && typeof attempt.answersJson === 'object' ? attempt.answersJson : {};
  const updatedAnswersJson = {
    ...prevAnswers,
    WRITING: {
      ...(prevAnswers.WRITING && typeof prevAnswers.WRITING === 'object' ? prevAnswers.WRITING : {}),
      ...answers,
    },
  };

  const graded = gradeMockExam(attempt.mockExam, updatedAnswersJson, draftText);
  const durationSeconds = Math.max(
    0,
    Math.round((nowMs - new Date(attempt.createdAt).getTime()) / 1000)
  );

  await prisma.attempt.update({
    where: { id: attempt.id },
    data: {
      answersJson: updatedAnswersJson,
      draftText,
      autoScore: graded.autoScore,
      maxAutoScore: graded.maxAutoScore,
      durationSeconds,
      submittedAt: now,
    },
  });

  return {
    attemptId: attempt.id,
    mockExamId: attempt.mockExamId,
    autoScore: graded.autoScore,
    maxAutoScore: graded.maxAutoScore,
    passed: graded.passed,
    durationSeconds,
    submittedAt: now.toISOString(),
    sectionBreakdown: graded.sectionBreakdown,
    draftText,
    writingPart2WordCount: graded.writingPart2WordCount,
    results: graded.results,
    listeningTranscripts: graded.listeningTranscripts,
    writingPart2Prompt: graded.writingPart2Prompt,
  };
}

export async function getMockExamAttempt({ userId, attemptId }) {
  const attempt = await loadOwnedMockAttempt(userId, attemptId);

  if (attempt.submittedAt === null) {
    const nowMs = Date.now();
    const deadlines = attempt.sectionDeadlinesJson || {};
    const resolvedSection = resolveAutoAdvancedSection(attempt.currentSection, deadlines, nowMs);

    let activeAttempt = attempt;
    if (resolvedSection !== attempt.currentSection) {
      activeAttempt = await prisma.attempt.update({
        where: { id: attempt.id },
        data: { currentSection: resolvedSection },
      });
    }

    const sectionObj = findSection(attempt.mockExam, activeAttempt.currentSection);
    return {
      status: 'IN_PROGRESS',
      attempt: formatActiveAttempt(activeAttempt, attempt.mockExam, nowMs),
      sectionData: stripSectionForClient(sectionObj),
    };
  }

  const draftText = attempt.draftText ?? '';
  const graded = gradeMockExam(attempt.mockExam, attempt.answersJson, draftText);
  const autoScore = attempt.autoScore ?? graded.autoScore;
  const maxAutoScore = attempt.maxAutoScore ?? graded.maxAutoScore;

  return {
    status: 'SUBMITTED',
    attemptId: attempt.id,
    mockExamId: attempt.mockExamId,
    mockExamTitle: attempt.mockExam.title,
    autoScore,
    maxAutoScore,
    passed: autoScore >= MOCK_EXAM_PASS_SCORE,
    durationSeconds: attempt.durationSeconds,
    submittedAt: attempt.submittedAt.toISOString(),
    sectionBreakdown: graded.sectionBreakdown,
    draftText,
    writingPart2WordCount: graded.writingPart2WordCount,
    results: graded.results,
    listeningTranscripts: graded.listeningTranscripts,
    writingPart2Prompt: graded.writingPart2Prompt,
  };
}

export async function cancelMockExamAttempt({ userId, attemptId }) {
  const attempt = await loadOwnedMockAttempt(userId, attemptId);

  if (attempt.submittedAt !== null) {
    throw new AppError(409, 'ALREADY_SUBMITTED', 'Bài thi đã được nộp, không thể hủy.');
  }

  await prisma.attempt.delete({
    where: { id: attempt.id },
  });

  return {
    cancelled: true,
    attemptId: attempt.id,
  };
}
