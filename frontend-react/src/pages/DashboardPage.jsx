import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import AppShell from '../components/AppShell';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, proxyHealthCheck } from '../lib/api';
import {
  getSeverityBadgeClasses,
  getStatusBadgeClasses,
  ROLE_LEVELS,
} from '../lib/constants';
import {
  createIncidentWithFanout,
  escalateIncidentOnTimeout,
  logAction,
  markSlaBreached,
  updateIncidentStatusFlow,
} from '../lib/domain';
import { formatDuration, getRelativeTime, getTimerPercent } from '../lib/format';

export default function DashboardPage() {
  const { user, companyId, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [companyName, setCompanyName] = useState('');
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [depGraph, setDepGraph] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');

  const [openTrails, setOpenTrails] = useState({});
  const [trailData, setTrailData] = useState({});
  const [popupIncident, setPopupIncident] = useState(null);

  const [nowTick, setNowTick] = useState(() => Date.now());
  const [healthCheckState, setHealthCheckState] = useState({});

  const poppedIdsRef = useRef(new Set());
  const slaStateRef = useRef(new Map());
  const fetchInFlightRef = useRef(null);
  const rateLimitUntilRef = useRef(0);
  const healthCheckStateRef = useRef({});
  const healthCheckInFlightRef = useRef(new Set());
  const servicesRef = useRef([]);

  const fetchAllData = useCallback(async () => {
    if (!companyId) return;
    if (fetchInFlightRef.current) return fetchInFlightRef.current;

    const promise = (async () => {
      try {
        const [incList, svcList, teamList, userList, depList] = await Promise.all([
          api.get('incidents', { companyId }),
          api.get('services', { companyId }),
          api.get('teams', { companyId }),
          api.get('users', { companyId }),
          api.get('dependencyGraph', { companyId }),
        ]);
        setIncidents(Array.isArray(incList) ? incList : []);
        const safeSvcs = Array.isArray(svcList) ? svcList : [];
        setServices(safeSvcs);
        servicesRef.current = safeSvcs;
        setTeams(Array.isArray(teamList) ? teamList : []);
        setUsers(Array.isArray(userList) ? userList : []);
        setDepGraph(Array.isArray(depList) ? depList : []);
      } catch (err) {
        if (err?.status === 429) {
          rateLimitUntilRef.current = Math.max(rateLimitUntilRef.current, Date.now() + 60000);
        }
        console.warn('[Dashboard] Fetch error:', err);
      } finally {
        fetchInFlightRef.current = null;
        setLoading(false);
      }
    })();

    fetchInFlightRef.current = promise;
    return promise;
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    api
      .getById('companies', companyId)
      .then((c) => c?.name && setCompanyName(c.name))
      .catch(() => {});
  }, [companyId]);

  useEffect(() => {
    fetchAllData();
    const poll = setInterval(() => {
      if (document.hidden || Date.now() < rateLimitUntilRef.current) return;
      fetchAllData();
    }, 15000);
    const onVisibilityChange = () => {
      if (!document.hidden && Date.now() >= rateLimitUntilRef.current) {
        fetchAllData();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchAllData]);

  // 1s tick for SLA countdowns & elapsed check timers
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard '/' shortcut to focus incident search
  const searchInputRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Health-check engine (1s scheduler checking due intervals)
  const handleCheckResult = useCallback(
    async (service, isHealthy, errorDetail) => {
      try {
        const cachedStatus = service.status || 'healthy';
        const errText = errorDetail || 'Service unreachable';

        // Skip redundant DB reads/writes/full-refreshes when service state has not changed
        if (isHealthy && cachedStatus === 'healthy' && !service.lastError) {
          return;
        }
        if (!isHealthy && cachedStatus === 'down' && service.lastError === errText) {
          return;
        }

        const currentService = await api.getById('services', service.id);
        const previousStatus = currentService.status || 'healthy';

        if (isHealthy) {
          if (previousStatus === 'healthy' && !currentService.lastError) {
            return;
          }
          if (previousStatus !== 'healthy') {
            const allIncidents = await api.get('incidents', {
              companyId,
              serviceId: service.id,
            });
            const openIncidents = allIncidents.filter((inc) => inc.status !== 'resolved');

            for (const inc of openIncidents) {
              try {
                await api.patch('incidents', inc.id, {
                  status: 'resolved',
                  resolvedAt: new Date().toISOString(),
                  resolvedBy: 'Health Monitor (Auto-Recovery)',
                });
                await logAction({
                  action: 'INCIDENT_RESOLVED',
                  details: `Incident auto-resolved: service ${service.name} recovered`,
                  entityId: inc.id,
                  userName: 'Health Monitor (System)',
                  companyId,
                  actorRole: user?.role || null,
                });
              } catch {
                // ignore
              }
            }

            await api.patch('services', service.id, { status: 'healthy', lastError: null });

            if (openIncidents.length > 0) {
              const isAdmin =
                user &&
                ['company_admin', 'superadmin', 'platform_superadmin'].includes(user.role);
              const isRelevant =
                isAdmin ||
                service.teamId === user?.teamId ||
                openIncidents.some((inc) => inc.assignedUserId === user?.id);
              if (isRelevant) {
                showToast(`${service.name} is back online — incidents auto-resolved`, 'success');
              }
            }
          } else {
            await api.patch('services', service.id, { lastError: null }).catch(() => {});
          }
        } else {
          if (previousStatus === 'down' && currentService.lastError === errText) {
            return;
          }
          if (previousStatus === 'healthy') {
            await logAction({
              action: 'HEALTH_CHECK_FAILED',
              details: `Health check failed for service ${service.name}: ${errText} (${
                service.checkMethod || 'GET'
              } ${service.healthEndpoint})`,
              entityId: service.id,
              userName: 'Health Monitor (System)',
              companyId,
              actorRole: user?.role || null,
            });

            const existingIncidents = await api.get('incidents', {
              companyId,
              serviceId: service.id,
            });
            const openExisting = existingIncidents.filter((inc) => inc.status !== 'resolved');

            if (openExisting.length === 0) {
              await api.patch('services', service.id, { status: 'down', lastError: errText });
              await createIncidentWithFanout({
                title: `${service.name} - ${errText}`,
                serviceId: service.id,
                severity: 'critical',
                description:
                  `Automated health check detected that ${service.name} failed with ${errText}. ` +
                  `Check method: ${service.checkMethod || 'GET'}, Endpoint: ${service.healthEndpoint}`,
                companyId,
                currentUser: user,
              });
            }
          } else {
            await api.patch('services', service.id, { status: 'down', lastError: errText }).catch(() => {});
          }
        }
        await fetchAllData();
      } catch (err) {
        if (err?.status === 429) {
          rateLimitUntilRef.current = Math.max(rateLimitUntilRef.current, Date.now() + 60000);
        }
        console.warn('[HealthEngine] Error handling check result:', err);
      }
    },
    [companyId, fetchAllData, showToast, user]
  );

  const performHealthCheck = useCallback(
    async (service) => {
      const method = (service.checkMethod || 'GET').toUpperCase();
      const url = service.healthEndpoint;
      if (!url || url.startsWith('/')) return;

      healthCheckInFlightRef.current.add(service.id);
      let isHealthy = false;
      let errorDetail = null;

      try {
        try {
          let bodyToSend;
          if (service.requestBody && method !== 'GET' && method !== 'HEAD') {
            let bodyStr =
              typeof service.requestBody === 'object'
                ? JSON.stringify(service.requestBody)
                : String(service.requestBody);
            try {
              JSON.parse(bodyStr);
            } catch {
              bodyStr = JSON.stringify({ _healthCheck: true });
            }
            bodyToSend = bodyStr;
          }

          const result = await proxyHealthCheck({ url, method, body: bodyToSend });
          isHealthy = Boolean(result.ok);
          errorDetail = isHealthy
            ? null
            : result.error || (result.status ? `HTTP ${result.status}` : 'Service unreachable');
        } catch (err) {
          if (err?.status === 429) {
            rateLimitUntilRef.current = Math.max(rateLimitUntilRef.current, Date.now() + 60000);
            return;
          }
          isHealthy = false;
          errorDetail = `Proxy error (${err.message})`;
        }

        await handleCheckResult(service, isHealthy, errorDetail);
      } finally {
        healthCheckInFlightRef.current.delete(service.id);
      }
    },
    [handleCheckResult]
  );

  useEffect(() => {
    if (!companyId) return;

    const runDueChecks = () => {
      if (document.hidden || Date.now() < rateLimitUntilRef.current) return;
      const svcs = servicesRef.current;
      if (!svcs || svcs.length === 0) return;

      const now = Date.now();
      let updated = false;

      for (const svc of svcs) {
        if (!svc.healthEndpoint) continue;
        if (healthCheckInFlightRef.current.has(svc.id)) continue;

        const normalIntervalMs = (svc.checkIntervalSeconds || 120) * 1000;
        const intervalMs =
          svc.status === 'down' ? Math.max(normalIntervalMs * 3, 60000) : normalIntervalMs;

        const state = healthCheckStateRef.current[svc.id];
        if (!state || now - state.lastCheckedAt >= intervalMs) {
          healthCheckStateRef.current[svc.id] = { lastCheckedAt: now };
          updated = true;
          performHealthCheck(svc);
        }
      }

      if (updated) {
        setHealthCheckState({ ...healthCheckStateRef.current });
      }
    };

    const interval = setInterval(runDueChecks, 1000);
    return () => clearInterval(interval);
  }, [companyId, performHealthCheck]);

  // Role-scoped incidents for Stats Bar
  const stats = useMemo(() => {
    let scoped = [...incidents];
    if (user?.teamId) {
      const userWeight = ROLE_LEVELS[user.role] || 0;
      if (userWeight < 4) {
        scoped = scoped.filter((inc) => {
          const svc = services.find((s) => s.id === inc.serviceId);
          if (!svc || svc.teamId !== user.teamId) return false;
          if (user.role === 'teamadmin') return true;
          const incWeight = ROLE_LEVELS[inc.escalationTier || 'junior'] || 1;
          return userWeight >= incWeight;
        });
      }
    }

    const open = scoped.filter((i) => i.status !== 'resolved');
    const resolved = scoped.filter((i) => i.status === 'resolved');
    const critical = open.filter((i) => i.severity === 'critical');
    const acked = scoped.filter((i) => i.acknowledgedAt);

    let avgTTA = 'N/A';
    if (acked.length > 0) {
      const totalMs = acked.reduce(
        (acc, i) => acc + (new Date(i.acknowledgedAt).getTime() - new Date(i.createdAt).getTime()),
        0
      );
      const avgSec = Math.round(totalMs / acked.length / 1000);
      avgTTA = avgSec < 60 ? `${avgSec}s` : `${Math.round(avgSec / 60)}m ${avgSec % 60}s`;
    }

    return {
      openCount: open.length,
      criticalCount: critical.length,
      avgTTA,
      resolvedCount: resolved.length,
    };
  }, [incidents, services, user]);

  // Visible incidents in stream (including dependency graph visibility)
  const visibleIncidents = useMemo(() => {
    let list = [...incidents];

    if (user) {
      const userWeight = ROLE_LEVELS[user.role] || 0;
      const myTeamServiceIds = services
        .filter((s) => s.teamId === user.teamId)
        .map((s) => s.id);

      const relatedDepServiceIds = new Set();
      depGraph.forEach((edge) => {
        if (myTeamServiceIds.includes(edge.fromServiceId)) {
          relatedDepServiceIds.add(edge.toServiceId);
        }
        if (myTeamServiceIds.includes(edge.toServiceId)) {
          relatedDepServiceIds.add(edge.fromServiceId);
        }
      });

      list = list.filter((inc) => {
        if (userWeight >= 4) return true;
        if (inc.assignedUserId && inc.assignedUserId === user.id) return true;

        const isPrimary = myTeamServiceIds.includes(inc.serviceId);
        let isDepInvolved = relatedDepServiceIds.has(inc.serviceId);

        if (inc.isCrossTeam) {
          if (
            myTeamServiceIds.includes(inc.serviceId) ||
            relatedDepServiceIds.has(inc.serviceId) ||
            (inc.rootCauseServiceId && myTeamServiceIds.includes(inc.rootCauseServiceId))
          ) {
            isDepInvolved = true;
          }
        }

        if (!isPrimary && !isDepInvolved) return false;
        if (user.role === 'teamadmin') return true;

        const incWeight = ROLE_LEVELS[inc.escalationTier || 'junior'] || 1;
        return userWeight >= incWeight;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((inc) => (inc.title || '').toLowerCase().includes(q));
    }
    if (statusFilter !== 'ALL') {
      list = list.filter((inc) => inc.status === statusFilter);
    }
    if (severityFilter !== 'ALL') {
      list = list.filter((inc) => inc.severity === severityFilter);
    }

    const statusOrder = { open: 0, acknowledged: 1, escalated: 2, resolved: 3 };
    list.sort((a, b) => {
      const sA = statusOrder[a.status] ?? 9;
      const sB = statusOrder[b.status] ?? 9;
      if (sA !== sB) return sA - sB;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return list;
  }, [incidents, services, depGraph, user, searchQuery, statusFilter, severityFilter]);

  // Trigger incident alert popup for top unacked critical/high incident
  useEffect(() => {
    const unackedOpen = visibleIncidents.filter(
      (inc) => inc.status === 'open' && (inc.severity === 'critical' || inc.severity === 'high')
    );
    if (unackedOpen.length === 0) return;

    const topInc = unackedOpen[0];
    if (poppedIdsRef.current.has(topInc.id)) return;

    const topSvc = services.find((s) => s.id === topInc.serviceId);
    const topAssigned = topInc.assignedUserId
      ? users.find((u) => u.id === topInc.assignedUserId)
      : null;

    let shouldPopup = true;
    if (user && topAssigned) {
      const assignedWeight = ROLE_LEVELS[topAssigned.role] || 1;
      const myWeight = ROLE_LEVELS[user.role] || 1;
      shouldPopup = user.id === topInc.assignedUserId || myWeight > assignedWeight;
    }

    if (
      user &&
      !['company_admin', 'superadmin', 'platform_superadmin'].includes(user.role)
    ) {
      const isAssignedToMe = topInc.assignedUserId && topInc.assignedUserId === user.id;
      const isMyTeamService = topSvc && topSvc.teamId === user.teamId;
      if (!isAssignedToMe && !isMyTeamService) shouldPopup = false;
    }

    poppedIdsRef.current.add(topInc.id);
    if (shouldPopup) {
      const responderLabel = topAssigned
        ? `${topAssigned.name} (${
            topAssigned.role === 'junior'
              ? 'SDE I'
              : topAssigned.role === 'senior'
                ? 'SDE II'
                : 'Tech Lead'
          })`
        : null;
      setPopupIncident({ incident: topInc, service: topSvc, responderLabel });
    }
  }, [visibleIncidents, services, users, user]);

  // Handle SLA deadline breaches on each 1s tick with deduplication & backoff
  useEffect(() => {
    if (document.hidden || nowTick < rateLimitUntilRef.current) return;

    const openIncidents = visibleIncidents.filter(
      (inc) => inc.status === 'open' && inc.slaDeadline && !inc.slaBreached
    );

    for (const inc of openIncidents) {
      const deadline = new Date(inc.slaDeadline).getTime();
      if (nowTick <= deadline) continue;

      const entry = slaStateRef.current.get(inc.id);
      if (entry?.inFlight) continue;
      if (entry?.handledDeadline === inc.slaDeadline) continue;
      if (entry && nowTick < entry.nextRetryAt) continue;

      slaStateRef.current.set(inc.id, {
        inFlight: true,
        handledDeadline: entry?.handledDeadline || null,
        nextRetryAt: 0,
        attempts: entry?.attempts || 0,
      });

      const tier = inc.escalationTier || 'junior';
      const actionPromise = !['company_admin', 'superadmin', 'platform_superadmin'].includes(tier)
        ? escalateIncidentOnTimeout({ incidentId: inc.id, companyId, currentUser: user }).then(
            (res) => {
              if (res) {
                showToast(
                  `Incident automatically escalated to ${res.nextTier}${
                    res.nextUser ? ` (${res.nextUser.name})` : ''
                  }!`,
                  'warning'
                );
              }
            }
          )
        : markSlaBreached({ incidentId: inc.id, companyId, currentUser: user });

      actionPromise
        .then(async () => {
          slaStateRef.current.set(inc.id, {
            inFlight: true,
            handledDeadline: inc.slaDeadline,
            nextRetryAt: 0,
            attempts: 0,
          });
          await fetchAllData();
          slaStateRef.current.set(inc.id, {
            inFlight: false,
            handledDeadline: inc.slaDeadline,
            nextRetryAt: 0,
            attempts: 0,
          });
        })
        .catch((err) => {
          const status = err?.status;
          if (status === 401 || status === 403 || status === 404) {
            slaStateRef.current.set(inc.id, {
              inFlight: false,
              handledDeadline: entry?.handledDeadline || null,
              nextRetryAt: Number.POSITIVE_INFINITY,
              attempts: (entry?.attempts || 0) + 1,
            });
            return;
          }

          const nextAttempts = (entry?.attempts || 0) + 1;
          const backoffMs = Math.min(300000, 15000 * Math.pow(2, nextAttempts - 1));
          if (status === 429) {
            rateLimitUntilRef.current = Math.max(
              rateLimitUntilRef.current,
              Date.now() + backoffMs
            );
          }
          slaStateRef.current.set(inc.id, {
            inFlight: false,
            handledDeadline: entry?.handledDeadline || null,
            nextRetryAt: Date.now() + backoffMs,
            attempts: nextAttempts,
          });
        });
    }
  }, [nowTick, visibleIncidents, companyId, user, showToast, fetchAllData]);

  const handleStatusChange = async (incId, newStatus) => {
    try {
      await updateIncidentStatusFlow({
        incidentId: incId,
        newStatus,
        companyId,
        currentUser: user,
      });
      showToast(`Incident status updated to ${newStatus}.`, 'success');
      await fetchAllData();
    } catch (err) {
      showToast(`Failed to update incident: ${err.message}`, 'error');
    }
  };

  const toggleTrail = async (incId) => {
    const nextOpen = !openTrails[incId];
    setOpenTrails((prev) => ({ ...prev, [incId]: nextOpen }));
    if (nextOpen) {
      try {
        const logs = await api.get('escalationLogs', { incidentId: incId });
        const sorted = [...(logs || [])].sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
        setTrailData((prev) => ({ ...prev, [incId]: sorted }));
      } catch {
        setTrailData((prev) => ({ ...prev, [incId]: [] }));
      }
    }
  };

  const visibleServices = useMemo(() => {
    if (user && (user.role === 'junior' || user.role === 'senior') && user.teamId) {
      return services.filter((s) => s.teamId === user.teamId);
    }
    return services;
  }, [services, user]);

  const visibleTeams = useMemo(() => {
    if (user && (user.role === 'junior' || user.role === 'senior') && user.teamId) {
      return teams.filter((t) => t.id === user.teamId);
    }
    return teams;
  }, [teams, user]);

  const badgeOpenCount = useMemo(() => {
    let list = incidents;
    if (user && (user.role === 'junior' || user.role === 'senior') && user.teamId) {
      list = incidents.filter((inc) => {
        const svc = services.find((s) => s.id === inc.serviceId);
        return svc && svc.teamId === user.teamId;
      });
    }
    return list.filter((i) => i.status !== 'resolved').length;
  }, [incidents, services, user]);

  return (
    <AppShell>
      <div className="flex justify-between items-end mb-8 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#111111] mb-1">
            Operations Console
          </h1>
          <p className="text-sm text-zinc-500">
            Real-time service health, cross-team escalation paths, and SLA tracking.
          </p>
        </div>
        {companyName && (
          <span className="px-3.5 py-1.5 rounded-md border border-black/10 bg-white shadow-xs text-[0.8125rem] font-semibold text-zinc-700">
            {companyName}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-[#111111]">{stats.openCount}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Open Incidents</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-red-500">{stats.criticalCount}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Critical / Active</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-[#111111]">{stats.avgTTA}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Avg Time to Ack</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-green-500">{stats.resolvedCount}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Resolved Total</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          <div className="bg-white border border-black/10 rounded-2xl px-5 py-4 shadow-xs">
            <div className="flex gap-3 items-center flex-wrap">
              <div className="flex-1 min-w-[200px] relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search incidents, services..."
                  className="w-full pl-9 pr-3 h-[38px] bg-[#f7f7f8] border border-black/10 rounded-md text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-[38px] px-3 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] min-w-[145px]"
              >
                <option value="ALL">All Statuses</option>
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-[38px] px-3 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] min-w-[155px]"
              >
                <option value="ALL">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-black/5 flex justify-between items-center">
              <h2 className="text-[1.1rem] font-semibold text-[#111111]">Incident Stream</h2>
              <span className="px-2 py-0.5 text-[0.6875rem] font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase">
                {badgeOpenCount} Open
              </span>
            </div>

            {loading ? (
              <div className="p-10 text-center text-sm text-zinc-500">Loading incidents...</div>
            ) : teams.length === 0 ? (
              <div className="text-center p-8">
                <h3 className="text-lg font-semibold text-[#111111] mb-2">Welcome to Soter</h3>
                <p className="text-sm text-zinc-500 mb-4">
                  Your workspace is ready but has no teams configured yet.
                </p>
                {hasPermission('teamadmin') ? (
                  <Link
                    to="/admin"
                    className="inline-flex items-center rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 transition"
                  >
                    Go to Admin Panel &rarr; Create Your First Team
                  </Link>
                ) : (
                  <p className="text-sm text-zinc-500">
                    Ask your admin to create teams and assign services.
                  </p>
                )}
              </div>
            ) : services.length === 0 ? (
              <div className="text-center p-8">
                <h3 className="text-lg font-semibold text-[#111111] mb-2">Teams Created</h3>
                <p className="text-sm text-zinc-500 mb-4">
                  No services registered yet. Register services to enable health monitoring.
                </p>
                {hasPermission('teamadmin') ? (
                  <Link
                    to="/admin"
                    className="inline-flex items-center rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 transition"
                  >
                    Go to Admin Panel &rarr; Register a Service
                  </Link>
                ) : (
                  <p className="text-sm text-zinc-500">Ask your admin to register services.</p>
                )}
              </div>
            ) : visibleIncidents.length === 0 ? (
              <p className="p-10 text-center text-sm text-zinc-500">
                No incidents match your criteria.
              </p>
            ) : (
              <div>
                {visibleIncidents.map((inc) => {
                  const service = services.find((s) => s.id === inc.serviceId);
                  const serviceName = service ? service.name : 'Unknown Service';
                  const team = service ? teams.find((t) => t.id === service.teamId) : null;
                  const teamName = team ? team.name : 'Unassigned Team';

                  let assignedName = 'Unassigned';
                  if (inc.assignedUserId) {
                    const assignedUser = users.find((u) => u.id === inc.assignedUserId);
                    if (assignedUser) {
                      const roleLabel =
                        assignedUser.role === 'junior'
                          ? 'SDE I'
                          : assignedUser.role === 'senior'
                            ? 'SDE II'
                            : assignedUser.role === 'teamadmin'
                              ? 'Tech Lead'
                              : 'Admin';
                      assignedName = `${assignedUser.name} (${roleLabel})`;
                    }
                  }

                  const deadlineMs = inc.slaDeadline ? new Date(inc.slaDeadline).getTime() : 0;
                  const isBreached = inc.slaBreached || (deadlineMs > 0 && nowTick > deadlineMs);
                  const pct = getTimerPercent(inc.createdAt, inc.slaDeadline);
                  const isCriticalPulse = inc.severity === 'critical' && inc.status === 'open';
                  const trailLogs = trailData[inc.id];

                  return (
                    <div
                      key={inc.id}
                      className={`px-6 py-5 border-b border-black/5 last:border-b-0 border-l-[3px] hover:bg-zinc-50/70 transition ${
                        inc.isCrossTeam ? 'border-l-violet-500' : 'border-l-transparent'
                      } ${isCriticalPulse ? 'pulse-critical-border' : ''}`}
                    >
                      <div className="flex justify-between items-center gap-3 mb-2">
                        <div className="flex items-center min-w-0 flex-1 gap-2">
                          <h3
                            className="text-base font-semibold text-[#111111] truncate"
                            title={inc.title}
                          >
                            {inc.title}
                          </h3>
                          {inc.isCrossTeam && (
                            <span className="px-2 py-0.5 text-[0.65rem] font-semibold rounded border border-violet-200 bg-violet-100 text-violet-700 uppercase shrink-0">
                              Dependency Alert
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[0.6875rem] font-semibold rounded border uppercase shrink-0 ${getSeverityBadgeClasses(
                            inc.severity
                          )}`}
                        >
                          {inc.severity}
                        </span>
                      </div>

                      <p className="text-[0.825rem] text-zinc-600 mb-1">
                        Service: <strong className="text-[#111111]">{serviceName}</strong>{' '}
                        <span className="text-xs text-zinc-500">({teamName})</span>
                      </p>
                      <p className="text-[0.8125rem] text-zinc-600 mb-1">
                        <span className="text-zinc-500">Assigned Responder:</span>{' '}
                        <strong className="text-[#111111]">{assignedName}</strong>
                      </p>
                      <p
                        className="text-xs text-zinc-500"
                        title={new Date(inc.createdAt).toLocaleString()}
                      >
                        Created: {getRelativeTime(inc.createdAt)}
                      </p>

                      {inc.status === 'open' && (
                        <div className="my-3">
                          <div
                            className={`text-xs font-mono mb-1 ${
                              isBreached
                                ? 'text-red-500 font-bold'
                                : 'text-zinc-600 font-semibold'
                            }`}
                          >
                            {isBreached
                              ? ['company_admin', 'superadmin', 'platform_superadmin'].includes(
                                  inc.escalationTier
                                )
                                ? 'SLA Breached (No higher escalations)'
                                : 'SLA Breached — Escalating...'
                              : `SLA: ${formatDuration(nowTick, inc.slaDeadline)} left`}
                          </div>
                          <div className="h-1 bg-black/5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-1000 ${
                                pct < 25
                                  ? 'bg-red-500'
                                  : pct < 50
                                    ? 'bg-orange-500'
                                    : 'bg-green-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {inc.status === 'acknowledged' && (
                        <div className="my-2.5 bg-blue-500/10 border border-blue-500/25 rounded-md px-2.5 py-1.5 flex justify-between items-center text-xs">
                          <span className="text-blue-600 font-semibold">
                            Acknowledged{inc.acknowledgedBy ? ` by ${inc.acknowledgedBy}` : ''}{' '}
                            &bull; In Progress
                          </span>
                          <span className="font-mono text-[0.7rem] text-zinc-500">
                            Acked in{' '}
                            {formatDuration(
                              inc.createdAt,
                              inc.acknowledgedAt || new Date().toISOString()
                            )}
                          </span>
                        </div>
                      )}

                      {inc.status === 'resolved' && (
                        <div className="my-2.5 text-green-600 font-semibold text-xs font-mono">
                          Resolved in{' '}
                          {formatDuration(inc.createdAt, inc.resolvedAt || new Date().toISOString())}
                          {inc.resolvedBy ? ` by ${inc.resolvedBy}` : ''}
                        </div>
                      )}

                      <div className="flex justify-between items-center gap-3 mt-3 flex-wrap">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[0.6875rem] font-semibold rounded border uppercase ${getStatusBadgeClasses(
                              inc.status
                            )}`}
                          >
                            {inc.status}
                          </span>
                          {inc.status === 'acknowledged' && inc.acknowledgedBy && (
                            <span className="text-xs text-zinc-500">by {inc.acknowledgedBy}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleTrail(inc.id)}
                            className="rounded-full border border-black/15 px-2.5 py-0.5 text-xs font-medium text-[#111111] hover:bg-white transition cursor-pointer"
                          >
                            {openTrails[inc.id] ? 'Hide Trail' : 'View Trail'}
                          </button>
                        </div>

                        {inc.status === 'open' && (
                          <select
                            value={inc.status}
                            onChange={(e) => handleStatusChange(inc.id, e.target.value)}
                            className="px-3 py-1.5 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] min-w-[140px]"
                          >
                            <option value="open">Open</option>
                            <option value="acknowledged">Acknowledged</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        )}

                        {inc.status === 'acknowledged' && (
                          <select
                            value={inc.status}
                            onChange={(e) => handleStatusChange(inc.id, e.target.value)}
                            className="px-3 py-1.5 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] min-w-[140px]"
                          >
                            <option value="acknowledged">Acknowledged</option>
                            <option value="resolved">Resolve</option>
                          </select>
                        )}
                      </div>

                      {openTrails[inc.id] && (
                        <div className="mt-3 p-3.5 bg-[#f7f7f8] rounded-md border border-black/5">
                          {!trailLogs ? (
                            <p className="text-xs text-zinc-500">Loading...</p>
                          ) : trailLogs.length === 0 ? (
                            <p className="text-xs text-zinc-500">No escalation history.</p>
                          ) : (
                            <div className="flex flex-col gap-2.5">
                              {trailLogs.map((log) => {
                                const assigned = log.userId
                                  ? users.find((u) => u.id === log.userId)
                                  : null;
                                const uLabel = assigned
                                  ? `${assigned.name} (${
                                      assigned.role === 'junior'
                                        ? 'SDE I'
                                        : assigned.role === 'senior'
                                          ? 'SDE II'
                                          : assigned.role === 'teamadmin'
                                            ? 'Tech Lead'
                                            : 'Company Admin'
                                    })`
                                  : 'System';
                                const dotCls =
                                  log.eventType === 'CROSS_TEAM_NOTIFIED'
                                    ? 'bg-violet-500'
                                    : log.eventType === 'INCIDENT_ESCALATED'
                                      ? 'bg-orange-500'
                                      : log.eventType === 'INCIDENT_RESOLVED'
                                        ? 'bg-green-500'
                                        : log.eventType === 'INCIDENT_ACKNOWLEDGED'
                                          ? 'bg-blue-500'
                                          : 'bg-zinc-400';

                                return (
                                  <div key={log.id} className="flex items-start gap-2.5 text-[0.8125rem]">
                                    <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dotCls}`} />
                                    <div className="flex-1">
                                      <span className="font-semibold text-xs uppercase text-[#111111] mr-2">
                                        {(log.eventType || '').replace(/_/g, ' ')}
                                      </span>
                                      <span className="text-xs text-zinc-400">
                                        {getRelativeTime(log.timestamp)}
                                      </span>
                                      {log.note && (
                                        <div className="text-zinc-600 mt-0.5 text-[0.8125rem]">
                                          {log.note}
                                        </div>
                                      )}
                                      <div className="text-xs text-zinc-400 mt-0.5">
                                        By / Assigned: {uLabel}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-black/5 bg-[#f7f7f8]">
              <h3 className="text-[0.95rem] font-semibold text-[#111111] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 pulse-green-dot inline-block" />
                Live Service Health
              </h3>
            </div>

            <div className="px-6 py-4 text-sm">
              {visibleServices.length === 0 ? (
                <div className="text-center text-zinc-500 py-6">
                  No services registered for your team.
                </div>
              ) : (
                <div className="flex flex-col">
                  {visibleServices.map((svc) => {
                    const st = svc.status || 'healthy';
                    const dotCls =
                      st === 'healthy'
                        ? 'bg-green-500 shadow-[0_0_4px_rgba(34,197,94,0.4)]'
                        : st === 'degraded'
                          ? 'bg-yellow-500'
                          : 'bg-red-500 pulse-critical-border';
                    const checkState = healthCheckState[svc.id];
                    const elapsed =
                      checkState?.lastCheckedAt
                        ? Math.max(0, Math.round((nowTick - checkState.lastCheckedAt) / 1000))
                        : null;

                    return (
                      <div
                        key={svc.id}
                        className="flex justify-between items-center py-3 border-b border-black/5 last:border-b-0 gap-3"
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} title={st} />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-[#111111] truncate">{svc.name}</div>
                            {st === 'down' && svc.lastError && (
                              <div className="text-[0.7rem] text-red-500 font-semibold mt-0.5 truncate">
                                {svc.lastError}
                              </div>
                            )}
                          </div>
                          {elapsed !== null && (
                            <span className="text-[0.7rem] text-zinc-400 whitespace-nowrap">
                              checked {elapsed}s ago
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[0.6875rem] font-semibold rounded border uppercase shrink-0 ${getStatusBadgeClasses(
                            st
                          )}`}
                        >
                          {st}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h3 className="text-[0.95rem] font-semibold text-[#111111] mb-3">Active Responders</h3>
            {visibleTeams.length === 0 ? (
              <span className="text-zinc-500 text-[0.8125rem]">No teams configured yet.</span>
            ) : (
              <div className="flex flex-col gap-2">
                {visibleTeams.map((team) => {
                  const count = users.filter((u) => u.teamId === team.id).length;
                  return (
                    <div
                      key={team.id}
                      className="flex justify-between items-center py-1.5 border-b border-black/5 last:border-b-0"
                    >
                      <span className="font-medium text-[#111111] text-[0.8125rem]">
                        {team.name}
                      </span>
                      <span className="px-2 py-0.5 text-[0.6875rem] font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase">
                        {count} on-call
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(popupIncident)}
        onClose={() => setPopupIncident(null)}
        maxWidth="max-w-[520px]"
        borderClass="border-2 border-red-500"
      >
        {popupIncident && (
          <div>
            <div className="flex justify-between items-start mb-4 border-b border-black/5 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
                <h2 className="text-lg font-extrabold text-red-500 m-0">Incident Alert</h2>
              </div>
              <span
                className={`px-2 py-0.5 text-xs font-semibold rounded border uppercase ${getSeverityBadgeClasses(
                  popupIncident.incident.severity
                )}`}
              >
                {(popupIncident.incident.severity || 'critical').toUpperCase()}
              </span>
            </div>

            <div className="mb-5">
              <h3 className="text-base font-bold text-[#111111] mb-1">
                {popupIncident.incident.title}
              </h3>
              {popupIncident.incident.description && (
                <p className="text-xs text-zinc-500 mb-3 leading-relaxed">
                  {popupIncident.incident.description}
                </p>
              )}

              <div className="bg-[#f7f7f8] border border-black/10 rounded-lg p-3 flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Affected Service:</span>
                  <strong className="text-[#111111]">
                    {popupIncident.service?.name || 'Unknown Service'}
                  </strong>
                </div>
                {popupIncident.service?.healthEndpoint && (
                  <div className="flex justify-between items-center gap-2 overflow-hidden">
                    <span className="text-zinc-500 shrink-0">Endpoint:</span>
                    <span className="font-mono text-[0.725rem] truncate text-[#111111]">
                      {popupIncident.service.healthEndpoint}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-zinc-500">Assigned Responder:</span>
                  <strong className="text-[#111111]">
                    {popupIncident.responderLabel || 'On-Call Engineer'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPopupIncident(null)}
                className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={async () => {
                  const incId = popupIncident.incident.id;
                  setPopupIncident(null);
                  await handleStatusChange(incId, 'acknowledged');
                }}
                className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 cursor-pointer"
              >
                Acknowledge Incident
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
