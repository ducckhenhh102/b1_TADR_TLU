import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import {
  tokens,
  ApiError,
  apiRequest,
  configureApi,
  AuthProvider,
  RequireAuth,
  useAuth,
  Button,
  Card,
  Badge,
  ProgressBar,
  TimerDisplay,
  Alert,
  Modal,
  Table,
} from '../index.js';

const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true };

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('@tlu-b1/ui apiRequest', () => {
  beforeEach(() => {
    configureApi({ baseUrl: '', onUnauthorized: undefined });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('sends credentials: "include" and parses JSON response', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ ok: true, items: [1, 2] }, 200));
    globalThis.fetch = fetchMock;

    const result = await apiRequest('/api/lessons', {
      method: 'POST',
      body: { title: 'Unit 1' },
    });

    expect(result).toEqual({ ok: true, items: [1, 2] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/lessons');
    expect(init.credentials).toBe('include');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe(JSON.stringify({ title: 'Unit 1' }));
  });

  it('calls POST /api/auth/refresh once on 401 and retries the original request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Token expired' } }, 401),
      )
      .mockResolvedValueOnce(jsonResponse({ user: { id: 'u1' }, accessToken: 'new' }, 200))
      .mockResolvedValueOnce(jsonResponse({ data: 'protected-ok' }, 200));
    globalThis.fetch = fetchMock;

    const result = await apiRequest('/api/roadmap');

    expect(result).toEqual({ data: 'protected-ok' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/roadmap');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(fetchMock.mock.calls[1][1].credentials).toBe('include');
    expect(fetchMock.mock.calls[2][0]).toBe('/api/roadmap');
  });

  it('deduplicates concurrent 401 refresh calls to a single POST /api/auth/refresh', async () => {
    let resolveRefresh;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    let roadmapCalls = 0;
    let lessonsCalls = 0;
    const fetchMock = vi.fn((url) => {
      if (url === '/api/auth/refresh') {
        return refreshPromise;
      }
      if (url === '/api/roadmap') {
        roadmapCalls += 1;
        return roadmapCalls === 1
          ? Promise.resolve(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }, 401))
          : Promise.resolve(jsonResponse({ route: 'roadmap' }, 200));
      }
      if (url === '/api/lessons') {
        lessonsCalls += 1;
        return lessonsCalls === 1
          ? Promise.resolve(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }, 401))
          : Promise.resolve(jsonResponse({ route: 'lessons' }, 200));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    globalThis.fetch = fetchMock;

    const p1 = apiRequest('/api/roadmap');
    const p2 = apiRequest('/api/lessons');

    await waitFor(() => {
      const refreshCalls = fetchMock.mock.calls.filter(([u]) => u === '/api/auth/refresh');
      expect(refreshCalls).toHaveLength(1);
    });

    resolveRefresh(jsonResponse({ ok: true }, 200));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual({ route: 'roadmap' });
    expect(r2).toEqual({ route: 'lessons' });

    const refreshCalls = fetchMock.mock.calls.filter(([u]) => u === '/api/auth/refresh');
    expect(refreshCalls).toHaveLength(1);
  });

  it('invokes onUnauthorized and rejects with ApiError when refresh fails (401)', async () => {
    const onUnauthorized = vi.fn();
    configureApi({ onUnauthorized });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Access expired' } }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'REFRESH_INVALID', message: 'Refresh expired' } }, 401),
      );
    globalThis.fetch = fetchMock;

    let caught;
    try {
      await apiRequest('/api/auth/me');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.status).toBe(401);
    expect(caught.code).toBe('REFRESH_INVALID');
    expect(caught.message).toBe('Refresh expired');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not call refresh on 401 from /api/auth/login', async () => {
    const onUnauthorized = vi.fn();
    configureApi({ onUnauthorized });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'INVALID_CREDENTIALS', message: 'Bad password' } }, 401),
      );
    globalThis.fetch = fetchMock;

    await expect(
      apiRequest('/api/auth/login', {
        method: 'POST',
        body: { identifier: 'u@tlu.edu.vn', password: 'wrong' },
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Bad password',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('@tlu-b1/ui AuthProvider and RequireAuth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  function renderProtected({ meResponse, requiredRole }) {
    globalThis.fetch = vi.fn((url) => {
      if (url === '/api/auth/me') {
        return Promise.resolve(meResponse);
      }
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'NO_REFRESH', message: 'No refresh cookie' } }, 401),
        );
      }
      return Promise.resolve(jsonResponse({}, 404));
    });

    return render(
      <MemoryRouter initialEntries={['/protected']} future={ROUTER_FUTURE}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route
              path="/protected"
              element={
                <RequireAuth requiredRole={requiredRole}>
                  <div>Protected Content</div>
                </RequireAuth>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('redirects unauthenticated user to /login', async () => {
    renderProtected({
      meResponse: jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Not logged in' } }, 401),
    });

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('blocks USER when requiredRole="ADMIN"', async () => {
    renderProtected({
      meResponse: jsonResponse({ user: { id: '1', role: 'USER', fullName: 'Student' } }, 200),
      requiredRole: 'ADMIN',
    });

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('renders children when authorized with matching role', async () => {
    renderProtected({
      meResponse: jsonResponse({ user: { id: '2', role: 'ADMIN', fullName: 'Admin' } }, 200),
      requiredRole: 'ADMIN',
    });

    await waitFor(() => {
      expect(screen.getByText('Protected Content')).toBeInTheDocument();
    });
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });

  it('supports login, logout, and clears user on unauthorized refresh failure', async () => {
    globalThis.fetch = vi.fn((url) => {
      if (url === '/api/auth/me') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Not logged in' } }, 401),
        );
      }
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'NO_REFRESH', message: 'No refresh' } }, 401),
        );
      }
      if (url === '/api/auth/login') {
        return Promise.resolve(
          jsonResponse({ user: { id: '3', role: 'USER', fullName: 'An' }, accessToken: 'tok' }, 200),
        );
      }
      if (url === '/api/protected') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Revoked' } }, 401),
        );
      }
      if (url === '/api/auth/logout') {
        return Promise.resolve(jsonResponse({ ok: true }, 200));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });

    function Probe() {
      const { user, loading, login, logout } = useAuth();
      if (loading) return <span>Loading...</span>;
      return (
        <div>
          <span>{user ? `User:${user.fullName}` : 'User:none'}</span>
          <button type="button" onClick={() => login('an@tlu.edu.vn', 'secret123')}>
            DoLogin
          </button>
          <button type="button" onClick={() => logout()}>
            DoLogout
          </button>
          <button
            type="button"
            onClick={() => apiRequest('/api/protected').catch(() => {})}
          >
            Trigger401
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('User:none')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('DoLogin'));
    await waitFor(() => {
      expect(screen.getByText('User:An')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Trigger401'));
    await waitFor(() => {
      expect(screen.getByText('User:none')).toBeInTheDocument();
    });
  });
});

