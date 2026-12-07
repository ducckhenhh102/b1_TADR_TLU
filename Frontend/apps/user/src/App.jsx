import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Alert, AuthProvider, RequireAuth, apiRequest, tokens } from '@tlu-b1/ui';
import Layout from './components/Layout.jsx';
import AuthGate from './pages/AuthGate.jsx';
import Dashboard from './pages/Dashboard.jsx';
import StageDetail from './pages/StageDetail.jsx';
import PracticeLesson from './pages/PracticeLesson.jsx';
import WritingLetter from './pages/WritingLetter.jsx';
import SpeakingPractice from './pages/SpeakingPractice.jsx';
import WrongNotebook from './pages/WrongNotebook.jsx';
import MockExamList from './pages/MockExamList.jsx';
import MockExamRunner from './pages/MockExamRunner.jsx';
import MockExamResult from './pages/MockExamResult.jsx';
import SkillsHub from './pages/SkillsHub.jsx';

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
          path="/skills"
          element={
            <ProtectedPage>
              <SkillsHub />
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
              <MockExamList />
            </ProtectedPage>
          }
        />
        <Route
          path="/mock-exams/:examId/run"
          element={
            <ProtectedPage>
              <MockExamRunner />
            </ProtectedPage>
          }
        />
        <Route
          path="/mock-exams/attempts/:attemptId"
          element={
            <ProtectedPage>
              <MockExamResult />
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
