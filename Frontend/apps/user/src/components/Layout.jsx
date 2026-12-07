import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@tlu-b1/ui';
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
    case 'menu':
      return (
        <svg {...props} width={20} height={20}>
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </svg>
      );
    case 'close':
      return (
        <svg {...props} width={20} height={20}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      );
    default:
      return null;
  }
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Lộ trình', shortLabel: 'Lộ trình', icon: 'roadmap' },
  { to: '/skills', label: 'Kỹ năng', shortLabel: 'Kỹ năng', icon: 'skills' },
  { to: '/wrong-questions', label: 'Lỗi sai', shortLabel: 'Lỗi sai', icon: 'wrong' },
  { to: '/mock-exams', label: 'Thi thử', shortLabel: 'Thi thử', icon: 'mock' },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    function handleOutsideClick(e) {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  async function handleLogout() {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  const initials = getInitials(user?.fullName, user?.email);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="ep-nav" ref={headerRef}>
        <div className="ep-nav-inner">
          <Link to="/dashboard" className="ep-brand" aria-label="Đại học Thủy Lợi — Ôn thi B1">
            <img
              src={`${import.meta.env.BASE_URL}tlu-logo-full.webp`}
              alt="Logo Đại học Thủy Lợi (TLU)"
              className="ep-brand-logo"
            />
          </Link>

          <button
            type="button"
            className="ep-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Đóng menu chức năng' : 'Mở menu chức năng'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <NavIcon name={mobileMenuOpen ? 'close' : 'menu'} />
            <span>{mobileMenuOpen ? 'Đóng' : 'Menu'}</span>
          </button>

          <div className={`ep-nav-collapse${mobileMenuOpen ? ' ep-nav-collapse--open' : ''}`}>
            <nav aria-label="Điều hướng chính" className="ep-nav-pills">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `ep-nav-link${isActive ? ' ep-nav-link--active' : ''}`
                  }
                >
                  <span className="ep-nav-link-icon">
                    <NavIcon name={item.icon} />
                  </span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="ep-nav-actions">
              {user?.role === 'ADMIN' && (
                <a
                  href="/admin/"
                  className="ep-mode-btn ep-mode-btn--admin"
                  title="Chuyển sang trang Quản trị"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <NavIcon name="shield" />
                  <span>Quản lý User</span>
                </a>
              )}

              {user && (
                <div className="ep-user-chip" title={user.fullName || user.email}>
                  <span className="ep-avatar">{initials}</span>
                  <div className="ep-user-meta">
                    <div className="ep-user-name">{user.fullName || user.email}</div>
                  </div>
                </div>
              )}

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
            <img
              src={`${import.meta.env.BASE_URL}tlu-logo-badge.webp`}
              alt="Logo TLU"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9999px',
                backgroundColor: '#FFFFFF',
                padding: '2px',
                objectFit: 'contain',
              }}
            />
            <span>Ôn thi Chuẩn đầu ra Tiếng Anh B1 — Đại học Thủy Lợi (TLU)</span>
          </div>
          <div style={{ color: '#94A3B8' }}>
            Bám sát đề cương Bộ môn Tiếng Anh ĐHCQ • Nghe – Đọc – Viết – Nói
          </div>
        </div>
        <div
          style={{
            maxWidth: '1140px',
            margin: '14px auto 0',
            paddingTop: '14px',
            borderTop: '1px solid rgba(148, 163, 184, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.82rem',
            color: '#94A3B8',
          }}
        >
          <span>
            Báo lỗi dịch vụ / Góp ý hỗ trợ:{' '}
            <a
              href="https://www.facebook.com/nqd.1002/"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#60A5FA', fontWeight: 600 }}
            >
              Facebook (nqd.1002)
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
