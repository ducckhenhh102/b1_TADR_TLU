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

  const overallPct = Math.min(100, Math.max(0, data?.overallCompletionPct ?? 0));
  const ringCircumference = 2 * Math.PI * 35;
  const ringOffset = ringCircumference * (1 - overallPct / 100);
  const nextStage = stages.find((s) => !s.passed) || stages[0];
  const nextStagePath = nextStage?.order === 5 ? '/mock-exams' : `/stages/${nextStage?.order ?? 1}`;

  return (
    <div style={{ display: 'grid', gap: '26px' }}>
      <section
        className="ep-hero"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          gap: '24px',
          alignItems: 'center',
        }}
      >
        <div>
          <div className="ep-hero-pill">
            ✨ Lộ trình Chuẩn đầu ra B1 • Đại học Thủy Lợi (ĐHCQ)
          </div>
          <h1 style={{ margin: '0 0 8px 0', fontSize: '1.85rem', lineHeight: 1.24, color: '#FFFFFF' }}>
            Xin chào, {user?.fullName || 'Sinh viên TLU'}
          </h1>
          <p style={{ margin: '0 0 20px 0', color: '#CBD5E1', maxWidth: '580px', fontSize: '0.95rem' }}>
            Theo dõi tiến độ ôn tập chuẩn đầu ra Tiếng Anh B1 Đại học Thủy Lợi theo 5 chặng, luyện tập từng kỹ năng và thi thử 75 phút chuẩn phòng thi.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to={nextStagePath}>
              <Button variant="emerald" size="md">
                ▶ {nextStage ? `Tiếp tục: Chặng ${nextStage.order}` : 'Bắt đầu ôn tập'} →
              </Button>
            </Link>
            <Link to="/mock-exams">
              <Button
                variant="secondary"
                size="md"
                style={{
                  background: 'rgba(255, 255, 255, 0.14)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                }}
              >
                📝 Phòng thi thử 75 phút
              </Button>
            </Link>
            <Link to="/speaking">
              <Button
                variant="secondary"
                size="md"
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  color: '#E2E8F0',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                }}
              >
                🎙️ Luyện Nói 10 chủ đề
              </Button>
            </Link>
          </div>
        </div>

        <div
          style={{
            background: 'rgba(255, 255, 255, 0.1)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '18px',
            padding: '16px 22px',
            textAlign: 'center',
          }}
        >
          <svg width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">
            <circle cx="43" cy="43" r="35" stroke="rgba(255,255,255,0.2)" strokeWidth="8" fill="none" />
            <circle
              cx="43"
              cy="43"
              r="35"
              stroke="#38BDF8"
              strokeWidth="8"
              fill="none"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              transform="rotate(-90 43 43)"
            />
            <text x="43" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="800">
              {overallPct}%
            </text>
          </svg>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#E2E8F0', marginTop: '4px' }}>
            Tiến độ Chặng 1–4
          </div>
        </div>
      </section>

      <section className="tlu-grid-4" aria-label="Thống kê tiến độ">
        <Card className="ep-card-hover">
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, fontWeight: 600, marginBottom: '6px' }}>
            Tiến độ tổng thể (Chặng 1–4)
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: tokens.colors.primary }}>
            {data?.overallCompletionPct ?? 0}%
          </div>
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, marginTop: '4px' }}>
            {data?.completedLessonsCount ?? 0} / {data?.totalLessonsCount ?? 0} bài hoàn thành
          </div>
        </Card>

        <Card className="ep-card-hover">
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, fontWeight: 600, marginBottom: '6px' }}>
            Câu sai chưa khắc phục
          </div>
          <div
            style={{
              fontSize: '1.75rem',
              fontWeight: 800,
              color: (data?.unresolvedWrongCount ?? 0) > 0 ? tokens.colors.warning : tokens.colors.success,
            }}
          >
            {data?.unresolvedWrongCount ?? 0}
          </div>
          <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>
            <Link to="/wrong-questions">Ôn lại ngay →</Link>
          </div>
        </Card>

        <Card className="ep-card-hover">
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, fontWeight: 600, marginBottom: '6px' }}>
            Đề thi thử 75 phút đã làm
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: tokens.colors.accent }}>
            {data?.mockExamsTaken ?? 0}
          </div>
          <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>
            <Link to="/mock-exams">Vào phòng thi thử →</Link>
          </div>
        </Card>

        <Card className="ep-card-hover">
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, fontWeight: 600, marginBottom: '6px' }}>
            Điểm thi thử trung bình
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: tokens.colors.text }}>
            {data?.averageMockScore ?? 0} <span style={{ fontSize: '0.9rem', color: tokens.colors.muted }}>/ 60</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: tokens.colors.muted, marginTop: '4px' }}>
            Mục tiêu đạt: ≥ 42 / 60
          </div>
        </Card>
      </section>

      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '16px', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: '0 0 4px 0', fontSize: '1.35rem' }}>Lộ trình 5 Chặng B1</h2>
            <p style={{ margin: 0, fontSize: '0.875rem', color: tokens.colors.muted }}>
              Hoàn thành ≥ 70% mỗi chặng để đạt chuẩn — bạn vẫn có thể chọn học trực tiếp từng phần bất kỳ.
            </p>
          </div>
          <Link to="/wrong-questions">
            <Button variant="secondary" size="sm">
              Sổ lỗi sai ({data?.unresolvedWrongCount ?? 0})
            </Button>
          </Link>
        </div>

        <div className="ep-timeline">
          {stages.map((stage) => {
            const targetPath = stage.order === 5 ? '/mock-exams' : `/stages/${stage.order}`;
            const isCurrent = nextStage && nextStage.id === stage.id;
            const itemClass = `ep-tl-item${stage.passed ? ' ep-tl-item--done' : isCurrent ? ' ep-tl-item--current' : ''}`;
            return (
              <div key={stage.id} className={itemClass}>
                <div className="ep-tl-dot" />
                <Card
                  className="ep-card-hover"
                  style={isCurrent ? { border: '1.5px solid #A5B4FC' } : undefined}
                  title={stage.title}
                  subtitle={stage.description}
                  actions={
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Badge tone={stage.passed ? 'success' : isCurrent ? 'info' : 'neutral'}>
                        {stage.passed ? '✓ Đạt chuẩn' : `Mục tiêu ${stage.passThreshold ?? 70}%`}
                      </Badge>
                      <Link to={targetPath}>
                        <Button variant={stage.order === 5 || isCurrent ? 'primary' : 'secondary'} size="sm">
                          {stage.order === 5 ? 'Vào thi thử →' : 'Học chặng này →'}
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
              </div>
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
