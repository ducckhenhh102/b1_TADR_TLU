import bcrypt from 'bcryptjs';
import { prisma } from '../../config/db.js';
import { AppError } from '../../middleware/errorHandler.js';
import { presenceStore } from '../../lib/presence.js';
import { computeStageProgress } from '../../lib/grading.js';
import { getUserRoadmap } from '../roadmap/roadmap.service.js';
import { sanitizeUser } from '../auth/auth.service.js';

const BCRYPT_ROUNDS = 10;
const MOCK_EXAM_PASS_SCORE = 42;

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  studentCode: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
};

export async function getAdminDashboard() {
  presenceStore.sweep();
  const snapshot = presenceStore.getSnapshot();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    statusCounts,
    newUsersLast7Days,
    totalAttempts,
    mockAttemptsAgg,
    students,
    stages,
    allProgress,
    mockExamCount,
    submittedMockAttempts,
  ] = await Promise.all([
    prisma.user.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.user.count({
      where: { createdAt: { gte: sevenDaysAgo } },
    }),
    prisma.attempt.count({
      where: { submittedAt: { not: null } },
    }),
    prisma.attempt.aggregate({
      where: {
        mockExamId: { not: null },
        submittedAt: { not: null },
      },
      _count: { _all: true },
      _avg: { autoScore: true },
    }),
    prisma.user.findMany({
      where: { role: 'USER' },
      select: { id: true },
    }),
    prisma.stage.findMany({
      orderBy: { order: 'asc' },
      include: {
        lessons: {
          select: { id: true },
        },
      },
    }),
    prisma.userLessonProgress.findMany({
      select: {
        userId: true,
        lessonId: true,
        status: true,
      },
    }),
    prisma.mockExam.count(),
    prisma.attempt.findMany({
      where: {
        mockExamId: { not: null },
        submittedAt: { not: null },
      },
      select: {
        userId: true,
        mockExamId: true,
        autoScore: true,
      },
    }),
  ]);

  const countsByStatus = { ACTIVE: 0, PENDING: 0, SUSPENDED: 0 };
  for (const row of statusCounts) {
    countsByStatus[row.status] = row._count._all;
  }
  const totalUsers =
    countsByStatus.ACTIVE + countsByStatus.PENDING + countsByStatus.SUSPENDED;

  const totalMockAttempts = mockAttemptsAgg._count._all;
  const rawAvgMockScore = mockAttemptsAgg._avg.autoScore;
  const avgMockScore =
    totalMockAttempts > 0 && typeof rawAvgMockScore === 'number'
      ? Math.round(rawAvgMockScore * 10) / 10
      : 0;

  // Build per-user lesson progress map
  const progressByUser = new Map();
  for (const p of allProgress) {
    let map = progressByUser.get(p.userId);
    if (!map) {
      map = new Map();
      progressByUser.set(p.userId, map);
    }
    map.set(p.lessonId, p);
  }

  // Build per-user passed mock exam set
  const passedMocksByUser = new Map();
  for (const a of submittedMockAttempts) {
    if ((a.autoScore ?? 0) >= MOCK_EXAM_PASS_SCORE && a.mockExamId) {
      let set = passedMocksByUser.get(a.userId);
      if (!set) {
        set = new Set();
        passedMocksByUser.set(a.userId, set);
      }
      set.add(a.mockExamId);
    }
  }

  const studentCount = students.length;

  const stageProgressStats = stages.map((stage) => {
    if (studentCount === 0) {
      return {
        stageOrder: stage.order,
        stageTitle: stage.title,
        avgCompletionPct: 0,
        passedUsersCount: 0,
      };
    }

    let totalPct = 0;
    let passedUsersCount = 0;

    for (const student of students) {
      if (stage.order === 5) {
        const passedMocks = passedMocksByUser.get(student.id)?.size ?? 0;
        const passed = passedMocks >= 1;
        const pct = passed
          ? 100
          : mockExamCount > 0
            ? Math.round((passedMocks / mockExamCount) * 100)
            : 0;
        totalPct += pct;
        if (passed) passedUsersCount += 1;
      } else {
        const progressMap = progressByUser.get(student.id) || new Map();
        const stats = computeStageProgress(
          stage.lessons,
          progressMap,
          stage.passThreshold
        );
        totalPct += stats.completionPct;
        if (stats.passed) passedUsersCount += 1;
      }
    }

    return {
      stageOrder: stage.order,
      stageTitle: stage.title,
      avgCompletionPct: Math.round(totalPct / studentCount),
      passedUsersCount,
    };
  });

  return {
    kpis: {
      totalUsers,
      activeUsers: countsByStatus.ACTIVE,
      pendingUsers: countsByStatus.PENDING,
      suspendedUsers: countsByStatus.SUSPENDED,
      newUsersLast7Days,
      onlineCount: snapshot.onlineCount,
      totalAttempts,
      totalMockAttempts,
      avgMockScore,
    },
    onlineUsers: snapshot.users,
    stageProgressStats,
  };
}

