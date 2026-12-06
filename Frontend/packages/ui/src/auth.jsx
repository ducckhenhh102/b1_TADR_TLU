import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Navigate } from 'react-router-dom';
import { apiRequest, configureApi } from './api.js';
import { tokens } from './tokens.js';

const AuthContext = createContext(null);

export function AuthProvider({ children, requiredRole }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest('/api/auth/me');
      const nextUser = data?.user ?? null;
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    configureApi({
      onUnauthorized: () => {
        setUser(null);
      },
    });
    return () => {
      configureApi({ onUnauthorized: undefined });
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setLoading(true);
      try {
        const data = await apiRequest('/api/auth/me');
        if (!cancelled) {
          setUser(data?.user ?? null);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (identifier, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setUser(data?.user ?? null);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    if (!data?.pendingApproval && data?.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      requiredRole,
      login,
      register,
      logout,
      refreshMe,
    }),
    [user, loading, requiredRole, login, register, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

export function RequireAuth({ children, requiredRole, redirectTo = '/login' }) {
  const { user, loading, requiredRole: defaultRequiredRole } = useAuth();
  const effectiveRole = requiredRole ?? defaultRequiredRole;

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          padding: tokens.spacing.xl,
          textAlign: 'center',
          color: tokens.colors.muted,
          fontFamily: tokens.typography.fontFamily,
          fontSize: tokens.typography.sizes.sm,
        }}
      >
        Loading session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (effectiveRole && user.role !== effectiveRole) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}
