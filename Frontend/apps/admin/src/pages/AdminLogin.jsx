import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, tokens, useAuth } from '@tlu-b1/ui';

export default function AdminLogin() {
  const { user, loading, login, logout } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && user && user.role === 'ADMIN') {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await login(identifier.trim(), password);
      if (data?.user?.role !== 'ADMIN') {
        await logout();
        setError('Tài khoản này không có quyền Quản trị viên (ADMIN).');
        return;
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        backgroundColor: tokens.colors.bg,
      }}
    >
      <Card style={{ width: '100%', maxWidth: '420px', padding: '28px' }}>
        <div style={{ marginBottom: '20px', textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-block',
              padding: '4px 12px',
              borderRadius: tokens.radii.full,
              backgroundColor: tokens.colors.primarySoft,
              color: tokens.colors.primaryDark,
              fontSize: tokens.typography.sizes.xs,
              fontWeight: 600,
              marginBottom: '10px',
            }}
          >
            Đại học Thủy Lợi (TLU)
          </div>
          <h1
            style={{
              margin: '0 0 6px 0',
              fontSize: tokens.typography.sizes['2xl'],
              fontWeight: 700,
              color: tokens.colors.text,
            }}
          >
            Đăng nhập Quản trị
          </h1>
          <p style={{ margin: 0, fontSize: tokens.typography.sizes.sm, color: tokens.colors.muted }}>
            Dành riêng cho quản trị viên hệ thống Ôn thi Tiếng Anh B1
          </p>
        </div>

        {!loading && user && user.role !== 'ADMIN' && (
          <Alert tone="danger" title="Không có quyền truy cập" style={{ marginBottom: '16px' }}>
            Tài khoản hiện tại ({user.email}) là sinh viên, không có quyền vào trang Quản trị.
          </Alert>
        )}

        {error && (
          <Alert tone="danger" style={{ marginBottom: '16px' }}>
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label htmlFor="admin-identifier" className="admin-label">
              Email quản trị viên
            </label>
            <input
              id="admin-identifier"
              type="text"
              className="admin-input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@tlu.edu.vn"
              required
              autoComplete="username"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="admin-label">
              Mật khẩu
            </label>
            <input
              id="admin-password"
              type="password"
              className="admin-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </div>

          <Button type="submit" loading={submitting} style={{ width: '100%', marginTop: '4px' }}>
            Đăng nhập hệ thống
          </Button>
        </form>
      </Card>
    </div>
  );
}
