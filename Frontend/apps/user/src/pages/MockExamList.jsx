import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, Card, ProgressBar, Table, apiRequest, tokens } from '@tlu-b1/ui';

function formatDuration(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MockExamList() {
  const navigate = useNavigate();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/api/mock-exams')
      .then((res) => {
        if (active) {
          setExams(Array.isArray(res?.mockExams) ? res.mockExams : []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Không thể tải danh sách đề thi thử.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>
        Đang tải danh sách đề thi thử 75 phút...
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <Link to="/dashboard" style={{ fontSize: tokens.typography.sizes.sm }}>
        ← Quay lại Lộ trình 5 chặng
      </Link>

      <Card
        title="Chặng 5: Phòng thi thử 75 phút Chuẩn đầu ra B1 TLU"
        subtitle="Mô phỏng nghiêm ngặt cấu trúc bài thi Viết 3 kỹ năng của Trường Đại học Thủy Lợi."
        actions={<Badge tone="info">Đạt chuẩn ≥ 42 / 60 điểm tự chấm</Badge>}
      >
        <div className="tlu-grid-3" style={{ marginBottom: '16px' }}>
          <div
            style={{
              padding: '14px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.primarySoft,
              border: '1px solid #BFDBFE',
            }}
          >
            <div style={{ fontWeight: tokens.typography.weights.semibold, color: tokens.colors.primaryDark }}>
              1. Nghe hiểu (Listening) — 15 phút
            </div>
            <div style={{ fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted, marginTop: '4px' }}>
              20 điểm tự chấm (15 câu). Mỗi file audio chỉ được nghe tối đa <strong>2 lần</strong>, không có thanh tua.
            </div>
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.accentSoft,
              border: '1px solid #99F6E4',
            }}
          >
            <div style={{ fontWeight: tokens.typography.weights.semibold, color: tokens.colors.accent }}>
              2. Đọc hiểu (Reading) — 30 phút
            </div>
            <div style={{ fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted, marginTop: '4px' }}>
              30 điểm tự chấm (30 câu, Parts 1–4). Tự động chuyển phần khi hết giờ.
            </div>
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.warningSoft,
              border: '1px solid #FDE68A',
            }}
          >
            <div style={{ fontWeight: tokens.typography.weights.semibold, color: tokens.colors.warning }}>
              3. Viết (Writing) — 30 phút
            </div>
            <div style={{ fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted, marginTop: '4px' }}>
              30 điểm (Part 1: 10đ tự chấm + Part 2: 20đ viết thư 80–100 từ tự đối chiếu bài mẫu).
            </div>
          </div>
        </div>

        <Alert tone="warning" title="Quy chế phòng thi thử nghiêm ngặt">
          <ul style={{ margin: '6px 0 0 18px', padding: 0, lineHeight: 1.6 }}>
            <li>
              Tổng điểm bài thi: <strong>80 điểm</strong> (phần tự chấm tối đa <strong>60 điểm</strong>, cần đạt{' '}
              <strong>≥ 42 / 60</strong> để hoàn thành Chặng 5).
            </li>
            <li>
              Các phần thi mở tuần tự: <strong>Nghe → Đọc → Viết</strong>. Khi đã chuyển sang phần tiếp theo hoặc hết
              thời gian phần hiện tại, bạn <strong>không thể quay lại</strong> phần trước.
            </li>
            <li>
              Nếu tải lại trang giữa giờ thi, hệ thống sẽ tự động khôi phục đúng phần đang làm và thời gian còn lại
              theo đồng hồ máy chủ.
            </li>
          </ul>
        </Alert>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      {exams.length === 0 && !error ? (
        <Card>
          <p style={{ margin: 0, color: tokens.colors.muted }}>Chưa có đề thi thử nào được mở.</p>
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {exams.map((exam) => {
            const maxAuto = exam.maxAutoScore || 60;
            const bestScore = exam.bestAutoScore;
            const bestPct = bestScore !== null && bestScore !== undefined ? (bestScore / maxAuto) * 100 : 0;
            const hasActive = Boolean(exam.activeAttemptId);
            const recentAttempts = Array.isArray(exam.recentAttempts) ? exam.recentAttempts : [];

            return (
              <Card
                key={exam.id}
                title={exam.title}
                subtitle={`Thời lượng ${exam.durationMinutes || 75} phút • Tổng ${exam.totalPoints || 80} điểm (${maxAuto}đ tự chấm + 20đ viết thư đối chiếu)`}
                actions={
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {hasActive && <Badge tone="warning">Đang thi dở</Badge>}
                    {exam.passed ? (
                      <Badge tone="success">Đạt ≥ 42/60</Badge>
                    ) : bestScore !== null && bestScore !== undefined ? (
                      <Badge tone="danger">Chưa đạt (&lt; 42/60)</Badge>
                    ) : (
                      <Badge tone="neutral">Chưa thi</Badge>
                    )}
                  </div>
                }
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '16px',
                    marginBottom: recentAttempts.length > 0 ? '16px' : 0,
                  }}
                >
                  <div style={{ flex: '1 1 280px', display: 'grid', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: tokens.typography.sizes.sm }}>
                      <span>
                        Điểm cao nhất:{' '}
                        <strong>
                          {bestScore !== null && bestScore !== undefined ? `${bestScore} / ${maxAuto}` : `— / ${maxAuto}`}
                        </strong>
                      </span>
                      <span>
                        Số lượt đã nộp: <strong>{exam.attemptsCount ?? 0}</strong>
                      </span>
                    </div>
                    <ProgressBar
                      value={bestPct}
                      tone={exam.passed ? 'success' : bestScore !== null ? 'warning' : 'neutral'}
                      label="Tỷ lệ điểm tự chấm cao nhất"
                    />
                  </div>

                  <div>
                    <Button
                      variant={hasActive ? 'secondary' : 'primary'}
                      size="lg"
                      onClick={() => navigate(`/mock-exams/${exam.id}/run`)}
                    >
                      {hasActive ? 'Tiếp tục làm bài' : 'Bắt đầu thi'}
                    </Button>
                  </div>
                </div>

                {recentAttempts.length > 0 && (
                  <div style={{ marginTop: '12px' }}>
                    <div
                      style={{
                        fontSize: tokens.typography.sizes.sm,
                        fontWeight: tokens.typography.weights.semibold,
                        marginBottom: '8px',
                        color: tokens.colors.muted,
                      }}
                    >
                      Lịch sử các lượt thi gần đây
                    </div>
                    <Table
                      rowKey="id"
                      rows={recentAttempts}
                      columns={[
                        {
                          key: 'submittedAt',
                          header: 'Thời gian nộp bài',
                          render: (row) => formatDateTime(row.submittedAt),
                        },
                        {
                          key: 'autoScore',
                          header: 'Điểm tự chấm',
                          render: (row) => (
                            <strong>
                              {row.autoScore} / {row.maxAutoScore || 60}
                            </strong>
                          ),
                        },
                        {
                          key: 'passed',
                          header: 'Kết quả',
                          render: (row) =>
                            row.passed ? (
                              <Badge tone="success">Đạt (≥ 42/60)</Badge>
                            ) : (
                              <Badge tone="danger">Chưa đạt</Badge>
                            ),
                        },
                        {
                          key: 'durationSeconds',
                          header: 'Thời gian làm',
                          render: (row) => formatDuration(row.durationSeconds),
                        },
                        {
                          key: 'action',
                          header: '',
                          align: 'right',
                          render: (row) => (
                            <Link to={`/mock-exams/attempts/${row.id}`}>Xem chi tiết →</Link>
                          ),
                        },
                      ]}
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