export async function listUsers({ search, status, role, page, limit }) {
  presenceStore.sweep();
  const where = {};

  if (status) {
    where.status = status;
  }
  if (role) {
    where.role = role;
  }
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { studentCode: { contains: search, mode: 'insensitive' } },
    ];
  }

  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: USER_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  const items = users.map((u) => ({
    ...sanitizeUser(u),
    isOnline: presenceStore.isOnline(u.id),
  }));

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function createAdminUser({
  email,
  fullName,
  studentCode,
  password,
  role,
  status,
}) {
  const existingByEmail = await prisma.user.findUnique({ where: { email } });
  if (existingByEmail) {
    throw new AppError(
      'An account with this email already exists',
      409,
      'EMAIL_EXISTS'
    );
  }

  if (studentCode) {
    const existingByCode = await prisma.user.findUnique({
      where: { studentCode },
    });
    if (existingByCode) {
      throw new AppError(
        'An account with this student code already exists',
        409,
        'STUDENT_CODE_EXISTS'
      );
    }
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      studentCode: studentCode ?? null,
      passwordHash,
      role,
      status,
    },
    select: USER_PUBLIC_SELECT,
  });

  return { user: sanitizeUser(user) };
}

export async function getUserDetail(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_PUBLIC_SELECT,
  });

  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const [loginLogs, roadmap, mockAttempts] = await Promise.all([
    prisma.loginLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        identifier: true,
        ipAddress: true,
        userAgent: true,
        status: true,
        createdAt: true,
      },
    }),
    getUserRoadmap(userId),
    prisma.attempt.findMany({
      where: {
        userId,
        mockExamId: { not: null },
        submittedAt: { not: null },
      },
      orderBy: { submittedAt: 'desc' },
      take: 20,
      select: {
        id: true,
        mockExamId: true,
        mode: true,
        autoScore: true,
        maxAutoScore: true,
        durationSeconds: true,
        submittedAt: true,
        createdAt: true,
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

  return {
    user: sanitizeUser(user),
    isOnline: presenceStore.isOnline(userId),
    loginLogs,
    roadmap,
    mockAttempts,
  };
}

export async function updateUserStatus(userId, status, actorId) {
  if (userId === actorId) {
    throw new AppError(
      'Cannot modify your own account status',
      400,
      'CANNOT_MODIFY_SELF'
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { status },
      select: USER_PUBLIC_SELECT,
    });

    if (status === 'SUSPENDED') {
      await tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    return user;
  });

  if (status === 'SUSPENDED') {
    presenceStore.remove(userId);
  }

  return { user: sanitizeUser(updatedUser) };
}

export async function resetUserPassword(userId, newPassword) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await tx.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  });

  return { ok: true };
}

export async function deleteUser(userId, actorId) {
  if (userId === actorId) {
    throw new AppError(
      'Cannot delete your own account',
      400,
      'CANNOT_MODIFY_SELF'
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  presenceStore.remove(userId);

  await prisma.user.delete({
    where: { id: userId },
  });

  return { ok: true };
}

export async function getAdminSettings() {
  const rows = await prisma.setting.findMany({
    where: {
      key: { in: ['require_user_approval', 'allow_self_registration'] },
    },
  });

  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    require_user_approval: (map.get('require_user_approval') ?? 'false') === 'true',
    allow_self_registration: (map.get('allow_self_registration') ?? 'true') === 'true',
  };
}

export async function updateAdminSettings(updates) {
  const ops = [];

  if (typeof updates.require_user_approval === 'boolean') {
    const val = updates.require_user_approval ? 'true' : 'false';
    ops.push(
      prisma.setting.upsert({
        where: { key: 'require_user_approval' },
        update: { value: val },
        create: { key: 'require_user_approval', value: val },
      })
    );
  }

  if (typeof updates.allow_self_registration === 'boolean') {
    const val = updates.allow_self_registration ? 'true' : 'false';
    ops.push(
      prisma.setting.upsert({
        where: { key: 'allow_self_registration' },
        update: { value: val },
        create: { key: 'allow_self_registration', value: val },
      })
    );
  }

  if (ops.length > 0) {
    await prisma.$transaction(ops);
  }

  return getAdminSettings();
}
