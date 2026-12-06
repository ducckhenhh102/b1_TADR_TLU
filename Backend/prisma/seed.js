import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient } from '@prisma/client';
import { env } from '../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_DATA_DIR = path.join(__dirname, 'seed-data');

const STAGE_FILES = [
  'stage1-grammar-vocab.json',
  'stage2-reading.json',
  'stage3-listening.json',
  'stage4-writing-speaking.json',
  'stage5-mock-exams.json',
];

const DEFAULT_SETTINGS = [
  { key: 'require_user_approval', value: 'false' },
  { key: 'allow_self_registration', value: 'true' },
];

export async function seedDatabase(prisma) {
  const adminEmail = env.ADMIN_DEFAULT_EMAIL;
  const adminPassword = env.ADMIN_DEFAULT_PASSWORD;
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      fullName: 'Quản trị viên TLU',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    create: {
      email: adminEmail,
      passwordHash,
      fullName: 'Quản trị viên TLU',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  for (const setting of DEFAULT_SETTINGS) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        value: setting.value,
      },
    });
  }

  let stageCount = 0;
  let lessonCount = 0;
  let passageCount = 0;
  let questionCount = 0;
  let mockExamCount = 0;

  for (const fileName of STAGE_FILES) {
    const filePath = path.join(SEED_DATA_DIR, fileName);
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);

    const stage = await prisma.stage.upsert({
      where: { slug: data.stage.slug },
      update: {
        order: data.stage.order,
        title: data.stage.title,
        description: data.stage.description ?? null,
        passThreshold: data.stage.passThreshold ?? 70,
      },
      create: {
        order: data.stage.order,
        slug: data.stage.slug,
        title: data.stage.title,
        description: data.stage.description ?? null,
        passThreshold: data.stage.passThreshold ?? 70,
      },
    });
    stageCount += 1;

    for (const lessonData of data.lessons || []) {
      const lesson = await prisma.lesson.upsert({
        where: { slug: lessonData.slug },
        update: {
          stageId: stage.id,
          order: lessonData.order,
          type: lessonData.type,
          title: lessonData.title,
          contentMarkdown: lessonData.contentMarkdown ?? null,
          metadataJson: lessonData.metadataJson ?? Prisma.JsonNull,
        },
        create: {
          stageId: stage.id,
          slug: lessonData.slug,
          order: lessonData.order,
          type: lessonData.type,
          title: lessonData.title,
          contentMarkdown: lessonData.contentMarkdown ?? null,
          metadataJson: lessonData.metadataJson ?? Prisma.JsonNull,
        },
      });
      lessonCount += 1;

      const passageIdBySlug = new Map();
      for (const passageData of lessonData.passages || []) {
        const passage = await prisma.passage.upsert({
          where: { slug: passageData.slug },
          update: {
            lessonId: lesson.id,
            title: passageData.title,
            content: passageData.content ?? null,
            audioUrl: passageData.audioUrl ?? null,
            transcript: passageData.transcript ?? null,
            maxPlays: passageData.maxPlays ?? null,
          },
          create: {
            lessonId: lesson.id,
            slug: passageData.slug,
            title: passageData.title,
            content: passageData.content ?? null,
            audioUrl: passageData.audioUrl ?? null,
            transcript: passageData.transcript ?? null,
            maxPlays: passageData.maxPlays ?? null,
          },
        });
        passageIdBySlug.set(passageData.slug, passage.id);
        passageCount += 1;
      }

      for (const qData of lessonData.questions || []) {
        const passageId = qData.passageSlug ? (passageIdBySlug.get(qData.passageSlug) ?? null) : null;

        await prisma.question.upsert({
          where: {
            lessonId_order: {
              lessonId: lesson.id,
              order: qData.order,
            },
          },
          update: {
            passageId,
            partType: qData.partType,
            prompt: qData.prompt,
            mediaUrl: qData.mediaUrl ?? null,
            optionsJson: qData.optionsJson ?? Prisma.JsonNull,
            correctAnswer: qData.correctAnswer ?? null,
            acceptedAnswersJson: qData.acceptedAnswersJson ?? Prisma.JsonNull,
            explanation: qData.explanation ?? null,
            points: qData.points ?? 1,
          },
          create: {
            lessonId: lesson.id,
            passageId,
            partType: qData.partType,
            order: qData.order,
            prompt: qData.prompt,
            mediaUrl: qData.mediaUrl ?? null,
            optionsJson: qData.optionsJson ?? Prisma.JsonNull,
            correctAnswer: qData.correctAnswer ?? null,
            acceptedAnswersJson: qData.acceptedAnswersJson ?? Prisma.JsonNull,
            explanation: qData.explanation ?? null,
            points: qData.points ?? 1,
          },
        });
        questionCount += 1;
      }
    }

    for (const examData of data.mockExams || []) {
      await prisma.mockExam.upsert({
        where: { slug: examData.slug },
        update: {
          title: examData.title,
          totalPoints: examData.totalPoints ?? 80,
          maxAutoScore: examData.maxAutoScore ?? 60,
          durationMinutes: examData.durationMinutes ?? 75,
          sectionsJson: examData.sections,
        },
        create: {
          slug: examData.slug,
          title: examData.title,
          totalPoints: examData.totalPoints ?? 80,
          maxAutoScore: examData.maxAutoScore ?? 60,
          durationMinutes: examData.durationMinutes ?? 75,
          sectionsJson: examData.sections,
        },
      });
      mockExamCount += 1;
    }
  }

  return {
    stages: stageCount,
    lessons: lessonCount,
    passages: passageCount,
    questions: questionCount,
    mockExams: mockExamCount,
  };
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then((summary) => {
      console.log('Seed completed:', JSON.stringify(summary));
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
