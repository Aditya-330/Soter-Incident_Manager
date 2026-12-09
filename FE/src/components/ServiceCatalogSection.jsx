import React, { useState } from 'react';
import Modal from './Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CHECK_INTERVAL_OPTIONS, HEALTH_CHECK_METHODS } from '../lib/constants';
import { deleteServiceWithDeps, updateServiceWithDeps } from '../lib/domain';

function formatBodyForEditor(requestBody) {
  if (!requestBody) return '';
  if (typeof requestBody === 'object') {
    try {
      return JSON.stringify(requestBody, null, 2);
    } catch {
      return String(requestBody);
    }
  }
  try {
    return JSON.stringify(JSON.parse(requestBody), null, 2);
  } catch {
    return String(requestBody);
  }
}

export default function ServiceCatalogSection({
  services,
  allServices,
  teams,
  users,
  dependencyEdges,
  onChanged,
  singleColumn = false,
}) {
  const { user, companyId, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('teamadmin');

  const [editingService, setEditingService] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    teamId: '',
    healthEndpoint: '',
    checkMethod: 'GET',
    checkIntervalSeconds: 120,
    requestBody: '',
    dependsOn: [],
  });
  const [saving, setSaving] = useState(false);

  const visibleServices =
    user && (user.role === 'junior' || user.role === 'senior') && user.teamId
      ? services.filter((s) => s.teamId === user.teamId)
      : services;

  const openEditModal = (svc) => {
    const currentDepIds = dependencyEdges
      .filter((e) => e.fromServiceId === svc.id)
      .map((e) => e.toServiceId);

    setEditForm({
      name: svc.name || '',
      teamId: svc.teamId || '',
      healthEndpoint: svc.healthEndpoint || '',
      checkMethod: (svc.checkMethod || 'GET').toUpperCase(),
      checkIntervalSeconds: svc.checkIntervalSeconds || 120,
      requestBody: formatBodyForEditor(svc.requestBody),
      dependsOn: currentDepIds,
    });
    setEditingService(svc);
  };

  const handleToggleEditDep = (depId) => {
    setEditForm((prev) => ({
      ...prev,
      dependsOn: prev.dependsOn.includes(depId)
        ? prev.dependsOn.filter((id) => id !== depId)
        : [...prev.dependsOn, depId],
    }));
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingService) return;

    const { name, teamId, healthEndpoint, checkMethod, checkIntervalSeconds, requestBody, dependsOn } =
      editForm;

    if (!name.trim() || !teamId || !healthEndpoint.trim()) {
      showToast('Name, Owning Team, and Health Endpoint are required.', 'error');
      return;
    }

    let finalBody = null;
    if (checkMethod !== 'GET' && checkMethod !== 'HEAD' && requestBody.trim()) {
      try {
        JSON.parse(requestBody.trim());
        finalBody = requestBody.trim();
      } catch (ex) {
        showToast(`Invalid JSON in Request Body: ${ex.message}`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      await updateServiceWithDeps({
        serviceId: editingService.id,
        name: name.trim(),
        teamId,
        dependsOn,
        healthEndpoint: healthEndpoint.trim(),
        checkMethod,
        checkIntervalSeconds,
        requestBody: finalBody,
        companyId,
        currentUser: user,
      });
      showToast(`Service "${name.trim()}" updated successfully!`, 'success');
      setEditingService(null);
      await onChanged?.();
    } catch (err) {
      showToast(`Error updating service: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (svc) => {
    if (
      !window.confirm(
        `Are you sure you want to delete service "${svc.name}"?\n\nThis will remove its automated health checks and all dependency links.`
      )
    ) {
      return;
    }
    try {
      await deleteServiceWithDeps({ serviceId: svc.id, companyId, currentUser: user });
      showToast(`Service "${svc.name}" deleted.`, 'info');
      await onChanged?.();
    } catch (err) {
      showToast(`Error deleting service: ${err.message}`, 'error');
    }
  };

  if (visibleServices.length === 0) {
    return (
      <p className="text-center text-sm text-zinc-500 py-10 bg-white rounded-2xl border border-black/10">
        No services registered for your team.
      </p>
    );
  }

  const gridClass = singleColumn
    ? 'flex flex-col gap-4'
    : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5';

  return (
    <>
      <div className={gridClass}>
        {visibleServices.map((service) => {
          const team = teams.find((t) => t.id === service.teamId);
          const teamName = team ? team.name : 'Unknown Team';
          const lead = users.find((u) => u.teamId === service.teamId && u.role === 'teamadmin');
          const teamLeadName = lead ? lead.name : 'Unassigned';

          const deps = dependencyEdges.filter((e) => e.fromServiceId === service.id);
          const methodStr = (service.checkMethod || 'GET').toUpperCase();
          const intervalStr = `${service.checkIntervalSeconds || 120}s`;
          const hasBody = Boolean(service.requestBody && methodStr !== 'GET' && methodStr !== 'HEAD');

          const dotClass =
            service.status === 'healthy'
              ? 'bg-green-500 shadow-[0_0_4px_rgba(34,197,94,0.4)]'
              : service.status === 'degraded'
                ? 'bg-yellow-500 shadow-[0_0_4px_rgba(234,179,8,0.4)]'
                : 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]';

          return (
            <div
              key={service.id}
              className="bg-white border border-black/10 rounded-xl p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition flex flex-col justify-between min-w-0 overflow-hidden"
            >
              <div>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} title={service.status} />
                    <h3
                      className="text-base font-bold text-[#111111] truncate"
                      title={service.name}
                    >
                      {service.name}
                    </h3>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(service)}
                        className="rounded-full border border-black/15 px-2.5 h-[26px] text-xs font-medium text-[#111111] hover:bg-zinc-50 transition cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(service)}
                        className="rounded-full bg-red-100 text-red-600 px-2.5 h-[26px] text-xs font-medium hover:bg-red-200 transition cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 text-[0.8125rem] mb-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <span className="text-zinc-500 mr-1">Team:</span>
                      <strong className="text-[#111111]">{teamName}</strong>
                    </div>
                    <div>
                      <span className="text-zinc-500 mr-1">Lead:</span>
                      <span className="font-semibold text-[#111111]">{teamLeadName}</span>
                    </div>
                  </div>

                  <div className="bg-[#f7f7f8] border border-black/10 rounded-md px-2.5 py-2 flex items-center justify-between gap-2 min-w-0 overflow-hidden">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                      <span className="px-1.5 py-0.5 text-[0.65rem] font-bold rounded border border-black/10 bg-white text-zinc-600 uppercase shrink-0">
                        {methodStr}
                      </span>
                      {hasBody && (
                        <span
                          className="px-1.5 py-0.5 text-[0.65rem] font-semibold rounded bg-blue-500/10 text-blue-600 shrink-0"
                          title="Custom JSON Request Body Configured"
                        >
                          {'{ JSON Body }'}
                        </span>
                      )}
                      <span
                        className="font-mono text-xs text-[#111111] truncate"
                        title={service.healthEndpoint || ''}
                      >
                        {service.healthEndpoint || 'No endpoint'}
                      </span>
                    </div>
                    <span className="text-[0.7rem] text-zinc-500 font-medium shrink-0 whitespace-nowrap">
                      Every {intervalStr}
                    </span>
                  </div>

                  {(service.status === 'down' || service.lastError) && (
                    <div className="bg-red-500/10 border border-red-500/25 rounded-md px-2.5 py-1.5 text-xs text-red-600 font-semibold flex justify-between items-center gap-2">
                      <span className="truncate">
                        Error: {service.lastError || 'Service Down / Unreachable'}
                      </span>
                      <span className="px-1.5 py-0.5 text-[0.65rem] rounded bg-red-100 text-red-600 font-bold shrink-0">
                        DOWN
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-black/5 pt-2.5 text-xs text-zinc-500 flex items-center gap-1.5 flex-wrap">
                <span>Depends on:</span>
                {deps.length > 0 ? (
                  <div className="inline-flex gap-1 flex-wrap">
                    {deps.map((d) => {
                      const target = allServices.find((s) => s.id === d.toServiceId);
                      return (
                        <span
                          key={d.id || d.toServiceId}
                          className="px-2 py-0.5 bg-[#f7f7f8] border border-black/10 rounded text-xs font-medium text-[#111111]"
                        >
                          {target ? target.name : d.toServiceId}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-zinc-400">None</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={Boolean(editingService)} onClose={() => setEditingService(null)} maxWidth="max-w-[580px]">
        <div className="flex justify-between items-start mb-6 border-b border-black/5 pb-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#111111] mb-0.5">
              Edit Service Configuration
            </h2>
            <p className="text-xs text-zinc-500">
              Update health endpoint monitoring, payload schema, owning team, and dependency graph
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingService(null)}
            className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
          >
            &times; Close
          </button>
        </div>

        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Service Name
              </label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Owning Team
              </label>
              <select
                required
                value={editForm.teamId}
                onChange={(e) => setEditForm((f) => ({ ...f, teamId: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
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
              value={editForm.healthEndpoint}
              onChange={(e) => setEditForm((f) => ({ ...f, healthEndpoint: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Check Method
              </label>
              <select
                value={editForm.checkMethod}
                onChange={(e) => setEditForm((f) => ({ ...f, checkMethod: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              >
                {HEALTH_CHECK_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                Check Interval
              </label>
              <select
                value={editForm.checkIntervalSeconds}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, checkIntervalSeconds: Number(e.target.value) }))
                }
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

          {editForm.checkMethod !== 'GET' && editForm.checkMethod !== 'HEAD' && (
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
                rows={4}
                value={editForm.requestBody}
                onChange={(e) => setEditForm((f) => ({ ...f, requestBody: e.target.value }))}
                placeholder={'{\n  "status": "ping"\n}'}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-xs font-mono text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
              Upstream Dependencies (Cross-Team Escalation Graph)
            </label>
            <div className="max-h-36 overflow-y-auto p-3 bg-white rounded-lg border border-black/10 space-y-1.5">
              {allServices.filter((s) => s.id !== editingService?.id).length === 0 ? (
                <span className="text-xs text-zinc-400">No other services available.</span>
              ) : (
                allServices
                  .filter((s) => s.id !== editingService?.id)
                  .map((s) => {
                    const t = teams.find((tm) => tm.id === s.teamId);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center justify-between px-2 py-1.5 rounded bg-[#f7f7f8] cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={editForm.dependsOn.includes(s.id)}
                            onChange={() => handleToggleEditDep(s.id)}
                          />
                          <span className="font-semibold text-xs text-[#111111]">{s.name}</span>
                        </div>
                        <span className="px-2 py-0.5 text-[0.65rem] rounded border border-black/10 bg-white text-zinc-600">
                          {t ? t.name : 'Unknown Team'}
                        </span>
                      </label>
                    );
                  })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingService(null)}
              className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
