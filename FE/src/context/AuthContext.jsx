import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  clearToken,
  CURRENT_USER_KEY,
  IMPERSONATED_COMPANY_KEY,
  loginRequest,
  setToken,
  signupRequest,
} from '../lib/api';
import { ROLE_LEVELS } from '../lib/constants';
import { logAction } from '../lib/domain';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = sessionStorage.getItem(CURRENT_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredUser());
  const [impersonatedCompanyId, setImpersonatedCompanyId] = useState(() =>
    sessionStorage.getItem(IMPERSONATED_COMPANY_KEY)
  );

  const companyId = useMemo(() => {
    if (!user) return null;
    if (user.role === 'platform_superadmin') {
      return impersonatedCompanyId || user.companyId || null;
    }
    return user.companyId || null;
  }, [user, impersonatedCompanyId]);

  const hasPermission = useCallback(
    (minRole) => {
      if (!user) return false;
      const userLevel = ROLE_LEVELS[user.role] || 0;
      const requiredLevel = ROLE_LEVELS[minRole] || 0;
      return userLevel >= requiredLevel;
    },
    [user]
  );

  const login = useCallback(async (email, password) => {
    const res = await loginRequest(email, password);
    if (!res.success) return res;

    if (res.token) setToken(res.token);
    sessionStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.user));
    sessionStorage.removeItem(IMPERSONATED_COMPANY_KEY);
    setUser(res.user);
    setImpersonatedCompanyId(null);
    return res;
  }, []);

  const signup = useCallback(async (payload) => {
    const res = await signupRequest(payload);
    if (!res.success) return res;

    if (res.token) setToken(res.token);
    sessionStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.user));
    sessionStorage.removeItem(IMPERSONATED_COMPANY_KEY);
    setUser(res.user);
    setImpersonatedCompanyId(null);
    return res;
  }, []);

  const updateCurrentUser = useCallback((updater) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      sessionStorage.setItem(CURRENT_USER_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const impersonateCompany = useCallback((targetCompanyId) => {
    if (targetCompanyId) {
      sessionStorage.setItem(IMPERSONATED_COMPANY_KEY, targetCompanyId);
      setImpersonatedCompanyId(targetCompanyId);
    } else {
      sessionStorage.removeItem(IMPERSONATED_COMPANY_KEY);
      setImpersonatedCompanyId(null);
    }
  }, []);

  const logout = useCallback(() => {
    if (user && user.companyId && user.role !== 'platform_superadmin') {
      logAction({
        action: 'USER_LOGOUT',
        details: `User ${user.name} logged out`,
        entityId: null,
        userName: user.name,
        companyId: user.companyId,
        actorRole: user.role,
      });
    }
    sessionStorage.removeItem(CURRENT_USER_KEY);
    sessionStorage.removeItem(IMPERSONATED_COMPANY_KEY);
    clearToken();
    setUser(null);
    setImpersonatedCompanyId(null);
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      companyId,
      impersonatedCompanyId,
      hasPermission,
      login,
      signup,
      logout,
      updateCurrentUser,
      impersonateCompany,
    }),
    [
      user,
      companyId,
      impersonatedCompanyId,
      hasPermission,
      login,
      signup,
      logout,
      updateCurrentUser,
      impersonateCompany,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
