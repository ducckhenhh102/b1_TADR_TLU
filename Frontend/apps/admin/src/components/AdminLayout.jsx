import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Badge, useAuth } from '@tlu-b1/ui';

function AdminNavIcon({ name }) {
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
    case 'activity':
      return (
        <svg {...props}>
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <line x1="4" y1="21" x2="4" y2="14" />
          <line x1="4" y1="10" x2="4" y2="3" />
          <line x1="12" y1="21" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12" y2="3" />
          <line x1="20" y1="21" x2="20" y2="16" />
          <line x1="20" y1="12" x2="20" y2="3" />
          <line x1="1" y1="14" x2="7" y2="14" />
          <line x1="9" y1="8" x2="15" y2="8" />
          <line x1="17" y1="16" x2="23" y2="16" />
        </svg>
      );
    case 'study':
      return (
        <svg {...props} width={15} height={15}>
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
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
  { to: '/', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: 'activity', end: true },
  { to: '/users', label: 'Người dùng', shortLabel: 'Người dùng', icon: 'users', end: false },
  { to: '/settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: 'settings', end: false },
];

function getInitials(fullName, email) {
  const source = (fullName || email || 'AD').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function AdminLayout({ children }) {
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
          <Link to="/" className="ep-brand" aria-label="TLU B1 Admin">
            <img
              src={`${import.meta.env.BASE_URL}tlu-logo-full.webp`}
              alt="Logo Đại học Thủy Lợi (TLU)"
              className="ep-brand-logo"
            />
            <Badge tone="info">Admin</Badge>
          </Link>

          <button
            type="button"
            className="ep-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Đóng menu quản trị' : 'Mở menu quản trị'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <AdminNavIcon name={mobileMenuOpen ? 'close' : 'menu'} />
            <span>{mobileMenuOpen ? 'Đóng' : 'Menu'}</span>
          </button>

          <div className={`ep-nav-collapse${mobileMenuOpen ? ' ep-nav-collapse--open' : ''}`}>
            <nav aria-label="Điều hướng quản trị" className="ep-nav-pills">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `ep-nav-link${isActive ? ' ep-nav-link--active' : ''}`
                  }
                >
                  <span className="ep-nav-link-icon">
                    <AdminNavIcon name={item.icon} />
                  </span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="ep-nav-actions">
              <a
                href="/"
                className="ep-mode-btn ep-mode-btn--study"
                title="Chuyển sang trang học tập và thi thử B1"
                onClick={() => setMobileMenuOpen(false)}
              >
                <AdminNavIcon name="study" />
                <span>Học tập</span>
              </a>

              {user && (
                <div className="ep-user-chip" title={user.fullName || user.email}>
                  <span className="ep-avatar">{initials}</span>
                  <div className="ep-user-meta">
                    <div className="ep-user-name">{user.fullName}</div>
                  </div>
                  <Badge tone="info">ADMIN</Badge>
                </div>
              )}

              <button
                type="button"
                className="ep-logout-btn"
                onClick={handleLogout}
                title="Đăng xuất khỏi tài khoản"
              >
                <AdminNavIcon name="logout" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="admin-content" style={{ flex: 1 }}>
        {children}
      </main>
    </div>
  );
}
