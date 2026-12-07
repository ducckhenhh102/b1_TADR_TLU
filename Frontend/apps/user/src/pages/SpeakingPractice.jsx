import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, TimerDisplay, apiRequest, tokens } from '@tlu-b1/ui';

const PART_PRESETS = {
  part1: { label: 'Part 1: Giới thiệu (2 phút)', seconds: 120 },
  part2Prep: { label: 'Part 2: Chuẩn bị (30 giây)', seconds: 30 },
  part2Talk: { label: 'Part 2: Trình bày (3–4 phút)', seconds: 210 },
  part3: { label: 'Part 3: Thảo luận (3–4 phút)', seconds: 210 },
};

const PART1_PROFILE_KEY = 'tlu-b1-speaking-part1-profile';

const DEFAULT_PART1_PROFILE = {
  name: 'Nguyen Minh Anh',
  dob: '15th May 2004',
  pob: 'Nam Dinh',
  address: 'a rented room near Thuyloi University',
  year: 'second-year',
  major: 'Information Technology',
  hobbies: 'listening to music, playing football and reading books',
  futurePlan: 'graduating with a good degree and finding a stable job in Hanoi',
};

function loadPart1Profile() {
  try {
    const raw = window.localStorage.getItem(PART1_PROFILE_KEY);
    if (!raw) return DEFAULT_PART1_PROFILE;
    return { ...DEFAULT_PART1_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PART1_PROFILE;
  }
}

function speakEnglishText(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text || '').trim());
    utter.lang = 'en-GB';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
}

