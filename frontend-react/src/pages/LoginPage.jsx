import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await login(email.trim(), password);
      if (res.success) {
        const target =
          res.user?.role === 'platform_superadmin' || res.redirect === 'platform-admin.html'
            ? '/platform-admin'
            : '/dashboard';
        navigate(target, { replace: true });
      } else {
        setError(res.error || 'Invalid email or password.');
        setSubmitting(false);
      }
    } catch {
      setError('Connection error. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-[400px] bg-white border border-black/10 rounded-2xl px-8 py-10 shadow-xl text-center">
        <Link to="/">
          <img src="/logo.png" alt="Logo" className="h-14 mx-auto mb-4 rounded-lg" />
        </Link>
        <h1 className="text-2xl font-semibold text-[#111111] mb-1">Log in to your account</h1>
        <p className="text-sm text-zinc-500 mb-7">Enter your credentials to access the console</p>

        {error && (
          <div className="text-red-500 text-sm mb-4 text-center leading-snug">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="text-left space-y-5">
          <div>
            <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="email">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#111111] text-white py-3 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
          >
            {submitting ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-8 text-[0.8125rem] text-zinc-500">
          New to Soter?{' '}
          <Link to="/signup" className="text-[#111111] font-medium hover:underline">
            Join a workspace
          </Link>{' '}
          or{' '}
          <Link to="/register" className="text-[#111111] font-medium hover:underline">
            register a company
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
