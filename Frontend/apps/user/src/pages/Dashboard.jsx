import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  ProgressBar,
  Table,
  apiRequest,
  tokens,
  useAuth,
} from '@tlu-b1/ui';

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/api/roadmap/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải dữ liệu lộ trình.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải bảng điều khiển lộ trình...</div>;
  }

  if (error) {
    return <Alert tone="danger" title="Lỗi tải dữ liệu">{error}</Alert>;
  }

  const stages = data?.stagesSummary ?? [];
  const recentAttempts = data?.recentAttempts ?? [];

  const attemptColumns = [
    {
      key: 'title',
      header: 'Bài học / Đề thi',
      render: (row) => row.lesson?.title || row.mockExam?.title || row.mode,
    },
    {
      key: 'score',
      header: 'Điểm số',
      render: (row) =>
        row.maxAutoScore != null
          ? `${row.autoScore ?? 0} / ${row.maxAutoScore}`
          : 'Tự luyện',
    },
    {
      key: 'submittedAt',
      header: 'Thời gian nộp',
      render: (row) => formatDateTime(row.submittedAt),
    },
  ];

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: '0 0 6px 0', fontSize: '1.6rem' }}>
            Xin chào, {user?.fullName || 'Sinh viên TLU'}
          </h1>
          <p style={{ margin: 0, color: tokens.colors.muted }}>
            Theo dõi tiến độ ôn tập chuẩn đầu ra Tiếng Anh B1 Đại học Thủy Lợi theo 5 chặng.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link to="/wrong-questions">
            <Button variant="secondary" size="sm">
              Sổ lỗi sai ({data?.unresolvedWrongCount ?? 0})
            </Button>
          </Link>
          <Link to="/speaking">
            <Button variant="primary" size="sm">
              Luyện Nói 10 chủ đề
            </Button>
          </Link>
        </div>
      </div>

      <section className="tlu-grid-4" aria-label="Thống kê tiến độ">
        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginBottom: '6px' }}>
            Tiến độ tổng thể (Chặng 1–4)
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: tokens.colors.primary }}>
            {data?.overallCompletionPct ?? 0}%
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '4px' }}>
            {data?.completedLessonsCount ?? 0} / {data?.totalLessonsCount ?? 0} bài hoàn thành
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginBottom: '6px' }}>
            Câu sai chưa khắc phục
          </div>
          <div
            style={{
              fontSize: '1.75rem',
              fontWeight: 700,
              color: (data?.unresolvedWrongCount ?? 0) > 0 ? tokens.colors.warning : tokens.colors.success,
            }}
          >
            {data?.unresolvedWrongCount ?? 0}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, marginTop: '4px' }}>
            <Link to="/wrong-questions">Ôn lại ngay →</Link>
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginBottom: '6px' }}>
            Đề thi thử 75 phút đã làm
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: tokens.colors.accent }}>
            {data?.mockExamsTaken ?? 0}
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, marginTop: '4px' }}>
            <Link to="/mock-exams">Vào phòng thi thử →</Link>
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginBottom: '6px' }}>
            Điểm thi thử trung bình
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: tokens.colors.text }}>
            {data?.averageMockScore ?? 0} <span style={{ fontSize: '0.9rem', color: tokens.colors.muted }}>/ 70</span>
          </div>
          <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '4px' }}>
            Mục tiêu đạt: ≥ 42 / 70
          </div>
        </Card>
      </section>

      <section>
        <h2 style={{ margin: '0 0 14px 0', fontSize: '1.25rem' }}>Lộ trình 5 Chặng B1</h2>
        <div style={{ display: 'grid', gap: '14px' }}>
          {stages.map((stage) => {
            const targetPath = stage.order === 5 ? '/mock-exams' : `/stages/${stage.order}`;
            return (
              <Card
                key={stage.id}
                title={stage.title}
                subtitle={stage.description}
                actions={
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Badge tone={stage.passed ? 'success' : 'info'}>
                      {stage.passed ? 'Đạt chuẩn' : `Mục tiêu ${stage.passThreshold ?? 70}%`}
                    </Badge>
                    <Link to={targetPath}>
                      <Button variant={stage.order === 5 ? 'primary' : 'secondary'} size="sm">
                        {stage.order === 5 ? 'Vào thi thử' : 'Học chặng này'}
                      </Button>
                    </Link>
                  </div>
                }
              >
                <ProgressBar
                  value={stage.completionPct ?? 0}
                  label={`${stage.completedLessons ?? 0} / ${stage.totalLessons ?? 0} ${stage.order === 5 ? 'đề đạt' : 'bài hoàn thành'}`}
                  tone={stage.passed ? 'success' : 'info'}
                />
              </Card>
            );
          })}
        </div>
      </section>

      <Card title="Lịch sử luyện tập gần đây" subtitle="10 lần nộp bài gần nhất của bạn">
        <Table
          columns={attemptColumns}
          rows={recentAttempts}
          emptyText="Bạn chưa có lượt luyện tập nào. Hãy bắt đầu từ Chặng 1!"
        />
      </Card>
    </div>
  );
}
