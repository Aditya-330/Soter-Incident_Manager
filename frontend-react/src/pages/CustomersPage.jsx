import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout';

export default function CustomersPage() {
  return (
    <PublicLayout>
      <section className="text-center px-4 pt-20 pb-8">
        <span className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded border border-green-200 bg-green-100 text-green-700 uppercase tracking-wide mb-4">
          Engineering Reliability Stories
        </span>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tighter text-[#111111] max-w-[800px] mx-auto mb-5">
          Trusted by Teams Where Seconds Count
        </h1>
        <p className="text-lg text-zinc-600 max-w-[600px] mx-auto">
          See how high-throughput SaaS platforms, gaming infrastructures, and fintech services
          eliminate cascading microservice failures with Soter.
        </p>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-black/10 rounded-2xl p-8 text-center shadow-sm">
            <div className="font-mono text-4xl font-extrabold text-[#111111] mb-1">&lt; 15s</div>
            <div className="text-sm text-zinc-500">Median Incident Page-to-Ack Time</div>
          </div>
          <div className="bg-white border border-black/10 rounded-2xl p-8 text-center shadow-sm">
            <div className="font-mono text-4xl font-extrabold text-[#111111] mb-1">100%</div>
            <div className="text-sm text-zinc-500">Deterministic SLA Breach Escalation</div>
          </div>
          <div className="bg-white border border-black/10 rounded-2xl p-8 text-center shadow-sm">
            <div className="font-mono text-4xl font-extrabold text-[#111111] mb-1">4.2x</div>
            <div className="text-sm text-zinc-500">Faster Multi-Team Mean Time to Resolve (MTTR)</div>
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-20">
        <h2 className="text-3xl font-semibold text-[#111111] text-center mb-8">
          Featured Case Studies
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white border border-black/10 rounded-2xl p-8 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase">
                  Gaming &amp; Live Multiplayer
                </span>
                <span className="text-xs text-zinc-500">50M+ Monthly Active Users</span>
              </div>
              <h3 className="text-xl font-semibold text-[#111111] mb-3">PixelForge Games</h3>
              <p className="text-sm text-zinc-600 leading-relaxed mb-6">
                &ldquo;During global tournament weekends, a downstream matchmaking microservice
                outage used to cascade silently into auth and billing. Soter&apos;s{' '}
                <strong>parallel reverse dependency engine</strong> paged both our Core Infra and
                Player Ops squads simultaneously within 8 seconds, cutting our critical MTTR by
                64%.&rdquo;
              </p>
            </div>
            <div className="border-t border-black/5 pt-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#111111] text-white flex items-center justify-center font-bold text-sm">
                MK
              </div>
              <div>
                <div className="text-sm font-semibold text-[#111111]">Marcus Keller</div>
                <div className="text-xs text-zinc-500">
                  VP of Reliability Engineering, PixelForge
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-8 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase">
                  Financial Technology
                </span>
                <span className="text-xs text-zinc-500">$500M+ Daily Transaction Volume</span>
              </div>
              <h3 className="text-xl font-semibold text-[#111111] mb-3">
                Acme Capital Infrastructure
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed mb-6">
                &ldquo;In banking and ledger reconciliation, every minute of breached SLA carries
                severe regulatory penalties. Soter&apos;s{' '}
                <strong>5-minute deterministic SLA timers</strong> gave our on-call engineers exact
                clarity on countdowns and eliminated ambiguous manual escalations
                completely.&rdquo;
              </p>
            </div>
            <div className="border-t border-black/5 pt-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#111111] text-white flex items-center justify-center font-bold text-sm">
                SR
              </div>
              <div>
                <div className="text-sm font-semibold text-[#111111]">Sarah Reynolds</div>
                <div className="text-xs text-zinc-500">Principal SRE Architect, Acme Capital</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-24">
        <h2 className="text-3xl font-semibold text-[#111111] text-center mb-10">
          What Engineering Leaders Are Saying
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-sm">
            <p className="text-sm leading-relaxed text-[#111111] italic mb-5">
              &ldquo;The ambient health check engine with proxy CORS probing caught our third-party
              payment gateway downtime 4 minutes before their official status page even
              updated.&rdquo;
            </p>
            <div className="text-[0.8125rem] font-bold text-[#111111]">David Chen</div>
            <div className="text-xs text-zinc-500">Lead Platform Engineer, HyperScale Cloud</div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-sm">
            <p className="text-sm leading-relaxed text-[#111111] italic mb-5">
              &ldquo;The multi-tenant invite code workflow made onboarding 80+ engineers across 6
              distinct squads completely frictionless during our company expansion.&rdquo;
            </p>
            <div className="text-[0.8125rem] font-bold text-[#111111]">Elena Rostova</div>
            <div className="text-xs text-zinc-500">Head of Engineering Operations, NovaPay</div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-sm">
            <p className="text-sm leading-relaxed text-[#111111] italic mb-5">
              &ldquo;Auto-recovery incident resolution is a game changer. As soon as a pod restarts
              and health returns to 200 OK, the incident clears and updates the audit log
              automatically.&rdquo;
            </p>
            <div className="text-[0.8125rem] font-bold text-[#111111]">Tariq Mansoor</div>
            <div className="text-xs text-zinc-500">DevOps Director, Quantum Retail</div>
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-6 mt-24 text-center">
        <div className="bg-zinc-100 border border-black/10 rounded-2xl py-12 px-8">
          <h2 className="text-3xl font-semibold text-[#111111] mb-3">
            Ready to upgrade your incident management?
          </h2>
          <p className="text-zinc-600 max-w-[600px] mx-auto mb-6">
            Set up your company workspace in under 2 minutes. Start with automated health probes
            and deterministic SLA countdowns today.
          </p>
          <div className="flex justify-center gap-4 flex-wrap">
            <Link
              to="/signup"
              className="inline-flex items-center rounded-full bg-[#111111] text-white px-6 py-3 text-[0.95rem] font-medium hover:bg-zinc-800 transition"
            >
              Start Free Trial &rarr;
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center rounded-full border border-black/15 px-6 py-3 text-[0.95rem] font-medium text-[#111111] hover:bg-white transition"
            >
              Register Your Organization
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
