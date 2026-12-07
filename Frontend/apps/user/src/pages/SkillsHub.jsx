import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  ProgressBar,
  apiRequest,
  tokens,
} from '@tlu-b1/ui';

const SKILLS = [
  {
    key: 'listening',
    label: 'Nghe hiểu',
    shortLabel: 'Nghe',
    icon: '🎧',
    color: '#4F46E5',
    softBg: '#EEF2FF',
    borderColor: '#C7D2FE',
    subtitle: 'Luyện Nghe KET 5 (Part 1–5) kèm transcript & audio chuẩn',
    lessonTypes: ['LISTENING'],
    stageOrder: 3,
  },
  {
    key: 'speaking',
    label: 'Luyện Nói',
    shortLabel: 'Nói',
    icon: '🎙️',
    color: '#059669',
    softBg: '#ECFDF5',
    borderColor: '#A7F3D0',
    subtitle: 'Part 1 cá nhân hóa thông tin + 10 chủ đề Part 2 có bài mẫu & ghi âm',
    lessonTypes: ['SPEAKING'],
    stageOrder: 4,
    directPath: '/speaking',
  },
  {
    key: 'reading',
    label: 'Đọc hiểu',
    shortLabel: 'Đọc',
    icon: '📖',
    color: '#0284C7',
    softBg: '#E0F2FE',
    borderColor: '#BAE6FD',
    subtitle: 'Biển báo, ghép thông tin, đọc hiểu đoạn văn & điền từ B1',
    lessonTypes: ['READING'],
    stageOrder: 2,
  },
  {
    key: 'writing',
    label: 'Luyện Viết',
    shortLabel: 'Viết',
    icon: '✍️',
    color: '#D97706',
    softBg: '#FFFBEB',
    borderColor: '#FDE68A',
    subtitle: 'Viết lại câu 35 câu & Viết thư/Email B1 (80–100 từ)',
    lessonTypes: ['WRITING_TRANSFORM', 'WRITING_LETTER'],
    stageOrder: 4,
  },
];

const STATUS_META = {
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  IN_PROGRESS: { label: 'Đang học', tone: 'warning' },
  NOT_STARTED: { label: 'Chưa học', tone: 'neutral' },
};

const TYPE_LABELS = {
  LISTENING: 'Nghe hiểu',
  SPEAKING: 'Luyện Nói',
  READING: 'Đọc hiểu',
  WRITING_TRANSFORM: 'Viết lại câu',
  WRITING_LETTER: 'Viết thư B1',
};

