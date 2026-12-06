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
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: tokens.colors.bg }}>
      <header
        style={{
          backgroundColor: tokens.colors.surface,
          borderBottom: `1px solid ${tokens.colors.border}`,
          position: 'sticky',
          top: 0,
          zIndex: 50,
        }}
      >
        <div
          style={{
            maxWidth: '1180px',
            margin: '0 auto',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px', flexWrap: 'wrap' }}>
            <Link
              to="/dashboard"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                textDecoration: 'none',
                color: tokens.colors.text,
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  borderRadius: tokens.radii.sm,
                  backgroundColor: tokens.colors.primary,
                  color: '#FFFFFF',
                  fontWeight: tokens.typography.weights.bold,
                  fontSize: '0.85rem',
                }}
              >
                TLU
              </span>
              <div>
                <div style={{ fontWeight: tokens.typography.weights.bold, fontSize: '0.95rem', lineHeight: 1.2 }}>
                  Ôn thi B1 Thủy Lợi
                </div>
                <div style={{ fontSize: '0.75rem', color: tokens.colors.muted }}>
                  Chuẩn đầu ra Tiếng Anh ĐHCQ
                </div>
              </div>
            </Link>

            <nav aria-label="Điều hướng chính" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  style={({ isActive }) => ({
                    padding: '6px 12px',
                    borderRadius: tokens.radii.sm,
                    fontSize: tokens.typography.sizes.sm,
                    fontWeight: isActive ? tokens.typography.weights.semibold : tokens.typography.weights.medium,
                    color: isActive ? tokens.colors.primary : tokens.colors.muted,
                    backgroundColor: isActive ? tokens.colors.primarySoft : 'transparent',
                    textDecoration: 'none',
                  })}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {user && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: tokens.typography.sizes.sm, fontWeight: tokens.typography.weights.semibold }}>
                  {user.fullName || user.email}
                </div>
                {user.studentCode && (
                  <Badge tone="info" style={{ fontSize: '0.7rem' }}>
                    MSV: {user.studentCode}
                  </Badge>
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
    </div>
  );
}
