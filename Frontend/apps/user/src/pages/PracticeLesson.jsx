import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, apiRequest, tokens } from '@tlu-b1/ui';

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

function ListeningPassagePlayer({ passage, transcript, submitted }) {
  const audioRef = useRef(null);
  const [speed, setSpeed] = useState(1);
  const [playCount, setPlayCount] = useState(0);
  const [activeTab, setActiveTab] = useState('audio');

  const hasTranscript = submitted && typeof transcript === 'string' && transcript.trim().length > 0;

  useEffect(() => {
    if (!hasTranscript && activeTab === 'transcript') {
      setActiveTab('audio');
    }
  }, [hasTranscript, activeTab]);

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
            <p style={{ margin: '0 0 10px 0', fontSize: '0.9rem', color: tokens.colors.muted }}>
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
        </div>
      )}
    </div>
  );
}

function parseSignNoticePrompt(prompt) {
  const cleaned = String(prompt ?? '').replace(/^\[[^\]]+\]\s*/, '').trim();
  const parts = cleaned.split(/\n---\nQUESTION:\s*/i);
  const mainText = (parts[0] || '').trim();
  const questionStem = (parts[1] || '').trim();

  const lines = mainText.split('\n');
  const firstLine = (lines[0] || '').trim();
  const rest = lines.slice(1).join('\n').trim();

  if (rest && /:$/.test(firstLine)) {
    const header = firstLine.replace(/:$/, '').trim();
    const isMessage = /EMAIL|MESSAGE|NOTE/i.test(header);
    return { header, body: rest, questionStem, variant: isMessage ? 'message' : 'sign' };
  }

  return { header: 'BIỂN BÁO / THÔNG BÁO', body: mainText, questionStem, variant: 'sign' };
}

function QuestionItem({ question, value, onChange, result, disabled }) {
  const options = Array.isArray(question.optionsJson) ? question.optionsJson : [];
  const isMcq = options.length > 0;
  const isSignNotice = question.partType === 'READING_PART_2';
  const signCard = isSignNotice ? parseSignNoticePrompt(question.prompt) : null;

  return (
    <div
      style={{
        padding: '16px',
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
            Câu {question.order}. {question.prompt}
          </div>
        )}
        {result && (
          <Badge tone={result.isCorrect ? 'success' : 'danger'}>
            {result.isCorrect ? 'Đúng' : 'Sai'}
          </Badge>
        )}
      </div>

      {signCard && (
        <>
          <div
            className={`ep-sign-card ep-sign-card--${signCard.variant}`}
            style={{ marginBottom: signCard.questionStem ? '10px' : '14px' }}
          >
            <div className="ep-sign-card-header">{signCard.header}</div>
            <div className="ep-sign-card-body">{signCard.body}</div>
          </div>
          {signCard.questionStem && (
            <div
              style={{
                fontWeight: tokens.typography.weights.bold,
                color: tokens.colors.text,
                marginBottom: '10px',
                fontSize: '0.95rem',
              }}
            >
              {signCard.questionStem}
            </div>
          )}
        </>
      )}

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
        <div style={{ display: 'grid', gap: '8px' }}>
          {options.map((opt, idx) => {
            const optVal = extractOptionValue(opt);
            const label = getOptionLabel(opt);
            const isSelected = value === optVal;
            const isCorrectOpt = result && String(result.correctAnswer ?? '').trim().toLowerCase() === optVal.trim().toLowerCase();
            const isWrongSelected = result && isSelected && !result.isCorrect;

            let cls = 'tlu-option-btn';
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
          {lesson.contentMarkdown && (
            <div
              style={{
                whiteSpace: 'pre-wrap',
                lineHeight: 1.7,
                fontSize: '0.95rem',
                marginBottom: grammarPoints.length ? '20px' : 0,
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
                title={`${gp.id}. ${gp.name}`}
                actions={gp.unit && <Badge tone="info">{gp.unit}</Badge>}
              >
                <div style={{ display: 'grid', gap: '8px', fontSize: '0.9rem' }}>
                  <div>
                    <strong>Công thức:</strong>{' '}
                    <code style={{ fontFamily: tokens.typography.monoFamily, backgroundColor: tokens.colors.surfaceMuted, padding: '2px 6px', borderRadius: '4px' }}>
                      {gp.formula}
                    </code>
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
                      <ul style={{ margin: '4px 0 0 0', paddingLeft: '18px' }}>
                        {gp.examples.map((ex, i) => (
                          <li key={i}>{ex}</li>
                        ))}
                      </ul>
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
    const vocabSets = Array.isArray(lesson.metadataJson?.vocabSets)
      ? lesson.metadataJson.vocabSets
      : [];
    const currentSet = vocabSets[selectedVocabSetIdx] || { name: lesson.title, items: [] };
    const items = Array.isArray(currentSet.items) ? currentSet.items : [];
    const currentCard = items[cardIndex] || null;

    return (
      <div style={{ display: 'grid', gap: '20px' }}>
        {stageOrder && (
          <Link to={`/stages/${stageOrder}`} style={{ fontSize: tokens.typography.sizes.sm }}>
            ← Quay lại Chặng {stageOrder}
          </Link>
        )}

        <Card
          title={lesson.title}
          subtitle="Nhấp vào thẻ từ vựng để lật xem nghĩa tiếng Việt"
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
              {vocabSets.map((vs, idx) => (
                <Button
                  key={vs.id ?? idx}
                  size="sm"
                  variant={idx === selectedVocabSetIdx ? 'primary' : 'secondary'}
                  onClick={() => {
                    setSelectedVocabSetIdx(idx);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                >
                  {vs.unit ? `${vs.unit}: ` : ''}{vs.name}
                </Button>
              ))}
            </div>
          )}

          {currentCard && (
            <div style={{ maxWidth: '520px', margin: '0 auto 20px' }}>
              <button
                type="button"
                className="tlu-flashcard"
                style={{ width: '100%' }}
                onClick={() => setFlipped((f) => !f)}
              >
                <Badge tone={flipped ? 'success' : 'info'}>
                  {flipped ? 'Nghĩa tiếng Việt' : 'Thuật ngữ tiếng Anh'} ({cardIndex + 1}/{items.length})
                </Badge>
                <div style={{ fontSize: '1.45rem', fontWeight: 700, color: tokens.colors.text }}>
                  {flipped ? currentCard.meaning : currentCard.word}
                </div>
                <div style={{ fontSize: '0.8rem', color: tokens.colors.muted }}>
                  Nhấp để lật thẻ
                </div>
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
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
            <div style={{ display: 'grid', gap: '8px' }}>
              <h3 style={{ margin: '8px 0 4px', fontSize: '1rem' }}>Danh sách từ vựng ({items.length} từ)</h3>
              <div className="tlu-grid-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 12px',
                      border: `1px solid ${tokens.colors.border}`,
                      borderRadius: tokens.radii.sm,
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}
                  >
                    <strong>{item.word}</strong>
                    <span style={{ color: tokens.colors.muted }}>{item.meaning}</span>
                  </div>
                ))}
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
