import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { apiRequest, useAuth } from '@tlu-b1/ui';

const HEARTBEAT_INTERVAL_MS = 30_000;

export function usePresenceHeartbeat() {
  const { user } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!user) return undefined;

    const sendHeartbeat = () => {
      apiRequest('/api/auth/heartbeat', {
        method: 'POST',
        body: { currentPath: location.pathname || '/' },
      }).catch(() => {
        // Ignore transient network errors for presence pings
      });
    };

    sendHeartbeat();
    const timerId = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [user, location.pathname]);
}

export default usePresenceHeartbeat;
