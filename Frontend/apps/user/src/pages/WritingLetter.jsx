import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, TimerDisplay, apiRequest, tokens } from '@tlu-b1/ui';

const DEFAULT_DURATION_SECONDS = 30 * 60;

const PHRASE_GUIDE = [
  {
    group: '1. Mở đầu thư (Greeting & Opening)',
    items: [
      'Dear [Name], / Hi [Name],',
      'Thanks for your letter. It was great to hear from you!',
      'I hope you and your family are doing well.',
    ],
  },
  {
    group: '2. Trả lời các ý chính (Main Body)',
    items: [
      'Personally, I prefer ... because ...',
      'My favourite place/activity is ...',
      'What I like most about it is that ...',
    ],
  },
  {
    group: '3. Kết thư (Closing & Sign-off)',
    items: [
      'I have to go now. Write back soon and tell me your news!',
      'Best wishes, / Take care, / Love,',
      '[Your Name]',
    ],
  },
];

function countWords(text) {
  const trimmed = String(text ?? '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export default function WritingLetter({ lessonId: propLessonId, initialData = null }) {
  const params = useParams();
  const lessonId = propLessonId || params.lessonId;

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');

  const [selectedPromptIdx, setSelectedPromptIdx] = useState(0);
  const [draftText, setDraftText] = useState(initialData?.lastDraftText ?? '');
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DURATION_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);

  const [showGuide, setShowGuide] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setDraftText(initialData.lastDraftText ?? '');
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    apiRequest(`/api/lessons/${lessonId}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setDraftText(res?.lastDraftText ?? '');
        setError('');
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải bài luyện viết thư.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lessonId, initialData]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const wordCount = useMemo(() => countWords(draftText), [draftText]);
  const targetMin = data?.lesson?.metadataJson?.targetWordCount?.min ?? 80;
  const targetMax = data?.lesson?.metadataJson?.targetWordCount?.max ?? 100;
  const isWordCountOptimal = wordCount >= targetMin && wordCount <= targetMax;
  const wordTone = isWordCountOptimal ? 'success' : 'warning';

  async function handleSaveDraft() {
    setSaving(true);
    setError('');
    setSaveMessage('');
    try {
      const elapsed = DEFAULT_DURATION_SECONDS - secondsLeft;
      const res = await apiRequest(`/api/practice/${lessonId}/draft`, {
        method: 'POST',
        body: {
          draftText,
          durationSeconds: Math.max(0, elapsed),
        },
      });
      setSaveMessage(`Đã lưu bài viết thành công (${res?.wordCount ?? wordCount} từ)!`);
    } catch (err) {
      setError(err?.message || 'Không thể lưu bài viết. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải bài luyện viết thư...</div>;
  }

  if (error && !data) {
    return <Alert tone="danger">{error}</Alert>;
  }

  const lesson = data?.lesson;
  const prompts = Array.isArray(lesson?.metadataJson?.prompts) ? lesson.metadataJson.prompts : [];
  const activePrompt = prompts[selectedPromptIdx] || null;
  const stageOrder = lesson?.stage?.order ?? 4;

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <Link to={`/stages/${stageOrder}`} style={{ fontSize: tokens.typography.sizes.sm }}>
        ← Quay lại Chặng {stageOrder}
      </Link>

      <Card
        title={lesson?.title || 'Luyện viết thư B1 (Writing Part 2)'}
        subtitle={`Mục tiêu độ dài: ${targetMin}–${targetMax} từ · Thời gian khuyến nghị: 30 phút`}
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <TimerDisplay seconds={secondsLeft} label="Thời gian" warningThreshold={300} dangerThreshold={60} />
            <Button size="sm" variant="secondary" onClick={() => setTimerRunning((r) => !r)}>
              {timerRunning ? 'Tạm dừng' : 'Bắt đầu bấm giờ'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(DEFAULT_DURATION_SECONDS);
              }}
            >
              Đặt lại
            </Button>
          </div>
        }
      >
        {prompts.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
            {prompts.map((p, idx) => (
              <Button
                key={p.id ?? idx}
                size="sm"
                variant={idx === selectedPromptIdx ? 'primary' : 'secondary'}
                onClick={() => setSelectedPromptIdx(idx)}
              >
                {p.title || `Đề ${idx + 1}`}
              </Button>
            ))}
          </div>
        )}

        {activePrompt && (
          <div
            style={{
              padding: '14px',
              backgroundColor: tokens.colors.primarySoft,
              border: '1px solid #BFDBFE',
              borderRadius: tokens.radii.md,
              marginBottom: '16px',
              whiteSpace: 'pre-wrap',
            }}
          >
            <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '6px', color: tokens.colors.primaryDark }}>
              {activePrompt.title}
            </div>
            <div style={{ fontSize: '0.95rem' }}>{activePrompt.prompt}</div>
          </div>
        )}

        <div style={{ marginBottom: '14px' }}>
          <Button variant="secondary" size="sm" onClick={() => setShowGuide((g) => !g)}>
            {showGuide ? 'Ẩn khung mẫu câu gợi ý' : 'Xem khung mẫu câu gợi ý (Phrase Guide)'}
          </Button>
          {showGuide && (
            <div
              style={{
                marginTop: '10px',
                padding: '14px',
                borderRadius: tokens.radii.sm,
                backgroundColor: tokens.colors.bg,
                border: `1px solid ${tokens.colors.border}`,
                display: 'grid',
                gap: '10px',
              }}
            >
              {PHRASE_GUIDE.map((section) => (
                <div key={section.group}>
                  <div style={{ fontWeight: tokens.typography.weights.semibold, fontSize: '0.9rem' }}>
                    {section.group}
                  </div>
                  <ul style={{ margin: '4px 0 0 0', paddingLeft: '18px', fontSize: '0.875rem', color: tokens.colors.muted }}>
                    {section.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <Alert tone="danger" style={{ marginBottom: '12px' }}>
            {error}
          </Alert>
        )}
        {saveMessage && (
          <Alert tone="success" style={{ marginBottom: '12px' }}>
            {saveMessage}
          </Alert>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
          <label htmlFor="letter-draft-textarea" className="tlu-label" style={{ marginBottom: 0 }}>
            Nội dung bức thư
          </label>
          <Badge data-testid="word-count-badge" data-tone={wordTone} tone={wordTone}>
            {wordCount} từ ({isWordCountOptimal ? 'Đạt chuẩn 80–100 từ' : wordCount < targetMin ? `Cần thêm ít nhất ${targetMin - wordCount} từ` : `Vượt quá ${wordCount - targetMax} từ`})
          </Badge>
        </div>

        <textarea
          id="letter-draft-textarea"
          className="tlu-textarea"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder="Dear Amber,&#10;Thanks for your letter..."
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', flexWrap: 'wrap', gap: '10px' }}>
          {activePrompt?.modelAnswer ? (
            <Button variant="secondary" onClick={() => setShowModel((m) => !m)}>
              {showModel ? 'Ẩn bài mẫu' : 'So sánh với bài mẫu'}
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={handleSaveDraft} loading={saving}>
            Lưu bài viết
          </Button>
        </div>

        {showModel && activePrompt?.modelAnswer && (
          <div className="tlu-grid-2" style={{ marginTop: '20px' }}>
            <div
              style={{
                padding: '14px',
                borderRadius: tokens.radii.md,
                border: `1px solid ${tokens.colors.border}`,
                backgroundColor: tokens.colors.bg,
                whiteSpace: 'pre-wrap',
              }}
            >
              <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '8px' }}>
                Bài viết của bạn ({wordCount} từ)
              </div>
              <div style={{ fontSize: '0.9rem' }}>{draftText || '(Chưa có nội dung)'}</div>
            </div>
            <div
              style={{
                padding: '14px',
                borderRadius: tokens.radii.md,
                border: `1px solid #BBF7D0`,
                backgroundColor: tokens.colors.successSoft,
                whiteSpace: 'pre-wrap',
              }}
            >
              <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '8px', color: tokens.colors.success }}>
                Bài thư mẫu tham khảo
              </div>
              <div style={{ fontSize: '0.9rem' }}>{activePrompt.modelAnswer}</div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
