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
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label="Điều hướng quản trị">
        <div className="admin-sidebar__brand">
          <div style={{ fontSize: '1.125rem', fontWeight: 700, color: '#FFFFFF' }}>
            TLU B1 Admin
          </div>
          <div style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '2px' }}>
            Hệ thống Ôn thi Tiếng Anh B1
          </div>
        </div>

        <nav className="admin-sidebar__nav">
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
        </nav>

        <div
          style={{
            paddingTop: '16px',
            borderTop: '1px solid rgba(255, 255, 255, 0.12)',
            fontSize: '0.78rem',
            color: '#94A3B8',
          }}
        >
          <div>Đại học Thủy Lợi (TLU)</div>
          <div>Cổng quản trị người dùng</div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontWeight: 600, color: tokens.colors.text }}>
              Bảng điều khiển Quản trị
            </span>
            <Badge tone="info">ADMIN</Badge>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {user && (
              <div style={{ textAlign: 'right', lineHeight: 1.3 }}>
                <div style={{ fontSize: '0.875rem', fontWeight: 600, color: tokens.colors.text }}>
                  {user.fullName}
                </div>
                <div style={{ fontSize: '0.75rem', color: tokens.colors.muted }}>{user.email}</div>
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        </header>

        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