export default function SpeakingPractice() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showPart1Model, setShowPart1Model] = useState(false);
  const [showPart2Model, setShowPart2Model] = useState(false);
  const [showPart3Model, setShowPart3Model] = useState(false);
  const [part1Profile, setPart1Profile] = useState(loadPart1Profile);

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

  useEffect(() => {
    try {
      window.localStorage.setItem(PART1_PROFILE_KEY, JSON.stringify(part1Profile));
    } catch {
      // Ignore storage errors
    }
  }, [part1Profile]);

  function updateProfileField(field, value) {
    setPart1Profile((prev) => ({ ...prev, [field]: value }));
  }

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
                setShowPart2Model(false);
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
                <ul style={{ margin: '0 0 12px 0', paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                  {(topic.part1 ?? []).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowPart1Model((s) => !s)}
                >
                  {showPart1Model ? 'Ẩn bài mẫu & thông tin Part 1' : 'Bài mẫu & Điền thông tin Part 1'}
                </Button>
              </Card>

              <Card title="Part 2 (30s chuẩn bị + 3–4 phút)" subtitle="Cue Card">
                <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: '8px' }}>
                  {topic.part2?.prompt}
                </div>
                <div style={{ fontSize: '0.85rem', color: tokens.colors.muted, marginBottom: '6px' }}>
                  You should say:
                </div>
                <ul style={{ margin: '0 0 12px 0', paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.9rem' }}>
                  {(topic.part2?.bullets ?? []).map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
                {topic.part2ModelAnswer && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPart2Model((s) => !s)}
                  >
                    {showPart2Model ? 'Ẩn bài mẫu Part 2' : 'Xem bài mẫu Part 2'}
                  </Button>
                )}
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

            {showPart1Model && (() => {
              const p = {
                name: part1Profile.name.trim() || DEFAULT_PART1_PROFILE.name,
                dob: part1Profile.dob.trim() || DEFAULT_PART1_PROFILE.dob,
                pob: part1Profile.pob.trim() || DEFAULT_PART1_PROFILE.pob,
                address: part1Profile.address.trim() || DEFAULT_PART1_PROFILE.address,
                year: part1Profile.year.trim() || DEFAULT_PART1_PROFILE.year,
                major: part1Profile.major.trim() || DEFAULT_PART1_PROFILE.major,
                hobbies: part1Profile.hobbies.trim() || DEFAULT_PART1_PROFILE.hobbies,
                futurePlan: part1Profile.futurePlan.trim() || DEFAULT_PART1_PROFILE.futurePlan,
              };
              const fullPart1Speech =
                `Good morning. My name is ${p.name}. I was born on ${p.dob} in ${p.pob}. ` +
                `Currently, I am living in ${p.address}. I am a ${p.year} student at Thuyloi University, majoring in ${p.major}. ` +
                `In my free time, my hobbies are ${p.hobbies} because they help me relax after hard-working days. ` +
                `In the future, I plan to ${p.futurePlan}. Thank you for listening.`;

              return (
                <Card
                  title="Bài mẫu Part 1 & Thay thông tin cá nhân của bạn"
                  subtitle="Nhập thông tin của bạn bên dưới — bài mẫu tiếng Anh sẽ tự động cập nhật theo thời gian thực và được lưu cho cả 10 chủ đề."
                  actions={
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => speakEnglishText(fullPart1Speech)}
                      >
                        🔊 Nghe đọc mẫu
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPart1Profile(DEFAULT_PART1_PROFILE)}
                      >
                        Khôi phục mẫu
                      </Button>
                    </div>
                  }
                >
                  <div className="tlu-grid-2" style={{ marginBottom: '16px', gap: '12px' }}>
                    <div>
                      <label className="tlu-label" htmlFor="p1-name">1. Họ và tên (Name)</label>
                      <input
                        id="p1-name"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.name}
                        onChange={(e) => updateProfileField('name', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.name}
                      />
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-dob">2. Ngày sinh (Date of birth)</label>
                      <input
                        id="p1-dob"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.dob}
                        onChange={(e) => updateProfileField('dob', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.dob}
                      />
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-pob">3. Quê quán / Nơi sinh (Place of birth)</label>
                      <input
                        id="p1-pob"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.pob}
                        onChange={(e) => updateProfileField('pob', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.pob}
                      />
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-address">4. Nơi ở hiện tại (Address)</label>
                      <input
                        id="p1-address"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.address}
                        onChange={(e) => updateProfileField('address', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.address}
                      />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                        {[
                          'a rented room near Thuyloi University',
                          'the university dormitory',
                          'my family in Hanoi',
                        ].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateProfileField('address', preset)}
                            style={{
                              fontSize: '0.72rem',
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              border: `1px solid ${tokens.colors.border}`,
                              backgroundColor: part1Profile.address === preset ? tokens.colors.primarySoft : '#fff',
                              color: part1Profile.address === preset ? tokens.colors.primary : tokens.colors.muted,
                              cursor: 'pointer',
                            }}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-year">5a. Năm học (Year)</label>
                      <input
                        id="p1-year"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.year}
                        onChange={(e) => updateProfileField('year', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.year}
                      />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                        {['first-year', 'second-year', 'third-year', 'final-year'].map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => updateProfileField('year', yr)}
                            style={{
                              fontSize: '0.72rem',
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              border: `1px solid ${tokens.colors.border}`,
                              backgroundColor: part1Profile.year === yr ? tokens.colors.primarySoft : '#fff',
                              color: part1Profile.year === yr ? tokens.colors.primary : tokens.colors.muted,
                              cursor: 'pointer',
                            }}
                          >
                            {yr}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-major">5b. Ngành học (Major)</label>
                      <input
                        id="p1-major"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.major}
                        onChange={(e) => updateProfileField('major', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.major}
                      />
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-hobbies">6. Sở thích (Hobbies)</label>
                      <input
                        id="p1-hobbies"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.hobbies}
                        onChange={(e) => updateProfileField('hobbies', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.hobbies}
                      />
                    </div>
                    <div>
                      <label className="tlu-label" htmlFor="p1-future">7. Dự định tương lai (Future plan)</label>
                      <input
                        id="p1-future"
                        type="text"
                        className="tlu-input"
                        value={part1Profile.futurePlan}
                        onChange={(e) => updateProfileField('futurePlan', e.target.value)}
                        placeholder={DEFAULT_PART1_PROFILE.futurePlan}
                      />
                    </div>
                  </div>

                  <div
                    data-testid="part1-model-preview"
                    style={{
                      padding: '16px',
                      borderRadius: tokens.radii.md,
                      backgroundColor: tokens.colors.primarySoft,
                      border: '1px solid #C7D2FE',
                      fontSize: '0.96rem',
                      lineHeight: 1.75,
                      color: tokens.colors.text,
                    }}
                  >
                    Good morning. My name is <strong style={{ color: tokens.colors.primary }}>{p.name}</strong>.
                    I was born on <strong style={{ color: tokens.colors.primary }}>{p.dob}</strong> in{' '}
                    <strong style={{ color: tokens.colors.primary }}>{p.pob}</strong>. Currently, I am living in{' '}
                    <strong style={{ color: tokens.colors.primary }}>{p.address}</strong>. I am a{' '}
                    <strong style={{ color: tokens.colors.primary }}>{p.year}</strong> student at Thuyloi University,
                    majoring in <strong style={{ color: tokens.colors.primary }}>{p.major}</strong>. In my free time,
                    my hobbies are <strong style={{ color: tokens.colors.primary }}>{p.hobbies}</strong> because they help
                    me relax after hard-working days. In the future, I plan to{' '}
                    <strong style={{ color: tokens.colors.primary }}>{p.futurePlan}</strong>. Thank you for listening.
                  </div>
                </Card>
              );
            })()}

            {showPart2Model && topic.part2ModelAnswer && (
              <Card
                title={`Bài mẫu Part 2 — ${topic.title}`}
                style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' }}
                actions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => speakEnglishText(topic.part2ModelAnswer)}
                  >
                    🔊 Nghe đọc mẫu
                  </Button>
                }
              >
                <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.94rem', lineHeight: 1.7 }}>
                  {topic.part2ModelAnswer}
                </div>
              </Card>
            )}

            {showPart3Model && topic.part3ModelAnswer && (
              <Card
                title="Gợi ý trả lời mẫu Part 3"
                style={{ backgroundColor: tokens.colors.successSoft, borderColor: '#BBF7D0' }}
                actions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => speakEnglishText(topic.part3ModelAnswer)}
                  >
                    🔊 Nghe đọc mẫu
                  </Button>
                }
              >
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
