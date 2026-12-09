import React, { useCallback, useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import TeamRosterCards from '../components/TeamRosterCards';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { createAndAssignMember, createTeamAndAudit } from '../lib/domain';

export default function TeamsPage() {
  const { user, companyId, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('teamadmin');
  const isCompanyAdmin = hasPermission('company_admin');

  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);

  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState('junior');
  const [memberTeamId, setMemberTeamId] = useState('');
  const [provisioning, setProvisioning] = useState(false);

  const loadData = useCallback(async () => {
    if (!companyId) return;
    try {
      const [teamList, userList] = await Promise.all([
        api.get('teams', { companyId }),
        api.get('users', { companyId }),
      ]);
      setTeams(teamList || []);
      setUsers(userList || []);

      if (user?.role === 'teamadmin' && user?.teamId) {
        setMemberTeamId(user.teamId);
      } else if (teamList?.length > 0) {
        setMemberTeamId((prev) => prev || teamList[0].id);
      }
    } catch (err) {
      console.warn('Error loading teams:', err);
    }
  }, [companyId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    const trimmed = teamName.trim();
    if (!trimmed) {
      showToast('Team name is required.', 'error');
      return;
    }

    if (teams.some((t) => t.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      showToast(`A team named "${trimmed}" already exists.`, 'error');
      return;
    }

    setCreatingTeam(true);
    try {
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
    } catch (err) {
      showToast(err.message || 'Error creating team.', 'error');
    } finally {
      setCreatingTeam(false);
    }
  };

  const handleProvision = async (e) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim() || !memberPassword || !memberTeamId) {
      showToast('Please fill out all developer details and select a team.', 'error');
      return;
    }

    setProvisioning(true);
    try {
      await createAndAssignMember({
        name: memberName.trim(),
        email: memberEmail.trim(),
        password: memberPassword,
        role: memberRole,
        teamId: memberTeamId,
        companyId,
        currentUser: user,
      });
      const roleLabel =
        memberRole === 'junior' ? 'SDE I' : memberRole === 'senior' ? 'SDE II' : 'Tech Lead';
      showToast(
        `Developer account for ${memberName.trim()} (${roleLabel}) created! They can now log in.`,
        'success'
      );
      setMemberName('');
      setMemberEmail('');
      setMemberPassword('');
      setMemberRole('junior');
      await loadData();
    } catch (ex) {
      showToast(ex.message || 'Error provisioning account.', 'error');
    } finally {
      setProvisioning(false);
    }
  };

  const assignableTeams =
    user?.role === 'teamadmin' && user?.teamId
      ? teams.filter((t) => t.id === user.teamId)
      : teams;

  return (
    <AppShell bannerLabel="Teams & Rosters">
      <div className="mb-6">
        <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">
          Engineering Teams &amp; Rosters
        </h1>
        <p className="text-[0.8125rem] text-zinc-500">
          Create responder teams, provision developer login accounts with roles, and manage on-call
          rosters.
        </p>
      </div>

      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {isCompanyAdmin && (
            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
              <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">1. Create Team</h2>
              <p className="text-[0.8125rem] text-zinc-500 mb-4">
                Define engineering groups responsible for services and SLA rotations.
              </p>
              <form onSubmit={handleCreateTeam} className="space-y-4">
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                    Team Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Game Backend Team"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5">
                    Description &amp; Domain
                  </label>
                  <textarea
                    rows={3}
                    placeholder="What services and infrastructure does this team manage?"
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingTeam}
                  className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
                >
                  {creatingTeam ? 'Creating...' : 'Create Team'}
                </button>
              </form>
            </div>
          )}

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
            <h2 className="text-[1.05rem] font-semibold text-[#111111] mb-1">
              2. Provision Developer Account
            </h2>
            <p className="text-[0.8125rem] text-zinc-500 mb-4">
              Create engineer login credentials (email &amp; password) and assign their escalation
              role.
            </p>
            <form onSubmit={handleProvision} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1">
                    Developer Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Maya Lin"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1">
                    Login Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="maya@pixelforge.com"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Create password"
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1">
                    On-Call Role / Tier
                  </label>
                  <select
                    required
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                  >
                    <option value="junior">SDE I (Tier 1 — Junior Responder)</option>
                    <option value="senior">SDE II (Tier 2 — Senior Responder)</option>
                    <option value="teamadmin">Tech Lead (Tier 3 — Team Admin)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1">
                  Assign to Team
                </label>
                <select
                  required
                  value={memberTeamId}
                  onChange={(e) => setMemberTeamId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  {!(user?.role === 'teamadmin' && user?.teamId) && (
                    <option value="">-- Select Team --</option>
                  )}
                  {assignableTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {user?.role === 'teamadmin' && user?.teamId === t.id ? ' (Your Team)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={provisioning}
                className="w-full rounded-full bg-[#111111] text-white py-2.5 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer mt-2"
              >
                {provisioning ? 'Provisioning...' : 'Create & Provision Developer'}
              </button>
            </form>
          </div>
        </div>
      )}

      <div>
        <h2 className="text-[1.15rem] font-semibold text-[#111111] mb-4">
          Active Teams &amp; Rosters
        </h2>
        <TeamRosterCards teams={teams} users={users} />
      </div>
    </AppShell>
  );
}
