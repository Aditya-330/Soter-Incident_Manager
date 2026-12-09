import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PublicLayout({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  const firstName = user?.name ? user.name.split(' ')[0] : 'Dashboard';
  const destination = user?.role === 'platform_superadmin' ? '/platform-admin' : '/dashboard';
  const destLabel = user?.role === 'platform_superadmin' ? 'Platform Console' : 'Dashboard';

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-4 z-50 mx-4 md:mx-auto mt-6 w-[calc(100%-2rem)] max-w-[1000px] rounded-full border border-black/10 bg-white/75 backdrop-blur-md px-5 py-2 flex flex-col md:flex-row items-center justify-between gap-3 shadow-sm">
        <Link to="/" className="flex items-center gap-1.5 font-semibold text-[#111111] text-[0.95rem] tracking-tight">
          <img src="/logo.png" alt="Logo" className="h-8 w-auto rounded" />
          <span className="font-black text-[1.1rem] tracking-tighter">Soter</span>
        </Link>

        <nav className="flex items-center gap-6">
          <a
            href="/#features"
            className="text-sm font-medium text-zinc-600 hover:text-[#111111] hover:bg-zinc-100 px-2 py-1 rounded-md transition"
          >
            Features
          </a>
          <Link
            to="/customers"
            className={`text-sm px-2 py-1 rounded-md transition ${
              location.pathname === '/customers'
                ? 'font-bold text-[#111111]'
                : 'font-medium text-zinc-600 hover:text-[#111111] hover:bg-zinc-100'
            }`}
          >
            Customers
          </Link>
          <Link
            to="/pricing"
            className={`text-sm px-2 py-1 rounded-md transition ${
              location.pathname === '/pricing'
                ? 'font-bold text-[#111111]'
                : 'font-medium text-zinc-600 hover:text-[#111111] hover:bg-zinc-100'
            }`}
          >
            Pricing
          </Link>
        </nav>

        <div className="flex items-center gap-3 text-[0.8125rem]">
          {user && user.id ? (
            <>
              <span className="text-xs text-zinc-500 mr-1">Hi, {firstName}</span>
              <Link
                to={destination}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-800 transition"
              >
                Go to {destLabel} &rarr;
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:bg-white transition"
              >
                Log In
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center rounded-full bg-[#111111] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-800 transition"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 pb-16">{children}</main>

      <footer className="text-center py-12 text-xs text-zinc-500">
        <div className="max-w-[1100px] mx-auto px-6">
          <div className="flex justify-center items-center gap-3 mb-3">
            <img src="/logo.png" alt="Logo" className="h-5 rounded grayscale opacity-60" />
            <span className="font-semibold text-zinc-500">Soter</span>
          </div>
          <p>&copy; 2026 Soter &bull; High-Performance Engineering Environment</p>
        </div>
      </footer>
    </div>
  );
}
