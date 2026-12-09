import React, { useCallback, useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import ServiceCatalogSection from '../components/ServiceCatalogSection';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { CHECK_INTERVAL_OPTIONS, HEALTH_CHECK_METHODS } from '../lib/constants';
import { createServiceWithDeps } from '../lib/domain';

export default function ServicesPage() {
  const { user, companyId, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('teamadmin');

  const [services, setServices] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [dependencyEdges, setDependencyEdges] = useState([]);

  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState('');
  const [healthEndpoint, setHealthEndpoint] = useState('');
  const [checkMethod, setCheckMethod] = useState('GET');
  const [checkIntervalSeconds, setCheckIntervalSeconds] = useState(120);
  const [requestBody, setRequestBody] = useState('');
  const [dependsOn, setDependsOn] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!companyId) return;
    try {
      const [svcList, teamList, userList, depList] = await Promise.all([
        api.get('services', { companyId }),
        api.get('teams', { companyId }),
        api.get('users', { companyId }),
        api.get('dependencyGraph', { companyId }),
      ]);
      setServices(svcList || []);
      setTeams(teamList || []);
      setUsers(userList || []);
      setDependencyEdges(depList || []);

      if (user?.role === 'teamadmin' && user?.teamId) {
        setTeamId(user.teamId);
      }
    } catch (err) {
      console.warn('Error loading services page:', err);
    }
  }, [companyId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleDep = (id) => {
    setDependsOn((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !teamId || !healthEndpoint.trim()) {
      showToast('Name, Health Endpoint, and Team are required.', 'error');
      return;
    }

    let parsedBody = null;
    if (checkMethod !== 'GET' && checkMethod !== 'HEAD' && requestBody.trim()) {
      try {
        JSON.parse(requestBody.trim());
        parsedBody = requestBody.trim();
      } catch (ex) {
        showToast(`Invalid JSON in Request Body: ${ex.message}`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      await createServiceWithDeps({
        name: name.trim(),
        teamId,
        dependsOn,
        healthEndpoint: healthEndpoint.trim(),
        checkMethod,
        checkIntervalSeconds,
        requestBody: parsedBody,
        companyId,
        currentUser: user,
      });
      showToast(`Service "${name.trim()}" created successfully!`, 'success');
      setName('');
      setHealthEndpoint('');
      setCheckMethod('GET');
      setCheckIntervalSeconds(120);
      setRequestBody('');
      setDependsOn([]);
      await loadData();
    } catch (err) {
      showToast(`Error creating service: ${err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const availableTeams =
    user?.role === 'teamadmin' && user?.teamId
      ? teams.filter((t) => t.id === user.teamId)
      : teams;

  return (
    <AppShell bannerLabel="Services">
      <div className="mb-6">
        <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">
          Service Catalog &amp; Dependencies
        </h1>
        <p className="text-[0.8125rem] text-zinc-500">
          Register microservices, manage health polling configurations, edit parameters, and
          maintain upstream dependency trees.
        </p>
      </div>

      {canManage && (
        <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm mb-8">
          <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">
            Register New Service
          </h2>
          <p className="text-[0.8125rem] text-zinc-500 mb-5">
            Register services and establish dependency graph edges for automated escalation.
          </p>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Payment Gateway API"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                  Owning Team
                </label>
                <select
                  required
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  {!(user?.role === 'teamadmin' && user?.teamId) && (
                    <option value="">-- Select a Team --</option>
                  )}
                  {availableTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {user?.role === 'teamadmin' && user?.teamId === t.id ? ' (Your Team)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Health Endpoint URL
              </label>
              <input
                type="url"
                required
                placeholder="https://api.example.com/health"
                value={healthEndpoint}
                onChange={(e) => setHealthEndpoint(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                  Check Method
                </label>
                <select
                  value={checkMethod}
                  onChange={(e) => setCheckMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  {HEALTH_CHECK_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m === 'GET' ? 'GET (default)' : m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                  Check Interval
                </label>
                <select
                  value={checkIntervalSeconds}
                  onChange={(e) => setCheckIntervalSeconds(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  {CHECK_INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {checkMethod !== 'GET' && checkMethod !== 'HEAD' && (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[0.8125rem] font-medium text-[#111111]">
                    Request Body (JSON Schema / Payload)
                  </label>
                  <span className="text-[0.7rem] text-zinc-400">
                    Optional JSON payload sent with probe
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  placeholder={'{\n  "action": "health_check",\n  "version": "1.0"\n}'}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-xs font-mono text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                />
              </div>
            )}

            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Upstream Dependencies (Cross-Team Escalation Graph)
              </label>
              <div className="max-h-40 overflow-y-auto p-3 bg-white rounded-lg border border-black/10 space-y-1.5">
                {services.length === 0 ? (
                  <span className="text-xs text-zinc-400">No other services registered yet.</span>
                ) : (
                  services.map((svc) => {
                    const team = teams.find((t) => t.id === svc.teamId);
                    return (
                      <label
                        key={svc.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#f7f7f8] cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={dependsOn.includes(svc.id)}
                            onChange={() => toggleDep(svc.id)}
                          />
                          <span className="font-semibold text-xs text-[#111111]">{svc.name}</span>
                        </div>
                        <span className="px-2 py-0.5 text-[0.65rem] rounded border border-black/10 bg-white text-zinc-600">
                          {team ? team.name : 'Unknown Team'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <div className="text-[0.7rem] text-zinc-400 mt-1.5">
                When an incident occurs on this service, dependency owners receive automated
                parallel alerts.
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
            >
              {submitting ? 'Registering...' : 'Register Service'}
            </button>
          </form>
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold text-[#111111] mb-4">Registered Services</h2>
        <ServiceCatalogSection
          services={services}
          allServices={services}
          teams={teams}
          users={users}
          dependencyEdges={dependencyEdges}
          onChanged={loadData}
        />
      </div>
    </AppShell>
  );
}
