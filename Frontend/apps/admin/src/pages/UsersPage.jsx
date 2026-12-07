import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Modal,
  ProgressBar,
  Table,
  apiRequest,
  tokens,
  useAuth,
} from '@tlu-b1/ui';

const STATUS_META = {
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  PENDING: { label: 'Chờ duyệt', tone: 'warning' },
  SUSPENDED: { label: 'Đã khóa', tone: 'danger' },
};

const LOGIN_STATUS_TONE = {
  SUCCESS: 'success',
  FAILED: 'danger',
  BLOCKED: 'danger',
  BLOCKED_PENDING: 'warning',
  BLOCKED_SUSPENDED: 'danger',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN');
}

function getInitials(fullName, email) {
  const source = (fullName || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(`(max-width: ${breakpoint}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const update = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [breakpoint]);

  return isMobile;
}

const INITIAL_CREATE_FORM = {
  fullName: '',
  email: '',
  studentCode: '',
  password: '',
  role: 'USER',
  status: 'ACTIVE',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const isMobile = useIsMobile(768);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyUserId, setBusyUserId] = useState(null);

  // Create User modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [createError, setCreateError] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // User Detail modal
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (roleFilter) params.set('role', roleFilter);
      params.set('page', String(page));
      params.set('limit', String(limit));

      const data = await apiRequest(`/api/admin/users?${params.toString()}`);
      setUsers(Array.isArray(data?.items) ? data.items : []);
      setPagination(
        data?.pagination || { page, limit, total: 0, totalPages: 1 },
      );
    } catch (err) {
      setError(err?.message || 'Không thể tải danh sách người dùng.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, roleFilter, page]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function handleStatusChange(targetUser, nextStatus) {
    setBusyUserId(targetUser.id);
    setError('');
    setFeedback('');
    try {
      const res = await apiRequest(`/api/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      const updated = res?.user;
      setUsers((prev) =>
        prev.map((item) =>
          item.id === targetUser.id
            ? {
                ...item,
                ...(updated || {}),
                status: updated?.status || nextStatus,
                isOnline: nextStatus === 'SUSPENDED' ? false : item.isOnline,
              }
            : item,
        ),
      );
      setFeedback(`Đã cập nhật trạng thái tài khoản ${targetUser.fullName}.`);
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật trạng thái người dùng.');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setCreateError('');
    setCreateSubmitting(true);
    try {
      const payload = {
        fullName: createForm.fullName.trim(),
        email: createForm.email.trim(),
        studentCode: createForm.studentCode.trim() || null,
        password: createForm.password,
        role: createForm.role,
        status: createForm.status,
      };
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: payload,
      });
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
      setFeedback(`Đã tạo tài khoản thành công cho ${payload.fullName}.`);
      setPage(1);
      await fetchUsers();
    } catch (err) {
      setCreateError(err?.message || 'Không thể tạo người dùng mới.');
    } finally {
      setCreateSubmitting(false);
    }
  }

  async function handleResetPasswordSubmit(e) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    setResetSubmitting(true);
    try {
      await apiRequest(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: { newPassword },
      });
      setFeedback(`Đã đặt lại mật khẩu cho ${resetTarget.fullName}.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setResetError(err?.message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setResetSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    setError('');
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setUsers((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback(`Đã xóa tài khoản ${deleteTarget.fullName}.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err?.message || 'Không thể xóa người dùng.');
      setDeleteTarget(null);
    } finally {
      setDeleteSubmitting(false);
    }
  }

  async function openUserDetail(row) {
    setDetailTarget(row);
    setDetailData(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const data = await apiRequest(`/api/admin/users/${row.id}`);
      setDetailData(data);
    } catch (err) {
      setDetailError(err?.message || 'Không thể tải thông tin chi tiết người dùng.');
    } finally {
      setDetailLoading(false);
    }
  }

  const columns = [
    {
      key: 'fullName',
      header: 'Người dùng',
      render: (row) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 600, color: tokens.colors.text }}>{row.fullName}</span>
            {row.isOnline && (
              <Badge tone="success">
                <span className="admin-live-dot admin-live-dot--online" />
                Online
              </Badge>
            )}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
            {row.email}
          </div>
        </div>
      ),
    },
    {
      key: 'studentCode',
      header: 'Mã SV',
      render: (row) => row.studentCode || '—',
    },
    {
      key: 'role',
      header: 'Vai trò',
      render: (row) => (
        <Badge tone={row.role === 'ADMIN' ? 'info' : 'neutral'}>
          {row.role === 'ADMIN' ? 'ADMIN' : 'Sinh viên'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (row) => {
        const meta = STATUS_META[row.status] || { label: row.status, tone: 'neutral' };
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: 'lastLoginAt',
      header: 'Đăng nhập gần nhất',
      render: (row) => (row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Chưa đăng nhập'),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      render: (row) => {
        const isSelf = currentUser?.id === row.id;
        const isBusy = busyUserId === row.id;
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <Button variant="secondary" size="sm" onClick={() => openUserDetail(row)}>
              Chi tiết
            </Button>

            {row.status === 'PENDING' && (
              <Button
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => handleStatusChange(row, 'ACTIVE')}
              >
                Duyệt
              </Button>
            )}

            {row.status === 'ACTIVE' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={isSelf || isBusy}
                title={isSelf ? 'Không thể tự khóa tài khoản của chính mình' : undefined}
                onClick={() => handleStatusChange(row, 'SUSPENDED')}
              >
                Khóa
              </Button>
            )}

            {row.status === 'SUSPENDED' && (
              <Button
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => handleStatusChange(row, 'ACTIVE')}
              >
                Kích hoạt
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setResetTarget(row);
                setNewPassword('');
                setResetError('');
              }}
            >
              Đặt lại MK
            </Button>

            <Button
              variant="danger"
              size="sm"
              disabled={isSelf || isBusy}
              title={isSelf ? 'Không thể tự xóa tài khoản của chính mình' : undefined}
              onClick={() => setDeleteTarget(row)}
            >
              Xóa
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: tokens.typography.sizes['2xl'], fontWeight: 700 }}>
            Quản lý Người dùng
          </h1>
          <p style={{ margin: '4px 0 0', color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            Phê duyệt đăng ký, khóa/mở khóa tài khoản, đặt lại mật khẩu và theo dõi lịch sử học tập.
          </p>
        </div>

        <Button
          onClick={() => {
            setCreateForm(INITIAL_CREATE_FORM);
            setCreateError('');
            setCreateOpen(true);
          }}
        >
          + Tạo tài khoản
        </Button>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {feedback && <Alert tone="success">{feedback}</Alert>}

      <Card>
        <div className="admin-filter-grid">
          <input
            type="search"
            className="admin-input"
            aria-label="Tìm kiếm người dùng"
            placeholder="Tìm theo họ tên, email hoặc mã sinh viên..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <select
            className="admin-select"
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động (ACTIVE)</option>
            <option value="PENDING">Chờ duyệt (PENDING)</option>
            <option value="SUSPENDED">Đã khóa (SUSPENDED)</option>
          </select>

          <select
            className="admin-select"
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả vai trò</option>
            <option value="USER">Sinh viên (USER)</option>
            <option value="ADMIN">Quản trị viên (ADMIN)</option>
          </select>
        </div>

        {isMobile ? (
          users.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
              {loading ? 'Đang tải danh sách người dùng...' : 'Không tìm thấy người dùng phù hợp.'}
            </div>
          ) : (
            <div className="admin-user-card-list">
              {users.map((row) => {
                const statusMeta = STATUS_META[row.status] || { label: row.status, tone: 'neutral' };
                const isSelf = currentUser?.id === row.id;
                const isBusy = busyUserId === row.id;
                return (
                  <article key={row.id} className="admin-user-card">
                    <div className="admin-user-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        <span className="ep-avatar" style={{ width: '36px', height: '36px', fontSize: '0.78rem' }}>
                          {getInitials(row.fullName, row.email)}
                        </span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: tokens.colors.text, wordBreak: 'break-word' }}>
                            {row.fullName}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: tokens.colors.muted, wordBreak: 'break-all' }}>
                            {row.email}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        <Badge tone={row.role === 'ADMIN' ? 'info' : 'neutral'}>
                          {row.role === 'ADMIN' ? 'ADMIN' : 'SV'}
                        </Badge>
                      </div>
                    </div>

                    <div className="admin-user-card-meta">
                      <span>
                        <strong>MSV:</strong> {row.studentCode || '—'}
                      </span>
                      <span>
                        <strong>Đăng nhập:</strong>{' '}
                        {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Chưa đăng nhập'}
                      </span>
                    </div>

                    <div className="admin-user-card-actions">
                      <Button variant="secondary" size="sm" onClick={() => openUserDetail(row)}>
                        Chi tiết
                      </Button>

                      {row.status === 'PENDING' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(row, 'ACTIVE')}
                        >
                          Duyệt
                        </Button>
                      )}

                      {row.status === 'ACTIVE' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isSelf || isBusy}
                          onClick={() => handleStatusChange(row, 'SUSPENDED')}
                        >
                          Khóa
                        </Button>
                      )}

                      {row.status === 'SUSPENDED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(row, 'ACTIVE')}
                        >
                          Kích hoạt
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        style={{ border: `1px solid ${tokens.colors.border}` }}
                        onClick={() => {
                          setResetTarget(row);
                          setNewPassword('');
                          setResetError('');
                        }}
                      >
                        Đặt lại MK
                      </Button>

                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isSelf || isBusy}
                        onClick={() => setDeleteTarget(row)}
                      >
                        Xóa
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <Table
            columns={columns}
            rows={users}
            rowKey="id"
            emptyText={loading ? 'Đang tải danh sách người dùng...' : 'Không tìm thấy người dùng phù hợp.'}
          />
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            marginTop: '16px',
            fontSize: tokens.typography.sizes.sm,
            color: tokens.colors.muted,
          }}
        >
          <span>
            Trang {pagination.page} / {Math.max(pagination.totalPages || 1, 1)} — Tổng{' '}
            {pagination.total} người dùng
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= (pagination.totalPages || 1) || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </div>
      </Card>

      {/* Create Single User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo tài khoản mới"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="create-user-form" loading={createSubmitting}>
              Tạo người dùng
            </Button>
          </>
        }
      >
        {createError && (
          <Alert tone="danger" style={{ marginBottom: '12px' }}>
            {createError}
          </Alert>
        )}
        <form
          id="create-user-form"
          onSubmit={handleCreateSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div>
            <label htmlFor="create-fullName" className="admin-label">
              Họ và tên
            </label>
            <input
              id="create-fullName"
              type="text"
              className="admin-input"
              required
              value={createForm.fullName}
              onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
            />
          </div>

          <div>
            <label htmlFor="create-email" className="admin-label">
              Email
            </label>
            <input
              id="create-email"
              type="email"
              className="admin-input"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>

          <div>
            <label htmlFor="create-studentCode" className="admin-label">
              Mã sinh viên (tùy chọn)
            </label>
            <input
              id="create-studentCode"
              type="text"
              className="admin-input"
              value={createForm.studentCode}
              onChange={(e) => setCreateForm((f) => ({ ...f, studentCode: e.target.value }))}
            />
          </div>

          <div>
            <label htmlFor="create-password" className="admin-label">
              Mật khẩu (tối thiểu 6 ký tự)
            </label>
            <input
              id="create-password"
              type="password"
              className="admin-input"
              required
              minLength={6}
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>

          <div className="admin-grid-2">
            <div>
              <label htmlFor="create-role" className="admin-label">
                Vai trò
              </label>
              <select
                id="create-role"
                className="admin-select"
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
              >
                <option value="USER">Sinh viên (USER)</option>
                <option value="ADMIN">Quản trị viên (ADMIN)</option>
              </select>
            </div>

            <div>
              <label htmlFor="create-status" className="admin-label">
                Trạng thái ban đầu
              </label>
              <select
                id="create-status"
                className="admin-select"
                value={createForm.status}
                onChange={(e) => setCreateForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="ACTIVE">Hoạt động (ACTIVE)</option>
                <option value="PENDING">Chờ duyệt (PENDING)</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Đặt lại mật khẩu — ${resetTarget?.fullName || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetTarget(null)}>
              Hủy
            </Button>
            <Button type="submit" form="reset-password-form" loading={resetSubmitting}>
              Xác nhận đặt lại
            </Button>
          </>
        }
      >
        <p style={{ marginTop: 0, fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted }}>
          Đặt lại mật khẩu sẽ tự động thu hồi toàn bộ phiên đăng nhập hiện tại của tài khoản{' '}
          <strong>{resetTarget?.email}</strong>.
        </p>
        {resetError && (
          <Alert tone="danger" style={{ marginBottom: '12px' }}>
            {resetError}
          </Alert>
        )}
        <form id="reset-password-form" onSubmit={handleResetPasswordSubmit}>
          <label htmlFor="reset-new-password" className="admin-label">
            Mật khẩu mới (tối thiểu 6 ký tự)
          </label>
          <input
            id="reset-new-password"
            type="password"
            className="admin-input"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nhập mật khẩu mới..."
          />
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác nhận xóa tài khoản"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button variant="danger" loading={deleteSubmitting} onClick={handleConfirmDelete}>
              Xóa vĩnh viễn
            </Button>
          </>
        }
      >
        <Alert tone="danger" title="Hành động không thể hoàn tác">
          Bạn có chắc chắn muốn xóa tài khoản <strong>{deleteTarget?.fullName}</strong> (
          {deleteTarget?.email})? Toàn bộ lịch sử học tập và bài làm của người dùng này sẽ bị xóa.
        </Alert>
      </Modal>

      {/* User Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Chi tiết người dùng — ${detailTarget?.fullName || ''}`}
        style={{ maxWidth: '760px', maxHeight: '90vh', overflowY: 'auto' }}
        footer={
          <Button variant="secondary" onClick={() => setDetailTarget(null)}>
            Đóng
          </Button>
        }
      >
        {detailLoading && (
          <div style={{ color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            Đang tải thông tin chi tiết...
          </div>
        )}

        {detailError && <Alert tone="danger">{detailError}</Alert>}

        {detailData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
                padding: '12px',
                borderRadius: tokens.radii.sm,
                backgroundColor: tokens.colors.bg,
                border: `1px solid ${tokens.colors.border}`,
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{detailData.user.fullName}</div>
                <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
                  {detailData.user.email} · Mã SV: {detailData.user.studentCode || '—'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <Badge tone={detailData.isOnline ? 'success' : 'neutral'}>
                  {detailData.isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                </Badge>
                <Badge tone={STATUS_META[detailData.user.status]?.tone || 'neutral'}>
                  {STATUS_META[detailData.user.status]?.label || detailData.user.status}
                </Badge>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: tokens.typography.sizes.md }}>
                Tiến độ 5 giai đoạn B1
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(detailData.roadmap || []).map((stage) => (
                  <ProgressBar
                    key={stage.id || stage.order}
                    value={stage.completionPct ?? 0}
                    label={`Giai đoạn ${stage.order}: ${stage.title}${stage.passed ? ' (Đạt)' : ''}`}
                    tone={stage.passed ? 'success' : 'info'}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: tokens.typography.sizes.md }}>
                Điểm thi thử gần đây (thang /60)
              </h3>
              <Table
                rowKey="id"
                emptyText="Chưa có lượt thi thử nào."
                rows={detailData.mockAttempts || []}
                columns={[
                  {
                    key: 'mockExam',
                    header: 'Đề thi thử',
                    render: (a) => a.mockExam?.title || a.mockExamId || 'Đề thi thử B1',
                  },
                  {
                    key: 'autoScore',
                    header: 'Điểm số',
                    render: (a) => (
                      <Badge tone={(a.autoScore ?? 0) >= 42 ? 'success' : 'warning'}>
                        {a.autoScore ?? 0} / {a.maxAutoScore || 60}
                      </Badge>
                    ),
                  },
                  {
                    key: 'submittedAt',
                    header: 'Thời gian nộp',
                    render: (a) => formatDateTime(a.submittedAt),
                  },
                ]}
              />
            </div>

            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: tokens.typography.sizes.md }}>
                Lịch sử đăng nhập gần nhất
              </h3>
              <Table
                rowKey="id"
                emptyText="Chưa có lịch sử đăng nhập."
                rows={detailData.loginLogs || []}
                columns={[
                  {
                    key: 'createdAt',
                    header: 'Thời gian',
                    render: (log) => formatDateTime(log.createdAt),
                  },
                  {
                    key: 'identifier',
                    header: 'Tài khoản nhập',
                  },
                  {
                    key: 'ipAddress',
                    header: 'IP',
                    render: (log) => log.ipAddress || '—',
                  },
                  {
                    key: 'status',
                    header: 'Kết quả',
                    render: (log) => (
                      <Badge tone={LOGIN_STATUS_TONE[log.status] || 'neutral'}>{log.status}</Badge>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
