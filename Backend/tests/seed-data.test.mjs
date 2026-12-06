import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, '..');
const SEED_DIR = path.join(BACKEND_DIR, 'prisma', 'seed-data');

const VALID_LESSON_TYPES = new Set([
  'THEORY',
  'VOCAB',
  'QUIZ',
  'READING',
  'LISTENING',
  'WRITING_TRANSFORM',
  'WRITING_LETTER',
  'SPEAKING',
]);

const STAGE_FILES = [
  'stage1-grammar-vocab.json',
  'stage2-reading.json',
  'stage3-listening.json',
  'stage4-writing-speaking.json',
  'stage5-mock-exams.json',
];

function loadJson(filename) {
  const fullPath = path.join(SEED_DIR, filename);
  assert.ok(fs.existsSync(fullPath), `Missing seed data file: ${fullPath}`);
  const raw = fs.readFileSync(fullPath, 'utf8');
  return JSON.parse(raw);
}

function assetUrlToDiskPath(url) {
  assert.equal(typeof url, 'string', 'Asset URL must be a string');
  assert.ok(url.startsWith('/assets/'), `Asset URL must start with /assets/: ${url}`);
  return path.join(BACKEND_DIR, url.slice(1));
}

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

test('All 5 stage JSON files exist with valid stage metadata (order 1..5, passThreshold 70)', () => {
  const seenSlugs = new Set();
  STAGE_FILES.forEach((file, idx) => {
    const data = loadJson(file);
    assert.ok(data.stage, `${file}: missing stage object`);
    assert.equal(data.stage.order, idx + 1, `${file}: stage.order must be ${idx + 1}`);
    assert.equal(data.stage.passThreshold, 70, `${file}: passThreshold must be 70`);
    assert.ok(data.stage.slug && typeof data.stage.slug === 'string', `${file}: missing stage.slug`);
    assert.ok(data.stage.title && typeof data.stage.title === 'string', `${file}: missing stage.title`);
    assert.ok(data.stage.description && typeof data.stage.description === 'string', `${file}: missing stage.description`);
    assert.ok(!seenSlugs.has(data.stage.slug), `Duplicate stage slug: ${data.stage.slug}`);
    seenSlugs.add(data.stage.slug);

    if (idx < 4) {
      assert.ok(Array.isArray(data.lessons) && data.lessons.length > 0, `${file}: lessons must be non-empty array`);
      for (const lesson of data.lessons) {
        assert.ok(VALID_LESSON_TYPES.has(lesson.type), `${file}: invalid lesson.type ${lesson.type}`);
        assert.ok(lesson.slug && typeof lesson.slug === 'string', `${file}: lesson missing slug`);
        assert.ok(lesson.title && typeof lesson.title === 'string', `${file}: lesson missing title`);
        assert.equal(typeof lesson.order, 'number', `${file}: lesson missing numeric order`);
      }
    }
  });
});

test('Stage 1: 16 grammar points (THEORY), 10 vocab sets (VOCAB), and exactly 120 MCQs across 10 focus topics (QUIZ)', () => {
  const data = loadJson('stage1-grammar-vocab.json');
  const theoryLessons = data.lessons.filter((l) => l.type === 'THEORY');
  const vocabLessons = data.lessons.filter((l) => l.type === 'VOCAB');
  const quizLessons = data.lessons.filter((l) => l.type === 'QUIZ');

  assert.ok(theoryLessons.length >= 1, 'Stage 1 must have THEORY lesson(s)');
  const grammarPointsCount = theoryLessons.reduce((sum, l) => {
    if (Array.isArray(l.metadataJson?.grammarPoints)) return sum + l.metadataJson.grammarPoints.length;
    return sum + 1;
  }, 0);
  assert.equal(grammarPointsCount, 16, `Expected 16 grammar points covered, got ${grammarPointsCount}`);

  assert.ok(vocabLessons.length >= 1, 'Stage 1 must have VOCAB lesson(s)');
  const vocabSetsCount = vocabLessons.reduce((sum, l) => {
    if (Array.isArray(l.metadataJson?.vocabSets)) return sum + l.metadataJson.vocabSets.length;
    return sum + 1;
  }, 0);
  assert.equal(vocabSetsCount, 10, `Expected 10 vocab sets covered, got ${vocabSetsCount}`);

  assert.equal(quizLessons.length, 10, `Expected 10 QUIZ lessons (one per focus topic), got ${quizLessons.length}`);

  let totalMcqs = 0;
  for (const lesson of quizLessons) {
    assert.ok(Array.isArray(lesson.questions) && lesson.questions.length > 0, `${lesson.slug}: missing questions`);
    for (const q of lesson.questions) {
      totalMcqs += 1;
      assert.ok(Array.isArray(q.optionsJson) && q.optionsJson.length === 4, `${lesson.slug} Q${q.order}: must have 4 options`);
      assert.ok(['A', 'B', 'C', 'D'].includes(q.correctAnswer), `${lesson.slug} Q${q.order}: invalid correctAnswer ${q.correctAnswer}`);
      assert.ok(typeof q.explanation === 'string' && q.explanation.trim().length > 0, `${lesson.slug} Q${q.order}: missing explanation`);
      assert.ok(typeof q.points === 'number' && q.points > 0, `${lesson.slug} Q${q.order}: invalid points`);
    }
  }
  assert.equal(totalMcqs, 120, `Expected exactly 120 MCQs in Stage 1 QUIZ lessons, got ${totalMcqs}`);
});

