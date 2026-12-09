import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout';

export default function PricingPage() {
  const compareRows = [
    ['Max Registered Microservices', '5', 'Unlimited', 'Unlimited'],
    ['Automated SLA Escalations', '15m+', '5m Critical', 'Custom SLA Engine'],
    ['Dependency Graph Traversal', '—', '✓ Parallel', '✓ Multi-Hop Fan-out'],
    ['Live HTTP CORS Proxy Probing', 'GET only', 'GET / POST / JSON', 'Full Custom Webhooks'],
    ['Multi-Tenant RBAC Permissions', 'Single Workspace', '4-Tier Roles', 'Platform Superadmin + B2B'],
    ['Audit Trail Export (JSON / CSV)', '7-Day Retention', '90-Day Retention', 'Unlimited Immutable'],
  ];

  return (
    <PublicLayout>
      <section className="text-center px-4 pt-20 pb-8">
        <span className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase tracking-wide mb-4">
          Simple, Transparent Pricing
        </span>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tighter text-[#111111] max-w-[800px] mx-auto mb-5">
          Invest in Uptime, Not Alert Fatigue
        </h1>
        <p className="text-lg text-zinc-600 max-w-[600px] mx-auto">
          Everything you need to orchestrate incident response, track strict SLA countdowns, and
          alert dependent squads in parallel. No hidden surge fees.
        </p>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                Starter / Beta
              </div>
              <div className="text-4xl font-extrabold text-[#111111] mb-1">
                $0 <span className="text-base font-medium text-zinc-500">/ month</span>
              </div>
              <p className="text-sm text-zinc-600 mb-6">
                Ideal for small developer teams building prototypes and establishing on-call practices.
              </p>
              <hr className="border-black/5 mb-6" />
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Up to 5 Registered Services
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> 2 Engineering Teams
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Standard SLA Timers (15m, 30m, 60m)
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Local &amp; REST persistence
                </li>
                <li className="flex items-center gap-2 text-zinc-400">
                  <span>—</span> Parallel Cross-Team Fan-Out
                </li>
                <li className="flex items-center gap-2 text-zinc-400">
                  <span>—</span> Custom Health Probe JSON Payloads
                </li>
              </ul>
            </div>
            <Link
              to="/signup"
              className="mt-8 w-full inline-flex justify-center items-center rounded-full border border-black/15 px-4 py-2.5 text-sm font-medium text-[#111111] hover:bg-zinc-50 transition"
            >
              Get Started Free
            </Link>
          </div>

          <div className="bg-white border-2 border-[#111111] rounded-2xl p-6 shadow-xl flex flex-col justify-between relative">
            <div className="absolute -top-3 right-5 bg-[#111111] text-white text-[0.7rem] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
              Most Popular
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                Team Pro
              </div>
              <div className="text-4xl font-extrabold text-[#111111] mb-1">
                $24 <span className="text-base font-medium text-zinc-500">/ user / mo</span>
              </div>
              <p className="text-sm text-zinc-600 mb-6">
                For scaling engineering groups requiring automated escalations and dependency mapping.
              </p>
              <hr className="border-black/5 mb-6" />
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Unlimited Services &amp; Endpoints
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Unlimited Teams &amp; Rosters
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span>{' '}
                  <strong>5-Minute Critical SLA Countdown</strong>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span>{' '}
                  <strong>Parallel Reverse Dependency Alerts</strong>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Real HTTP Health Probes via CORS Proxy
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Full Notification Trails &amp; Audit Exports
                </li>
              </ul>
            </div>
            <Link
              to="/signup"
              className="mt-8 w-full inline-flex justify-center items-center rounded-full bg-[#111111] text-white px-4 py-2.5 text-sm font-medium hover:bg-zinc-800 transition"
            >
              Register Your Team &rarr;
            </Link>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                Enterprise B2B
              </div>
              <div className="text-4xl font-extrabold text-[#111111] mb-1">Custom</div>
              <p className="text-sm text-zinc-600 mb-6">
                For large-scale multi-tenant enterprises requiring dedicated isolation and custom SLAs.
              </p>
              <hr className="border-black/5 mb-6" />
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Everything in Team Pro
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Strict Multi-Tenant Organization Isolation
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Custom Health Probe Payloads (POST/JSON)
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Custom SLA Policies &amp; Auto-Resolve Rules
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Organization-Scoped Invite Code Generator
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-green-600 font-bold">✓</span> Dedicated Solutions Architect &amp; 99.99% SLA
                </li>
              </ul>
            </div>
            <Link
              to="/signup"
              className="mt-8 w-full inline-flex justify-center items-center rounded-full border border-black/15 px-4 py-2.5 text-sm font-medium text-[#111111] hover:bg-zinc-50 transition"
            >
              Contact Enterprise Sales
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-24">
        <h2 className="text-center text-3xl font-semibold text-[#111111] mb-8">
          Compare Plan Features
        </h2>
        <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-zinc-100 border-b border-black/10">
                <th className="py-4 px-5 font-semibold text-zinc-700">Feature Capability</th>
                <th className="py-4 px-5 font-semibold text-zinc-700 text-center">Starter</th>
                <th className="py-4 px-5 font-semibold text-zinc-700 text-center">Team Pro</th>
                <th className="py-4 px-5 font-semibold text-zinc-700 text-center">Enterprise B2B</th>
              </tr>
            </thead>
            <tbody>
              {compareRows.map(([feature, starter, pro, ent]) => (
                <tr key={feature} className="border-b border-black/5 last:border-b-0">
                  <td className="py-3.5 px-5 font-semibold text-[#111111]">{feature}</td>
                  <td className="py-3.5 px-5 text-center text-zinc-600">{starter}</td>
                  <td className="py-3.5 px-5 text-center text-zinc-600">{pro}</td>
                  <td className="py-3.5 px-5 text-center text-zinc-600">{ent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-24 text-center">
        <div className="bg-zinc-100 border border-black/10 rounded-2xl py-12 px-8">
          <h2 className="text-3xl font-semibold text-[#111111] mb-3">Need a custom deployment?</h2>
          <p className="text-zinc-600 max-w-[600px] mx-auto mb-6">
            We support on-premise air-gapped deployments, custom SSO integration, and private relay
            proxies for strict compliance environments.
          </p>
          <Link
            to="/signup"
            className="inline-flex items-center rounded-full bg-[#111111] text-white px-6 py-3 text-[0.95rem] font-medium hover:bg-zinc-800 transition"
          >
            Talk with our Platform Engineers &rarr;
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
