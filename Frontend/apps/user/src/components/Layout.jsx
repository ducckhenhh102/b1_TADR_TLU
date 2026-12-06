import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Badge, Button, tokens, useAuth } from '@tlu-b1/ui';
import { usePresenceHeartbeat } from '../lib/usePresenceHeartbeat.js';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Lộ trình 5 chặng' },
  { to: '/speaking', label: 'Luyện Nói B1' },
  { to: '/wrong-questions', label: 'Sổ lỗi sai' },
  { to: '/mock-exams', label: 'Thi thử 75 phút' },
];

export default function Layout({ children }) {
  usePresenceHeartbeat();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="ep-nav">
        <div className="ep-nav-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            <Link to="/dashboard" className="ep-brand">
              <span className="ep-brand-mark">B1</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', lineHeight: 1.15 }}>
                  TLU EnglishPath
                </div>
                <div style={{ fontSize: '0.72rem', color: tokens.colors.muted, fontWeight: 500 }}>
                  Ôn chuẩn đầu ra ĐH Thủy Lợi
                </div>
              </div>
            </Link>

            <nav aria-label="Điều hướng chính" className="ep-nav-links">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `ep-nav-link${isActive ? ' ep-nav-link--active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {user?.role === 'ADMIN' && (
                <a
                  href="/admin/"
                  className="ep-nav-link"
                  style={{
                    color: tokens.colors.primary,
                    backgroundColor: tokens.colors.primarySoft,
                    fontWeight: 700,
                  }}
                >
                  Quản lý User
                </a>
              )}
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {user && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: tokens.colors.text, lineHeight: 1.2 }}>
                    {user.fullName || user.email}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: tokens.colors.muted }}>
                    {user.role === 'ADMIN'
                      ? 'Quản trị viên'
                      : user.studentCode
                        ? `MSV: ${user.studentCode}`
                        : 'Sinh viên TLU'}
                  </div>
                </div>
                {user.role === 'ADMIN' && (
                  <Badge tone="info">ADMIN</Badge>
                )}
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="tlu-container" style={{ flex: 1, width: '100%' }}>
        {children}
      </main>

      <footer className="ep-footer">
        <div
          style={{
            maxWidth: '1140px',
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '0.84rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#FFFFFF', fontWeight: 700 }}>
            <span className="ep-brand-mark" style={{ width: '28px', height: '28px', fontSize: '0.72rem' }}>B1</span>
            <span>Ôn thi Chuẩn đầu ra Tiếng Anh B1 — Đại học Thủy Lợi (TLU)</span>
          </div>
          <div style={{ color: '#94A3B8' }}>
            Bám sát đề cương Bộ môn Tiếng Anh ĐHCQ • Nghe – Đọc – Viết – Nói
          </div>
        </div>
      </footer>
    </div>
  );
}
