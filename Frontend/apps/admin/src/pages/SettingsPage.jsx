import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Card, apiRequest, tokens } from '@tlu-b1/ui';

export default function SettingsPage() {
  const [settings, setSettings] = useState({
    require_user_approval: false,
    allow_self_registration: true,
  });
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/admin/settings');
      setSettings({
        require_user_approval: Boolean(data?.require_user_approval),
        allow_self_registration: Boolean(data?.allow_self_registration),
      });
    } catch (err) {
      setError(err?.message || 'Không thể tải cài đặt hệ thống.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleToggle(key) {
    const nextVal = !settings[key];
    setSavingKey(key);
    setError('');
    setSavedMessage('');
    try {
      const updated = await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: { [key]: nextVal },
      });
      setSettings({
        require_user_approval: Boolean(updated?.require_user_approval),
        allow_self_registration: Boolean(updated?.allow_self_registration),
      });
      setSavedMessage('Đã lưu cài đặt hệ thống.');
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật cài đặt.');
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '820px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: tokens.typography.sizes['2xl'], fontWeight: 700 }}>
          Cài đặt Hệ thống
        </h1>
        <p style={{ margin: '4px 0 0', color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
          Cấu hình quy trình đăng ký và phê duyệt tài khoản sinh viên trên cổng ôn thi B1 TLU.
        </p>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {savedMessage && <Alert tone="success">{savedMessage}</Alert>}

      <Card
        title="Kiểm soát đăng ký tài khoản"
        subtitle="Thay đổi có hiệu lực ngay lập tức đối với sinh viên đăng ký mới"
      >
        {loading ? (
          <div style={{ color: tokens.colors.muted, fontSize: tokens.typography.sizes.sm }}>
            Đang tải cài đặt...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '16px',
                paddingBottom: '18px',
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              <div>
                <label htmlFor="toggle-require-approval" className="admin-toggle">
                  <input
                    id="toggle-require-approval"
                    type="checkbox"
                    checked={settings.require_user_approval}
                    disabled={savingKey === 'require_user_approval'}
                    onChange={() => handleToggle('require_user_approval')}
                  />
                  <span style={{ fontWeight: 600, fontSize: tokens.typography.sizes.md }}>
                    Yêu cầu quản trị viên duyệt tài khoản mới
                  </span>
                </label>
                <p
                  style={{
                    margin: '6px 0 0 28px',
                    fontSize: tokens.typography.sizes.sm,
                    color: tokens.colors.muted,
                  }}
                >
                  Khi bật, sinh viên tự đăng ký sẽ ở trạng thái Chờ duyệt (PENDING) và chưa thể đăng
                  nhập cho đến khi quản trị viên bấm Duyệt.
                </p>
              </div>
              <Badge tone={settings.require_user_approval ? 'warning' : 'neutral'}>
                {settings.require_user_approval ? 'Đang bật' : 'Đang tắt'}
              </Badge>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '16px',
              }}
            >
              <div>
                <label htmlFor="toggle-allow-self-reg" className="admin-toggle">
                  <input
                    id="toggle-allow-self-reg"
                    type="checkbox"
                    checked={settings.allow_self_registration}
                    disabled={savingKey === 'allow_self_registration'}
                    onChange={() => handleToggle('allow_self_registration')}
                  />
                  <span style={{ fontWeight: 600, fontSize: tokens.typography.sizes.md }}>
                    Cho phép sinh viên tự đăng ký
                  </span>
                </label>
                <p
                  style={{
                    margin: '6px 0 0 28px',
                    fontSize: tokens.typography.sizes.sm,
                    color: tokens.colors.muted,
                  }}
                >
                  Khi tắt, tính năng tự đăng ký công khai sẽ bị đóng. Chỉ quản trị viên mới có thể
                  tạo tài khoản mới trong mục Quản lý người dùng.
                </p>
              </div>
              <Badge tone={settings.allow_self_registration ? 'success' : 'danger'}>
                {settings.allow_self_registration ? 'Đang mở' : 'Đã đóng'}
              </Badge>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
