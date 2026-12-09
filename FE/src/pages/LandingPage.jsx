import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();
  const destination = user?.role === 'platform_superadmin' ? '/platform-admin' : '/dashboard';
  const destLabel = user?.role === 'platform_superadmin' ? 'Platform Console' : 'Dashboard';

  const capabilities = [
    {
      num: '01',
      title: 'Instant codebase routing',
      desc: 'Maps large-scale microservice architectures in seconds. Understands dependency edges, execution flow, and tier hierarchies for instant cross-team escalation.',
    },
    {
      num: '02',
      title: 'Deterministic SLA Timers',
      desc: 'Every alert is tracked with immutable tabular countdowns. Breaches trigger automated tier-escalation rules across parallel responder groups without delay.',
    },
    {
      num: '03',
      title: 'Multi-tenant architecture',
      desc: 'Designed for enterprise-scale B2B usage where tenant isolation, RBAC controls, and strict workspace separation are critical requirements.',
    },
    {
      num: '04',
      title: 'Immutable Audit Trail',
      desc: 'Every action, from incident acknowledgment to team reassignment, is recorded with exact timestamps and user attribution for compliance.',
    },
  ];

  return (
    <PublicLayout>
      <section className="text-center px-4 pt-24 pb-16">
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tighter leading-[1.08] text-[#111111] max-w-[800px] mx-auto mb-6">
          Context Efficient On-Call Management
        </h1>
        <p className="text-lg text-zinc-600 max-w-[600px] mx-auto mb-10">
          A high-performance operations environment designed to work across massive engineering
          organizations without slowing down, dropping alerts, or breaking context.
        </p>

        <div className="flex justify-center flex-wrap gap-4 mb-8">
          {user && user.id ? (
            <Link
              to={destination}
              className="inline-flex items-center rounded-full bg-[#111111] text-white px-6 py-3 text-[0.95rem] font-medium hover:bg-zinc-800 hover:-translate-y-0.5 transition"
            >
              Open {destLabel} &rarr;
            </Link>
          ) : (
            <>
              <Link
                to="/signup"
                className="inline-flex items-center rounded-full bg-[#111111] text-white px-6 py-3 text-[0.95rem] font-medium hover:bg-zinc-800 hover:-translate-y-0.5 transition"
              >
                Start Free Trial
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center rounded-full border border-black/15 px-6 py-3 text-[0.95rem] font-medium text-[#111111] hover:bg-white transition"
              >
                Register your company &rarr;
              </Link>
            </>
          )}
        </div>

        <div className="text-[0.8125rem] text-zinc-500">
          Free during beta &mdash; Available for Cloud &amp; On-Premise &middot; v2.4.1
        </div>

        <div className="mt-12 mx-auto max-w-[960px] rounded-2xl border border-black/10 overflow-hidden shadow-2xl bg-white relative">
          <img
            src="/demo-preview.jpg"
            alt="Soter Operations Platform Interactive Demo"
            className="w-full h-auto block"
          />
          <div className="absolute bottom-5 right-5 bg-[#111111]/85 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 shadow-lg border border-white/15">
            <span className="w-2 h-2 rounded-full bg-green-500 pulse-green-dot inline-block" />
            Live Operations Console
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm text-center hover:shadow-md transition">
            <div className="font-mono text-3xl font-bold text-[#111111] mb-1">&lt; 30s</div>
            <div className="text-sm text-zinc-500">Average TTA (Time to Acknowledge)</div>
          </div>
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm text-center hover:shadow-md transition">
            <div className="font-mono text-3xl font-bold text-[#111111] mb-1">99.99%</div>
            <div className="text-sm text-zinc-500">Escalation Delivery Reliability</div>
          </div>
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm text-center hover:shadow-md transition">
            <div className="font-mono text-3xl font-bold text-[#111111] mb-1">0.0ms</div>
            <div className="text-sm text-zinc-500">Routing Latency Overhead</div>
          </div>
        </div>
      </section>

      <section id="features" className="max-w-[1100px] mx-auto px-6 mt-24">
        <h2 className="text-center text-3xl sm:text-4xl font-semibold text-[#111111] mb-12">
          Engineering-grade capabilities
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {capabilities.map((cap) => (
            <div
              key={cap.num}
              className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm hover:shadow-md transition relative overflow-hidden"
            >
              <div className="absolute -top-2.5 right-2.5 text-[7rem] font-extrabold text-[#f7f7f8] leading-none select-none z-0">
                {cap.num}
              </div>
              <div className="relative z-10">
                <h3 className="text-lg font-semibold text-[#111111] mb-2">{cap.title}</h3>
                <p className="text-sm text-zinc-600 leading-relaxed">{cap.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
