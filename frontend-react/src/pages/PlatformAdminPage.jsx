import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { getStatusBadgeClasses } from '../lib/constants';
import { generateId, getRelativeTime } from '../lib/format';

export default function PlatformAdminPage() {
  const { impersonateCompany } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [companies, setCompanies] = useState([]);
  const [users, setUsers] = useState([]);
  const [inviteCodes, setInviteCodes] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [detailsCompany, setDetailsCompany] = useState(null);
  const [credentialsCompany, setCredentialsCompany] = useState(null);
  const [copied, setCopied] = useState(false);

  const loadPlatformData = useCallback(async () => {
    try {
      const [compList, userList, codeList] = await Promise.all([
        api.get('companies'),
        api.get('users'),
        api.get('inviteCodes'),
      ]);
      setCompanies(Array.isArray(compList) ? compList : []);
      setUsers(Array.isArray(userList) ? userList : []);
      setInviteCodes(Array.isArray(codeList) ? codeList : []);
    } catch (err) {
      console.warn('Error fetching platform data:', err);
      setCompanies([]);
      setUsers([]);
      setInviteCodes([]);
    }
  }, []);

  useEffect(() => {
    loadPlatformData();
  }, [loadPlatformData]);

  const stats = useMemo(
    () => ({
      total: companies.length,
      pending: companies.filter((c) => c.status === 'pending').length,
      approved: companies.filter((c) => c.status === 'approved').length,
      rejected: companies.filter((c) => c.status === 'rejected').length,
    }),
    [companies]
  );

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      const status = c.status || 'pending';
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (q) {
        const nameMatch = (c.name || '').toLowerCase().includes(q);
        const adminMatch =
          (c.adminName || '').toLowerCase().includes(q) ||
          (c.adminEmail || '').toLowerCase().includes(q);
        return nameMatch || adminMatch;
      }
      return true;
    });
  }, [companies, search, statusFilter]);

  const handleOpenDashboard = (companyId) => {
    impersonateCompany(companyId);
    navigate('/dashboard');
  };

  const handleApprove = async (comp) => {
    try {
      await api.patch('companies', comp.id, { status: 'approved' });

      const existingCodes = await api.get('inviteCodes', { companyId: comp.id });
      if (existingCodes.length === 0) {
        const initialToken = `INV-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        await api.post('inviteCodes', {
          id: generateId(),
          companyId: comp.id,
          code: initialToken,
          createdAt: new Date().toISOString(),
        });
      }

      const existingTeams = await api.get('teams', { companyId: comp.id });
      let adminTeamId = existingTeams[0]?.id;
      if (existingTeams.length === 0) {
        const createdTeam = await api.post('teams', {
          id: generateId(),
          companyId: comp.id,
          name: 'Admin',
          description: 'Default admin team — auto-created on company approval',
          memberIds: [],
        });
        adminTeamId = createdTeam.id;
      }

      const companyUsers = await api.get('users', { companyId: comp.id });
      for (const u of companyUsers) {
        if (u.role === 'company_admin' && (!u.teamId || u.teamId === '')) {
          await api.patch('users', u.id, { teamId: adminTeamId });
          const team = await api.getById('teams', adminTeamId);
          const memberIds = Array.isArray(team.memberIds) ? [...team.memberIds] : [];
          if (!memberIds.includes(u.id)) {
            memberIds.push(u.id);
            await api.patch('teams', adminTeamId, { memberIds });
          }
        }
      }

      showToast(`Company "${comp.name}" approved successfully!`, 'success');
      await loadPlatformData();
      setCredentialsCompany(comp);
    } catch (e) {
      showToast(`Error approving company: ${e.message}`, 'error');
    }
  };

  const handleReject = async (companyId) => {
    if (!window.confirm('Are you sure you want to reject / deactivate this company workspace?')) {
      return;
    }
    try {
      await api.patch('companies', companyId, { status: 'rejected' });
      showToast('Company status updated to rejected.', 'info');
      await loadPlatformData();
    } catch (e) {
      showToast(`Error updating company: ${e.message}`, 'error');
    }
  };

  const getCredentialsPayload = (comp) => {
    const adminUser = users.find(
      (u) => u.companyId === comp.id && (u.role === 'company_admin' || u.role === 'superadmin')
    );
    const adminEmail = comp.adminEmail || (adminUser ? adminUser.email : '');
    const adminName = comp.adminName || (adminUser ? adminUser.name : 'Director');
    const tempPassword = adminUser?.password || 'admin123';
    const inviteObj = inviteCodes.find((ic) => ic.companyId === comp.id);
    const inviteCode = inviteObj ? inviteObj.code : 'INV-WELCOME';
    const loginUrl = `${window.location.origin}/login`;

    const subject = `Your Soter Organization Workspace is Ready — ${comp.name}`;
    const body =
      `Hi ${adminName},\n\n` +
      `Great news! Your workspace application for "${comp.name}" has been approved by the platform team.\n\n` +
      `Here are your login credentials to access your dedicated on-call management console:\n\n` +
      `  • Login URL: ${loginUrl}\n` +
      `  • Admin Email: ${adminEmail}\n` +
      `  • Temporary Password: ${tempPassword}\n` +
      `  • Team Invite Code: ${inviteCode}\n\n` +
      `You can now log in, configure your services and on-call teams, and invite your engineering responders.\n\n` +
      `Best regards,\n` +
      `Soter Platform Team`;

    return {
      adminEmail,
      adminName,
      tempPassword,
      inviteCode,
      loginUrl,
      body,
      mailtoHref: `mailto:${encodeURIComponent(adminEmail)}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(body)}`,
    };
  };

  return (
    <AppShell platformOnly>
      <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">
            Platform Superadmin Console
          </h1>
          <p className="text-[0.8125rem] text-zinc-500">
            Manage company onboarding applications, approval states, and tenant workspace
            inspection
          </p>
        </div>
        <button
          type="button"
          onClick={loadPlatformData}
          className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:bg-white transition cursor-pointer"
        >
          Refresh Data
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-[#111111]">{stats.total}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Total Applications</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-yellow-500">{stats.pending}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Pending Review</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-green-500">{stats.approved}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Approved Workspaces</div>
        </div>
        <div className="bg-white border border-black/10 rounded-2xl p-5 text-center shadow-xs">
          <div className="font-mono text-3xl font-bold text-red-500">{stats.rejected}</div>
          <div className="text-xs text-zinc-500 mt-0.5">Rejected / Inactive</div>
        </div>
      </div>

      <div className="bg-white border border-black/10 rounded-2xl px-5 py-4 mb-6 shadow-xs">
        <div className="flex gap-3 items-center flex-wrap">
          <input
            type="text"
            placeholder="Search by company or admin name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-[200px] h-[38px] px-3.5 bg-[#f7f7f8] border border-black/10 rounded-md text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-[38px] px-3 bg-[#f7f7f8] border border-black/10 rounded-md text-[0.8125rem] text-[#111111] min-w-[180px]"
          >
            <option value="ALL">All Companies (All Statuses)</option>
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-black/10 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-black/5 flex justify-between items-center">
          <h2 className="text-[1.1rem] font-semibold text-[#111111]">Registered Companies</h2>
          <span className="px-2 py-0.5 text-[0.6875rem] font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase">
            {filteredCompanies.length} Companies
          </span>
        </div>

        <div className="overflow-x-auto">
          {filteredCompanies.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No companies found matching the current filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 bg-[#f7f7f8]">
                  <th className="py-3.5 px-5 font-medium text-zinc-500">Company Workspace</th>
                  <th className="py-3.5 px-5 font-medium text-zinc-500">
                    Director / Admin Contact
                  </th>
                  <th className="py-3.5 px-5 font-medium text-zinc-500">Status</th>
                  <th className="py-3.5 px-5 font-medium text-zinc-500">Registered</th>
                  <th className="py-3.5 px-5 font-medium text-zinc-500 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.map((comp) => {
                  const status = comp.status || 'pending';
                  const adminUser = users.find(
                    (u) =>
                      u.companyId === comp.id &&
                      (u.role === 'company_admin' || u.role === 'superadmin')
                  );
                  const adminName = comp.adminName || (adminUser ? adminUser.name : 'Unknown');
                  const adminEmail = comp.adminEmail || (adminUser ? adminUser.email : 'N/A');

                  return (
                    <tr key={comp.id} className="border-b border-black/5 last:border-b-0">
                      <td className="py-4 px-5">
                        <button
                          type="button"
                          onClick={() => handleOpenDashboard(comp.id)}
                          className="text-[0.95rem] font-bold text-[#111111] hover:underline text-left cursor-pointer"
                        >
                          {comp.name} &rarr;
                        </button>
                        <div className="text-xs text-zinc-400 font-mono mt-0.5">
                          ID: {comp.id} &bull; {comp.size || 'N/A'}
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="font-semibold text-[#111111]">
                          {adminName}
                          {comp.jobTitle && (
                            <span className="font-normal text-xs text-zinc-500">
                              {' '}
                              &bull; {comp.jobTitle}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500">{adminEmail}</div>
                      </td>
                      <td className="py-4 px-5">
                        <span
                          className={`px-2 py-0.5 text-[0.6875rem] font-semibold rounded border uppercase ${getStatusBadgeClasses(
                            status
                          )}`}
                        >
                          {status === 'approved'
                            ? 'APPROVED'
                            : status === 'rejected'
                              ? 'REJECTED'
                              : 'PENDING REVIEW'}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-sm text-zinc-500">
                        {comp.createdAt ? getRelativeTime(comp.createdAt) : 'N/A'}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailsCompany(comp)}
                            className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
                          >
                            View Details
                          </button>

                          {status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(comp)}
                                className="rounded-full bg-[#111111] text-white px-3 py-1 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(comp.id)}
                                className="rounded-full bg-red-100 text-red-600 px-3 py-1 text-xs font-medium hover:bg-red-200 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {status === 'approved' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setCredentialsCompany(comp)}
                                className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
                              >
                                Credentials
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDashboard(comp.id)}
                                className="rounded-full bg-[#111111] text-white px-3 py-1 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                              >
                                Open Dashboard
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(comp.id)}
                                className="rounded-full bg-red-100 text-red-600 px-3 py-1 text-xs font-medium hover:bg-red-200 cursor-pointer"
                              >
                                Revoke
                              </button>
                            </>
                          )}

                          {status === 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(comp)}
                              className="rounded-full bg-[#111111] text-white px-3 py-1 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                            >
                              Re-Approve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* VIEW COMPANY DETAILS MODAL */}
      <Modal
        open={Boolean(detailsCompany)}
        onClose={() => setDetailsCompany(null)}
        maxWidth="max-w-[720px]"
      >
        {detailsCompany && (
          <div>
            <div className="flex justify-between items-start mb-6 border-b border-black/5 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111111] mb-1">
                  {detailsCompany.name}
                </h2>
                <div className="text-xs text-zinc-500 flex items-center gap-2">
                  <span>Application Review &bull; Status:</span>
                  <span
                    className={`px-2 py-0.5 text-[0.65rem] font-semibold rounded border uppercase ${getStatusBadgeClasses(
                      detailsCompany.status
                    )}`}
                  >
                    {(detailsCompany.status || 'pending').toUpperCase()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsCompany(null)}
                className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] cursor-pointer"
              >
                &times; Close
              </button>
            </div>

            <div className="flex flex-col gap-5 text-sm">
              <div className="bg-[#f7f7f8] p-4 rounded-md">
                <h3 className="text-sm font-bold text-[#111111] mb-3">1. Company Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <strong>Website:</strong>{' '}
                    {detailsCompany.website ? (
                      <a
                        href={detailsCompany.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 underline"
                      >
                        {detailsCompany.website}
                      </a>
                    ) : (
                      'N/A'
                    )}
                  </div>
                  <div>
                    <strong>Company Size:</strong> {detailsCompany.size || 'N/A'}
                  </div>
                  <div>
                    <strong>Industry:</strong> {detailsCompany.industry || 'N/A'}
                  </div>
                  <div>
                    <strong>Location:</strong> {detailsCompany.location || 'N/A'}
                  </div>
                </div>
              </div>

              <div className="bg-[#f7f7f8] p-4 rounded-md">
                <h3 className="text-sm font-bold text-[#111111] mb-3">
                  2. Contact Person / Director
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <strong>Name:</strong> {detailsCompany.adminName || 'N/A'}
                  </div>
                  <div>
                    <strong>Email:</strong> {detailsCompany.adminEmail || 'N/A'}
                  </div>
                  <div>
                    <strong>Job Title:</strong> {detailsCompany.jobTitle || 'N/A'}
                  </div>
                  <div>
                    <strong>Phone:</strong> {detailsCompany.phone || 'N/A'}
                  </div>
                </div>
              </div>

              <div className="bg-[#f7f7f8] p-4 rounded-md">
                <h3 className="text-sm font-bold text-[#111111] mb-3">3. Business Information</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <strong>Number of Customers:</strong> {detailsCompany.numCustomers || 'N/A'}
                  </div>
                  <div>
                    <strong>Annual Revenue:</strong> {detailsCompany.revenueRange || 'N/A'}
                  </div>
                  <div>
                    <strong>Employees:</strong> {detailsCompany.numEmployees || 'N/A'}
                  </div>
                  <div>
                    <strong>Expected Opportunity:</strong>{' '}
                    {detailsCompany.businessOpportunity || 'N/A'}
                  </div>
                  <div className="sm:col-span-2">
                    <strong>Key Products/Services:</strong> {detailsCompany.keyProducts || 'N/A'}
                  </div>
                  <div className="sm:col-span-2">
                    <strong>Tech Partnerships:</strong>{' '}
                    {detailsCompany.techPartnerships || 'None'}
                  </div>
                </div>
              </div>

              <div className="bg-[#f7f7f8] p-4 rounded-md">
                <h3 className="text-sm font-bold text-[#111111] mb-3">4. Technical Information</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <strong>Integration Type:</strong> {detailsCompany.integrationType || 'N/A'}
                  </div>
                  <div>
                    <strong>Target Products:</strong>{' '}
                    {detailsCompany.productsToIntegrate || 'N/A'}
                  </div>
                  <div>
                    <strong>Tech Contact:</strong> {detailsCompany.techContact || 'N/A'}
                  </div>
                  <div>
                    <strong>Tech Stack:</strong> {detailsCompany.techStack || 'N/A'}
                  </div>
                  <div className="sm:col-span-2">
                    <strong>API Requirements:</strong>{' '}
                    {detailsCompany.integrationRequirements || 'None specified'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              {detailsCompany.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = detailsCompany;
                      setDetailsCompany(null);
                      await handleApprove(target);
                    }}
                    className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium cursor-pointer"
                  >
                    Approve Application
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const id = detailsCompany.id;
                      setDetailsCompany(null);
                      await handleReject(id);
                    }}
                    className="rounded-full bg-red-100 text-red-600 px-5 py-2 text-sm font-medium cursor-pointer"
                  >
                    Reject
                  </button>
                </>
              )}

              {detailsCompany.status === 'approved' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailsCompany;
                      setDetailsCompany(null);
                      setCredentialsCompany(target);
                    }}
                    className="rounded-full border border-black/15 px-5 py-2 text-sm font-medium text-[#111111] cursor-pointer"
                  >
                    View Credentials
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDashboard(detailsCompany.id)}
                    className="rounded-full bg-[#111111] text-white px-5 py-2 text-sm font-medium cursor-pointer"
                  >
                    Open Dashboard
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* DIRECTOR CREDENTIALS MODAL */}
      <Modal
        open={Boolean(credentialsCompany)}
        onClose={() => {
          setCredentialsCompany(null);
          setCopied(false);
        }}
        maxWidth="max-w-[640px]"
      >
        {credentialsCompany &&
          (() => {
            const creds = getCredentialsPayload(credentialsCompany);
            return (
              <div>
                <div className="flex justify-between items-start mb-5 border-b border-black/5 pb-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#111111] mb-0.5">
                      Director Credentials &bull; {credentialsCompany.name}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Send these onboarding credentials to the company director via email
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCredentialsCompany(null);
                      setCopied(false);
                    }}
                    className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-[#111111] cursor-pointer"
                  >
                    &times; Close
                  </button>
                </div>

                <div className="bg-[#f7f7f8] border border-black/10 rounded-lg p-5 mb-6">
                  <div className="grid grid-cols-[140px_1fr] gap-2.5 text-sm">
                    <span className="text-zinc-500 font-semibold">Director Name:</span>
                    <strong className="text-[#111111]">{creds.adminName}</strong>

                    <span className="text-zinc-500 font-semibold">Director Email:</span>
                    <span className="font-mono text-[#111111] font-semibold">{creds.adminEmail}</span>

                    <span className="text-zinc-500 font-semibold">Temp Password:</span>
                    <span className="font-mono text-green-600 font-bold bg-green-500/10 px-2 py-0.5 rounded w-fit">
                      {creds.tempPassword}
                    </span>

                    <span className="text-zinc-500 font-semibold">Team Invite Code:</span>
                    <span className="font-mono text-[#111111] font-semibold">
                      {creds.inviteCode}
                    </span>

                    <span className="text-zinc-500 font-semibold">Login Portal:</span>
                    <a
                      href={creds.loginUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 break-all underline"
                    >
                      {creds.loginUrl}
                    </a>
                  </div>
                </div>

                <div className="mb-6">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-semibold text-[#111111]">
                      Formatted Email Draft:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(creds.body);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="rounded-full border border-black/15 px-2.5 py-0.5 text-[0.7rem] font-medium text-[#111111] cursor-pointer"
                    >
                      {copied ? 'Copied!' : 'Copy Text'}
                    </button>
                  </div>
                  <textarea
                    readOnly
                    value={creds.body}
                    className="w-full h-40 p-3 bg-[#f7f7f8] border border-black/10 rounded-xl font-mono text-xs leading-relaxed text-[#111111] resize-none"
                  />
                </div>

                <div className="flex justify-between items-center gap-3 flex-wrap">
                  <a
                    href={creds.mailtoHref}
                    className="rounded-full bg-[#111111] text-white px-5 py-2.5 text-sm font-medium hover:bg-zinc-800 transition"
                  >
                    Open in Email App
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenDashboard(credentialsCompany.id)}
                    className="rounded-full border border-black/15 px-5 py-2.5 text-sm font-medium text-[#111111] hover:bg-zinc-50 cursor-pointer"
                  >
                    Open Company Dashboard
                  </button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </AppShell>
  );
}
