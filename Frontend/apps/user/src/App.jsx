import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Alert, AuthProvider, Badge, Button, Card, RequireAuth, apiRequest, tokens } from '@tlu-b1/ui';
import Layout from './components/Layout.jsx';
import AuthGate from './pages/AuthGate.jsx';
import Dashboard from './pages/Dashboard.jsx';
import StageDetail from './pages/StageDetail.jsx';
import PracticeLesson from './pages/PracticeLesson.jsx';
import WritingLetter from './pages/WritingLetter.jsx';
import SpeakingPractice from './pages/SpeakingPractice.jsx';
import WrongNotebook from './pages/WrongNotebook.jsx';

function LessonDispatcher() {
  const { lessonId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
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
  }, [lessonId]);

  if (loading) {
    return <div style={{ color: tokens.colors.muted, padding: '24px 0' }}>Đang tải bài học...</div>;
  }

  if (error || !data?.lesson) {
    return <Alert tone="danger">{error || 'Không tìm thấy bài học.'}</Alert>;
  }

  if (data.lesson.type === 'WRITING_LETTER') {
    return <WritingLetter lessonId={lessonId} initialData={data} />;
  }

  if (data.lesson.type === 'SPEAKING') {
    return <SpeakingPractice />;
  }

  return <PracticeLesson lessonId={lessonId} initialData={data} />;
}

function MockExamsPlaceholder() {
  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <Link to="/dashboard" style={{ fontSize: tokens.typography.sizes.sm }}>
        ← Quay lại Lộ trình 5 chặng
      </Link>
      <Card
        title="Chặng 5: Thi thử 75 phút"
        subtitle="Phòng thi thử chuẩn cấu trúc Đọc–Viết (60 phút) & Nghe hiểu (15 phút) Đại học Thủy Lợi."
        actions={<Badge tone="info">Sẵn sàng mở rộng</Badge>}
      >
        <p style={{ marginTop: 0, color: tokens.colors.muted }}>
          Chức năng danh sách đề thi thử, phòng thi bấm giờ 75 phút và bảng kết quả chi tiết sẽ được kích hoạt ở bước tiếp theo.
        </p>
        <Link to="/dashboard">
          <Button variant="secondary">Quay lại Lộ trình học</Button>
        </Link>
      </Card>
    </div>
  );
}

function ProtectedPage({ children }) {
  return (
    <RequireAuth redirectTo="/login">
      <Layout>{children}</Layout>
    </RequireAuth>
  );
}

export function AppRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<AuthGate />} />
        <Route
          path="/"
          element={
            <RequireAuth redirectTo="/login">
              <Navigate to="/dashboard" replace />
            </RequireAuth>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedPage>
              <Dashboard />
            </ProtectedPage>
          }
        />
        <Route
          path="/stages/:stageOrder"
          element={
            <ProtectedPage>
              <StageDetail />
            </ProtectedPage>
          }
        />
        <Route
          path="/lessons/:lessonId"
          element={
            <ProtectedPage>
              <LessonDispatcher />
            </ProtectedPage>
          }
        />
        <Route
          path="/speaking"
          element={
            <ProtectedPage>
              <SpeakingPractice />
            </ProtectedPage>
          }
        />
        <Route
          path="/wrong-questions"
          element={
            <ProtectedPage>
              <WrongNotebook />
            </ProtectedPage>
          }
        />
        <Route
          path="/mock-exams"
          element={
            <ProtectedPage>
              <MockExamsPlaceholder />
            </ProtectedPage>
          }
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