export default function SkillsHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSkill = searchParams.get('skill') || 'listening';
  const activeSkillKey = SKILLS.some((s) => s.key === requestedSkill) ? requestedSkill : 'listening';

  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/api/roadmap')
      .then((res) => {
        if (!active) return;
        setStages(res?.stages ?? []);
        setError('');
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải danh sách bài luyện kỹ năng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allLessons = useMemo(() => {
    const items = [];
    for (const stage of stages) {
      for (const lesson of stage.lessons ?? []) {
        items.push({
          ...lesson,
          stageOrder: stage.order,
          stageTitle: stage.title,
        });
      }
    }
    return items;
  }, [stages]);

  const skillSummaries = useMemo(() => {
    return SKILLS.map((skill) => {
      const lessons = allLessons.filter((l) => skill.lessonTypes.includes(l.type));
      const completed = lessons.filter((l) => l.progress?.status === 'COMPLETED').length;
      const pct = lessons.length > 0 ? Math.round((completed / lessons.length) * 100) : 0;
      return {
        ...skill,
        lessons,
        completed,
        total: lessons.length,
        pct,
      };
    });
  }, [allLessons]);

  const activeSkill = skillSummaries.find((s) => s.key === activeSkillKey) || skillSummaries[0];

  function selectSkill(key) {
    setSearchParams({ skill: key }, { replace: true });
  }

  return (
    <div style={{ display: 'grid', gap: '22px' }}>
      <section className="ep-hero">
        <div className="ep-hero-pill">🎯 Luyện tập chuyên sâu theo kỹ năng • Chuẩn đầu ra B1 TLU</div>
        <h1 style={{ margin: '0 0 8px 0', fontSize: '1.7rem', lineHeight: 1.25, color: '#FFFFFF' }}>
          Luyện 4 Kỹ năng: Nghe – Nói – Đọc – Viết
        </h1>
        <p style={{ margin: 0, color: '#CBD5E1', maxWidth: '640px', fontSize: '0.94rem' }}>
          Chọn nhanh từng kỹ năng để luyện tập tập trung, theo dõi điểm cao nhất từng bài và củng cố kỹ năng còn yếu trước khi vào phòng thi thử 75 phút.
        </p>
      </section>

      {error && <Alert tone="danger">{error}</Alert>}

      {/* 4 Skill Overview Cards */}
      <section className="tlu-grid-4" aria-label="Chọn kỹ năng luyện tập">
        {skillSummaries.map((skill) => {
          const isSelected = skill.key === activeSkill.key;
          return (
            <button
              key={skill.key}
              type="button"
              onClick={() => selectSkill(skill.key)}
              aria-pressed={isSelected}
              className="ep-card-hover"
              style={{
                textAlign: 'left',
                padding: '16px',
                borderRadius: '16px',
                border: `2px solid ${isSelected ? skill.color : tokens.colors.border}`,
                backgroundColor: isSelected ? skill.softBg : '#FFFFFF',
                cursor: 'pointer',
                fontFamily: tokens.typography.fontFamily,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                boxShadow: isSelected ? `0 8px 20px -6px ${skill.borderColor}` : '0 1px 3px rgba(15,23,42,0.04)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '11px',
                    backgroundColor: isSelected ? '#FFFFFF' : skill.softBg,
                    border: `1px solid ${skill.borderColor}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.15rem',
                  }}
                >
                  {skill.icon}
                </span>
                <Badge tone={skill.pct === 100 && skill.total > 0 ? 'success' : isSelected ? 'info' : 'neutral'}>
                  {skill.completed}/{skill.total} bài
                </Badge>
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1rem', color: tokens.colors.text }}>
                  {skill.label}
                </div>
                <div style={{ fontSize: '0.78rem', color: tokens.colors.muted, marginTop: '3px', lineHeight: 1.4 }}>
                  {skill.subtitle}
                </div>
              </div>
              <ProgressBar value={skill.pct} tone={skill.pct === 100 && skill.total > 0 ? 'success' : 'info'} />
            </button>
          );
        })}
      </section>

      {/* Segmented Skill Tabs */}
      <div className="tlu-tab-bar" role="tablist" aria-label="Chuyển đổi kỹ năng">
        {skillSummaries.map((skill) => (
          <button
            key={skill.key}
            type="button"
            role="tab"
            aria-selected={skill.key === activeSkill.key}
            className={`tlu-tab-btn${skill.key === activeSkill.key ? ' tlu-tab-btn--active' : ''}`}
            onClick={() => selectSkill(skill.key)}
          >
            {skill.icon} {skill.label} ({skill.total})
          </button>
        ))}
      </div>

      {/* Active Skill Lessons */}
      <Card
        title={`${activeSkill.icon} Kỹ năng ${activeSkill.label}`}
        subtitle={activeSkill.subtitle}
        actions={
          activeSkill.directPath ? (
            <Link to={activeSkill.directPath}>
              <Button variant="primary" size="sm">Mở phòng luyện {activeSkill.shortLabel} →</Button>
            </Link>
          ) : (
            <Link to={`/stages/${activeSkill.stageOrder}`}>
              <Button variant="secondary" size="sm">Xem toàn bộ Chặng {activeSkill.stageOrder}</Button>
            </Link>
          )
        }
      >
        {loading ? (
          <div style={{ color: tokens.colors.muted, padding: '16px 0' }}>Đang tải danh sách bài luyện...</div>
        ) : activeSkill.key === 'speaking' ? (
          <div style={{ display: 'grid', gap: '14px' }}>
            <div className="tlu-grid-2">
              <div
                style={{
                  padding: '16px',
                  borderRadius: '14px',
                  border: `1px solid ${tokens.colors.border}`,
                  backgroundColor: '#F8FAFC',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <Badge tone="success">Part 1 • Phỏng vấn cá nhân</Badge>
                  <h4 style={{ margin: '8px 0 4px 0', fontSize: '1rem' }}>
                    Bài mẫu Part 1 có phần thay thông tin của bạn
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: tokens.colors.muted }}>
                    Nhập tên, quê quán, chuyên ngành, sở thích... để hệ thống tự điền vào 7 câu trả lời mẫu chuẩn B1 TLU và đọc mẫu.
                  </p>
                </div>
                <div>
                  <Link to="/speaking">
                    <Button variant="primary" size="sm">Luyện Part 1 ngay →</Button>
                  </Link>
                </div>
              </div>

              <div
                style={{
                  padding: '16px',
                  borderRadius: '14px',
                  border: `1px solid ${tokens.colors.border}`,
                  backgroundColor: '#F8FAFC',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <Badge tone="info">Part 2 • 10 Chủ đề trọng tâm</Badge>
                  <h4 style={{ margin: '8px 0 4px 0', fontSize: '1rem' }}>
                    10 Chủ đề Nói B1 kèm bài mẫu, gợi ý & ghi âm
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: tokens.colors.muted }}>
                    Luyện nói theo 10 chủ đề đề cương ĐH Thủy Lợi với bài mẫu tham khảo, từ vựng gợi ý và trình ghi âm trực tiếp.
                  </p>
                </div>
                <div>
                  <Link to="/speaking">
                    <Button variant="secondary" size="sm">Luyện 10 chủ đề Part 2 →</Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : activeSkill.lessons.length === 0 ? (
          <Alert tone="info">Chưa có bài học nào trong kỹ năng này.</Alert>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {activeSkill.lessons.map((lesson) => {
              const statusInfo = STATUS_META[lesson.progress?.status] || STATUS_META.NOT_STARTED;
              const lessonPath = lesson.type === 'SPEAKING' ? '/speaking' : `/lessons/${lesson.id}`;
              return (
                <div
                  key={lesson.id}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    border: `1px solid ${tokens.colors.border}`,
                    backgroundColor: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '5px' }}>
                      <Badge tone="info">{TYPE_LABELS[lesson.type] || lesson.type}</Badge>
                      <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                      {lesson.questionCount > 0 && (
                        <span style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
                          {lesson.questionCount} câu hỏi
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem', color: tokens.colors.text }}>
                      {lesson.title}
                    </div>
                    <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '3px' }}>
                      Điểm cao nhất: <strong>{lesson.progress?.bestScore ?? 0}%</strong> · Số lần làm:{' '}
                      <strong>{lesson.progress?.attemptsCount ?? 0}</strong>
                    </div>
                  </div>
                  <Link to={lessonPath}>
                    <Button variant={lesson.progress?.status === 'COMPLETED' ? 'secondary' : 'primary'} size="sm">
                      {lesson.progress?.status === 'COMPLETED' ? 'Ôn lại' : 'Bắt đầu luyện'}
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
