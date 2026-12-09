import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireAuth, RequireSuperadmin } from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

import AdminPage from './pages/AdminPage';
import AuditPage from './pages/AuditPage';
import CustomersPage from './pages/CustomersPage';
import DashboardPage from './pages/DashboardPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import PlatformAdminPage from './pages/PlatformAdminPage';
import PricingPage from './pages/PricingPage';
import RegisterCompanyPage from './pages/RegisterCompanyPage';
import ServicesPage from './pages/ServicesPage';
import SignupPage from './pages/SignupPage';
import TeamsPage from './pages/TeamsPage';
import TriggerIncidentPage from './pages/TriggerIncidentPage';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/customers" element={<CustomersPage />} />

            {/* Auth pages */}
            <Route
              path="/login"
              element={
                <GuestOnly>
                  <LoginPage />
                </GuestOnly>
              }
            />
            <Route
              path="/signup"
              element={
                <GuestOnly>
                  <SignupPage />
                </GuestOnly>
              }
            />
            <Route
              path="/register"
              element={
                <GuestOnly>
                  <RegisterCompanyPage />
                </GuestOnly>
              }
            />

            {/* Authenticated workspace routes */}
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <DashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/trigger"
              element={
                <RequireAuth>
                  <TriggerIncidentPage />
                </RequireAuth>
              }
            />
            <Route
              path="/services"
              element={
                <RequireAuth>
                  <ServicesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/teams"
              element={
                <RequireAuth>
                  <TeamsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/audit"
              element={
                <RequireAuth minRole="teamadmin">
                  <AuditPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin"
              element={
                <RequireAuth minRole="teamadmin">
                  <AdminPage />
                </RequireAuth>
              }
            />

            {/* Platform Superadmin */}
            <Route
              path="/platform-admin"
              element={
                <RequireSuperadmin>
                  <PlatformAdminPage />
                </RequireSuperadmin>
              }
            />

            {/* Legacy .html path redirects */}
            <Route path="/index.html" element={<Navigate to="/" replace />} />
            <Route path="/pricing.html" element={<Navigate to="/pricing" replace />} />
            <Route path="/customers.html" element={<Navigate to="/customers" replace />} />
            <Route path="/login.html" element={<Navigate to="/login" replace />} />
            <Route path="/signup.html" element={<Navigate to="/signup" replace />} />
            <Route path="/register.html" element={<Navigate to="/register" replace />} />
            <Route path="/dashboard.html" element={<Navigate to="/dashboard" replace />} />
            <Route path="/trigger.html" element={<Navigate to="/trigger" replace />} />
            <Route path="/services.html" element={<Navigate to="/services" replace />} />
            <Route path="/teams.html" element={<Navigate to="/teams" replace />} />
            <Route path="/audit.html" element={<Navigate to="/audit" replace />} />
            <Route path="/admin.html" element={<Navigate to="/admin" replace />} />
            <Route path="/platform-admin.html" element={<Navigate to="/platform-admin" replace />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
