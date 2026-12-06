import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, apiRequest, tokens } from '@tlu-b1/ui';
import SignNoticeCard from '../components/SignNoticeCard.jsx';

function extractOptionValue(option) {
  if (typeof option === 'object' && option !== null) {
    return String(option.key ?? option.value ?? option.label ?? '');
  }
  const str = String(option ?? '').trim();
  const match = str.match(/^([A-Z])(?:\.|\)|:|\s|$)/);
  return match ? match[1] : str;
}

export default function WrongNotebook() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [retryResults, setRetryResults] = useState({});
  const [summaryNotice, setSummaryNotice] = useState('');

  async function loadWrongQuestions() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/practice/wrong-questions');
      setItems(res?.wrongQuestions ?? []);
      setError('');
    } catch (err) {
      setError(err?.message || 'Không thể tải sổ lỗi sai.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWrongQuestions();
  }, []);

  async function handleRetrySubmit() {
    const filledAnswers = Object.fromEntries(
      Object.entries(answers).filter(([, v]) => String(v ?? '').trim().length > 0),
    );
    if (Object.keys(filledAnswers).length === 0) {
      setError('Vui lòng trả lời ít nhất một câu trước khi kiểm tra.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSummaryNotice('');
    try {
      const res = await apiRequest('/api/practice/wrong-questions/retry', {
        method: 'POST',
        body: { answers: filledAnswers },
      });
      const nextMap = { ...retryResults };
      let resolvedNow = 0;
      for (const r of res?.results ?? []) {
        nextMap[r.questionId] = r;
        if (r.resolved) resolvedNow += 1;
      }
      setRetryResults(nextMap);
      setSummaryNotice(
        `Đã khắc phục thành công ${resolvedNow} câu! Còn lại ${res?.remainingWrongCount ?? 0} câu chưa khắc phục.`,
      );
    } catch (err) {
      setError(err?.message || 'Không thể gửi bài làm lại.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải sổ lỗi sai...</div>;
  }

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <Link to="/dashboard" style={{ fontSize: tokens.typography.sizes.sm }}>
        ← Quay lại Lộ trình
      </Link>

      <Card
        title="Sổ lỗi sai (Wrong Question Notebook)"
        subtitle={`Bạn hiện có ${items.length} câu hỏi cần ôn lại để khắc phục.`}
        actions={
          items.length > 0 && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button variant="secondary" size="sm" onClick={loadWrongQuestions}>
                Làm mới danh sách
              </Button>
              <Button size="sm" onClick={handleRetrySubmit} loading={submitting}>
                Kiểm tra câu đã làm
              </Button>
            </div>
          )
        }
      >
        {error && (
          <Alert tone="danger" style={{ marginBottom: '14px' }}>
            {error}
          </Alert>
        )}
        {summaryNotice && (
          <Alert tone="success" style={{ marginBottom: '14px' }}>
            {summaryNotice}
          </Alert>
        )}

        {items.length === 0 ? (
          <Alert tone="success" title="Tuyệt vời!">
            Bạn không còn câu sai nào chưa khắc phục. Hãy tiếp tục luyện tập hoặc làm đề thi thử 75 phút!
          </Alert>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {items.map((item) => {
              const q = item.question;
              const options = Array.isArray(q?.optionsJson) ? q.optionsJson : [];
              const res = retryResults[item.questionId];

              return (
                <div
                  key={item.id}
                  style={{
                    padding: '16px',
                    border: `1px solid ${
                      res ? (res.isCorrect ? tokens.colors.success : tokens.colors.danger) : tokens.colors.border
                    }`,
                    borderRadius: tokens.radii.md,
                    backgroundColor: tokens.colors.surface,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <Badge tone="info">{item.lesson?.title || 'Bài luyện tập'}</Badge>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <Badge tone="warning">Sai {item.wrongCount} lần</Badge>
                      {res && (
                        <Badge tone={res.isCorrect ? 'success' : 'danger'}>
                          {res.isCorrect ? 'Đã khắc phục' : 'Vẫn chưa đúng'}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {item.passage?.audioUrl && (
                    <div style={{ marginBottom: '10px' }}>
                      <audio controls src={item.passage.audioUrl} style={{ width: '100%' }} />
                    </div>
                  )}

                  {item.passage?.content && (
                    <div
                      style={{
                        padding: '10px',
                        backgroundColor: tokens.colors.bg,
                        borderRadius: tokens.radii.sm,
                        fontSize: '0.85rem',
                        color: tokens.colors.muted,
                        marginBottom: '10px',
                        maxHeight: '160px',
                        overflowY: 'auto',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {item.passage.content}
                    </div>
                  )}

                  {q?.mediaUrl && (
                    <div style={{ marginBottom: '10px' }}>
                      <img
                        src={q.mediaUrl}
                        alt={`Minh họa câu ${q.order ?? ''}`}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '260px',
                          borderRadius: tokens.radii.sm,
                          border: `1px solid ${tokens.colors.border}`,
                        }}
                      />
                    </div>
                  )}

                  {q?.partType === 'READING_PART_2' ? (
                    <SignNoticeCard prompt={q?.prompt} />
                  ) : (
                    <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '10px', whiteSpace: 'pre-wrap' }}>
                      {q?.prompt}
                    </div>
                  )}

                  {options.length > 0 ? (
                    <div style={{ display: 'grid', gap: '6px' }}>
                      {options.map((opt, idx) => {
                        const val = extractOptionValue(opt);
                        const selected = answers[item.questionId] === val;
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`tlu-option-btn ${selected ? 'tlu-option-btn--selected' : ''}`}
                            onClick={() => setAnswers((prev) => ({ ...prev, [item.questionId]: val }))}
                          >
                            {typeof opt === 'string' ? opt : opt.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      className="tlu-input"
                      value={answers[item.questionId] ?? ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [item.questionId]: e.target.value }))}
                      placeholder="Nhập lại câu trả lời đúng..."
                    />
                  )}

                  {res && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '10px',
                        borderRadius: tokens.radii.sm,
                        backgroundColor: res.isCorrect ? tokens.colors.successSoft : tokens.colors.dangerSoft,
                        fontSize: '0.875rem',
                      }}
                    >
                      <div>
                        <strong>Đáp án đúng:</strong> {res.correctAnswer}
                      </div>
                      {res.explanation && (
                        <div style={{ marginTop: '4px' }}>
                          <strong>Giải thích:</strong> {res.explanation}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
