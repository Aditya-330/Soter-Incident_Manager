import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Home,
  AlertTriangle,
  Server,
  Users,
  ClipboardList,
  Settings,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleBadgeClasses, getRoleDisplay } from '../lib/constants';

export default function AppShell({ children, bannerLabel, platformOnly = false }) {
  const { user, hasPermission, logout, impersonatedCompanyId, impersonateCompany } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleBackToPlatform = () => {
    impersonateCompany(null);
    navigate('/platform-admin');
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 px-5 py-2.5 text-sm font-medium border-l-[3px] transition ${
      isActive
        ? 'text-[#111111] bg-zinc-100 border-l-[#111111] font-semibold'
        : 'text-zinc-600 border-l-transparent hover:bg-zinc-100 hover:text-[#111111]'
    }`;

  return (
    <div className="flex min-h-screen bg-[#f7f7f8] overflow-x-hidden">
      <aside className="w-[220px] min-w-[220px] h-screen fixed top-0 left-0 bg-white border-r border-black/10 flex flex-col z-40 shadow-xs">
        <Link
          to="/"
          className="flex items-center gap-1.5 px-5 pt-5 pb-4 border-b border-black/5 text-[#111111]"
        >
          <img src="/logo.png" alt="Logo" className="h-7 w-auto rounded" />
          <span className="font-black text-[1.1rem] tracking-tighter">Soter</span>
        </Link>

        <nav className="flex-1 py-3 overflow-y-auto">
          {platformOnly ? (
            <>
              <div className="text-[0.65rem] font-bold uppercase tracking-wider text-zinc-500 px-5 pt-3 pb-1">
                Platform Control
              </div>
              <NavLink to="/platform-admin" className={navLinkClass}>
                <Building2 className="h-4 w-4 shrink-0" />
                Company Approvals
              </NavLink>
            </>
          ) : (
            <>
              <div className="text-[0.65rem] font-bold uppercase tracking-wider text-zinc-500 px-5 pt-3 pb-1">
                Workspace
              </div>
              <NavLink to="/dashboard" className={navLinkClass}>
                <Home className="h-4 w-4 shrink-0" />
                Dashboard
              </NavLink>
              <NavLink to="/trigger" className={navLinkClass}>
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Report Incident
              </NavLink>
              <NavLink to="/services" className={navLinkClass}>
                <Server className="h-4 w-4 shrink-0" />
                Services
              </NavLink>
              <NavLink to="/teams" className={navLinkClass}>
                <Users className="h-4 w-4 shrink-0" />
                Teams
              </NavLink>
              {hasPermission('teamadmin') && (
                <>
                  <NavLink to="/audit" className={navLinkClass}>
                    <ClipboardList className="h-4 w-4 shrink-0" />
                    Audit Log
                  </NavLink>
                  <NavLink to="/admin" className={navLinkClass}>
                    <Settings className="h-4 w-4 shrink-0" />
                    Admin Panel
                  </NavLink>
                </>
              )}
            </>
          )}
        </nav>

        {user && (
          <div className="px-5 py-4 border-t border-black/5 flex flex-col gap-2">
            <div className="min-w-0">
              <div className="text-[0.8125rem] font-semibold text-[#111111] truncate">
                {user.name}
              </div>
              <span
                className={`inline-flex items-center px-2 py-0.5 mt-1 text-[0.65rem] font-semibold rounded border uppercase tracking-wide ${getRoleBadgeClasses(
                  user.role
                )}`}
              >
                {getRoleDisplay(user.role)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-xs text-zinc-500 border border-black/10 rounded-md py-1.5 px-3 hover:bg-zinc-100 hover:text-[#111111] transition cursor-pointer"
            >
              Sign out
            </button>
          </div>
        )}
      </aside>

      <main className="ml-[220px] flex-1 min-h-screen px-8 py-8 w-[calc(100%-220px)] min-w-0">
        {!platformOnly && user?.role === 'platform_superadmin' && impersonatedCompanyId && (
          <div className="bg-purple-500/10 border border-purple-500/30 rounded-md px-4 py-2.5 mb-6 flex justify-between items-center gap-3">
            <span className="text-sm text-purple-700 font-semibold">
              Viewing as Platform Superadmin {bannerLabel ? `(${bannerLabel})` : ''}
            </span>
            <button
              type="button"
              onClick={handleBackToPlatform}
              className="rounded-full bg-[#111111] text-white text-xs font-medium px-3.5 py-1.5 hover:bg-zinc-800 transition cursor-pointer"
            >
              Back to Platform Console &rarr;
            </button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
