import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, ProgressBar, apiRequest, tokens } from '@tlu-b1/ui';

function formatDuration(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
}

const SECTION_LABELS = {
  ALL: 'Tất cả',
  LISTENING: 'Nghe hiểu',
  READING: 'Đọc hiểu',
  WRITING: 'Viết Part 1',
};

export default function MockExamResult() {
  const { attemptId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [data, setData] = useState(location.state?.result ?? null);
  const [loading, setLoading] = useState(!location.state?.result);
  const [error, setError] = useState('');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [openTranscriptPart, setOpenTranscriptPart] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(`/api/mock-exams/attempts/${attemptId}`)
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Không thể tải kết quả bài thi thử.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attemptId]);

  const filteredResults = useMemo(() => {
    const list = Array.isArray(data?.results) ? data.results : [];
    if (sectionFilter === 'ALL') return list;
    return list.filter((item) => item.section === sectionFilter);
  }, [data?.results, sectionFilter]);

  const availableTranscripts = useMemo(() => {
    const list = Array.isArray(data?.listeningTranscripts) ? data.listeningTranscripts : [];
    return list.filter((t) => typeof t.transcript === 'string' && t.transcript.trim().length > 0);
  }, [data?.listeningTranscripts]);

  if (loading && !data) {
    return (
      <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>
        Đang tải kết quả bài thi thử...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ display: 'grid', gap: '16px' }}>
        <Link to="/mock-exams">← Quay lại danh sách đề thi thử</Link>
        <Alert tone="danger">{error || 'Không tìm thấy kết quả lượt thi này.'}</Alert>
      </div>
    );
  }

  if (data.status === 'IN_PROGRESS' && data.attempt) {
    return (
      <div style={{ display: 'grid', gap: '16px' }}>
        <Link to="/mock-exams">← Quay lại danh sách đề thi thử</Link>
        <Card title="Bài thi vẫn đang diễn ra">
          <p style={{ marginTop: 0 }}>
            Lượt thi này chưa được nộp. Bạn đang ở phần <strong>{data.attempt.currentSection}</strong>.
          </p>
          <Button onClick={() => navigate(`/mock-exams/${data.attempt.mockExamId}/run`)}>
            Tiếp tục làm bài
          </Button>
        </Card>
      </div>
    );
  }

  const maxAutoScore = data.maxAutoScore || 60;
  const autoScore = data.autoScore ?? 0;
  const passed = Boolean(data.passed);
  const breakdown = data.sectionBreakdown || {
    listeningScore: 0,
    readingScore: 0,
    writingPart1Score: 0,
  };
  const wordCount = data.writingPart2WordCount ?? 0;
  const wordTone = wordCount >= 80 && wordCount <= 100 ? 'success' : 'warning';

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <Link to="/mock-exams" style={{ fontSize: tokens.typography.sizes.sm }}>
          ← Quay lại danh sách đề thi thử
        </Link>
        <Link to="/dashboard" style={{ fontSize: tokens.typography.sizes.sm }}>
          Về Lộ trình 5 chặng
        </Link>
      </div>

      {/* Overall Auto-graded Score Card */}
      <Card
        title={data.mockExamTitle || 'Kết quả bài thi thử 75 phút'}
        subtitle={`Thời gian làm bài: ${formatDuration(data.durationSeconds)} • Ngưỡng đạt Chặng 5: ≥ 42 / ${maxAutoScore} điểm tự chấm`}
        actions={
          passed ? (
            <Badge tone="success">Đạt chuẩn B1 (≥ 42/60)</Badge>
          ) : (
            <Badge tone="danger">Chưa đạt (&lt; 42/60)</Badge>
          )
        }
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px',
            marginBottom: '16px',
          }}
        >
          <div>
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
              Tổng điểm phần tự chấm
            </div>
            <div
              style={{
                fontSize: '2.25rem',
                fontWeight: tokens.typography.weights.bold,
                color: passed ? tokens.colors.success : tokens.colors.danger,
                lineHeight: 1.2,
              }}
            >
              {autoScore} / {maxAutoScore}
            </div>
          </div>

          <div style={{ flex: '1 1 280px' }}>
            <ProgressBar
              value={(autoScore / maxAutoScore) * 100}
              tone={passed ? 'success' : 'danger'}
              label="Tỷ lệ điểm phần tự chấm"
            />
          </div>
        </div>

        <div className="tlu-grid-4">
          <div
            style={{
              padding: '12px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.bg,
              border: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>Nghe hiểu</div>
            <div style={{ fontSize: tokens.typography.sizes.lg, fontWeight: tokens.typography.weights.bold }}>
              {breakdown.listeningScore} / 20
            </div>
          </div>

          <div
            style={{
              padding: '12px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.bg,
              border: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>Đọc hiểu</div>
            <div style={{ fontSize: tokens.typography.sizes.lg, fontWeight: tokens.typography.weights.bold }}>
              {breakdown.readingScore} / 30
            </div>
          </div>

          <div
            style={{
              padding: '12px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.bg,
              border: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>Viết Part 1</div>
            <div style={{ fontSize: tokens.typography.sizes.lg, fontWeight: tokens.typography.weights.bold }}>
              {breakdown.writingPart1Score} / 10
            </div>
          </div>

          <div
            style={{
              padding: '12px',
              borderRadius: tokens.radii.sm,
              backgroundColor: tokens.colors.warningSoft,
              border: '1px solid #FDE68A',
            }}
          >
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.warning }}>Viết Part 2 (Thư)</div>
            <div style={{ fontSize: tokens.typography.sizes.md, fontWeight: tokens.typography.weights.bold }}>
              20đ tự đối chiếu
            </div>
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
              {wordCount} từ
            </div>
          </div>
        </div>
      </Card>

      {/* Writing Part 2 Side-by-Side Self-Comparison */}
      {data.writingPart2Prompt && (
        <Card
          title="Đối chiếu Writing Part 2 — Viết thư B1 (20 điểm)"
          subtitle={data.writingPart2Prompt.explanation || 'Tự đối chiếu cấu trúc, nội dung đủ ý và độ dài 80–100 từ với bài mẫu.'}
          actions={<Badge tone={wordTone}>{wordCount} từ</Badge>}
        >
          {data.writingPart2Prompt.prompt && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: tokens.radii.sm,
                backgroundColor: tokens.colors.bg,
                border: `1px solid ${tokens.colors.border}`,
                marginBottom: '16px',
                whiteSpace: 'pre-wrap',
                fontSize: tokens.typography.sizes.sm,
              }}
            >
              <strong>Đề bài:</strong> {data.writingPart2Prompt.prompt}
            </div>
          )}

          <div className="tlu-grid-2">
            <div
              style={{
                padding: '14px',
                borderRadius: tokens.radii.sm,
                border: `1px solid ${tokens.colors.border}`,
                backgroundColor: tokens.colors.surface,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <strong>Bài viết của bạn</strong>
                <Badge tone={wordTone}>{wordCount} từ</Badge>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: tokens.typography.sizes.sm }}>
                {data.draftText && data.draftText.trim().length > 0
                  ? data.draftText
                  : 'Bạn chưa nhập nội dung cho phần viết thư.'}
              </div>
            </div>

            <div
              style={{
                padding: '14px',
                borderRadius: tokens.radii.sm,
                border: '1px solid #BBF7D0',
                backgroundColor: tokens.colors.successSoft,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <strong style={{ color: tokens.colors.success }}>Bài mẫu tham khảo (20đ)</strong>
                <Badge tone="success">Chuẩn B1 TLU</Badge>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: tokens.typography.sizes.sm }}>
                {data.writingPart2Prompt.modelAnswer || 'Chưa có bài mẫu cho đề này.'}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Listening Transcripts (only rendered for parts with non-empty transcript) */}
      {availableTranscripts.length > 0 && (
        <Card
          title="Transcript phần Nghe hiểu"
          subtitle="Xem lại nội dung bài nghe để kiểm tra các câu làm sai."
        >
          <div style={{ display: 'grid', gap: '10px' }}>
            {availableTranscripts.map((t) => {
              const isOpen = openTranscriptPart === t.partNumber;
              return (
                <div
                  key={`transcript-part-${t.partNumber}`}
                  style={{
                    border: `1px solid ${tokens.colors.border}`,
                    borderRadius: tokens.radii.sm,
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenTranscriptPart(isOpen ? null : t.partNumber)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 14px',
                      backgroundColor: tokens.colors.bg,
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: tokens.typography.weights.semibold,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>{t.title || `Listening Part ${t.partNumber}`}</span>
                    <span>{isOpen ? 'Ẩn transcript ▲' : 'Xem transcript ▼'}</span>
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        padding: '14px',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.65,
                        fontSize: tokens.typography.sizes.sm,
                        borderTop: `1px solid ${tokens.colors.border}`,
                      }}
                    >
                      {t.transcript}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Per-Question Detailed Review */}
      <Card
        title="Chi tiết đáp án & giải thích từng câu"
        subtitle={`Tổng số câu tự chấm: ${(data.results || []).length} câu`}
      >
        <div className="tlu-tab-bar" role="tablist">
          {Object.entries(SECTION_LABELS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={sectionFilter === key}
              className={`tlu-tab-btn ${sectionFilter === key ? 'tlu-tab-btn--active' : ''}`}
              onClick={() => setSectionFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gap: '12px' }}>
          {filteredResults.length === 0 ? (
            <p style={{ margin: 0, color: tokens.colors.muted }}>Không có câu hỏi trong mục này.</p>
          ) : (
            filteredResults.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: '14px',
                  borderRadius: tokens.radii.sm,
                  border: `1px solid ${item.isCorrect ? '#BBF7D0' : '#FECACA'}`,
                  backgroundColor: item.isCorrect ? tokens.colors.successSoft : tokens.colors.dangerSoft,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '12px',
                    marginBottom: '6px',
                    flexWrap: 'wrap',
                  }}
                >
                  <strong style={{ whiteSpace: 'pre-wrap' }}>
                    [{SECTION_LABELS[item.section] || item.section}] Câu {item.order}: {item.prompt}
                  </strong>
                  <Badge tone={item.isCorrect ? 'success' : 'danger'}>
                    {item.isCorrect ? `+${item.earnedPoints}đ` : `0 / ${item.points}đ`}
                  </Badge>
                </div>

                <div style={{ fontSize: tokens.typography.sizes.sm, display: 'grid', gap: '4px' }}>
                  <div>
                    <strong>Đáp án của bạn:</strong> {item.userAnswer || <em>(Bỏ trống)</em>}
                  </div>
                  <div>
                    <strong>Đáp án đúng:</strong>{' '}
                    {item.correctAnswer ||
                      (Array.isArray(item.acceptedAnswersJson) ? item.acceptedAnswersJson.join(' / ') : '—')}
                  </div>
                  {item.explanation && (
                    <div style={{ color: tokens.colors.muted, marginTop: '2px' }}>
                      <strong>Giải thích:</strong> {item.explanation}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
