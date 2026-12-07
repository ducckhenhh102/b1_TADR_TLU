import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  ProgressBar,
  apiRequest,
  tokens,
} from '@tlu-b1/ui';

const TYPE_LABELS = {
  THEORY: 'Lý thuyết',
  VOCAB: 'Từ vựng',
  QUIZ: 'Trắc nghiệm',
  READING: 'Đọc hiểu',
  LISTENING: 'Nghe hiểu',
  WRITING_TRANSFORM: 'Viết lại câu',
  WRITING_LETTER: 'Viết thư',
  SPEAKING: 'Luyện Nói',
};

const STATUS_META = {
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  IN_PROGRESS: { label: 'Đang học', tone: 'warning' },
  NOT_STARTED: { label: 'Chưa học', tone: 'neutral' },
};

export default function StageDetail() {
  const { stageOrder } = useParams();
  const [stage, setStage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (String(stageOrder) === '5') return undefined;
    let active = true;
    setLoading(true);
    apiRequest('/api/roadmap')
      .then((res) => {
        if (!active) return;
        const found = (res?.stages ?? []).find((s) => String(s.order) === String(stageOrder));
        if (!found) {
          setError('Không tìm thấy chặng học này.');
        } else {
          setStage(found);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Không thể tải danh sách bài học.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stageOrder]);

  if (String(stageOrder) === '5') {
    return <Navigate to="/mock-exams" replace />;
  }

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải nội dung chặng học...</div>;
  }

  if (error || !stage) {
    return (
      <div style={{ display: 'grid', gap: '16px' }}>
        <Alert tone="danger">{error || 'Không tìm thấy chặng học.'}</Alert>
        <div>
          <Link to="/dashboard">
            <Button variant="secondary">← Quay lại Lộ trình</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div>
        <Link to="/dashboard" style={{ fontSize: tokens.typography.sizes.sm }}>
          ← Quay lại Lộ trình 5 chặng
        </Link>
      </div>

      <Card
        title={stage.title}
        subtitle={stage.description}
        actions={
          <Badge tone={stage.passed ? 'success' : 'info'}>
            {stage.passed ? 'Đã đạt chặng' : `Đạt chuẩn: ${stage.passThreshold ?? 70}%`}
          </Badge>
        }
      >
        <ProgressBar
          value={stage.completionPct ?? 0}
          label={`${stage.completedLessons ?? 0} / ${stage.totalLessons ?? 0} bài hoàn thành`}
          tone={stage.passed ? 'success' : 'info'}
        />
      </Card>

      <div style={{ display: 'grid', gap: '12px' }}>
        {(stage.lessons ?? []).map((lesson) => {
          const statusInfo = STATUS_META[lesson.progress?.status] || STATUS_META.NOT_STARTED;
          const lessonPath = lesson.type === 'SPEAKING' ? '/speaking' : `/lessons/${lesson.id}`;
          return (
            <Card key={lesson.id}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <Badge tone="info">{TYPE_LABELS[lesson.type] || lesson.type}</Badge>
                    <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                    {lesson.questionCount > 0 && (
                      <span style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted }}>
                        {lesson.questionCount} câu hỏi
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: tokens.typography.weights.semibold, fontSize: '1rem' }}>
                    {lesson.title}
                  </div>
                  <div style={{ fontSize: tokens.typography.sizes.xs, color: tokens.colors.muted, marginTop: '4px' }}>
                    Điểm cao nhất: <strong>{lesson.progress?.bestScore ?? 0}%</strong> · Số lần làm:{' '}
                    <strong>{lesson.progress?.attemptsCount ?? 0}</strong>
                  </div>
                </div>
                <Link to={lessonPath}>
                  <Button variant={lesson.progress?.status === 'COMPLETED' ? 'secondary' : 'primary'} size="sm">
                    {lesson.progress?.status === 'COMPLETED' ? 'Ôn lại' : 'Bắt đầu học'}
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
