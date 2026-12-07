import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Badge, useAuth } from '@tlu-b1/ui';
import { usePresenceHeartbeat } from '../lib/usePresenceHeartbeat.js';

function NavIcon({ name }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  switch (name) {
    case 'roadmap':
      return (
        <svg {...props}>
          <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z" />
          <path d="M9 3v15" />
          <path d="M15 6v15" />
        </svg>
      );
    case 'skills':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'speaking':
      return (
        <svg {...props}>
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="22" />
        </svg>
      );
    case 'wrong':
      return (
        <svg {...props}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          <path d="M12 7v4" />
          <path d="M12 15h.01" />
        </svg>
      );
    case 'mock':
      return (
        <svg {...props}>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2 2" />
          <path d="M5 3 2 6" />
          <path d="m22 6-3-3" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props} width={15} height={15}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...props} width={15} height={15}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    default:
      return null;
  }
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Lộ trình', shortLabel: 'Lộ trình', icon: 'roadmap' },
  { to: '/skills', label: 'Kỹ năng', shortLabel: 'Kỹ năng', icon: 'skills' },
  { to: '/speaking', label: 'Luyện Nói', shortLabel: 'Luyện Nói', icon: 'speaking' },
  { to: '/wrong-questions', label: 'Sổ lỗi sai', shortLabel: 'Lỗi sai', icon: 'wrong' },
  { to: '/mock-exams', label: 'Thi thử 75p', shortLabel: 'Thi thử', icon: 'mock' },
];

function getInitials(fullName, email) {
  const source = (fullName || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function Layout({ children }) {
  usePresenceHeartbeat();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const actionsRef = useRef(null);

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    function handleOutsideClick(e) {
      if (actionsRef.current && !actionsRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [accountMenuOpen]);

  async function handleLogout() {
    setAccountMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  const initials = getInitials(user?.fullName, user?.email);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="ep-nav">
        <div className="ep-nav-inner">
          <Link to="/dashboard" className="ep-brand">
            <span className="ep-brand-mark">B1</span>
            <div className="ep-brand-text">
              <div className="ep-brand-title">TLU EnglishPath</div>
              <div className="ep-brand-sub">Ôn chuẩn đầu ra ĐH Thủy Lợi</div>
            </div>
          </Link>

          <nav aria-label="Điều hướng chính" className="ep-nav-pills">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `ep-nav-link${isActive ? ' ep-nav-link--active' : ''}`
                }
              >
                <span className="ep-nav-link-icon">
                  <NavIcon name={item.icon} />
                </span>
                <span className="ep-nav-label-desktop">{item.label}</span>
                <span className="ep-nav-label-mobile">{item.shortLabel}</span>
              </NavLink>
            ))}
          </nav>

          <div className="ep-nav-actions" ref={actionsRef}>
            {user?.role === 'ADMIN' && (
              <a href="/admin/" className="ep-mode-btn ep-mode-btn--admin" title="Chuyển sang trang Quản trị">
                <NavIcon name="shield" />
                <span>Quản lý User</span>
              </a>
            )}

            <button
              type="button"
              className="ep-mobile-trigger"
              aria-expanded={accountMenuOpen}
              aria-label="Mở thông tin tài khoản"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
            >
              <span className="ep-avatar">{initials}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  transform: accountMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 150ms ease',
                }}
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <div className={`ep-user-panel${accountMenuOpen ? ' ep-user-panel--open' : ''}`}>
              {user && (
                <div className="ep-user-chip" title={user.fullName || user.email}>
                  <span className="ep-avatar ep-avatar--desktop">{initials}</span>
                  <div className="ep-user-meta">
                    <div className="ep-user-name">{user.fullName || user.email}</div>
                    <div className="ep-user-sub">
                      {user.role === 'ADMIN'
                        ? 'Quản trị viên'
                        : user.studentCode
                          ? `MSV: ${user.studentCode}`
                          : 'Sinh viên TLU'}
                    </div>
                  </div>
                  {user.role === 'ADMIN' && <Badge tone="info">ADMIN</Badge>}
                </div>
              )}
            </div>

            <button
              type="button"
              className="ep-logout-btn"
              onClick={handleLogout}
              title="Đăng xuất khỏi tài khoản"
            >
              <NavIcon name="logout" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="tlu-container ep-main-with-bottom-nav" style={{ flex: 1, width: '100%' }}>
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
