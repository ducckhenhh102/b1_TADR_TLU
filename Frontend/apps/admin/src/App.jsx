import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, RequireAuth } from '@tlu-b1/ui';
import AdminLayout from './components/AdminLayout.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import UsersPage from './pages/UsersPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

function ProtectedAdminPage({ children }) {
  return (
    <RequireAuth requiredRole="ADMIN" redirectTo="/login">
      <AdminLayout>{children}</AdminLayout>
    </RequireAuth>
  );
}

export function AppRoutes() {
  return (
    <AuthProvider requiredRole="ADMIN">
      <Routes>
        <Route path="/login" element={<AdminLogin />} />
        <Route
          path="/"
          element={
            <ProtectedAdminPage>
              <AdminDashboard />
            </ProtectedAdminPage>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedAdminPage>
              <UsersPage />
            </ProtectedAdminPage>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedAdminPage>
              <SettingsPage />
            </ProtectedAdminPage>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AppRoutes />
    </BrowserRouter>
  );
}
