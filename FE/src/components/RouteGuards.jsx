import React from 'react';
import { Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireAuth({ children, minRole }) {
  const { user, hasPermission, impersonatedCompanyId } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'platform_superadmin' && !impersonatedCompanyId) {
    return <Navigate to="/platform-admin" replace />;
  }

  if (minRole && !hasPermission(minRole)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function RequireSuperadmin({ children }) {
  const { user } = useAuth();

  if (!user || user.role !== 'platform_superadmin') {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export function GuestOnly({ children }) {
  const { user } = useAuth();
  if (user) {
    return (
      <Navigate
        to={user.role === 'platform_superadmin' ? '/platform-admin' : '/dashboard'}
        replace
      />
    );
  }
  return children;
}
