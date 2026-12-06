import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, Card, tokens, useAuth } from '@tlu-b1/ui';

export default function AuthGate() {
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const data = await register({
        fullName: fullName.trim(),
        studentCode: studentCode.trim() || undefined,
        email: email.trim(),
        password: regPassword,
      });
      if (data?.pendingApproval) {
        setNotice('Đăng ký thành công! Tài khoản của bạn đang chờ quản trị viên phê duyệt.');
        setTab('login');
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err?.message || 'Đăng ký thất bại. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '32px 20px',
      }}
    >
      <div
        className="tlu-grid-2"
        style={{ maxWidth: '1120px', width: '100%', margin: '0 auto', alignItems: 'stretch', gap: '24px' }}
      >
        <section className="ep-hero" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="ep-hero-pill">
              ✨ Trường Đại học Thủy Lợi (TLU) • Chuẩn đầu ra ĐHCQ
            </div>
            <h1
              style={{
                margin: '0 0 14px 0',
                fontSize: '2.05rem',
                lineHeight: 1.22,
                color: '#FFFFFF',
              }}
            >
              Hệ thống Ôn thi Chuẩn đầu ra Tiếng Anh B1
            </h1>
            <p style={{ margin: '0 0 22px 0', color: '#CBD5E1', fontSize: '0.96rem', lineHeight: 1.65 }}>
              Lộ trình học tập 5 chặng bám sát Đề cương đánh giá chuẩn đầu ra tiếng Anh B1 hệ Đại học Chính quy của Đại học Thủy Lợi.
            </p>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                borderRadius: '16px',
                padding: '18px 20px',
                marginBottom: '20px',
              }}
            >
              <h2 style={{ margin: '0 0 10px 0', fontSize: '0.96rem', color: '#FFFFFF' }}>
                Cấu trúc bài thi chuẩn đầu ra B1 TLU
              </h2>
              <ul style={{ margin: 0, paddingLeft: '18px', color: '#E2E8F0', fontSize: '0.88rem', display: 'grid', gap: '7px' }}>
                <li><strong>Đọc &amp; Viết (60 phút):</strong> 4 phần Đọc hiểu, Viết lại câu (Part 1) &amp; Viết thư 80–100 từ (Part 2).</li>
                <li><strong>Nghe hiểu (15 phút):</strong> 3 phần theo chuẩn Cambridge KET 5–7 (15 câu, nghe tối đa 2 lần).</li>
                <li><strong>Nói (10 phút):</strong> 3 phần theo bộ 10 chủ đề chính thức của Khoa Ngoại ngữ TLU.</li>
                <li><strong>Mục tiêu đạt chuẩn:</strong> Tổng điểm ≥ 60/100 (phần tự động ≥ 42/60 điểm).</li>
              </ul>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {['Chặng 1: Ngữ pháp & Từ vựng', 'Chặng 2: Đọc hiểu', 'Chặng 3: Nghe hiểu KET', 'Chặng 4: Viết & Nói', 'Chặng 5: Thi thử 75 phút'].map((label) => (
              <span
                key={label}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#F1F5F9',
                  padding: '4px 11px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}
              >
                {label}
              </span>
            ))}
          </div>
        </section>

        <Card
          title={tab === 'login' ? 'Đăng nhập hệ thống' : 'Đăng ký tài khoản sinh viên'}
          subtitle="Vui lòng đăng nhập để truy cập lộ trình ôn tập và lưu tiến độ học tập."
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
        >
          <div className="tlu-tab-bar" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              className={`tlu-tab-btn ${tab === 'login' ? 'tlu-tab-btn--active' : ''}`}
              onClick={() => {
                setTab('login');
                setError('');
              }}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              className={`tlu-tab-btn ${tab === 'register' ? 'tlu-tab-btn--active' : ''}`}
              onClick={() => {
                setTab('register');
                setError('');
              }}
            >
              Đăng ký
            </button>
          </div>

          {error && (
            <Alert tone="danger" style={{ marginBottom: '14px' }}>
              {error}
            </Alert>
          )}

          {notice && (
            <Alert tone="success" style={{ marginBottom: '14px' }}>
              {notice}
            </Alert>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} style={{ display: 'grid', gap: '14px' }}>
              <div>
                <label htmlFor="login-identifier" className="tlu-label">
                  Email hoặc Mã sinh viên
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  className="tlu-input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="vd: sv@tlu.edu.vn hoặc 2151060001"
                  required
                />
              </div>
              <div>
                <label htmlFor="login-password" className="tlu-label">
                  Mật khẩu
                </label>
                <input
                  id="login-password"
                  type="password"
                  className="tlu-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  required
                />
              </div>
              <Button type="submit" loading={submitting} size="lg" style={{ width: '100%' }}>
                Đăng nhập
              </Button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} style={{ display: 'grid', gap: '14px' }}>
              <div>
                <label htmlFor="reg-fullname" className="tlu-label">
                  Họ và tên
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  className="tlu-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-student-code" className="tlu-label">
                  Mã sinh viên (không bắt buộc)
                </label>
                <input
                  id="reg-student-code"
                  type="text"
                  className="tlu-input"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="2151060001"
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="tlu-label">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  className="tlu-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sv@tlu.edu.vn"
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="tlu-label">
                  Mật khẩu (tối thiểu 6 ký tự)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  className="tlu-input"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>
              <Button type="submit" loading={submitting} size="lg" style={{ width: '100%' }}>
                Tạo tài khoản
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
