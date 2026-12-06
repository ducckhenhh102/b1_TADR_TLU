import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, Modal, ProgressBar, TimerDisplay, apiRequest, tokens } from '@tlu-b1/ui';
import SignNoticeCard from '../components/SignNoticeCard.jsx';

const SECTION_STEPS = [
  { key: 'LISTENING', label: "1. Nghe (15')", pointsLabel: '20đ' },
  { key: 'READING', label: "2. Đọc (30')", pointsLabel: '30đ' },
  { key: 'WRITING', label: "3. Viết (30')", pointsLabel: '30đ' },
];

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

function countWords(text) {
  if (typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function readStoredPlays(storageKey) {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = Number.parseInt(raw || '0', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredPlays(storageKey, count) {
  try {
    window.sessionStorage.setItem(storageKey, String(count));
  } catch {
    // ignore storage errors
  }
}

function computeRemainingFromDeadline(attempt, clockOffsetMs) {
  if (!attempt) return 0;
  const deadlineIso = attempt.sectionDeadlines?.[attempt.currentSection];
  const deadlineMs = deadlineIso ? new Date(deadlineIso).getTime() : Number.NaN;
  if (Number.isFinite(deadlineMs)) {
    const adjustedNow = Date.now() + clockOffsetMs;
    return Math.max(0, Math.floor((deadlineMs - adjustedNow) / 1000));
  }
  return Math.max(0, Math.floor(Number(attempt.remainingSeconds) || 0));
}

function StrictExamAudioPlayer({ attemptId, part }) {
  const audioRef = useRef(null);
  const maxPlays = part.maxPlays ?? 2;
  const storageKey = `mock_exam_plays_${attemptId}_part_${part.partNumber}`;

  const [playsCompleted, setPlaysCompleted] = useState(() => readStoredPlays(storageKey));
  const [isPlaying, setIsPlaying] = useState(false);
  const prevStorageKeyRef = useRef(storageKey);

  useEffect(() => {
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey;
      setPlaysCompleted(readStoredPlays(storageKey));
      setIsPlaying(false);
    }
  }, [storageKey]);

  const exhausted = playsCompleted >= maxPlays;

  function handlePlayClick() {
    if (isPlaying || exhausted) return;
    setIsPlaying(true);
    const el = audioRef.current;
    if (el && typeof el.play === 'function') {
      try {
        const playResult = el.play();
        if (playResult && typeof playResult.catch === 'function') {
          playResult.catch(() => {
            setIsPlaying(false);
          });
        }
      } catch {
        setIsPlaying(false);
      }
    }
  }

  function handleEnded() {
    setIsPlaying(false);
    setPlaysCompleted((prev) => {
      const next = Math.min(maxPlays, prev + 1);
      writeStoredPlays(storageKey, next);
      return next;
    });
    if (audioRef.current) {
      try {
        audioRef.current.currentTime = 0;
      } catch {
        // ignore in JSDOM
      }
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 14px',
        borderRadius: tokens.radii.sm,
        backgroundColor: tokens.colors.bg,
        border: `1px solid ${tokens.colors.border}`,
        marginBottom: '16px',
      }}
    >
      {/* Strict exam audio: NO controls attribute (no seek/scrub bar) */}
      <audio
        ref={audioRef}
        src={part.audioUrl}
        preload="metadata"
        onEnded={handleEnded}
        onError={() => setIsPlaying(false)}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <Button
          variant={exhausted ? 'secondary' : 'primary'}
          size="sm"
          disabled={isPlaying || exhausted}
          onClick={handlePlayClick}
          data-testid={`strict-audio-play-${part.partNumber}`}
        >
          {exhausted
            ? `Đã hết ${maxPlays} lượt nghe`
            : isPlaying
              ? 'Đang phát audio...'
              : `Phát audio (Lượt ${playsCompleted + 1}/${maxPlays})`}
        </Button>

        <Badge tone={exhausted ? 'danger' : isPlaying ? 'warning' : 'info'}>
          Lượt nghe: {playsCompleted} / {maxPlays}
        </Badge>
      </div>

      <span style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
        Chế độ thi thật: không tua, không tạm dừng, tối đa {maxPlays} lần phát.
      </span>
    </div>
  );
}

function QuestionOptions({ question, selectedValue, onSelect }) {
  const options = Array.isArray(question.optionsJson) ? question.optionsJson : [];
  const maxOptLen = options.reduce((max, o) => Math.max(max, getOptionLabel(o).length), 0);

  let optionsGridClass = 'ep-options-grid';
  if (question.partType === 'LISTENING_PART_2' || options.length >= 6) {
    optionsGridClass = 'ep-options-grid ep-options-grid--4';
  } else if (question.partType === 'LISTENING_PART_1' && options.length === 3 && maxOptLen <= 6) {
    optionsGridClass = 'ep-options-grid ep-options-grid--3';
  } else if (options.length === 4 && maxOptLen <= 28) {
    optionsGridClass = 'ep-options-grid ep-options-grid--2';
  }

  const isCompact = optionsGridClass.includes('--4') || optionsGridClass.includes('--3');

  return (
    <div className={optionsGridClass}>
      {options.map((opt, idx) => {
        const val = extractOptionValue(opt);
        const label = getOptionLabel(opt);
        const isSelected = selectedValue === val;
        return (
          <button
            key={`${question.id}-opt-${idx}`}
            type="button"
            className={`tlu-option-btn${isCompact ? ' tlu-option-btn--compact' : ''}${isSelected ? ' tlu-option-btn--selected' : ''}`}
            onClick={() => onSelect(question.id, val)}
            aria-pressed={isSelected}
          >
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function MockExamRunner() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [sectionData, setSectionData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [draftText, setDraftText] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [examExpired, setExamExpired] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const clockOffsetRef = useRef(0);
  const answersRef = useRef(answers);
  const draftTextRef = useRef(draftText);
  const attemptRef = useRef(attempt);
  const submittingRef = useRef(false);
  const autoTriggeredKeyRef = useRef('');

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    draftTextRef.current = draftText;
  }, [draftText]);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  const applyServerState = useCallback((nextAttempt, nextSectionData) => {
    const serverNowMs = nextAttempt?.serverNow ? new Date(nextAttempt.serverNow).getTime() : Number.NaN;
    clockOffsetRef.current = Number.isFinite(serverNowMs) ? serverNowMs - Date.now() : 0;

    const sectionKey = nextAttempt?.currentSection || nextSectionData?.key || 'LISTENING';
    const restoredAnswers =
      nextAttempt?.savedAnswers && typeof nextAttempt.savedAnswers[sectionKey] === 'object'
        ? { ...nextAttempt.savedAnswers[sectionKey] }
        : {};

    setAttempt(nextAttempt);
    setSectionData(nextSectionData);
    setAnswers(restoredAnswers);
    setDraftText(typeof nextAttempt?.draftText === 'string' ? nextAttempt.draftText : '');
    setRemainingSeconds(computeRemainingFromDeadline(nextAttempt, clockOffsetRef.current));
    setExamExpired(false);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setExamExpired(false);
    autoTriggeredKeyRef.current = '';

    apiRequest(`/api/mock-exams/${examId}/start`, { method: 'POST' })
      .then((res) => {
        if (!active) return;
        applyServerState(res.attempt, res.sectionData);
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Không thể khởi tạo phòng thi thử.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [examId, applyServerState, restartNonce]);

  const handleAdvanceOrSubmit = useCallback(async () => {
    const currentAttempt = attemptRef.current;
    if (!currentAttempt || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    setConfirmModalOpen(false);
    setError('');

    try {
      if (currentAttempt.currentSection === 'WRITING') {
        const result = await apiRequest(`/api/mock-exams/attempts/${currentAttempt.id}/submit`, {
          method: 'POST',
          body: {
            answers: answersRef.current,
            draftText: draftTextRef.current,
          },
        });
        navigate(`/mock-exams/attempts/${result.attemptId || currentAttempt.id}`, {
          replace: true,
          state: { result },
        });
      } else {
        const res = await apiRequest(`/api/mock-exams/attempts/${currentAttempt.id}/advance`, {
          method: 'POST',
          body: {
            section: currentAttempt.currentSection,
            answers: answersRef.current,
          },
        });
        applyServerState(res.attempt, res.sectionData);
      }
    } catch (err) {
      if (
        (err?.code === 'SECTION_EXPIRED' || err?.code === 'SECTION_LOCKED') &&
        currentAttempt.currentSection !== 'WRITING'
      ) {
        try {
          const synced = await apiRequest(`/api/mock-exams/${examId}/start`, { method: 'POST' });
          applyServerState(synced.attempt, synced.sectionData);
        } catch (syncErr) {
          setError(syncErr?.message || err?.message || 'Không thể đồng bộ trạng thái bài thi.');
        }
      } else if (err?.code === 'SECTION_EXPIRED' && currentAttempt.currentSection === 'WRITING') {
        setExamExpired(true);
        setError(err?.message || 'Thời gian làm bài thi thử 75 phút đã kết thúc.');
      } else {
        setError(err?.message || 'Có lỗi xảy ra khi chuyển phần hoặc nộp bài.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [applyServerState, examId, navigate]);

  // Countdown tick synced with server deadline + clockOffset
  useEffect(() => {
    if (!attempt || examExpired) return undefined;

    const sectionKey = `${attempt.id}:${attempt.currentSection}`;

    function tick() {
      const nextRemaining = computeRemainingFromDeadline(attempt, clockOffsetRef.current);
      setRemainingSeconds(nextRemaining);
      if (nextRemaining <= 0 && autoTriggeredKeyRef.current !== sectionKey) {
        autoTriggeredKeyRef.current = sectionKey;
        handleAdvanceOrSubmit();
      }
    }

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [attempt, examExpired, handleAdvanceOrSubmit]);

  const currentStepIndex = useMemo(() => {
    const idx = SECTION_STEPS.findIndex((s) => s.key === attempt?.currentSection);
    return idx >= 0 ? idx : 0;
  }, [attempt?.currentSection]);

  const letterWordCount = useMemo(() => countWords(draftText), [draftText]);
  const letterWordTone = letterWordCount >= 80 && letterWordCount <= 100 ? 'success' : 'warning';

  function handleAnswerChange(questionId, value) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  async function handleCancelExam() {
    if (!attempt || cancelling) return;
    setCancelling(true);
    setError('');
    try {
      await apiRequest(`/api/mock-exams/attempts/${attempt.id}/cancel`, {
        method: 'POST',
      });
      try {
        const prefix = `tlu-b1-mock-audio:${attempt.id}:`;
        Object.keys(window.sessionStorage).forEach((key) => {
          if (key.startsWith(prefix)) window.sessionStorage.removeItem(key);
        });
      } catch {
        // Ignore sessionStorage errors
      }
      navigate('/mock-exams', { replace: true });
    } catch (err) {
      setCancelModalOpen(false);
      setError(err?.message || 'Không thể hủy bài thi lúc này. Vui lòng thử lại.');
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>
        Đang chuẩn bị phòng thi thử 75 phút...
      </div>
    );
  }

  if (examExpired) {
    return (
      <Card>
        <Alert tone="danger" title="Đã hết thời gian làm bài thi thử">
          {error || 'Thời gian làm bài thi thử 75 phút đã kết thúc nên không thể nộp bài cho lượt thi này.'}
        </Alert>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '16px' }}>
          <Button variant="secondary" onClick={() => navigate('/mock-exams')}>
            Quay về danh sách đề thi
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setLoading(true);
              setAttempt(null);
              setSectionData(null);
              setExamExpired(false);
              setRestartNonce((n) => n + 1);
            }}
          >
            Bắt đầu lượt thi mới
          </Button>
        </div>
      </Card>
    );
  }

  if (!attempt || !sectionData) {
    return (
      <Alert tone="danger" title="Không thể vào phòng thi">
        {error || 'Dữ liệu đề thi không khả dụng.'}
      </Alert>
    );
  }

  const isWriting = attempt.currentSection === 'WRITING';
  const nextSectionLabel = attempt.currentSection === 'LISTENING' ? 'Phần 2: Đọc hiểu (30 phút)' : 'Phần 3: Viết (30 phút)';

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Sticky Exam Header with Stepper & Timer */}
      <Card
        style={{
          position: 'sticky',
          top: '72px',
          zIndex: 20,
          borderColor: tokens.colors.primary,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '14px',
          }}
        >
          <div>
            <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
              Phòng thi thử nghiêm ngặt 75 phút • Chặng 5
            </div>
            <h2 style={{ margin: '2px 0 0 0', fontSize: tokens.typography.sizes.lg }}>
              {attempt.mockExamTitle || sectionData.title}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <TimerDisplay
              seconds={remainingSeconds}
              label={`Thời gian còn lại (${SECTION_STEPS[currentStepIndex]?.label})`}
              warningThreshold={180}
              dangerThreshold={60}
            />
            <Button
              variant="danger"
              size="sm"
              disabled={submitting || cancelling}
              onClick={() => setCancelModalOpen(true)}
            >
              Hủy bài thi
            </Button>
          </div>
        </div>

        {/* 3-Step Sequential Stepper (NO back buttons, prior sections locked) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '10px',
          }}
          aria-label="Tiến trình 3 phần thi"
        >
          {SECTION_STEPS.map((step, index) => {
            const isPast = index < currentStepIndex;
            const isCurrent = index === currentStepIndex;

            return (
              <div
                key={step.key}
                data-section-step={step.key}
                data-status={isPast ? 'locked' : isCurrent ? 'active' : 'upcoming'}
                style={{
                  padding: '10px 12px',
                  borderRadius: tokens.radii.sm,
                  border: `1px solid ${isCurrent ? tokens.colors.primary : tokens.colors.border}`,
                  backgroundColor: isCurrent
                    ? tokens.colors.primarySoft
                    : isPast
                      ? tokens.colors.surfaceMuted
                      : tokens.colors.surface,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    fontWeight: isCurrent ? tokens.typography.weights.bold : tokens.typography.weights.medium,
                    fontSize: tokens.typography.sizes.sm,
                    color: isPast ? tokens.colors.muted : tokens.colors.text,
                  }}
                >
                  {step.label}
                </span>
                {isPast ? (
                  <Badge tone="neutral">Đã khóa</Badge>
                ) : isCurrent ? (
                  <Badge tone="info">Đang làm</Badge>
                ) : (
                  <Badge tone="neutral">Chưa mở</Badge>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      {/* Active Section Content + Sticky Phiếu trả lời */}
      {(() => {
        const allQuestions = (sectionData.parts || []).flatMap((p) => p.questions || []);
        const answeredCount = allQuestions.filter((q) => {
          if (q.partType === 'WRITING_PART_2') return draftText.trim().length > 0;
          return Boolean((answers[q.id] || '').trim());
        }).length;
        const answerPct = allQuestions.length > 0 ? Math.round((answeredCount / allQuestions.length) * 100) : 0;

        return (
          <div className="ep-exam-layout">
            <div style={{ display: 'grid', gap: '18px' }}>
              {(sectionData.parts || []).map((part) => {
                const hasPassage = typeof part.passageContent === 'string' && part.passageContent.trim().length > 0;
                const isSplitReading = attempt.currentSection === 'READING' && hasPassage;

                const questionsBlock = (
                  <div style={{ display: 'grid', gap: '16px' }}>
                    {(part.questions || []).map((q) => {
                      if (q.partType === 'WRITING_PART_1') {
                        return (
                          <div
                            id={`mock-q-${q.id}`}
                            key={q.id}
                            style={{
                              padding: '16px',
                              border: `1px solid ${tokens.colors.border}`,
                              borderRadius: '12px',
                              backgroundColor: tokens.colors.bg,
                            }}
                          >
                            <div
                              style={{
                                fontWeight: tokens.typography.weights.semibold,
                                marginBottom: '8px',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              Câu {q.order} ({q.points}đ): {q.prompt}
                            </div>
                            <label className="tlu-label" htmlFor={`input-${q.id}`}>
                              Viết lại câu hoàn chỉnh:
                            </label>
                            <input
                              id={`input-${q.id}`}
                              type="text"
                              className="tlu-input"
                              value={answers[q.id] || ''}
                              onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                              placeholder="Nhập câu trả lời của bạn..."
                            />
                          </div>
                        );
                      }

                      if (q.partType === 'WRITING_PART_2') {
                        return (
                          <div id={`mock-q-${q.id}`} key={q.id} style={{ display: 'grid', gap: '12px' }}>
                            <div
                              style={{
                                padding: '16px',
                                borderRadius: '12px',
                                backgroundColor: tokens.colors.primarySoft,
                                border: '1px solid #C7D2FE',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '6px' }}>
                                Đề bài viết thư (20 điểm tự đối chiếu bài mẫu):
                              </div>
                              {q.prompt}
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '8px',
                              }}
                            >
                              <label className="tlu-label" htmlFor="mock-writing-letter" style={{ marginBottom: 0 }}>
                                Nội dung bức thư của bạn (mục tiêu 80–100 từ):
                              </label>
                              <Badge
                                tone={letterWordTone}
                                data-testid="mock-writing-word-count"
                                data-tone={letterWordTone}
                              >
                                {letterWordCount} từ {letterWordTone === 'success' ? '(Đạt chuẩn 80–100 từ)' : '(Mục tiêu 80–100 từ)'}
                              </Badge>
                            </div>

                            <textarea
                              id="mock-writing-letter"
                              aria-label="Nội dung bức thư"
                              className="tlu-textarea"
                              value={draftText}
                              onChange={(e) => setDraftText(e.target.value)}
                              placeholder="Hi ...,&#10;Thanks for your letter..."
                            />
                          </div>
                        );
                      }

                      const cleanPrompt = String(q.prompt ?? '').replace(/^Question\s+\d+\s*:\s*/i, '');
                      const isListeningP2 = q.partType === 'LISTENING_PART_2';

                      return (
                        <div
                          id={`mock-q-${q.id}`}
                          key={q.id}
                          style={{
                            padding: isListeningP2 ? '12px 14px' : '16px',
                            border: `1px solid ${tokens.colors.border}`,
                            borderRadius: '12px',
                            backgroundColor: tokens.colors.surface,
                          }}
                        >
                          {q.partType === 'READING_PART_2' ? (
                            <>
                              <div
                                style={{
                                  fontWeight: tokens.typography.weights.semibold,
                                  marginBottom: '8px',
                                }}
                              >
                                Câu {q.order}{' '}
                                <span style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
                                  ({q.points}đ)
                                </span>
                              </div>
                              <SignNoticeCard prompt={q.prompt} />
                            </>
                          ) : (
                            <div
                              style={{
                                fontWeight: tokens.typography.weights.semibold,
                                marginBottom: '10px',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              Câu {q.order}. {cleanPrompt}{' '}
                              <span style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
                                ({q.points}đ)
                              </span>
                            </div>
                          )}

                          {q.mediaUrl && (
                            <div style={{ marginBottom: '12px' }}>
                              <img
                                src={q.mediaUrl}
                                alt={`Minh họa câu ${q.order}`}
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '260px',
                                  borderRadius: tokens.radii.sm,
                                  border: `1px solid ${tokens.colors.border}`,
                                }}
                              />
                            </div>
                          )}

                          <QuestionOptions
                            question={q}
                            selectedValue={answers[q.id] || ''}
                            onSelect={handleAnswerChange}
                          />
                        </div>
                      );
                    })}
                  </div>
                );

                return (
                  <Card key={`${sectionData.key}-part-${part.partNumber}`} title={part.title}>
                    {part.instructions && (
                      <div
                        style={{
                          marginBottom: '14px',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          backgroundColor: '#F8FAFC',
                          border: `1px solid ${tokens.colors.border}`,
                          color: tokens.colors.muted,
                          fontSize: '0.88rem',
                          lineHeight: 1.55,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {part.instructions}
                      </div>
                    )}
                    {attempt.currentSection === 'LISTENING' && part.audioUrl && (
                      <StrictExamAudioPlayer attemptId={attempt.id} part={part} />
                    )}

                    {isSplitReading ? (
                      <div className="tlu-split-reading">
                        <div
                          style={{
                            position: 'sticky',
                            top: '210px',
                            padding: '16px',
                            borderRadius: '12px',
                            backgroundColor: tokens.colors.bg,
                            border: `1px solid ${tokens.colors.border}`,
                            maxHeight: '70vh',
                            overflowY: 'auto',
                          }}
                        >
                          {part.passageTitle && (
                            <h4 style={{ marginTop: 0, marginBottom: '10px' }}>{part.passageTitle}</h4>
                          )}
                          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: tokens.typography.sizes.sm }}>
                            {part.passageContent}
                          </div>
                        </div>
                        {questionsBlock}
                      </div>
                    ) : (
                      questionsBlock
                    )}
                  </Card>
                );
              })}
            </div>

            <aside className="ep-exam-sidebar" aria-label="Phiếu trả lời">
              <Card>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.95rem' }}>Phiếu trả lời</strong>
                  <span style={{ fontSize: '0.8rem', color: tokens.colors.muted, fontWeight: 600 }}>
                    {answeredCount}/{allQuestions.length} câu
                  </span>
                </div>
                <ProgressBar value={answerPct} tone={answerPct === 100 ? 'success' : 'info'} />

                <div className="ep-qgrid">
                  {allQuestions.map((q, idx) => {
                    const isAnswered =
                      q.partType === 'WRITING_PART_2'
                        ? draftText.trim().length > 0
                        : Boolean((answers[q.id] || '').trim());
                    return (
                      <button
                        key={q.id}
                        type="button"
                        className={`ep-qbtn${isAnswered ? ' ep-qbtn--answered' : ''}`}
                        onClick={() => {
                          document.getElementById(`mock-q-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                      >
                        {q.order ?? idx + 1}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: '0.75rem', color: tokens.colors.muted, marginBottom: '12px' }}>
                  🟢 Đã trả lời · Bấm số câu để nhảy nhanh
                </div>

                <div style={{ display: 'grid', gap: '8px' }}>
                  <Button
                    variant="primary"
                    style={{ width: '100%' }}
                    loading={submitting}
                    disabled={cancelling}
                    onClick={() => setConfirmModalOpen(true)}
                  >
                    {isWriting ? 'Nộp bài thi →' : 'Chuyển phần tiếp theo →'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    style={{ width: '100%', color: tokens.colors.danger, borderColor: '#FECACA' }}
                    disabled={submitting || cancelling}
                    onClick={() => setCancelModalOpen(true)}
                  >
                    Hủy bài thi
                  </Button>
                </div>
              </Card>
            </aside>
          </div>
        );
      })()}

      {/* Forward-only Action Bar */}
      <Card>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <span style={{ fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted }}>
            {isWriting
              ? 'Kiểm tra kỹ Part 1 (viết lại câu) và Part 2 (viết thư 80–100 từ) trước khi nộp bài.'
              : 'Lưu ý: Sau khi chuyển phần, bạn không thể quay lại phần thi hiện tại.'}
          </span>

          <Button
            variant={isWriting ? 'primary' : 'primary'}
            size="lg"
            loading={submitting}
            onClick={() => setConfirmModalOpen(true)}
          >
            {isWriting ? 'Nộp bài thi' : 'Chuyển sang phần tiếp theo'}
          </Button>
        </div>
      </Card>

      <Modal
        open={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title={isWriting ? 'Xác nhận nộp bài thi thử?' : 'Xác nhận chuyển sang phần tiếp theo?'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmModalOpen(false)} disabled={submitting}>
              Tiếp tục làm bài
            </Button>
            <Button variant="primary" loading={submitting} onClick={handleAdvanceOrSubmit}>
              {isWriting ? 'Xác nhận nộp bài' : 'Chuyển phần ngay'}
            </Button>
          </>
        }
      >
        {isWriting ? (
          <p style={{ margin: 0 }}>
            Sau khi nộp bài, hệ thống sẽ chấm điểm tự động tối đa <strong>60 điểm</strong> (Nghe 20đ, Đọc 30đ, Viết
            Part 1 10đ) và hiển thị bài mẫu đối chiếu cho phần viết thư Part 2.
          </p>
        ) : (
          <p style={{ margin: 0 }}>
            Bạn chuẩn bị chuyển sang <strong>{nextSectionLabel}</strong>. Phần thi hiện tại sẽ bị{' '}
            <strong>khóa vĩnh viễn</strong> và bạn không thể quay lại chỉnh sửa đáp án.
          </p>
        )}
      </Modal>
      <Modal
        open={cancelModalOpen}
        onClose={() => !cancelling && setCancelModalOpen(false)}
        title="Xác nhận hủy bài thi?"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={cancelling}
              onClick={() => setCancelModalOpen(false)}
            >
              Tiếp tục làm bài
            </Button>
            <Button variant="danger" loading={cancelling} onClick={handleCancelExam}>
              Xác nhận hủy bài thi
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, lineHeight: 1.6 }}>
          Nếu bạn hủy bài thi ngay bây giờ, toàn bộ câu trả lời và bài viết trong lượt thi này sẽ bị xóa và không được tính điểm. Bạn có chắc chắn muốn hủy không?
        </p>
      </Modal>
    </div>
  );
}
