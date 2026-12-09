import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { ROLE_LEVELS } from '../lib/constants';
import { exportCompanyDataToJSON, getRelativeTime } from '../lib/format';

export default function AuditPage() {
  const { user, companyId } = useAuth();
  const { showToast } = useToast();

  const [auditLogs, setAuditLogs] = useState([]);
  const [escalationLogs, setEscalationLogs] = useState([]);
  const [filterAction, setFilterAction] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const [audits, escalations] = await Promise.all([
        api.get('auditLogs', { companyId }),
        api.get('escalationLogs', { companyId }),
      ]);
      setAuditLogs(Array.isArray(audits) ? audits : []);
      setEscalationLogs(Array.isArray(escalations) ? escalations : []);
    } catch (err) {
      console.warn('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const combinedLogs = useMemo(() => {
    const currentRole = user?.role || 'junior';
    const currentLevel = ROLE_LEVELS[currentRole] || 1;

    const filteredAudit = auditLogs.filter((log) => {
      if (currentRole !== 'platform_superadmin') {
        if (
          log.userName === 'Platform Superadmin' ||
          log.actorRole === 'platform_superadmin' ||
          (log.details && log.details.includes('Platform Superadmin'))
        ) {
          return false;
        }
        if (log.actorRole && (ROLE_LEVELS[log.actorRole] || 0) > currentLevel) {
          return false;
        }
      }
      return true;
    });

    const filteredEsc = escalationLogs.filter((log) => {
      if (currentRole !== 'platform_superadmin') {
        if (log.actorRole === 'platform_superadmin') return false;
        if (log.actorRole && (ROLE_LEVELS[log.actorRole] || 0) > currentLevel) {
          return false;
        }
      }
      return true;
    });

    let merged = [
      ...filteredAudit.map((l) => ({
        id: `a-${l.id}`,
        timestamp: l.timestamp,
        action: l.action,
        userName: l.userName,
        details: l.details,
        source: 'audit',
      })),
      ...filteredEsc.map((l) => ({
        id: `e-${l.id}`,
        timestamp: l.timestamp,
        action: l.eventType,
        userName: l.userId || 'System',
        details: `${l.note || ''}${l.incidentId ? ` (Incident: ${l.incidentId})` : ''}`,
        source: 'escalation',
      })),
    ];

    if (filterAction) {
      const q = filterAction.toLowerCase();
      merged = merged.filter((l) => (l.action || '').toLowerCase().includes(q));
    }

    merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return merged;
  }, [auditLogs, escalationLogs, filterAction, user]);

  const handleExport = async () => {
    try {
      await exportCompanyDataToJSON(companyId);
      showToast('Data exported successfully!', 'success');
    } catch (err) {
      showToast(`Export failed: ${err.message}`, 'error');
    }
  };

  const getActionColorClass = (action) => {
    if (action === 'SLA_BREACHED' || action === 'HEALTH_CHECK_FAILED') {
      return 'text-red-600 font-bold';
    }
    if (action === 'INCIDENT_RESOLVED') return 'text-green-600 font-semibold';
    if (action === 'CROSS_TEAM_NOTIFIED') return 'text-violet-600 font-bold';
    if (action === 'INCIDENT_ESCALATED') return 'text-orange-600 font-bold';
    return 'text-[#111111] font-medium';
  };

  return (
    <AppShell bannerLabel="Audit Log">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">
            Audit &amp; Escalation Trail
          </h1>
          <p className="text-[0.8125rem] text-zinc-500">
            Immutable event log of system actions, responder paging, SLA changes, and cross-team
            alerts
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:bg-white transition cursor-pointer"
        >
          Export Data
        </button>
      </div>

      <div className="bg-white border border-black/10 rounded-2xl px-4 py-3 mb-4 shadow-xs">
        <div className="flex gap-3 items-center flex-wrap">
          <span className="font-semibold text-zinc-600 text-[0.8125rem]">Filter Event Type:</span>
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-3 py-1.5 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] w-60 focus:outline-none focus:border-[#111111]"
          >
            <option value="">All Events</option>
            <option value="INCIDENT">Incidents (Created / Resolved)</option>
            <option value="SLA">SLA Breaches</option>
            <option value="HEALTH">Health Monitor Checks</option>
            <option value="CROSS_TEAM">Cross-Team Dependency Alerts</option>
            <option value="ESCALAT">Tier Escalations</option>
            <option value="TEAM">Team Management</option>
            <option value="SERVICE">Service Registration</option>
            <option value="MEMBER">Member Assignments</option>
            <option value="USER">User Sessions &amp; Registrations</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-x-auto">
        {loading ? (
          <p className="text-center text-sm text-zinc-500 py-10">Loading audit logs...</p>
        ) : combinedLogs.length === 0 ? (
          <p className="text-center text-sm text-zinc-500 py-10">No audit logs found.</p>
        ) : (
          <table className="w-full text-left border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-b border-black/10 bg-black/[0.02]">
                <th className="py-3 px-4 font-medium text-zinc-500">Time</th>
                <th className="py-3 px-4 font-medium text-zinc-500">Action</th>
                <th className="py-3 px-4 font-medium text-zinc-500">Source</th>
                <th className="py-3 px-4 font-medium text-zinc-500">User</th>
                <th className="py-3 px-4 font-medium text-zinc-500">Details</th>
              </tr>
            </thead>
            <tbody>
              {combinedLogs.map((log) => (
                <tr key={log.id} className="border-b border-black/5 last:border-b-0">
                  <td
                    className="py-3 px-4 text-zinc-500 whitespace-nowrap"
                    title={new Date(log.timestamp).toLocaleString()}
                  >
                    {getRelativeTime(log.timestamp)}
                  </td>
                  <td className={`py-3 px-4 whitespace-nowrap ${getActionColorClass(log.action)}`}>
                    {log.action}
                  </td>
                  <td className="py-3 px-4">
                    {log.source === 'escalation' ? (
                      <span className="px-2 py-0.5 text-[0.65rem] font-semibold rounded border border-violet-200 bg-violet-100 text-violet-700">
                        ESC
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[0.65rem] font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600">
                        AUDIT
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#111111]">{log.userName}</td>
                  <td className="py-3 px-4 text-zinc-600">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  );
}
