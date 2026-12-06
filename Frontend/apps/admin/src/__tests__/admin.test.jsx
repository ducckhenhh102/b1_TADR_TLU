import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App.jsx';

function mockJsonResponse(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (key) => (key.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => data,
    text: async () => JSON.stringify(data),
  });
}

class MockEventSource {
  static instances = [];

  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.close = vi.fn(() => {
      this.readyState = 2;
    });
    MockEventSource.instances.push(this);
  }

  emitOpen() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }

  emitMessage(payload) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  emitError() {
    this.onerror?.(new Event('error'));
  }
}

const ADMIN_USER = {
  id: 'admin-1',
  email: 'admin@tlu.edu.vn',
  fullName: 'Quản trị viên TLU',
  studentCode: null,
  role: 'ADMIN',
  status: 'ACTIVE',
};

const STUDENT_USER = {
  id: 'student-1',
  email: 'sv01@tlu.edu.vn',
  fullName: 'Nguyễn Văn A',
  studentCode: '2151060001',
  role: 'USER',
  status: 'ACTIVE',
};

describe('Admin SPA (@tlu-b1/admin)', () => {
  const originalFetch = global.fetch;
  const originalEventSource = global.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    global.EventSource = MockEventSource;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    global.EventSource = originalEventSource;
    vi.restoreAllMocks();
  });

  it('connects to SSE /api/admin/realtime/presence, updates online count & list live on onmessage, and closes on unmount', async () => {
    const dashboardData = {
      kpis: {
        totalUsers: 25,
        activeUsers: 20,
        pendingUsers: 3,
        suspendedUsers: 2,
        newUsersLast7Days: 6,
        onlineCount: 1,
        totalAttempts: 140,
        totalMockAttempts: 18,
        avgMockScore: 44.5,
      },
      onlineUsers: [
        {
          userId: 'u-1',
          fullName: 'Nguyễn Văn An',
          email: 'an@tlu.edu.vn',
          studentCode: '2151060101',
          role: 'USER',
          currentPath: '/dashboard',
          lastSeenAt: '2026-12-06T05:00:00.000Z',
        },
      ],
      stageProgressStats: [
        { stageOrder: 1, stageTitle: 'Giai đoạn 1: Từ vựng', avgCompletionPct: 80, passedUsersCount: 15 },
        { stageOrder: 2, stageTitle: 'Giai đoạn 2: Ngữ pháp', avgCompletionPct: 65, passedUsersCount: 12 },
        { stageOrder: 3, stageTitle: 'Giai đoạn 3: Đọc hiểu', avgCompletionPct: 50, passedUsersCount: 9 },
        { stageOrder: 4, stageTitle: 'Giai đoạn 4: Viết & Nói', avgCompletionPct: 40, passedUsersCount: 7 },
        { stageOrder: 5, stageTitle: 'Giai đoạn 5: Thi thử B1', avgCompletionPct: 30, passedUsersCount: 5 },
      ],
    };

    global.fetch = vi.fn((url) => {
      if (url === '/api/auth/me') return mockJsonResponse({ user: ADMIN_USER });
      if (url === '/api/admin/dashboard') return mockJsonResponse(dashboardData);
      return mockJsonResponse({});
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByTestId('online-count')).toHaveTextContent('1');

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0];
    expect(es.url).toBe('/api/admin/realtime/presence');
    expect(es.options).toEqual({ withCredentials: true });

    act(() => {
      es.emitOpen();
    });
    expect(screen.getByText('Trực tuyến')).toBeInTheDocument();

    act(() => {
      es.emitError();
    });
    expect(screen.getByText('Đang kết nối lại...')).toBeInTheDocument();

    act(() => {
      es.emitMessage({
        onlineCount: 2,
        users: [
          {
            userId: 'u-1',
            fullName: 'Nguyễn Văn An',
            email: 'an@tlu.edu.vn',
            studentCode: '2151060101',
            role: 'USER',
            currentPath: '/mock-exams',
            lastSeenAt: '2026-12-06T05:01:00.000Z',
          },
          {
            userId: 'u-2',
            fullName: 'Trần Thị Bình',
            email: 'binh@tlu.edu.vn',
            studentCode: '2151060202',
            role: 'USER',
            currentPath: '/stages/2',
            lastSeenAt: '2026-12-06T05:01:05.000Z',
          },
        ],
      });
    });

    expect(screen.getByTestId('online-count')).toHaveTextContent('2');
    expect(screen.getByText('Trần Thị Bình')).toBeInTheDocument();
    expect(screen.getByText('/stages/2')).toBeInTheDocument();

    unmount();
    expect(es.close).toHaveBeenCalledTimes(1);
  });

  it('UsersPage Approve/Suspend buttons call PATCH /api/admin/users/:id/status and Create User modal calls POST /api/admin/users', async () => {
    const usersList = [
      {
        id: 'admin-1',
        email: 'admin@tlu.edu.vn',
        fullName: 'Quản trị viên TLU',
        studentCode: null,
        role: 'ADMIN',
        status: 'ACTIVE',
        isOnline: true,
        lastLoginAt: '2026-12-06T04:00:00.000Z',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'u-pending',
        email: 'cho@tlu.edu.vn',
        fullName: 'Lê Chờ Duyệt',
        studentCode: '2151060303',
        role: 'USER',
        status: 'PENDING',
        isOnline: false,
        lastLoginAt: null,
        createdAt: '2026-12-05T00:00:00.000Z',
      },
      {
        id: 'u-active',
        email: 'hoatdong@tlu.edu.vn',
        fullName: 'Phạm Hoạt Động',
        studentCode: '2151060404',
        role: 'USER',
        status: 'ACTIVE',
        isOnline: true,
        lastLoginAt: '2026-12-06T04:30:00.000Z',
        createdAt: '2026-12-04T00:00:00.000Z',
      },
    ];

    const fetchMock = vi.fn((url, options = {}) => {
      const method = (options.method || 'GET').toUpperCase();
      if (url === '/api/auth/me') return mockJsonResponse({ user: ADMIN_USER });
      if (url.startsWith('/api/admin/users') && method === 'GET') {
        return mockJsonResponse({
          items: usersList,
          pagination: { page: 1, limit: 20, total: usersList.length, totalPages: 1 },
        });
      }
      if (url === '/api/admin/users/u-pending/status' && method === 'PATCH') {
        return mockJsonResponse({
          user: { ...usersList[1], status: 'ACTIVE' },
        });
      }
      if (url === '/api/admin/users/u-active/status' && method === 'PATCH') {
        return mockJsonResponse({
          user: { ...usersList[2], status: 'SUSPENDED' },
        });
      }
      if (url === '/api/admin/users' && method === 'POST') {
        const body = JSON.parse(options.body);
        const created = {
          id: 'u-created',
          email: body.email,
          fullName: body.fullName,
          studentCode: body.studentCode || null,
          role: body.role || 'USER',
          status: body.status || 'ACTIVE',
          isOnline: false,
          lastLoginAt: null,
          createdAt: '2026-12-06T05:10:00.000Z',
        };
        usersList.unshift(created);
        return mockJsonResponse({ user: created }, 201);
      }
      return mockJsonResponse({});
    });
    global.fetch = fetchMock;

    render(
      <MemoryRouter initialEntries={['/users']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Lê Chờ Duyệt')).toBeInTheDocument();
    expect(screen.getByText('Phạm Hoạt Động')).toBeInTheDocument();

    // Admin cannot suspend/delete their own account
    const table = screen.getByRole('table');
    const adminRow = within(table).getByText('Quản trị viên TLU').closest('tr');
    const adminSuspendBtn = within(adminRow).getByRole('button', { name: /Khóa/i });
    const adminDeleteBtn = within(adminRow).getByRole('button', { name: /Xóa/i });
    expect(adminSuspendBtn).toBeDisabled();
    expect(adminDeleteBtn).toBeDisabled();

    // Approve pending user
    const pendingRow = screen.getByText('Lê Chờ Duyệt').closest('tr');
    fireEvent.click(within(pendingRow).getByRole('button', { name: /Duyệt/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/users/u-pending/status',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'ACTIVE' }),
        }),
      );
    });
    await waitFor(() => {
      expect(within(pendingRow).getByText('Hoạt động')).toBeInTheDocument();
    });

    // Suspend active user
    const activeRow = screen.getByText('Phạm Hoạt Động').closest('tr');
    fireEvent.click(within(activeRow).getByRole('button', { name: /Khóa/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/users/u-active/status',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'SUSPENDED' }),
        }),
      );
    });
    await waitFor(() => {
      expect(within(activeRow).getByText('Đã khóa')).toBeInTheDocument();
    });

    // Create Single User modal
    fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText(/Họ và tên/i), {
      target: { value: 'Đặng Mới Tạo' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Email/i), {
      target: { value: 'moi@tlu.edu.vn' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Mã sinh viên/i), {
      target: { value: '2151060505' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Mật khẩu/i), {
      target: { value: 'secret123' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /Tạo người dùng/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/users',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });
    expect(await screen.findByText('Đặng Mới Tạo')).toBeInTheDocument();
  });

  it('SettingsPage toggles require_user_approval and allow_self_registration via PATCH /api/admin/settings', async () => {
    let settingsState = {
      require_user_approval: false,
      allow_self_registration: true,
    };

    const fetchMock = vi.fn((url, options = {}) => {
      const method = (options.method || 'GET').toUpperCase();
      if (url === '/api/auth/me') return mockJsonResponse({ user: ADMIN_USER });
      if (url === '/api/admin/settings' && method === 'GET') {
        return mockJsonResponse(settingsState);
      }
      if (url === '/api/admin/settings' && method === 'PATCH') {
        const body = JSON.parse(options.body);
        settingsState = { ...settingsState, ...body };
        return mockJsonResponse(settingsState);
      }
      return mockJsonResponse({});
    });
    global.fetch = fetchMock;

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const approvalToggle = await screen.findByLabelText(/Yêu cầu quản trị viên duyệt tài khoản mới/i);
    const selfRegToggle = screen.getByLabelText(/Cho phép sinh viên tự đăng ký/i);

    expect(approvalToggle).not.toBeChecked();
    expect(selfRegToggle).toBeChecked();

    fireEvent.click(approvalToggle);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/settings',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ require_user_approval: true }),
        }),
      );
    });
    await waitFor(() => {
      expect(approvalToggle).toBeChecked();
    });

    fireEvent.click(selfRegToggle);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/settings',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ allow_self_registration: false }),
        }),
      );
    });
    await waitFor(() => {
      expect(selfRegToggle).not.toBeChecked();
    });
  });

  it('redirects non-admin USER visiting / to /login', async () => {
    global.fetch = vi.fn((url) => {
      if (url === '/api/auth/me') return mockJsonResponse({ user: STUDENT_USER });
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Đăng nhập Quản trị/i })).toBeInTheDocument();
  });
});