test('Stage 2: Reading Part 1 (Vocab/Grammar), Part 2 (50 signs/notices A/B/C), Part 3 (200-250w, 5 MCQs each), Part 4 (10-blank cloze)', () => {
  const data = loadJson('stage2-reading.json');
  const allQuestions = data.lessons.flatMap((l) => l.questions || []);
  const allPassages = data.lessons.flatMap((l) => l.passages || []);

  const part1Qs = allQuestions.filter((q) => q.partType === 'READING_PART_1');
  const part2Qs = allQuestions.filter((q) => q.partType === 'READING_PART_2');
  const part3Qs = allQuestions.filter((q) => q.partType === 'READING_PART_3');
  const part4Qs = allQuestions.filter((q) => q.partType === 'READING_PART_4');

  assert.ok(part1Qs.length >= 10, `Expected >= 10 Reading Part 1 questions, got ${part1Qs.length}`);
  assert.equal(part2Qs.length, 50, `Expected exactly 50 Reading Part 2 sign/notice questions, got ${part2Qs.length}`);

  for (const q of part2Qs) {
    assert.ok(Array.isArray(q.optionsJson) && q.optionsJson.length === 3, `Part 2 Q${q.order}: must have 3 options (A/B/C)`);
    assert.ok(['A', 'B', 'C'].includes(q.correctAnswer), `Part 2 Q${q.order}: invalid correctAnswer ${q.correctAnswer}`);
    assert.ok(typeof q.explanation === 'string' && q.explanation.trim().length > 0, `Part 2 Q${q.order}: missing explanation`);
  }

  // Part 3 passages: each has 5 MCQs and ~200-250 words
  const part3Passages = new Map();
  for (const q of part3Qs) {
    assert.ok(q.passageSlug, `Part 3 Q${q.order}: must reference passageSlug`);
    part3Passages.set(q.passageSlug, (part3Passages.get(q.passageSlug) || 0) + 1);
  }
  assert.ok(part3Passages.size >= 2, `Expected >= 2 Reading Part 3 passages, got ${part3Passages.size}`);
  for (const [slug, count] of part3Passages.entries()) {
    assert.equal(count, 5, `Part 3 passage ${slug}: expected 5 MCQs, got ${count}`);
    const passage = allPassages.find((p) => p.slug === slug);
    assert.ok(passage, `Missing Part 3 passage: ${slug}`);
    const wc = countWords(passage.content);
    assert.ok(wc >= 160 && wc <= 320, `Part 3 passage ${slug}: word count ${wc} outside expected ~200-250w range`);
  }

  // Part 4 cloze passages: each has 10 blanks
  const part4Passages = new Map();
  for (const q of part4Qs) {
    assert.ok(q.passageSlug, `Part 4 Q${q.order}: must reference passageSlug`);
    part4Passages.set(q.passageSlug, (part4Passages.get(q.passageSlug) || 0) + 1);
  }
  assert.ok(part4Passages.size >= 2, `Expected >= 2 Reading Part 4 cloze passages, got ${part4Passages.size}`);
  for (const [slug, count] of part4Passages.entries()) {
    assert.equal(count, 10, `Part 4 cloze passage ${slug}: expected 10 blanks, got ${count}`);
    const passage = allPassages.find((p) => p.slug === slug);
    assert.ok(passage && passage.content.trim().length > 0, `Missing Part 4 passage: ${slug}`);
  }
});

