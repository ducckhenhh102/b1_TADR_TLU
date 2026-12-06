import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, TimerDisplay, apiRequest, tokens } from '@tlu-b1/ui';

const PART_PRESETS = {
  part1: { label: 'Part 1: Giới thiệu (2 phút)', seconds: 120 },
  part2Prep: { label: 'Part 2: Chuẩn bị (30 giây)', seconds: 30 },
  part2Talk: { label: 'Part 2: Trình bày (3–4 phút)', seconds: 210 },
  part3: { label: 'Part 3: Thảo luận (3–4 phút)', seconds: 210 },
};

export default function SpeakingPractice() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showPart3Model, setShowPart3Model] = useState(false);

  // Timers
  const [activePreset, setActivePreset] = useState('part1');
  const [secondsLeft, setSecondsLeft] = useState(PART_PRESETS.part1.seconds);
  const [timerRunning, setTimerRunning] = useState(false);

  // Local-only MediaRecorder state
  const [isRecording, setIsRecording] = useState(false);
  const [micNotice, setMicNotice] = useState('');
  const [audioUrl, setAudioUrl] = useState(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  // Completion state
  const [completing, setCompleting] = useState(false);
  const [completeMessage, setCompleteMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/api/speaking/topics')
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải danh sách chủ đề Nói.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [audioUrl]);

  function selectTimerPreset(key) {
    setActivePreset(key);
    setTimerRunning(false);
    setSecondsLeft(PART_PRESETS[key].seconds);
  }

  async function handleStartRecording() {
    setMicNotice('');

    if (
      typeof window === 'undefined' ||
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicNotice(
        'Không thể truy cập micro vì trình duyệt không hỗ trợ MediaRecorder. Bạn vẫn có thể sử dụng đầy đủ đồng hồ bấm giờ, thẻ gợi ý (Cue Card) và bài mẫu Part 3 để tự luyện nói.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }
        const nextUrl = URL.createObjectURL(blob);
        setAudioUrl(nextUrl);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setMicNotice(
        'Không thể truy cập micro (quyền truy cập bị từ chối hoặc không tìm thấy thiết bị). Bạn vẫn có thể luyện nói bình thường với đồng hồ bấm giờ, Cue Card và bài mẫu Part 3.',
      );
      setIsRecording(false);
    }
  }

  function handleStopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  async function handleMarkCompleted() {
    if (!data?.id) return;
    const topic = topics[selectedIndex];
    setCompleting(true);
    setCompleteMessage('');
    try {
      await apiRequest(`/api/speaking/topics/${data.id}/complete`, {
        method: 'POST',
        body: {
          topicNo: topic?.topicNumber,
        },
      });
      setCompleteMessage(`Đã ghi nhận hoàn thành luyện tập ${topic?.title || 'chủ đề nói'}!`);
    } catch (err) {
      setError(err?.message || 'Không thể lưu tiến độ luyện nói.');
    } finally {
      setCompleting(false);
    }
  }

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải 10 chủ đề Luyện Nói B1...</div>;
  }

  if (error && !data) {
    return <Alert tone="danger">{error}</Alert>;
  }

  const topics = Array.isArray(data?.topics) ? data.topics : [];
  const topic = topics[selectedIndex] || null;

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <Link to="/stages/4" style={{ fontSize: tokens.typography.sizes.sm }}>
        ← Quay lại Chặng 4
      </Link>

      <Card
        title={data?.title || 'Luyện Nói B1 — 10 Chủ đề chính thức TLU'}
        subtitle="Ghi âm lưu cục bộ trên trình duyệt để bạn tự nghe lại (không tải lên máy chủ)."
        actions={
          <Button onClick={handleMarkCompleted} loading={completing}>
            Đánh dấu đã luyện chủ đề này
          </Button>
        }
      >
        {completeMessage && (
          <Alert tone="success" style={{ marginBottom: '14px' }}>
            {completeMessage}
          </Alert>
        )}
        {error && (
          <Alert tone="danger" style={{ marginBottom: '14px' }}>
            {error}
          </Alert>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
          {topics.map((t, idx) => (
            <Button
              key={t.topicNumber ?? idx}
              size="sm"
              variant={idx === selectedIndex ? 'primary' : 'secondary'}
              onClick={() => {
                setSelectedIndex(idx);
                setShowPart3Model(false);
                setCompleteMessage('');
              }}
            >
              Topic {t.topicNumber ?? idx + 1}
            </Button>
          ))}
        </div>

        {/* Timers & Local Recorder Bar */}
        <div
          style={{
            padding: '16px',
            borderRadius: tokens.radii.md,
            backgroundColor: tokens.colors.bg,
            border: `1px solid ${tokens.colors.border}`,
            display: 'grid',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {Object.entries(PART_PRESETS).map(([key, preset]) => (
              <Button
                key={key}
                size="sm"
                variant={activePreset === key ? 'primary' : 'secondary'}
                onClick={() => selectTimerPreset(key)}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <TimerDisplay
                seconds={secondsLeft}
                label={PART_PRESETS[activePreset].label}
                warningThreshold={30}
                dangerThreshold={10}
              />
              <Button size="sm" variant="secondary" onClick={() => setTimerRunning((r) => !r)}>
                {timerRunning ? 'Tạm dừng' : 'Bắt đầu đồng hồ'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => selectTimerPreset(activePreset)}>
                Đặt lại
              </Button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {isRecording ? (
                <Button variant="danger" size="sm" onClick={handleStopRecording}>
                  Dừng ghi âm
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={handleStartRecording}>
                  Bắt đầu ghi âm
                </Button>
              )}
              {isRecording && <Badge tone="danger">Đang ghi âm...</Badge>}
            </div>
          </div>

          {micNotice && (
            <Alert tone="warning" title="Thông báo Micro">
              {micNotice}
            </Alert>
          )}

          {audioUrl && (
            <div>
              <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginBottom: '6px' }}>
                Bản ghi âm cục bộ của bạn (chỉ lưu trên trình duyệt):
              </div>
              <audio controls src={audioUrl} style={{ width: '100%' }} />
            </div>
          )}
        </div>

        {topic && (
          <div style={{ display: 'grid', gap: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '1.25rem', color: tokens.colors.primaryDark }}>
              {topic.title}
            </h2>

            <div className="tlu-grid-3">
              <Card title="Part 1 (2 phút)" subtitle="Giới thiệu bản thân">
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                  {(topic.part1 ?? []).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </Card>

              <Card title="Part 2 (30s chuẩn bị + 3–4 phút)" subtitle="Cue Card">
                <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '8px' }}>
                  {topic.part2?.prompt}
                </div>
                <div style={{ fontSize: '0.85rem', color: tokens.colors.muted, marginBottom: '6px' }}>
                  You should say:
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                  {(topic.part2?.bullets ?? []).map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </Card>

              <Card title="Part 3 (3–4 phút)" subtitle="Câu hỏi thảo luận">
                <ol style={{ margin: '0 0 12px 0', paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                  {(topic.part3 ?? []).map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ol>
                {topic.part3ModelAnswer && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPart3Model((s) => !s)}
                  >
                    {showPart3Model ? 'Ẩn bài mẫu Part 3' : 'Xem bài mẫu Part 3'}
                  </Button>
                )}
              </Card>
            </div>

            {showPart3Model && topic.part3ModelAnswer && (
              <Card title="Gợi ý trả lời mẫu Part 3" style={{ backgroundColor: tokens.colors.successSoft, borderColor: '#BBF7D0' }}>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.925rem', lineHeight: 1.65 }}>
                  {topic.part3ModelAnswer}
                </div>
              </Card>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
