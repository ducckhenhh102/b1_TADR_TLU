import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, ProgressBar, Table, apiRequest, tokens } from '@tlu-b1/ui';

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="ep-avatar" style={{ width: '32px', height: '32px', fontSize: '0.72rem' }}>
            {getInitials(row.fullName, row.email)}
          </span>
          <div>
            <div style={{ fontWeight: 700, color: tokens.colors.text }}>{row.fullName}</div>
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
              {row.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'studentCode',
      header: 'Mã sinh viên',
      render: (row) => (
        <span style={{ fontFamily: tokens.typography.monoFamily, fontSize: '0.82rem' }}>
          {row.studentCode || '—'}
        </span>
      ),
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
            backgroundColor: tokens.colors.primarySoft,
            color: tokens.colors.primary,
            padding: '3px 8px',
            borderRadius: '6px',
            fontWeight: 600,
          }}
        >
          {row.currentPath || '/'}
        </code>
      ),
    },
    {
      key: 'lastSeenAt',
      header: 'Hoạt động gần nhất',
      render: (row) => (
        <span style={{ fontSize: '0.84rem', color: tokens.colors.muted }}>
          {formatDateTime(row.lastSeenAt)}
        </span>
      ),
    },
  ];

  const totalUsers = kpis.totalUsers ?? 0;
  const activeUsers = kpis.activeUsers ?? 0;
  const activePct = totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Executive Dark Hero Banner */}
      <section className="ep-admin-hero">
        <div className="ep-admin-hero-main">
          <div style={{ flex: '1 1 360px' }}>
            <div className="ep-admin-hero-pill">
              <span
                className={`admin-live-dot ${
                  sseStatus === 'connected' ? 'admin-live-dot--online' : 'admin-live-dot--reconnecting'
                }`}
                style={{ marginRight: 0 }}
              />
              {sseStatus === 'connected' ? (
                <>
                  <span>Trực tuyến</span>
                  <span style={{ opacity: 0.78 }}>· Cập nhật tự động qua SSE</span>
                </>
              ) : (
                <span>Đang kết nối lại...</span>
              )}
            </div>

            <h1 style={{ margin: 0, fontSize: 'clamp(1.45rem, 2.5vw, 1.95rem)', fontWeight: 800, color: '#FFFFFF' }}>
              Giám sát Trực tuyến &amp; Quản lý Học viên
            </h1>
            <p style={{ margin: '8px 0 18px', color: '#CBD5E1', fontSize: '0.92rem', maxWidth: '580px' }}>
              Theo dõi chính xác số lượng sinh viên đang online theo thời gian thực, duyệt/khóa hoặc xóa tài khoản sinh viên, và xem tiến độ lộ trình B1.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <Link to="/users" style={{ textDecoration: 'none' }}>
                <Button variant="emerald" size="sm">
                  Quản lý &amp; Xóa sinh viên →
                </Button>
              </Link>
              <button
                type="button"
                className="ep-hero-ghost-btn"
                onClick={loadDashboard}
                disabled={loading}
              >
                {loading ? 'Đang làm mới...' : 'Làm mới dữ liệu'}
              </button>
            </div>
          </div>

          {/* Live Online Counter Widget */}
          <div className="ep-online-widget">
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', color: '#A7F3D0', textTransform: 'uppercase' }}>
              ĐANG TRỰC TUYẾN (REAL-TIME)
            </div>
            <div
              data-testid="online-count"
              style={{
                fontSize: '3rem',
                fontWeight: 800,
                color: '#FFFFFF',
                lineHeight: 1.05,
                margin: '6px 0 4px',
                fontFamily: tokens.typography.headingFamily,
              }}
            >
              {onlineCount}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#CBD5E1' }}>
              người dùng hoạt động trong 60s
            </div>
          </div>
        </div>
      </section>

      {error && <Alert tone="danger">{error}</Alert>}

      {/* 4 KPI Stat Cards */}
      <div className="admin-grid-4">
        <div className="ep-kpi-card">
          <div className="ep-kpi-top">
            <span className="ep-kpi-label">TỔNG NGƯỜI DÙNG</span>
            <span className="ep-kpi-icon ep-kpi-icon--indigo">👥</span>
          </div>
          <div className="ep-kpi-value">{totalUsers}</div>
          <div className="ep-kpi-sub">
            Hoạt động: {activeUsers} · Chờ duyệt: {kpis.pendingUsers ?? 0} · Khóa: {kpis.suspendedUsers ?? 0}
          </div>
        </div>

        <div className="ep-kpi-card">
          <div className="ep-kpi-top">
            <span className="ep-kpi-label">TÀI KHOẢN HOẠT ĐỘNG</span>
            <span className="ep-kpi-icon ep-kpi-icon--emerald">✓</span>
          </div>
          <div className="ep-kpi-value" style={{ color: tokens.colors.success }}>
            {activeUsers}
            <span style={{ fontSize: '0.95rem', fontWeight: 600, color: tokens.colors.muted }}> ({activePct}%)</span>
          </div>
          <div className="ep-kpi-sub">
            {kpis.pendingUsers ? `${kpis.pendingUsers} tài khoản đang chờ duyệt` : 'Không có tài khoản chờ duyệt'}
          </div>
        </div>

        <div className="ep-kpi-card">
          <div className="ep-kpi-top">
            <span className="ep-kpi-label">ĐĂNG KÝ MỚI (7 NGÀY)</span>
            <span className="ep-kpi-icon ep-kpi-icon--sky">✦</span>
          </div>
          <div className="ep-kpi-value" style={{ color: tokens.colors.primary }}>
            {kpis.newUsersLast7Days ?? 0}
          </div>
          <div className="ep-kpi-sub">Tổng lượt làm bài: {kpis.totalAttempts ?? 0}</div>
        </div>

        <div className="ep-kpi-card">
          <div className="ep-kpi-top">
            <span className="ep-kpi-label">ĐIỂM THI THỬ TB</span>
            <span className="ep-kpi-icon ep-kpi-icon--amber">★</span>
          </div>
          <div className="ep-kpi-value" style={{ color: tokens.colors.accent }}>
            {kpis.avgMockScore ?? 0}
            <span style={{ fontSize: '0.95rem', fontWeight: 600, color: tokens.colors.muted }}> / 60</span>
          </div>
          <div className="ep-kpi-sub">{kpis.totalMockAttempts ?? 0} bài thi thử đã nộp</div>
        </div>
      </div>

      {/* Live Online Users Table */}
      <Card
        title="Người dùng đang trực tuyến"
        subtitle={`Danh sách ${onlineUsers.length} người dùng hoạt động trong 60 giây gần nhất`}
        actions={
          <Link to="/users" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
            Quản lý toàn bộ học viên →
          </Link>
        }
      >
        <Table
          columns={onlineColumns}
          rows={onlineUsers}
          rowKey="userId"
          emptyText="Hiện chưa có người dùng nào trực tuyến."
        />
      </Card>

      {/* Compact 2-Column 5-Stage Progress Overview */}
      <Card
        title="Tiến độ Lộ trình 5 Giai đoạn B1"
        subtitle="Tỷ lệ hoàn thành trung bình và số sinh viên đạt chuẩn (≥ 70%) theo từng giai đoạn"
      >
        {stageStats.length === 0 ? (
          <div style={{ color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            {loading ? 'Đang tải thống kê tiến độ...' : 'Chưa có dữ liệu thống kê giai đoạn.'}
          </div>
        ) : (
          <div className="admin-stage-grid">
            {stageStats.map((stage) => (
              <div key={stage.stageOrder} className="admin-stage-item">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <span className="admin-stage-num">{stage.stageOrder}</span>
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: tokens.colors.text,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={stage.stageTitle}
                    >
                      {stage.stageTitle}
                    </span>
                  </div>
                  <Badge tone={stage.avgCompletionPct >= 70 ? 'success' : 'info'}>
                    Đạt chuẩn: {stage.passedUsersCount} SV
                  </Badge>
                </div>
                <ProgressBar
                  value={stage.avgCompletionPct}
                  label={`Hoàn thành trung bình`}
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