test('Stage 3: 12 KET tests x 3 parts = 36 passages & 180 questions, valid assets, exact transcript rules', () => {
  const data = loadJson('stage3-listening.json');
  const listeningLessons = data.lessons.filter((l) => l.type === 'LISTENING');
  assert.equal(listeningLessons.length, 12, `Expected 12 KET listening tests, got ${listeningLessons.length}`);

  let totalPassages = 0;
  let totalQuestions = 0;
  let nonNullTranscripts = 0;
  let nullTranscripts = 0;

  for (const lesson of listeningLessons) {
    assert.equal(lesson.passages?.length, 3, `${lesson.slug}: expected 3 passages (Parts 1-3)`);
    assert.equal(lesson.questions?.length, 15, `${lesson.slug}: expected 15 questions (5 per part)`);

    const passageSlugs = new Set();
    for (const p of lesson.passages) {
      totalPassages += 1;
      passageSlugs.add(p.slug);

      const audioDiskPath = assetUrlToDiskPath(p.audioUrl);
      assert.ok(fs.existsSync(audioDiskPath), `Missing audio file on disk: ${audioDiskPath}`);

      const isKet5 = p.audioUrl.includes('/ket-5/');
      const isKet5Test1Part1 = p.audioUrl.endsWith('/ket-5/test-1-part-1.mp3');

      if (!isKet5 || isKet5Test1Part1) {
        assert.ok(
          typeof p.transcript === 'string' && p.transcript.trim().length > 20,
          `${p.slug} (${p.audioUrl}): must have non-empty transcript`
        );
        nonNullTranscripts += 1;
      } else {
        assert.equal(
          p.transcript,
          null,
          `${p.slug} (${p.audioUrl}): KET 5 (except Test 1 Part 1) must have transcript === null`
        );
        nullTranscripts += 1;
      }
    }

    for (const q of lesson.questions) {
      totalQuestions += 1;
      assert.ok(passageSlugs.has(q.passageSlug), `${lesson.slug} Q${q.order}: invalid passageSlug ${q.passageSlug}`);
      assert.ok(Array.isArray(q.optionsJson) && q.optionsJson.length >= 3, `${lesson.slug} Q${q.order}: invalid optionsJson`);
      assert.ok(typeof q.correctAnswer === 'string' && q.correctAnswer.trim().length > 0, `${lesson.slug} Q${q.order}: missing correctAnswer`);

      if (q.partType === 'LISTENING_PART_1') {
        assert.ok(q.mediaUrl, `${lesson.slug} Q${q.order}: Part 1 question must have mediaUrl`);
        const imgDiskPath = assetUrlToDiskPath(q.mediaUrl);
        assert.ok(fs.existsSync(imgDiskPath), `Missing listening image on disk: ${imgDiskPath}`);
      } else if (q.mediaUrl) {
        const imgDiskPath = assetUrlToDiskPath(q.mediaUrl);
        assert.ok(fs.existsSync(imgDiskPath), `Missing media file on disk: ${imgDiskPath}`);
      }
    }
  }

  assert.equal(totalPassages, 36, `Expected 36 listening passages, got ${totalPassages}`);
  assert.equal(totalQuestions, 180, `Expected 180 listening questions, got ${totalQuestions}`);
  assert.equal(nonNullTranscripts, 25, `Expected 25 non-null transcripts (KET 6/7 + KET 5 T1P1), got ${nonNullTranscripts}`);
  assert.equal(nullTranscripts, 11, `Expected 11 null transcripts (remaining KET 5), got ${nullTranscripts}`);
});

test('Stage 4: >= 70 WRITING_TRANSFORM across 7 types, WRITING_LETTER guide + 80-100w models, all 10 SPEAKING topics', () => {
  const data = loadJson('stage4-writing-speaking.json');

  const transformLessons = data.lessons.filter((l) => l.type === 'WRITING_TRANSFORM');
  assert.equal(transformLessons.length, 7, `Expected 7 WRITING_TRANSFORM lessons (7 types), got ${transformLessons.length}`);

  let totalTransforms = 0;
  for (const lesson of transformLessons) {
    assert.ok(Array.isArray(lesson.questions) && lesson.questions.length > 0, `${lesson.slug}: missing questions`);
    for (const q of lesson.questions) {
      totalTransforms += 1;
      assert.ok(
        Array.isArray(q.acceptedAnswersJson) && q.acceptedAnswersJson.length > 0,
        `${lesson.slug} Q${q.order}: acceptedAnswersJson must be non-empty array`
      );
      assert.ok(
        typeof q.explanation === 'string' && q.explanation.trim().length > 0,
        `${lesson.slug} Q${q.order}: missing explanation`
      );
    }
  }
  assert.ok(totalTransforms >= 70, `Expected >= 70 WRITING_TRANSFORM questions, got ${totalTransforms}`);

  const letterLessons = data.lessons.filter((l) => l.type === 'WRITING_LETTER');
  assert.ok(letterLessons.length >= 1, 'Stage 4 must have WRITING_LETTER lesson(s)');
  const letterPrompts = letterLessons.flatMap((l) => l.metadataJson?.prompts || l.questions || []);
  assert.ok(letterPrompts.length >= 3, `Expected >= 3 WRITING_LETTER prompts with model answers, got ${letterPrompts.length}`);
  for (const p of letterPrompts) {
    const model = p.modelAnswer || p.correctAnswer;
    assert.ok(typeof model === 'string' && model.trim().length > 0, 'WRITING_LETTER prompt missing modelAnswer');
    const wc = countWords(model);
    assert.ok(wc >= 75 && wc <= 115, `WRITING_LETTER model answer word count ${wc} outside 80-100w target (75-115 allowed)`);
  }

  const speakingLessons = data.lessons.filter((l) => l.type === 'SPEAKING');
  const speakingTopics = speakingLessons.flatMap((l) =>
    Array.isArray(l.metadataJson?.topics) ? l.metadataJson.topics : [l.metadataJson]
  );
  assert.equal(speakingTopics.length, 10, `Expected 10 official SPEAKING topics (No.1..No.10), got ${speakingTopics.length}`);
  speakingTopics.forEach((topic, idx) => {
    assert.equal(topic.topicNumber, idx + 1, `Speaking topic ${idx + 1}: topicNumber mismatch`);
    assert.ok(topic.part1 && topic.part2 && topic.part3, `Speaking topic ${idx + 1}: must have part1, part2, part3`);
    assert.ok(
      typeof topic.part3ModelAnswer === 'string' && topic.part3ModelAnswer.trim().length > 30,
      `Speaking topic ${idx + 1}: missing part3ModelAnswer`
    );
  });
});

