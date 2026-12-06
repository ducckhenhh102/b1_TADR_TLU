import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, ProgressBar, Table, apiRequest, tokens } from '@tlu-b1/ui';

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN');
}

export default function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [sseStatus, setSseStatus] = useState('reconnecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/admin/dashboard');
      setDashboard(data);
      setOnlineCount(data?.kpis?.onlineCount ?? data?.onlineUsers?.length ?? 0);
      setOnlineUsers(Array.isArray(data?.onlineUsers) ? data.onlineUsers : []);
    } catch (err) {
      setError(err?.message || 'Không thể tải dữ liệu tổng quan quản trị.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return undefined;
    }

    const es = new EventSource('/api/admin/realtime/presence', {
      withCredentials: true,
    });

    es.onopen = () => {
      setSseStatus('connected');
    };

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (typeof payload?.onlineCount === 'number') {
          setOnlineCount(payload.onlineCount);
        }
        if (Array.isArray(payload?.users)) {
          setOnlineUsers(payload.users);
        }
        setSseStatus('connected');
      } catch {
        // Ignore malformed SSE frames
      }
    };

    es.onerror = () => {
      setSseStatus('reconnecting');
    };

    return () => {
      es.close();
    };
  }, []);

  const kpis = dashboard?.kpis || {};
  const stageStats = dashboard?.stageProgressStats || [];

  const onlineColumns = [
    {
      key: 'fullName',
      header: 'Người dùng',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: tokens.colors.text }}>{row.fullName}</div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
            {row.email}
          </div>
        </div>
      ),
    },
    {
      key: 'studentCode',
      header: 'Mã sinh viên',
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
      key: 'currentPath',
      header: 'Trang đang xem',
      render: (row) => (
        <code
          style={{
            fontFamily: tokens.typography.monoFamily,
            fontSize: tokens.typography.sizes.xs,
            backgroundColor: tokens.colors.surfaceMuted,
            padding: '2px 6px',
            borderRadius: tokens.radii.sm,
          }}
        >
          {row.currentPath || '/'}
        </code>
      ),
    },
    {
      key: 'lastSeenAt',
      header: 'Hoạt động gần nhất',
      render: (row) => formatDateTime(row.lastSeenAt),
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
            Giám sát Trực tuyến & Tổng quan
          </h1>
          <p style={{ margin: '4px 0 0', color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            Theo dõi số lượng sinh viên trực tuyến theo thời gian thực và tiến độ lộ trình 5 giai đoạn B1.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Badge tone={sseStatus === 'connected' ? 'success' : 'warning'}>
            <span
              className={`admin-live-dot ${
                sseStatus === 'connected' ? 'admin-live-dot--online' : 'admin-live-dot--reconnecting'
              }`}
            />
            {sseStatus === 'connected' ? 'Trực tuyến' : 'Đang kết nối lại...'}
          </Badge>
          <Button variant="secondary" size="sm" onClick={loadDashboard} loading={loading}>
            Làm mới
          </Button>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="admin-grid-4">
        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, fontWeight: 600 }}>
            ĐANG TRỰC TUYẾN (REAL-TIME)
          </div>
          <div
            data-testid="online-count"
            style={{
              fontSize: '2rem',
              fontWeight: 700,
              color: tokens.colors.success,
              marginTop: '6px',
              lineHeight: 1.2,
            }}
          >
            {onlineCount}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '6px' }}>
            Cập nhật tự động qua SSE
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, fontWeight: 600 }}>
            TỔNG NGƯỜI DÙNG
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: tokens.colors.text, marginTop: '6px', lineHeight: 1.2 }}>
            {kpis.totalUsers ?? 0}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '6px' }}>
            Hoạt động: {kpis.activeUsers ?? 0} · Chờ duyệt: {kpis.pendingUsers ?? 0} · Khóa: {kpis.suspendedUsers ?? 0}
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, fontWeight: 600 }}>
            ĐĂNG KÝ MỚI (7 NGÀY)
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: tokens.colors.primary, marginTop: '6px', lineHeight: 1.2 }}>
            {kpis.newUsersLast7Days ?? 0}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '6px' }}>
            Tổng lượt làm bài: {kpis.totalAttempts ?? 0}
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, fontWeight: 600 }}>
            ĐIỂM THI THỬ TRUNG BÌNH
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: tokens.colors.accent, marginTop: '6px', lineHeight: 1.2 }}>
            {kpis.avgMockScore ?? 0}
            <span style={{ fontSize: '1rem', fontWeight: 500, color: tokens.colors.muted }}> / 60</span>
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '6px' }}>
            {kpis.totalMockAttempts ?? 0} bài thi thử đã nộp
          </div>
        </Card>
      </div>

      <Card
        title="Người dùng đang trực tuyến"
        subtitle={`Danh sách ${onlineUsers.length} người dùng hoạt động trong 60 giây gần nhất`}
      >
        <Table
          columns={onlineColumns}
          rows={onlineUsers}
          rowKey="userId"
          emptyText="Hiện chưa có người dùng nào trực tuyến."
        />
      </Card>

      <Card
        title="Tiến độ Lộ trình 5 Giai đoạn B1"
        subtitle="Tỷ lệ hoàn thành trung bình và số sinh viên đạt chuẩn theo từng giai đoạn"
      >
        {stageStats.length === 0 ? (
          <div style={{ color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            {loading ? 'Đang tải thống kê tiến độ...' : 'Chưa có dữ liệu thống kê giai đoạn.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {stageStats.map((stage) => (
              <div key={stage.stageOrder}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px',
                    gap: '12px',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: tokens.typography.sizes.sm }}>
                    {stage.stageTitle}
                  </span>
                  <Badge tone={stage.avgCompletionPct >= 70 ? 'success' : 'info'}>
                    Đạt chuẩn: {stage.passedUsersCount} SV
                  </Badge>
                </div>
                <ProgressBar
                  value={stage.avgCompletionPct}
                  label={`Hoàn thành trung bình (Giai đoạn ${stage.stageOrder})`}
                  tone={stage.avgCompletionPct >= 70 ? 'success' : 'info'}
                />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
