import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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

function getOptionLabel(option) {
  if (typeof option === 'object' && option !== null) {
    return option.label ?? option.text ?? option.key ?? '';
  }
  return String(option ?? '');
}

function ListeningPassagePlayer({ lessonId, passage, transcript, submitted }) {
  const audioRef = useRef(null);
  const [speed, setSpeed] = useState(1);
  const [playCount, setPlayCount] = useState(0);
  const [activeTab, setActiveTab] = useState('audio');
  const [showInlineTranscript, setShowInlineTranscript] = useState(false);
  const [fetchedTranscript, setFetchedTranscript] = useState(undefined);
  const [loadingTranscript, setLoadingTranscript] = useState(false);
  const [transcriptError, setTranscriptError] = useState('');

  const resolvedTranscript =
    typeof transcript === 'string' && transcript.trim().length > 0
      ? transcript
      : fetchedTranscript;
  const hasTranscript = submitted && typeof transcript === 'string' && transcript.trim().length > 0;

  useEffect(() => {
    if (!hasTranscript && activeTab === 'transcript') {
      setActiveTab('audio');
    }
  }, [hasTranscript, activeTab]);

  async function handleToggleInlineTranscript() {
    if (showInlineTranscript) {
      setShowInlineTranscript(false);
      return;
    }

    setShowInlineTranscript(true);
    if (resolvedTranscript !== undefined || !lessonId) {
      return;
    }

    setLoadingTranscript(true);
    setTranscriptError('');
    try {
      const res = await apiRequest(`/api/lessons/${lessonId}/passages/${passage.id}/transcript`);
      setFetchedTranscript(res?.transcript ?? null);
    } catch (err) {
      setTranscriptError(err?.message || 'Không thể tải lời bài nghe.');
    } finally {
      setLoadingTranscript(false);
    }
  }

  function handleSpeedChange(nextSpeed) {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  }

  function handlePlay() {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }

  function handleEnded() {
    setPlayCount((c) => c + 1);
  }

  const maxPlays = passage.maxPlays ?? 2;

  return (
    <div
      style={{
        backgroundColor: tokens.colors.bg,
        border: `1px solid ${tokens.colors.border}`,
        borderRadius: tokens.radii.md,
        padding: '14px',
        marginBottom: '16px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <div style={{ fontWeight: tokens.typography.weights.semibold }}>{passage.title}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Badge tone={playCount >= maxPlays ? 'warning' : 'info'}>
            Lượt nghe: {playCount} / {maxPlays}
          </Badge>
          <div style={{ display: 'inline-flex', gap: '4px' }} aria-label="Tốc độ phát">
            {[0.85, 1, 1.25].map((rate) => (
              <Button
                key={rate}
                size="sm"
                variant={speed === rate ? 'primary' : 'secondary'}
                onClick={() => handleSpeedChange(rate)}
                style={{ padding: '4px 8px' }}
              >
                {rate}x
              </Button>
            ))}
          </div>
        </div>
      </div>

      {hasTranscript && (
        <div className="tlu-tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audio'}
            className={`tlu-tab-btn ${activeTab === 'audio' ? 'tlu-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('audio')}
          >
            Audio &amp; Hướng dẫn
          </button>
          <button
            type="button"
            role="tab"
            data-testid={`transcript-tab-${passage.id}`}
            aria-selected={activeTab === 'transcript'}
            className={`tlu-tab-btn ${activeTab === 'transcript' ? 'tlu-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('transcript')}
          >
            Transcript
          </button>
        </div>
      )}

      {activeTab === 'transcript' && hasTranscript ? (
        <div
          data-testid={`transcript-panel-${passage.id}`}
          style={{
            whiteSpace: 'pre-wrap',
            fontSize: '0.9rem',
            lineHeight: 1.65,
            backgroundColor: tokens.colors.surface,
            padding: '12px',
            borderRadius: tokens.radii.sm,
            border: `1px solid ${tokens.colors.border}`,
            maxHeight: '320px',
            overflowY: 'auto',
          }}
        >
          {transcript}
        </div>
      ) : (
        <div>
          {passage.content && (
            <p style={{ margin: '0 0 10px 0', fontSize: '0.9rem', color: tokens.colors.muted, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
              {passage.content}
            </p>
          )}
          {passage.audioUrl && (
            <audio
              ref={audioRef}
              controls
              src={passage.audioUrl}
              onPlay={handlePlay}
              onEnded={handleEnded}
              style={{ width: '100%' }}
            />
          )}
          <div style={{ marginTop: '10px' }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleToggleInlineTranscript}
              loading={loadingTranscript}
            >
              {showInlineTranscript ? '▲ Ẩn lời bài nghe' : '📄 Hiện lời bài nghe (Transcript)'}
            </Button>

            {showInlineTranscript && !loadingTranscript && (
              <div
                style={{
                  marginTop: '10px',
                  whiteSpace: 'pre-wrap',
                  fontSize: '0.89rem',
                  lineHeight: 1.65,
                  backgroundColor: tokens.colors.surface,
                  padding: '12px 14px',
                  borderRadius: tokens.radii.sm,
                  border: `1px solid ${tokens.colors.border}`,
                  maxHeight: '320px',
                  overflowY: 'auto',
                  color: tokens.colors.text,
                }}
              >
                {transcriptError ? (
                  <span style={{ color: tokens.colors.danger }}>{transcriptError}</span>
                ) : typeof resolvedTranscript === 'string' && resolvedTranscript.trim().length > 0 ? (
                  resolvedTranscript
                ) : (
                  <span style={{ color: tokens.colors.muted }}>
                    Phần nghe này hiện chưa có lời thoại (transcript) trong bộ tài liệu KET 5 gốc. Các đề KET 6, KET 7 và KET 5 Test 1 Part 1 đều đã có đầy đủ lời bài nghe.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionItem({ question, value, onChange, result, disabled }) {
  const options = Array.isArray(question.optionsJson) ? question.optionsJson : [];
  const isMcq = options.length > 0;
  const isSignNotice = question.partType === 'READING_PART_2';

  // Avoid duplicate "Câu 6. Question 6: ..." prefix
  const cleanPrompt = String(question.prompt ?? '').replace(/^Question\s+\d+\s*:\s*/i, '');

  // Pick compact multi-column grid for Listening Part 1 (A/B/C), Part 2 (A-H), and short-option MCQs
  const maxOptLen = options.reduce((max, o) => Math.max(max, getOptionLabel(o).length), 0);
  let optionsGridClass = 'ep-options-grid';
  if (question.partType === 'LISTENING_PART_2' || options.length >= 6) {
    optionsGridClass = 'ep-options-grid ep-options-grid--4';
  } else if (question.partType === 'LISTENING_PART_1' && options.length === 3 && maxOptLen <= 6) {
    optionsGridClass = 'ep-options-grid ep-options-grid--3';
  } else if (options.length === 4 && maxOptLen <= 28) {
    optionsGridClass = 'ep-options-grid ep-options-grid--2';
  }

  return (
    <div
      style={{
        padding: question.partType === 'LISTENING_PART_2' ? '12px 14px' : '16px',
        border: `1px solid ${
          result
            ? result.isCorrect
              ? tokens.colors.success
              : tokens.colors.danger
            : tokens.colors.border
        }`,
        borderRadius: tokens.radii.md,
        backgroundColor: tokens.colors.surface,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
        {isSignNotice ? (
          <div style={{ fontWeight: tokens.typography.weights.bold, color: tokens.colors.text }}>
            Câu {question.order}. Đọc biển báo / thông báo sau và chọn đáp án đúng:
          </div>
        ) : (
          <div style={{ fontWeight: tokens.typography.weights.semibold, whiteSpace: 'pre-wrap' }}>
            Câu {question.order}. {cleanPrompt}
          </div>
        )}
        {result && (
          <Badge tone={result.isCorrect ? 'success' : 'danger'}>
            {result.isCorrect ? 'Đúng' : 'Sai'}
          </Badge>
        )}
      </div>

      {isSignNotice && <SignNoticeCard prompt={question.prompt} />}

      {question.mediaUrl && (
        <div style={{ marginBottom: '12px' }}>
          <img
            src={question.mediaUrl}
            alt={`Minh họa câu ${question.order}`}
            style={{ maxWidth: '100%', maxHeight: '280px', borderRadius: tokens.radii.sm, border: `1px solid ${tokens.colors.border}` }}
          />
        </div>
      )}

      {isMcq ? (
        <div className={optionsGridClass}>
          {options.map((opt, idx) => {
            const optVal = extractOptionValue(opt);
            const label = getOptionLabel(opt);
            const isSelected = value === optVal;
            const isCorrectOpt = result && String(result.correctAnswer ?? '').trim().toLowerCase() === optVal.trim().toLowerCase();
            const isWrongSelected = result && isSelected && !result.isCorrect;

            let cls = 'tlu-option-btn';
            if (optionsGridClass.includes('--4') || optionsGridClass.includes('--3')) {
              cls += ' tlu-option-btn--compact';
            }
            if (result) {
              if (isCorrectOpt) cls += ' tlu-option-btn--correct';
              else if (isWrongSelected) cls += ' tlu-option-btn--wrong';
            } else if (isSelected) {
              cls += ' tlu-option-btn--selected';
            }

            return (
              <button
                key={`${question.id}-${idx}`}
                type="button"
                disabled={disabled}
                className={cls}
                onClick={() => onChange(question.id, optVal)}
              >
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div>
          <input
            type="text"
            className="tlu-input"
            disabled={disabled}
            value={value ?? ''}
            onChange={(e) => onChange(question.id, e.target.value)}
            placeholder="Nhập câu trả lời của bạn..."
            aria-label={`Trả lời câu ${question.order}`}
          />
        </div>
      )}

      {result && (
        <div
          style={{
            marginTop: '10px',
            padding: '10px 12px',
            borderRadius: tokens.radii.sm,
            backgroundColor: result.isCorrect ? tokens.colors.successSoft : tokens.colors.dangerSoft,
            fontSize: '0.875rem',
          }}
        >
          <div>
            <strong>Đáp án đúng:</strong> {result.correctAnswer}
          </div>
          {result.explanation && (
            <div style={{ marginTop: '4px', color: tokens.colors.text }}>
              <strong>Giải thích:</strong> {result.explanation}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function PracticeLesson({ lessonId: propLessonId, initialData = null }) {
  const params = useParams();
  const lessonId = propLessonId || params.lessonId;

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');

  // Objective practice state
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [startedAt] = useState(() => Date.now());

  // Reading active passage tab
  const [activePassageIndex, setActivePassageIndex] = useState(0);

  // Vocab flashcard state
  const [selectedVocabSetIdx, setSelectedVocabSetIdx] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [vocabSearch, setVocabSearch] = useState('');

  // Self-practice completion state
  const [completing, setCompleting] = useState(false);
  const [completedNotice, setCompletedNotice] = useState('');

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    apiRequest(`/api/lessons/${lessonId}`)
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải bài học.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lessonId, initialData]);

  const resultMap = useMemo(() => {
    const map = new Map();
    for (const r of submission?.results ?? []) {
      map.set(r.questionId, r);
    }
    return map;
  }, [submission]);

  const transcriptMap = useMemo(() => {
    const map = new Map();
    for (const p of data?.passages ?? []) {
      if (p.transcript !== undefined) {
        map.set(p.id, p.transcript);
      }
    }
    for (const p of submission?.passages ?? []) {
      map.set(p.id, p.transcript ?? null);
    }
    return map;
  }, [data, submission]);

  function handleAnswerChange(questionId, val) {
    setAnswers((prev) => ({ ...prev, [questionId]: val }));
  }

  async function handleSubmitPractice() {
    setSubmitting(true);
    setError('');
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiRequest(`/api/practice/${lessonId}/submit`, {
        method: 'POST',
        body: { answers, durationSeconds },
      });
      setSubmission(res);
    } catch (err) {
      setError(err?.message || 'Không thể nộp bài. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleRetry() {
    setAnswers({});
    setSubmission(null);
  }

  async function handleMarkCompleted() {
    setCompleting(true);
    setError('');
    try {
      await apiRequest(`/api/lessons/${lessonId}/complete`, { method: 'POST' });
      setCompletedNotice('Đã đánh dấu hoàn thành bài học!');
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật trạng thái hoàn thành.');
    } finally {
      setCompleting(false);
    }
  }

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải nội dung bài học...</div>;
  }

  if (error && !data) {
    return <Alert tone="danger">{error}</Alert>;
  }

  const lesson = data?.lesson;
  const passages = data?.passages ?? [];
  const questions = data?.questions ?? [];
  const stageOrder = lesson?.stage?.order;

  if (!lesson) {
    return <Alert tone="warning">Không tìm thấy dữ liệu bài học.</Alert>;
  }

  // THEORY view
  if (lesson.type === 'THEORY') {
    const grammarPoints = Array.isArray(lesson.metadataJson?.grammarPoints)
      ? lesson.metadataJson.grammarPoints
      : [];

    return (
      <div style={{ display: 'grid', gap: '20px' }}>
        {stageOrder && (
          <Link to={`/stages/${stageOrder}`} style={{ fontSize: tokens.typography.sizes.sm }}>
            ← Quay lại Chặng {stageOrder}
          </Link>
        )}

        <Card
          title={lesson.title}
          subtitle={lesson.stage?.title}
          actions={
            <Button onClick={handleMarkCompleted} loading={completing}>
              Đánh dấu đã hoàn thành
            </Button>
          }
        >
          {completedNotice && (
            <Alert tone="success" style={{ marginBottom: '14px' }}>
              {completedNotice}
            </Alert>
          )}
          {error && (
            <Alert tone="danger" style={{ marginBottom: '14px' }}>
              {error}
            </Alert>
          )}
          {lesson.contentMarkdown && grammarPoints.length === 0 && (
            <div
              style={{
                whiteSpace: 'pre-wrap',
                lineHeight: 1.7,
                fontSize: '0.95rem',
              }}
            >
              {lesson.contentMarkdown}
            </div>
          )}
        </Card>

        {grammarPoints.length > 0 && (
          <div className="tlu-grid-2">
            {grammarPoints.map((gp) => (
              <Card
                key={gp.id}
                title={
                  gp.nameVi
                    ? `${gp.id}. ${gp.name} (${gp.nameVi})`
                    : `${gp.id}. ${gp.name}`
                }
                actions={gp.unit && <Badge tone="info">{gp.unit}</Badge>}
              >
                <div style={{ display: 'grid', gap: '10px', fontSize: '0.9rem' }}>
                  <div>
                    <strong>Công thức:</strong>
                    <div style={{ display: 'grid', gap: '5px', marginTop: '6px' }}>
                      {String(gp.formula || '')
                        .split(/\s*\|\s*/)
                        .filter(Boolean)
                        .map((line, i) => (
                          <code
                            key={i}
                            style={{
                              fontFamily: tokens.typography.monoFamily,
                              backgroundColor: tokens.colors.surfaceMuted,
                              border: `1px solid ${tokens.colors.border}`,
                              padding: '5px 10px',
                              borderRadius: '8px',
                              fontSize: '0.84rem',
                              display: 'block',
                              lineHeight: 1.45,
                            }}
                          >
                            {line}
                          </code>
                        ))}
                    </div>
                  </div>
                  <div>
                    <strong>Cách dùng:</strong> {gp.usage}
                  </div>
                  {Array.isArray(gp.signals) && gp.signals.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      <strong>Dấu hiệu:</strong>
                      {gp.signals.map((sig, i) => (
                        <Badge key={i} tone="neutral">{sig}</Badge>
                      ))}
                    </div>
                  )}
                  {Array.isArray(gp.examples) && gp.examples.length > 0 && (
                    <div>
                      <strong>Ví dụ:</strong>
                      <ul style={{ margin: '4px 0 0 0', paddingLeft: '18px', display: 'grid', gap: '4px' }}>
                        {gp.examples.map((ex, i) => {
                          const [enPart, viPart] = String(ex).split(' → ');
                          return (
                            <li key={i}>
                              <span>{enPart}</span>
                              {viPart && (
                                <span style={{ color: tokens.colors.muted, fontStyle: 'italic' }}>
                                  {' '}— {viPart}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {gp.note && (
                    <div
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        backgroundColor: '#FFFBEB',
                        border: '1px solid #FDE68A',
                        color: '#92400E',
                        fontSize: '0.84rem',
                        lineHeight: 1.5,
                      }}
                    >
                      <strong>💡 Chú thích:</strong> {gp.note}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  // VOCAB Flashcards view
  if (lesson.type === 'VOCAB') {
    const rawVocabSets = Array.isArray(lesson.metadataJson?.vocabSets)
      ? lesson.metadataJson.vocabSets
      : [];

    function unitSortKey(unit) {
      const str = String(unit || '').trim().toUpperCase();
      if (/^U\d+-U\d+$/.test(str)) return 99;
      const m = str.match(/^U(\d+)/);
      return m ? Number(m[1]) : 50;
    }

    const vocabSets = [...rawVocabSets].sort((a, b) => {
      const diff = unitSortKey(a.unit) - unitSortKey(b.unit);
      return diff !== 0 ? diff : (a.id ?? 0) - (b.id ?? 0);
    });

    const currentSet = vocabSets[selectedVocabSetIdx] || { name: lesson.title, items: [] };
    const items = Array.isArray(currentSet.items) ? currentSet.items : [];
    const currentCard = items[cardIndex] || null;

    function splitWordPos(word) {
      const str = String(word || '').trim();
      const match = str.match(/^(.*?)\s*\((adj|n|v|adv|v\/n|n\/v)\)\s*$/i);
      if (match) {
        return { term: match[1].trim(), pos: match[2].toLowerCase() };
      }
      return { term: str, pos: '' };
    }

    function speakWord(text) {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const clean = String(text || '')
          .replace(/\([^)]*\)/g, '')
          .replace(/=.*$/, '')
          .trim();
        if (!clean) return;
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = 'en-GB';
        utter.rate = 0.95;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors on unsupported browsers
      }
    }

    const q = vocabSearch.trim().toLowerCase();
    const filteredItems = items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          String(item.word || '').toLowerCase().includes(q) ||
          String(item.meaning || '').toLowerCase().includes(q)
        );
      });

    const totalAllWords = vocabSets.reduce(
      (sum, vs) => sum + (Array.isArray(vs.items) ? vs.items.length : 0),
      0,
    );
    const currentCardParsed = currentCard ? splitWordPos(currentCard.word) : null;
    const progressPct = items.length > 0 ? Math.round(((cardIndex + 1) / items.length) * 100) : 0;

    return (
      <div style={{ display: 'grid', gap: '20px' }}>
        {stageOrder && (
          <Link to={`/stages/${stageOrder}`} style={{ fontSize: tokens.typography.sizes.sm }}>
            ← Quay lại Chặng {stageOrder}
          </Link>
        )}

        <Card
          title={lesson.title}
          subtitle={`Sắp xếp theo thứ tự Unit (U1 → U8) • ${vocabSets.length} chủ đề • ${totalAllWords} từ & cụm từ trọng tâm`}
          actions={
            <Button onClick={handleMarkCompleted} loading={completing}>
              Đánh dấu đã hoàn thành
            </Button>
          }
        >
          {completedNotice && (
            <Alert tone="success" style={{ marginBottom: '14px' }}>
              {completedNotice}
            </Alert>
          )}
          {error && (
            <Alert tone="danger" style={{ marginBottom: '14px' }}>
              {error}
            </Alert>
          )}

          {vocabSets.length > 0 && (
            <div style={{ marginBottom: '22px' }}>
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: tokens.colors.muted,
                  marginBottom: '10px',
                }}
              >
                Chọn chủ đề ôn tập ({vocabSets.length} bộ)
              </div>
              <div className="ep-vocab-decks">
                {vocabSets.map((vs, idx) => {
                  const isActive = idx === selectedVocabSetIdx;
                  const count = Array.isArray(vs.items) ? vs.items.length : 0;
                  return (
                    <button
                      key={vs.id ?? idx}
                      type="button"
                      className={`ep-vocab-deck${isActive ? ' ep-vocab-deck--active' : ''}`}
                      onClick={() => {
                        setSelectedVocabSetIdx(idx);
                        setCardIndex(0);
                        setFlipped(false);
                        setVocabSearch('');
                      }}
                    >
                      <div className="ep-vocab-deck-top">
                        <span className="ep-vocab-deck-unit">{vs.unit || `Bộ ${idx + 1}`}</span>
                        <span className="ep-vocab-deck-count">{count} từ</span>
                      </div>
                      <div className="ep-vocab-deck-name">{vs.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentCard && currentCardParsed && (
            <div className="ep-vocab-stage">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginBottom: '10px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: tokens.colors.text }}>
                  {currentSet.unit ? `${currentSet.unit} · ` : ''}{currentSet.name}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Badge tone="info">
                    Thẻ {cardIndex + 1} / {items.length}
                  </Badge>
                  <button
                    type="button"
                    className="ep-speak-btn"
                    onClick={() => speakWord(currentCard.word)}
                    title="Nghe phát âm tiếng Anh"
                  >
                    🔊 Phát âm
                  </button>
                </div>
              </div>

              <div className="ep-vocab-progress">
                <div className="ep-vocab-progress-bar" style={{ width: `${progressPct}%` }} />
              </div>

              <button
                type="button"
                className="tlu-flashcard"
                style={{ width: '100%' }}
                onClick={() => setFlipped((f) => !f)}
              >
                <Badge tone={flipped ? 'success' : 'info'}>
                  {flipped ? 'Nghĩa tiếng Việt' : 'Thuật ngữ tiếng Anh'}
                </Badge>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.5rem', fontWeight: 800, color: tokens.colors.text }}>
                    {flipped ? currentCard.meaning : currentCardParsed.term}
                  </span>
                  {!flipped && currentCardParsed.pos && (
                    <span className="ep-pos-badge">{currentCardParsed.pos}</span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: tokens.colors.muted }}>
                  Nhấp vào thẻ để lật xem {flipped ? 'từ tiếng Anh' : 'nghĩa tiếng Việt'}
                </div>
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '12px' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardIndex((i) => Math.max(0, i - 1));
                    setFlipped(false);
                  }}
                >
                  ← Thẻ trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFlipped((f) => !f)}
                >
                  {flipped ? 'Xem từ tiếng Anh' : 'Lật xem nghĩa'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={cardIndex >= items.length - 1}
                  onClick={() => {
                    setCardIndex((i) => Math.min(items.length - 1, i + 1));
                    setFlipped(false);
                  }}
                >
                  Thẻ tiếp →
                </Button>
              </div>
            </div>
          )}

          {items.length > 0 && (
            <div style={{ display: 'grid', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <h3 style={{ margin: 0, fontSize: '1rem' }}>
                  Danh sách từ vựng ({filteredItems.length}/{items.length} từ)
                </h3>
                <input
                  type="search"
                  className="tlu-input"
                  style={{ maxWidth: '280px', padding: '7px 12px', fontSize: '0.85rem' }}
                  placeholder="Tìm từ tiếng Anh hoặc nghĩa..."
                  value={vocabSearch}
                  onChange={(e) => setVocabSearch(e.target.value)}
                  aria-label="Tìm từ vựng trong bộ hiện tại"
                />
              </div>

              <div className="ep-vocab-list">
                {filteredItems.map(({ item, idx }) => {
                  const parsed = splitWordPos(item.word);
                  const isCurrent = idx === cardIndex;
                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      className={`ep-vocab-item${isCurrent ? ' ep-vocab-item--active' : ''}`}
                      onClick={() => {
                        setCardIndex(idx);
                        setFlipped(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCardIndex(idx);
                          setFlipped(false);
                        }
                      }}
                    >
                      <div className="ep-vocab-item-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="ep-vocab-num">{String(idx + 1).padStart(2, '0')}</span>
                          <strong style={{ color: tokens.colors.text, fontSize: '0.96rem' }}>
                            {parsed.term}
                          </strong>
                          {parsed.pos && <span className="ep-pos-badge">{parsed.pos}</span>}
                        </div>
                        <button
                          type="button"
                          className="ep-speak-icon"
                          title={`Nghe phát âm "${parsed.term}"`}
                          aria-label={`Nghe phát âm ${parsed.term}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(item.word);
                          }}
                        >
                          🔊
                        </button>
                      </div>
                      <div className="ep-vocab-meaning">{item.meaning}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  // Objective practice: LISTENING, READING, QUIZ, WRITING_TRANSFORM
  const isListening = lesson.type === 'LISTENING';
  const isReadingSplit = lesson.type === 'READING' && passages.length > 0;

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {stageOrder && (
        <Link to={`/stages/${stageOrder}`} style={{ fontSize: tokens.typography.sizes.sm }}>
          ← Quay lại Chặng {stageOrder}
        </Link>
      )}

      <Card
        title={lesson.title}
        subtitle={`${questions.length} câu hỏi · Đạt chuẩn từ 70%`}
        actions={
          submission ? (
            <Button variant="secondary" onClick={handleRetry}>
              Làm lại bài này
            </Button>
          ) : (
            <Button onClick={handleSubmitPractice} loading={submitting}>
              Nộp bài
            </Button>
          )
        }
      >
        {error && (
          <Alert tone="danger" style={{ marginBottom: '14px' }}>
            {error}
          </Alert>
        )}

        {submission && (
          <Alert
            tone={submission.passed ? 'success' : 'warning'}
            title="Kết quả làm bài"
            style={{ marginBottom: '16px' }}
          >
            Bạn đạt <strong>{submission.score} / {submission.maxScore}</strong> điểm ({submission.scorePct}%) —{' '}
            {submission.passed ? 'Đạt yêu cầu bài học!' : 'Chưa đạt 70%, hãy xem giải thích và làm lại.'}
          </Alert>
        )}

        {isListening && passages.length > 0 ? (
          <div style={{ display: 'grid', gap: '24px' }}>
            {passages.map((passage) => {
              const passageQuestions = questions.filter((q) => q.passageId === passage.id);
              const transcript = transcriptMap.get(passage.id) ?? null;

              return (
                <section key={passage.id}>
                  <ListeningPassagePlayer
                    lessonId={lesson.id}
                    passage={passage}
                    transcript={transcript}
                    submitted={Boolean(submission)}
                  />
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {passageQuestions.map((q) => (
                      <QuestionItem
                        key={q.id}
                        question={q}
                        value={answers[q.id] ?? ''}
                        onChange={handleAnswerChange}
                        result={resultMap.get(q.id)}
                        disabled={Boolean(submission)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : isReadingSplit ? (
          <div>
            {passages.length > 1 && (
              <div className="tlu-tab-bar" role="tablist">
                {passages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activePassageIndex}
                    className={`tlu-tab-btn ${idx === activePassageIndex ? 'tlu-tab-btn--active' : ''}`}
                    onClick={() => setActivePassageIndex(idx)}
                  >
                    {p.title || `Đoạn văn ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}
            {(() => {
              const activePassage = passages[activePassageIndex] || passages[0];
              const passageQuestions = questions.filter((q) => q.passageId === activePassage.id);
              return (
                <div className="tlu-split-reading">
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: tokens.radii.md,
                      border: `1px solid ${tokens.colors.border}`,
                      backgroundColor: tokens.colors.bg,
                      whiteSpace: 'pre-wrap',
                      lineHeight: 1.7,
                      maxHeight: '640px',
                      overflowY: 'auto',
                    }}
                  >
                    <h3 style={{ marginTop: 0, fontSize: '1.05rem' }}>{activePassage.title}</h3>
                    <div>{activePassage.content}</div>
                  </div>
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {passageQuestions.map((q) => (
                      <QuestionItem
                        key={q.id}
                        question={q}
                        value={answers[q.id] ?? ''}
                        onChange={handleAnswerChange}
                        result={resultMap.get(q.id)}
                        disabled={Boolean(submission)}
                      />
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {questions.map((q) => (
              <QuestionItem
                key={q.id}
                question={q}
                value={answers[q.id] ?? ''}
                onChange={handleAnswerChange}
                result={resultMap.get(q.id)}
                disabled={Boolean(submission)}
              />
            ))}
          </div>
        )}

        {!submission && questions.length > 0 && (
          <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={handleSubmitPractice} loading={submitting} size="lg">
              Nộp bài ({Object.keys(answers).filter((k) => String(answers[k] || '').trim()).length}/{questions.length} câu)
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
