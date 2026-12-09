import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import AppShell from '../components/AppShell';
import Modal from '../components/Modal';
import ServiceCatalogSection from '../components/ServiceCatalogSection';
import TeamRosterCards from '../components/TeamRosterCards';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import {
  CHECK_INTERVAL_OPTIONS,
  getRoleBadgeClasses,
  HEALTH_CHECK_METHODS,
} from '../lib/constants';
import {
  assignMemberToTeam,
  createAndAssignMember,
  createServiceWithDeps,
  createTeamAndAudit,
  logAction,
  removeMemberFromTeam,
} from '../lib/domain';
import { exportCompanyDataToJSON, generateId, getRelativeTime } from '../lib/format';

export default function AdminPage() {
  const { user, companyId, hasPermission, logout, updateCurrentUser } = useAuth();
  const { showToast } = useToast();
  const isCompanyAdmin = hasPermission('company_admin');

  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [services, setServices] = useState([]);
  const [depEdges, setDepEdges] = useState([]);
  const [inviteCodes, setInviteCodes] = useState([]);

  // Card 1: Create team
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');

  // Card 2: Provision developer
  const [provName, setProvName] = useState('');
  const [provEmail, setProvEmail] = useState('');
  const [provPassword, setProvPassword] = useState('');
  const [provRole, setProvRole] = useState('junior');
  const [provTeamId, setProvTeamId] = useState('');

  // Card 3: Register service
  const [svcName, setSvcName] = useState('');
  const [svcTeamId, setSvcTeamId] = useState('');
  const [svcEndpoint, setSvcEndpoint] = useState('');
  const [svcMethod, setSvcMethod] = useState('GET');
  const [svcInterval, setSvcInterval] = useState(120);
  const [svcBody, setSvcBody] = useState('');
  const [svcDeps, setSvcDeps] = useState([]);

  // Card 4 & 5: Assign existing members & current team roster
  const [assignUserId, setAssignUserId] = useState('');
  const [manageTeamId, setManageTeamId] = useState('');

  // Directory filters
  const [dirSearch, setDirSearch] = useState('');
  const [dirRole, setDirRole] = useState('');
  const [dirTeam, setDirTeam] = useState('');
  const searchRef = useRef(null);

  // Directory modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'junior',
    teamId: '',
  });

  const [editUserTarget, setEditUserTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'junior',
    teamId: '',
  });

  const [deleteUserTarget, setDeleteUserTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!companyId) return;
    try {
      const requests = [
        api.get('teams', { companyId }),
        api.get('users', { companyId }),
        api.get('services', { companyId }),
        api.get('dependencyGraph', { companyId }),
      ];
      if (isCompanyAdmin) {
        requests.push(api.get('inviteCodes', { companyId }));
      }
      const results = await Promise.all(requests);
      const teamList = results[0] || [];
      setTeams(teamList);
      setUsers(results[1] || []);
      setServices(results[2] || []);
      setDepEdges(results[3] || []);
      if (isCompanyAdmin) setInviteCodes(results[4] || []);

      if (user?.role === 'teamadmin' && user?.teamId) {
        setProvTeamId(user.teamId);
        setSvcTeamId(user.teamId);
        setManageTeamId((prev) => prev || user.teamId);
      }
    } catch (err) {
      console.warn('[Admin] Load error:', err);
    }
  }, [companyId, isCompanyAdmin, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        if (searchRef.current) {
          e.preventDefault();
          searchRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scopedTeams = useMemo(() => {
    if (user?.role === 'teamadmin' && user?.teamId) {
      return teams.filter((t) => t.id === user.teamId);
    }
    return teams;
  }, [teams, user]);

  const unassignedUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          (u.teamId === null || u.teamId === '') &&
          !['company_admin', 'superadmin', 'platform_superadmin'].includes(u.role)
      ),
    [users]
  );

  const managedTeamMembers = useMemo(
    () => (manageTeamId ? users.filter((u) => u.teamId === manageTeamId) : []),
    [users, manageTeamId]
  );

  const filteredDirectoryUsers = useMemo(() => {
    return users.filter((u) => {
      if (dirSearch) {
        const q = dirSearch.toLowerCase();
        const match =
          (u.name || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (dirRole && u.role !== dirRole) return false;
      if (dirTeam) {
        if (dirTeam === '__unassigned__') {
          if (u.teamId) return false;
        } else if (u.teamId !== dirTeam) {
          return false;
        }
      }
      return true;
    });
  }, [users, dirSearch, dirRole, dirTeam]);

  const hasDirFilter = Boolean(dirSearch || dirRole || dirTeam);

  const handleExport = async () => {
    try {
      await exportCompanyDataToJSON(companyId);
      showToast('Data exported successfully!', 'success');
    } catch (err) {
      showToast(`Export failed: ${err.message}`, 'error');
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    const trimmed = teamName.trim();
    if (!trimmed) return showToast('Team name is required.', 'error');
    if (teams.some((t) => t.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      return showToast(`A team named "${trimmed}" already exists.`, 'error');
    }
    await createTeamAndAudit({
      name: trimmed,
      description: teamDesc.trim(),
      companyId,
      currentUser: user,
    });
    showToast(`Team "${trimmed}" created successfully!`, 'success');
    setTeamName('');
    setTeamDesc('');
    await loadData();
  };

  const handleProvisionMember = async (e) => {
    e.preventDefault();
    if (!provName.trim() || !provEmail.trim() || !provPassword || !provTeamId) {
      return showToast('Please fill out all developer details and select a team.', 'error');
    }
    try {
      await createAndAssignMember({
        name: provName.trim(),
        email: provEmail.trim(),
        password: provPassword,
        role: provRole,
        teamId: provTeamId,
        companyId,
        currentUser: user,
      });
      const roleLabel =
        provRole === 'junior' ? 'SDE I' : provRole === 'senior' ? 'SDE II' : 'Tech Lead';
      showToast(`Developer ${provName.trim()} (${roleLabel}) provisioned successfully!`, 'success');
      setProvName('');
      setProvEmail('');
      setProvPassword('');
      setProvRole('junior');
      await loadData();
    } catch (ex) {
      showToast(ex.message || 'Error provisioning developer.', 'error');
    }
  };

  const handleGenerateInviteCode = async () => {
    const code = `INV-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    await api.post('inviteCodes', {
      id: generateId(),
      companyId,
      code,
      createdBy: user.id,
      createdAt: new Date().toISOString(),
    });
    showToast(`New invite code generated: ${code}`, 'success');
    await loadData();
  };

  const handleCopyInviteCode = (code) => {
    navigator.clipboard
      .writeText(code)
      .then(() => showToast(`Invite code copied: ${code}`, 'success'))
      .catch(() => showToast(`Failed to copy. Code: ${code}`, 'error'));
  };

  const handleCreateService = async (e) => {
    e.preventDefault();
    if (!svcName.trim() || !svcTeamId || !svcEndpoint.trim()) {
      return showToast('Name, Health Endpoint, and Team are required.', 'error');
    }
    let body = null;
    if (svcMethod !== 'GET' && svcMethod !== 'HEAD' && svcBody.trim()) {
      try {
        JSON.parse(svcBody.trim());
        body = svcBody.trim();
      } catch (ex) {
        return showToast(`Invalid JSON in Request Body: ${ex.message}`, 'error');
      }
    }

    await createServiceWithDeps({
      name: svcName.trim(),
      teamId: svcTeamId,
      dependsOn: svcDeps,
      healthEndpoint: svcEndpoint.trim(),
      checkMethod: svcMethod,
      checkIntervalSeconds: svcInterval,
      requestBody: body,
      companyId,
      currentUser: user,
    });
    showToast(`Service "${svcName.trim()}" registered successfully!`, 'success');
    setSvcName('');
    setSvcEndpoint('');
    setSvcMethod('GET');
    setSvcInterval(120);
    setSvcBody('');
    setSvcDeps([]);
    await loadData();
  };

  const handleAssignExisting = async (e) => {
    e.preventDefault();
    if (!assignUserId || !manageTeamId) {
      return showToast('Please select both a user and a team.', 'error');
    }
    await assignMemberToTeam({
      userId: assignUserId,
      teamId: manageTeamId,
      companyId,
      currentUser: user,
    });
    showToast('Member assigned successfully.', 'success');
    setAssignUserId('');
    await loadData();
  };

  const handleRemoveFromTeam = async (memberId) => {
    if (!window.confirm('Remove this user from the team?')) return;
    await removeMemberFromTeam({ userId: memberId, companyId, currentUser: user });
    showToast('Member removed from team.', 'success');
    await loadData();
  };

  const handleAddUserModalSubmit = async (e) => {
    e.preventDefault();
    if (!addForm.name.trim() || !addForm.email.trim() || !addForm.password) {
      return showToast('Name, email, and password are required.', 'error');
    }
    try {
      await createAndAssignMember({
        name: addForm.name.trim(),
        email: addForm.email.trim(),
        password: addForm.password,
        role: addForm.role || 'junior',
        teamId: addForm.teamId || null,
        companyId,
        currentUser: user,
        auditAction: 'USER_CREATED',
      });
      showToast(`User "${addForm.name.trim()}" created successfully!`, 'success');
      setAddModalOpen(false);
      setAddForm({ name: '', email: '', password: '', role: 'junior', teamId: '' });
      await loadData();
    } catch (ex) {
      showToast(ex.message || 'Error creating user.', 'error');
    }
  };

  const openEditUser = (target) => {
    setEditUserTarget(target);
    setEditForm({
      name: target.name || '',
      email: target.email || '',
      password: '',
      role: target.role || 'junior',
      teamId: target.teamId || '',
    });
  };

  const handleEditUserSubmit = async (e) => {
    e.preventDefault();
    if (!editUserTarget) return;
    const trimmedName = editForm.name.trim();
    const trimmedEmail = editForm.email.trim();
    if (!trimmedName || !trimmedEmail) {
      return showToast('Name and email are required.', 'error');
    }

    try {
      if (trimmedEmail.toLowerCase() !== (editUserTarget.email || '').toLowerCase()) {
        const existing = await api.get('users', { email: trimmedEmail });
        if (existing.some((u) => u.id !== editUserTarget.id)) {
          return showToast(`Email "${trimmedEmail}" is already in use by another account.`, 'error');
        }
      }

      const payload = {
        name: trimmedName,
        email: trimmedEmail,
        role: editForm.role,
        teamId: editForm.teamId || null,
      };
      if (editForm.password) payload.password = editForm.password;

      await api.patch('users', editUserTarget.id, payload);

      const oldTeamId = editUserTarget.teamId;
      const newTeamId = editForm.teamId || null;

      if (oldTeamId && oldTeamId !== newTeamId) {
        try {
          const oldTeam = await api.getById('teams', oldTeamId);
          if (oldTeam && Array.isArray(oldTeam.memberIds)) {
            await api.patch('teams', oldTeamId, {
              memberIds: oldTeam.memberIds.filter((id) => id !== editUserTarget.id),
            });
          }
        } catch {
          // ignore
        }
      }

      if (newTeamId && oldTeamId !== newTeamId) {
        try {
          const newTeam = await api.getById('teams', newTeamId);
          if (newTeam) {
            const ids = Array.isArray(newTeam.memberIds) ? [...newTeam.memberIds] : [];
            if (!ids.includes(editUserTarget.id)) {
              ids.push(editUserTarget.id);
              await api.patch('teams', newTeamId, { memberIds: ids });
            }
          }
        } catch {
          // ignore
        }
      }

      if (user && user.id === editUserTarget.id) {
        updateCurrentUser({
          name: trimmedName,
          email: trimmedEmail,
          role: editForm.role,
          teamId: newTeamId,
        });
      }

      await logAction({
        action: 'USER_UPDATED',
        details: `User ${trimmedName} profile and team assignment updated`,
        entityId: editUserTarget.id,
        userName: user?.name || 'Admin',
        companyId,
        actorRole: user?.role || null,
      });

      showToast(`User "${trimmedName}" updated successfully!`, 'success');
      setEditUserTarget(null);
      await loadData();
    } catch (ex) {
      showToast(`Error updating user: ${ex.message}`, 'error');
    }
  };

  const confirmDeleteUser = (target) => {
    if (target.role === 'company_admin') {
      const adminCount = users.filter((u) => u.role === 'company_admin').length;
      if (adminCount <= 1) {
        showToast(
          'Cannot delete this user. At least one Company Admin must remain to manage the workspace.',
          'error'
        );
        return;
      }
    }
    setDeleteUserTarget(target);
  };

  const executeDeleteUser = async () => {
    if (!deleteUserTarget) return;
    setDeleting(true);
    try {
      if (deleteUserTarget.teamId) {
        try {
          const team = await api.getById('teams', deleteUserTarget.teamId);
          if (team && Array.isArray(team.memberIds)) {
            await api.patch('teams', deleteUserTarget.teamId, {
              memberIds: team.memberIds.filter((id) => id !== deleteUserTarget.id),
            });
          }
        } catch {
          // ignore
        }
      }

      await api.delete('users', deleteUserTarget.id);
      await logAction({
        action: 'USER_DELETED',
        details: `User ${deleteUserTarget.name} was deleted from the organization`,
        entityId: deleteUserTarget.id,
        userName: user?.name || 'Company Admin',
        companyId,
        actorRole: user?.role || null,
      });

      showToast(`User "${deleteUserTarget.name}" was deleted.`, 'success');
      const deletedId = deleteUserTarget.id;
      setDeleteUserTarget(null);

      if (user && user.id === deletedId) {
        logout();
        return;
      }
      await loadData();
    } catch (ex) {
      showToast(`Failed to delete user: ${ex.message}`, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white';
  const labelCls = 'block text-[0.8125rem] font-medium text-[#111111] mb-1.5';

  return (
    <AppShell bannerLabel="Admin Panel">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">
            Organization Administration
          </h1>
          <p className="text-[0.8125rem] text-zinc-500">
            Manage teams, microservice dependency trees, member assignments, and invite tokens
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8 items-start">
        <div className="flex flex-col gap-6">
          {isCompanyAdmin && (
            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
              <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">1. Create Team</h2>
              <p className="text-[0.8125rem] text-zinc-500 mb-4">
                Define engineering groups responsible for service rotations.
              </p>
              <form onSubmit={handleCreateTeam} className="space-y-4">
                <div>
                  <label className={labelCls}>Team Name</label>
                  <input
                    className={inputCls}
                    required
                    placeholder="e.g. Platform Engineering"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Description &amp; Domain</label>
                  <textarea
                    rows={3}
                    className={inputCls}
                    placeholder="What services and infrastructure does this team manage?"
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 transition cursor-pointer"
                >
                  Create Team
                </button>
              </form>
            </div>
          )}

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">
              2. Provision Developer Account
            </h2>
            <p className="text-[0.8125rem] text-zinc-500 mb-4">
              Create member login credentials and assign escalation tier.
            </p>
            <form onSubmit={handleProvisionMember} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Developer Name</label>
                  <input
                    className={inputCls}
                    required
                    placeholder="e.g. Maya Lin"
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Login Email</label>
                  <input
                    className={inputCls}
                    type="email"
                    required
                    placeholder="maya@company.com"
                    value={provEmail}
                    onChange={(e) => setProvEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Password</label>
                  <input
                    className={inputCls}
                    type="password"
                    required
                    placeholder="Create password"
                    value={provPassword}
                    onChange={(e) => setProvPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>On-Call Role / Tier</label>
                  <select
                    className={inputCls}
                    value={provRole}
                    onChange={(e) => setProvRole(e.target.value)}
                  >
                    <option value="junior">SDE I (Tier 1 — Junior Responder)</option>
                    <option value="senior">SDE II (Tier 2 — Senior Responder)</option>
                    <option value="teamadmin">Tech Lead (Tier 3 — Team Admin)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Assign to Team</label>
                <select
                  className={inputCls}
                  required
                  value={provTeamId}
                  onChange={(e) => setProvTeamId(e.target.value)}
                >
                  {!(user?.role === 'teamadmin' && user?.teamId) && (
                    <option value="">-- Select a Team --</option>
                  )}
                  {scopedTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 transition cursor-pointer mt-2"
              >
                Create &amp; Provision Developer
              </button>
            </form>
          </div>

          {isCompanyAdmin && (
            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
              <div className="flex justify-between items-center mb-3.5">
                <div>
                  <h3 className="text-base font-semibold text-[#111111]">Company Invite Tokens</h3>
                  <p className="text-xs text-zinc-500">
                    Share tokens for self-service member onboarding
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateInviteCode}
                  className="rounded-full bg-[#111111] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
                >
                  + Generate
                </button>
              </div>

              {inviteCodes.length === 0 ? (
                <p className="text-sm text-zinc-500">No invite codes yet.</p>
              ) : (
                <ul className="divide-y divide-black/10">
                  {inviteCodes.map((c) => (
                    <li key={c.id || c.code} className="flex justify-between items-center py-2.5">
                      <div>
                        <code className="bg-zinc-100 px-2 py-1 rounded text-sm font-mono text-[#111111]">
                          {c.code}
                        </code>
                        <span className="text-zinc-500 ml-2 text-xs">
                          Created {c.createdAt ? getRelativeTime(c.createdAt) : 'at setup'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyInviteCode(c.code)}
                        className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
                      >
                        Copy
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">
              3. Register Service
            </h2>
            <p className="text-[0.8125rem] text-zinc-500 mb-4">
              Configure real health-check monitoring for a microservice.
            </p>
            <form onSubmit={handleCreateService} className="space-y-3.5">
              <div>
                <label className={labelCls}>Service Name</label>
                <input
                  className={inputCls}
                  required
                  placeholder="e.g. Payment API"
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Owning Team</label>
                <select
                  className={inputCls}
                  required
                  value={svcTeamId}
                  onChange={(e) => setSvcTeamId(e.target.value)}
                >
                  {!(user?.role === 'teamadmin' && user?.teamId) && (
                    <option value="">-- Select a Team --</option>
                  )}
                  {scopedTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Health Endpoint URL</label>
                <input
                  className={inputCls}
                  required
                  placeholder="https://api.example.com/health"
                  value={svcEndpoint}
                  onChange={(e) => setSvcEndpoint(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Check Method</label>
                  <select
                    className={inputCls}
                    value={svcMethod}
                    onChange={(e) => setSvcMethod(e.target.value)}
                  >
                    {HEALTH_CHECK_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m === 'GET' ? 'GET (default)' : m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Check Interval</label>
                  <select
                    className={inputCls}
                    value={svcInterval}
                    onChange={(e) => setSvcInterval(Number(e.target.value))}
                  >
                    {CHECK_INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {svcMethod !== 'GET' && svcMethod !== 'HEAD' && (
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
                    value={svcBody}
                    onChange={(e) => setSvcBody(e.target.value)}
                    placeholder={'{\n  "action": "health_check",\n  "version": "1.0"\n}'}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-xs font-mono text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
              )}

              <div>
                <label className={labelCls}>Upstream Dependencies (optional)</label>
                <div className="max-h-32 overflow-y-auto p-2.5 border border-black/10 rounded-lg space-y-1.5">
                  {services.length === 0 ? (
                    <span className="text-xs text-zinc-400">No other services registered yet.</span>
                  ) : (
                    services.map((s) => {
                      const t = teams.find((tm) => tm.id === s.teamId);
                      return (
                        <label
                          key={s.id}
                          className="flex items-center justify-between px-2 py-1 rounded bg-[#f7f7f8] cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={svcDeps.includes(s.id)}
                              onChange={() =>
                                setSvcDeps((prev) =>
                                  prev.includes(s.id)
                                    ? prev.filter((id) => id !== s.id)
                                    : [...prev, s.id]
                                )
                              }
                            />
                            <span className="font-semibold text-xs text-[#111111]">{s.name}</span>
                          </div>
                          <span className="px-1.5 py-0.5 text-[0.65rem] rounded border border-black/10 bg-white text-zinc-600">
                            {t ? t.name : 'Unknown Team'}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 transition cursor-pointer"
              >
                Register Service
              </button>
            </form>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">
              4. Assign Existing Members
            </h2>
            <p className="text-[0.8125rem] text-zinc-500 mb-4">
              Map existing unassigned accounts into on-call engineering teams.
            </p>
            <form onSubmit={handleAssignExisting} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Select User</label>
                  <select
                    className={inputCls}
                    required
                    value={assignUserId}
                    onChange={(e) => setAssignUserId(e.target.value)}
                  >
                    <option value="">-- Select a User --</option>
                    {unassignedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Target Team</label>
                  <select
                    className={inputCls}
                    required
                    value={manageTeamId}
                    onChange={(e) => setManageTeamId(e.target.value)}
                  >
                    <option value="">-- Select a Team --</option>
                    {scopedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 transition cursor-pointer"
              >
                Assign to Team
              </button>
            </form>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h3 className="text-base font-semibold text-[#111111] mb-2.5">Current Team Roster</h3>
            {!manageTeamId ? (
              <p className="text-sm text-zinc-500">Select a team to view members.</p>
            ) : managedTeamMembers.length === 0 ? (
              <p className="text-sm text-zinc-500">No members in this team.</p>
            ) : (
              <ul className="divide-y divide-black/10">
                {managedTeamMembers.map((m) => (
                  <li key={m.id} className="flex justify-between items-center py-2">
                    <div>
                      <strong className="text-[#111111] text-sm">{m.name}</strong>
                      <span
                        className={`ml-2 px-2 py-0.5 text-[0.65rem] font-semibold rounded border uppercase ${getRoleBadgeClasses(
                          m.role
                        )}`}
                      >
                        {m.role}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromTeam(m.id)}
                      className="rounded-full bg-red-100 text-red-600 px-3 py-1 text-xs font-medium hover:bg-red-200 cursor-pointer"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <hr className="border-t border-black/10 my-8" />

      <section className="mb-8">
        <div className="flex justify-between items-center mb-3.5 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[1.15rem] font-semibold text-[#111111]">
              Organization User Directory
            </h2>
            <span className="px-2 py-0.5 text-xs font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600">
              {filteredDirectoryUsers.length === users.length
                ? `${users.length} ${users.length === 1 ? 'Member' : 'Members'}`
                : `${filteredDirectoryUsers.length} of ${users.length} Members`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-full bg-[#111111] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add New User
          </button>
        </div>

        <div className="bg-white border border-black/10 rounded-2xl px-5 py-3.5 mb-4 shadow-xs">
          <div className="flex gap-3 items-center flex-wrap justify-between">
            <div className="flex-1 min-w-[240px] max-w-[420px]">
              <input
                ref={searchRef}
                type="text"
                placeholder="Search by name or email..."
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                className="w-full px-3 py-2 bg-[#f7f7f8] border border-black/10 rounded-lg text-[0.825rem] text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="flex gap-2.5 items-center flex-wrap">
              <select
                value={dirRole}
                onChange={(e) => setDirRole(e.target.value)}
                className="px-3 py-2 bg-[#f7f7f8] border border-black/10 rounded-lg text-[0.825rem] text-[#111111] min-w-[140px]"
              >
                <option value="">All Roles</option>
                <option value="company_admin">Company Admin</option>
                <option value="teamadmin">Tech Lead (Team Admin)</option>
                <option value="senior">SDE II (Senior)</option>
                <option value="junior">SDE I (Junior)</option>
              </select>

              <select
                value={dirTeam}
                onChange={(e) => setDirTeam(e.target.value)}
                className="px-3 py-2 bg-[#f7f7f8] border border-black/10 rounded-lg text-[0.825rem] text-[#111111] min-w-[140px]"
              >
                <option value="">All Teams</option>
                <option value="__unassigned__">Unassigned (No Team)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              {hasDirFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setDirSearch('');
                    setDirRole('');
                    setDirTeam('');
                  }}
                  className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-x-auto">
          {filteredDirectoryUsers.length === 0 ? (
            <div className="p-10 text-center text-zinc-500">
              <div className="font-semibold text-[0.95rem] mb-1 text-[#111111]">
                No members found
              </div>
              <div className="text-xs text-zinc-400 mb-4">
                Try adjusting your search query or role/team filters.
              </div>
              {hasDirFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setDirSearch('');
                    setDirRole('');
                    setDirTeam('');
                  }}
                  className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-medium text-[#111111]"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 bg-[#f7f7f8]">
                  <th className="py-3 px-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                    Member
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                    Email Address
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                    Role / Tier
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                    Assigned Team
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-zinc-500 uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectoryUsers.map((u) => {
                  const team = u.teamId ? teams.find((t) => t.id === u.teamId) : null;
                  const roleLabel =
                    u.role === 'junior'
                      ? 'SDE I (Junior)'
                      : u.role === 'senior'
                        ? 'SDE II (Senior)'
                        : u.role === 'teamadmin'
                          ? 'Tech Lead'
                          : u.role === 'company_admin'
                            ? 'Company Admin'
                            : u.role === 'platform_superadmin'
                              ? 'Platform Admin'
                              : u.role;
                  const isSelf = user && (user.id === u.id || user.email === u.email);
                  const initials = (u.name || 'U')
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();

                  return (
                    <tr
                      key={u.id}
                      className="border-b border-black/5 last:border-b-0 hover:bg-zinc-50 transition"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-[30px] h-[30px] rounded-full bg-[#111111] text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {initials}
                          </div>
                          <div className="font-semibold text-[#111111] text-sm">
                            {u.name}
                            {isSelf && (
                              <span className="text-[0.7rem] text-[#111111] font-bold bg-black/5 px-1.5 py-0.5 rounded ml-1.5">
                                You
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[0.825rem] text-zinc-600">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 text-[0.7rem] font-semibold rounded border uppercase ${getRoleBadgeClasses(
                            u.role
                          )}`}
                        >
                          {roleLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {team ? (
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded border ${
                              team.name.toLowerCase() === 'admin'
                                ? 'bg-pink-50 text-pink-700 border-pink-200'
                                : 'bg-[#f7f7f8] text-zinc-700 border-black/10'
                            }`}
                          >
                            {team.name}
                          </span>
                        ) : (
                          <span className="text-zinc-400 text-xs italic">None (Unassigned)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="inline-flex items-center gap-1 rounded-full border border-black/15 px-2.5 py-1 text-xs font-medium text-[#111111] hover:bg-white mr-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmDeleteUser(u)}
                          className="inline-flex items-center gap-1 rounded-full bg-red-100 text-red-600 px-2.5 py-1 text-xs font-medium hover:bg-red-200 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <hr className="border-t border-black/10 my-8" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h2 className="text-[1.15rem] font-semibold text-[#111111] mb-3.5">Teams</h2>
          <TeamRosterCards teams={teams} users={users} singleColumn />
        </div>
        <div>
          <h2 className="text-[1.15rem] font-semibold text-[#111111] mb-3.5">
            Registered Services
          </h2>
          <ServiceCatalogSection
            services={services}
            allServices={services}
            teams={teams}
            users={users}
            dependencyEdges={depEdges}
            onChanged={loadData}
            singleColumn
          />
        </div>
      </div>

      {/* ADD USER MODAL */}
      <Modal open={addModalOpen} onClose={() => setAddModalOpen(false)} maxWidth="max-w-[480px]">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-bold text-[#111111]">Add New User</h3>
          <button
            type="button"
            onClick={() => setAddModalOpen(false)}
            className="text-zinc-500 hover:text-[#111111] text-lg cursor-pointer px-2"
          >
            &times;
          </button>
        </div>
        <form onSubmit={handleAddUserModalSubmit} className="space-y-4">
          <div>
            <label className={labelCls}>Full Name</label>
            <input
              className={inputCls}
              required
              placeholder="e.g. Maya Lin"
              value={addForm.name}
              onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div>
            <label className={labelCls}>Email Address</label>
            <input
              className={inputCls}
              type="email"
              required
              placeholder="e.g. maya@soterstore.com"
              value={addForm.email}
              onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Password</label>
              <input
                className={inputCls}
                type="password"
                required
                placeholder="Create password"
                value={addForm.password}
                onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div>
              <label className={labelCls}>Role / Tier</label>
              <select
                className={inputCls}
                value={addForm.role}
                onChange={(e) => setAddForm((f) => ({ ...f, role: e.target.value }))}
              >
                <option value="junior">SDE I (Junior)</option>
                <option value="senior">SDE II (Senior)</option>
                <option value="teamadmin">Tech Lead (Team Admin)</option>
                <option value="company_admin">Company Admin</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Assigned Team</label>
            <select
              className={inputCls}
              value={addForm.teamId}
              onChange={(e) => setAddForm((f) => ({ ...f, teamId: e.target.value }))}
            >
              <option value="">-- No Team (Unassigned) --</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Create User
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT USER MODAL */}
      <Modal
        open={Boolean(editUserTarget)}
        onClose={() => setEditUserTarget(null)}
        maxWidth="max-w-[480px]"
      >
        {editUserTarget && (
          <>
            <div className="flex justify-between items-center mb-5">
              <div>
                <h3 className="text-lg font-bold text-[#111111]">Edit User</h3>
                <span className="text-[0.7rem] text-zinc-400 font-mono">
                  User ID: {editUserTarget.id}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditUserTarget(null)}
                className="text-zinc-500 hover:text-[#111111] text-lg cursor-pointer px-2"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleEditUserSubmit} className="space-y-4">
              <div>
                <label className={labelCls}>Full Name</label>
                <input
                  className={inputCls}
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelCls}>Email Address</label>
                <input
                  className={inputCls}
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    Reset Password{' '}
                    <span className="text-[0.7rem] text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    className={inputCls}
                    type="password"
                    placeholder="Leave blank to keep current"
                    value={editForm.password}
                    onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                  />
                </div>
                <div>
                  <label className={labelCls}>Role / Tier</label>
                  <select
                    className={inputCls}
                    value={editForm.role}
                    onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
                  >
                    <option value="junior">SDE I (Junior)</option>
                    <option value="senior">SDE II (Senior)</option>
                    <option value="teamadmin">Tech Lead (Team Admin)</option>
                    <option value="company_admin">Company Admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Assigned Team</label>
                <select
                  className={inputCls}
                  value={editForm.teamId}
                  onChange={(e) => setEditForm((f) => ({ ...f, teamId: e.target.value }))}
                >
                  <option value="">-- No Team (Unassigned) --</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserTarget(null)}
                  className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>

      {/* DELETE USER MODAL */}
      <Modal
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        maxWidth="max-w-[440px]"
      >
        {deleteUserTarget && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#111111]">Delete User</h3>
                <p className="text-xs text-zinc-500">Permanently remove member account</p>
              </div>
            </div>
            <p className="text-sm text-[#111111] mb-5">
              Are you sure you want to delete user <strong>{deleteUserTarget.name}</strong> (
              <span className="font-mono">{deleteUserTarget.email}</span>)?
              <br />
              <br />
              <span className="text-xs text-red-600">
                This will permanently delete their account and revoke all team assignments.
              </span>
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteUserTarget(null)}
                className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={executeDeleteUser}
                className="rounded-full bg-red-100 text-red-600 px-5 py-2 text-sm font-medium hover:bg-red-200 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