test('Stage 5: >= 3 mock exams, 80 total / 60 auto / 75 min, exact section point sums, valid assets', () => {
  const data = loadJson('stage5-mock-exams.json');
  assert.ok(Array.isArray(data.mockExams) && data.mockExams.length >= 3, 'Expected >= 3 mock exams');

  for (const exam of data.mockExams) {
    assert.ok(exam.slug && exam.title, 'Mock exam missing slug or title');
    assert.equal(exam.totalPoints, 80, `${exam.slug}: totalPoints must be 80`);
    assert.equal(exam.maxAutoScore, 60, `${exam.slug}: maxAutoScore must be 60`);
    assert.equal(exam.durationMinutes, 75, `${exam.slug}: durationMinutes must be 75`);
    assert.equal(exam.sections?.length, 3, `${exam.slug}: must have 3 sections`);

    const byKey = Object.fromEntries(exam.sections.map((s) => [s.key, s]));
    assert.ok(byKey.LISTENING && byKey.READING && byKey.WRITING, `${exam.slug}: missing section`);

    assert.equal(byKey.LISTENING.durationMinutes, 15);
    assert.equal(byKey.LISTENING.maxPoints, 20);
    assert.equal(byKey.LISTENING.maxAutoScore, 20);

    assert.equal(byKey.READING.durationMinutes, 30);
    assert.equal(byKey.READING.maxPoints, 30);
    assert.equal(byKey.READING.maxAutoScore, 30);

    assert.equal(byKey.WRITING.durationMinutes, 30);
    assert.equal(byKey.WRITING.maxPoints, 30);
    assert.equal(byKey.WRITING.maxAutoScore, 10);

    // Verify sum of question points per section and asset paths
    const sectionAutoSum = (section) => {
      let sum = 0;
      for (const part of section.parts) {
        if (part.audioUrl) {
          const p = assetUrlToDiskPath(part.audioUrl);
          assert.ok(fs.existsSync(p), `${exam.slug}: missing audio ${p}`);
        }
        for (const q of part.questions || []) {
          if (q.mediaUrl) {
            const p = assetUrlToDiskPath(q.mediaUrl);
            assert.ok(fs.existsSync(p), `${exam.slug}: missing media ${p}`);
          }
          if (q.partType !== 'WRITING_PART_2') {
            sum += q.points;
          }
        }
      }
      return Math.round(sum * 100) / 100;
    };

    assert.equal(sectionAutoSum(byKey.LISTENING), 20, `${exam.slug}: Listening question points must sum to 20`);
    assert.equal(sectionAutoSum(byKey.READING), 30, `${exam.slug}: Reading question points must sum to 30`);
    assert.equal(sectionAutoSum(byKey.WRITING), 10, `${exam.slug}: Writing Part 1 auto-graded points must sum to 10`);

    const writingPart2Qs = byKey.WRITING.parts.flatMap((p) => p.questions || []).filter((q) => q.partType === 'WRITING_PART_2');
    assert.equal(writingPart2Qs.length, 1, `${exam.slug}: Writing must have 1 Part 2 letter prompt`);
    assert.equal(writingPart2Qs[0].points, 20, `${exam.slug}: Writing Part 2 letter must be worth 20 points`);
    assert.ok(
      typeof writingPart2Qs[0].modelAnswer === 'string' && writingPart2Qs[0].modelAnswer.trim().length > 50,
      `${exam.slug}: Writing Part 2 missing modelAnswer`
    );
  }
});