describe('@tlu-b1/ui UI primitives', () => {
  afterEach(() => {
    cleanup();
  });

  it('TimerDisplay formats 125 as 02:05 and 0 as 00:00', () => {
    const { rerender } = render(<TimerDisplay seconds={125} label="Remaining" />);
    expect(screen.getByText('02:05')).toBeInTheDocument();

    rerender(<TimerDisplay seconds={0} label="Remaining" />);
    expect(screen.getByText('00:00')).toBeInTheDocument();
  });

  it('renders tokens and core primitives (Button, Card, Badge, ProgressBar, Alert, Modal, Table)', () => {
    expect(tokens.colors.primary).toBe('#4F46E5');

    const onClose = vi.fn();
    render(
      <div>
        <Card title="Grammar" subtitle="Week 1" actions={<Badge tone="success">Active</Badge>}>
          <ProgressBar value={75} label="Completion" />
          <Alert tone="info" title="Notice">
            Keep practicing
          </Alert>
          <Button loading>Save</Button>
          <Table
            columns={[
              { key: 'name', header: 'Name' },
              { key: 'score', header: 'Score' },
            ]}
            rows={[{ id: 'r1', name: 'Unit 1', score: 9 }]}
          />
          <Table columns={[{ key: 'name', header: 'Name' }]} rows={[]} emptyText="Nothing here" />
        </Card>
        <Modal open onClose={onClose} title="Confirm">
          Are you sure?
        </Modal>
      </div>,
    );

    expect(screen.getByText('Grammar')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByRole('alert')).toHaveTextContent('Keep practicing');
    expect(screen.getByRole('button', { name: 'Loading...' })).toBeDisabled();
    expect(screen.getByText('Unit 1')).toBeInTheDocument();
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent('Are you sure?');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
