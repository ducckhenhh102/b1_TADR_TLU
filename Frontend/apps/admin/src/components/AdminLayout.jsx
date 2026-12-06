import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Badge, Button, tokens, useAuth } from '@tlu-b1/ui';

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan & Trực tuyến', end: true },
  { to: '/users', label: 'Quản lý người dùng', end: false },
  { to: '/settings', label: 'Cài đặt hệ thống', end: false },
];

export default function AdminLayout({ children }) {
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="ep-brand-mark">AD</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: tokens.colors.text, lineHeight: 1.15 }}>
                  TLU B1 Admin
                </div>
                <div style={{ fontSize: '0.72rem', color: tokens.colors.muted, fontWeight: 500 }}>
                  Kiểm soát học viên &amp; trực tuyến
                </div>
              </div>
            </div>

            <nav aria-label="Điều hướng quản trị" className="ep-nav-links">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `admin-nav-link${isActive ? ' admin-nav-link--active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <a
                href="/"
                className="admin-nav-link"
                style={{
                  color: tokens.colors.success,
                  backgroundColor: tokens.colors.successSoft,
                  fontWeight: 700,
                }}
              >
                ← Về trang học tập
              </a>
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {user && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ textAlign: 'right', lineHeight: 1.25 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: tokens.colors.text }}>
                    {user.fullName}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: tokens.colors.muted }}>{user.email}</div>
                </div>
                <Badge tone="info">ADMIN</Badge>
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="admin-content" style={{ flex: 1 }}>
        {children}
      </main>
    </div>
  );
}
