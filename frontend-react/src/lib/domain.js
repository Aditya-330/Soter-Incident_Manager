import { api } from './api';
import { SLA_MAP } from './constants';
import { generateId } from './format';

export async function logAction({ action, details, entityId = null, userName, companyId, actorRole = null }) {
  if (!companyId) return;
  try {
    await api.post('auditLogs', {
      id: generateId(),
      companyId,
      action,
      details,
      entityId,
      userName: userName || 'System',
      actorRole,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[Audit] Failed to log action:', err);
  }
}

export async function logEscalation({ incidentId, eventType, userId = null, note = '', companyId, actorRole = null }) {
  try {
    await api.post('escalationLogs', {
      id: generateId(),
      companyId,
      incidentId,
      eventType,
      userId,
      actorRole,
      timestamp: new Date().toISOString(),
      note,
    });
  } catch (err) {
    console.warn('[Escalation] Failed to log event:', err);
  }
}

export async function getOnCallUser(teamId) {
  if (!teamId) return null;
  const members = await api.get('users', { teamId });
  if (!members || members.length === 0) return null;
  const tierOrder = ['junior', 'senior', 'teamadmin', 'company_admin', 'superadmin'];
  const sorted = [...members].sort((a, b) => tierOrder.indexOf(a.role) - tierOrder.indexOf(b.role));
  return sorted[0];
}

export async function getReverseDependencies(serviceId, companyId, visited = new Set()) {
  if (visited.has(serviceId)) return [];
  visited.add(serviceId);

  const dependents = await api.get('dependencyGraph', { companyId, toServiceId: serviceId });
  const results = [];

  for (const edge of dependents) {
    const depServiceId = edge.fromServiceId;
    if (visited.has(depServiceId)) continue;
    try {
      const depService = await api.getById('services', depServiceId);
      results.push({ serviceId: depServiceId, service: depService });
      const deeper = await getReverseDependencies(depServiceId, companyId, visited);
      results.push(...deeper);
    } catch (err) {
      console.warn('[Services] Could not fetch dependent service:', depServiceId, err);
    }
  }
  return results;
}

async function createSingleIncident({
  title,
  serviceId,
  severity,
  description,
  assignTo,
  isCrossTeam = false,
  triggeredForServiceId = null,
  rootCauseServiceId = null,
  companyId,
  currentUser,
}) {
  const now = Date.now();
  const slaMinutes = SLA_MAP[severity] || 60;
  const slaDeadline = now + slaMinutes * 60 * 1000;

  let assignedUserId = assignTo || null;
  if (!assignedUserId && serviceId) {
    try {
      const svc = await api.getById('services', serviceId);
      if (svc?.teamId) {
        const onCall = await getOnCallUser(svc.teamId);
        if (onCall) assignedUserId = onCall.id;
      }
    } catch (err) {
      console.warn('[Incident] Could not auto-assign on-call user:', err);
    }
  }

  const newIncident = {
    id: generateId(),
    companyId,
    title,
    description: description || '',
    serviceId,
    severity,
    status: 'open',
    escalationTier: 'junior',
    assignedUserId,
    createdAt: new Date(now).toISOString(),
    acknowledgedAt: null,
    resolvedAt: null,
    slaDeadline: new Date(slaDeadline).toISOString(),
    slaBreached: false,
    isCrossTeam,
    triggeredForServiceId,
    rootCauseServiceId,
  };

  const created = await api.post('incidents', newIncident);

  try {
    await api.patch('services', serviceId, { status: 'down' });
  } catch (err) {
    console.warn('[Incident] Could not update service health:', err);
  }

  await logAction({
    action: 'INCIDENT_CREATED',
    details: `Incident created: ${title}`,
    entityId: created.id || newIncident.id,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  return created.id ? created : newIncident;
}

export async function createIncidentWithFanout({
  title,
  serviceId,
  severity,
  description,
  assignTo = null,
  companyId,
  currentUser,
}) {
  const primary = await createSingleIncident({
    title,
    serviceId,
    severity,
    description,
    assignTo,
    companyId,
    currentUser,
  });

  let onCall = null;
  try {
    const svc = await api.getById('services', serviceId);
    if (svc?.teamId) onCall = await getOnCallUser(svc.teamId);
  } catch {
    // ignore
  }

  await logEscalation({
    incidentId: primary.id,
    eventType: 'INCIDENT_CREATED',
    userId: onCall ? onCall.id : null,
    note: `Primary incident created for ${title}`,
    companyId,
    actorRole: currentUser?.role || null,
  });

  try {
    const notified = new Set();
    const dependents = await getReverseDependencies(serviceId, companyId);

    for (const dep of dependents) {
      if (notified.has(dep.serviceId)) continue;
      notified.add(dep.serviceId);

      const depService = dep.service;
      const depOnCall = depService?.teamId ? await getOnCallUser(depService.teamId) : null;

      const crossTitle = `[CROSS-TEAM] ${title} — affects: ${depService.name}`;
      const crossDesc =
        `Service ${depService.name} depends on the failing service. ` +
        'A cross-team incident has been created because a dependency failure may impact this service.';

      const crossIncident = await createSingleIncident({
        title: crossTitle,
        serviceId: dep.serviceId,
        severity,
        description: crossDesc,
        assignTo: depOnCall ? depOnCall.id : null,
        isCrossTeam: true,
        triggeredForServiceId: serviceId,
        rootCauseServiceId: serviceId,
        companyId,
        currentUser,
      });

      await logEscalation({
        incidentId: crossIncident.id,
        eventType: 'CROSS_TEAM_NOTIFIED',
        userId: depOnCall ? depOnCall.id : null,
        note: `Cross-team notification: ${depService.name} team notified about dependency on failing service`,
        companyId,
        actorRole: currentUser?.role || null,
      });

      await logAction({
        action: 'CROSS_TEAM_NOTIFIED',
        details: `Cross-team incident created for ${depService.name} due to dependency on ${title}`,
        entityId: crossIncident.id,
        userName: 'System',
        companyId,
        actorRole: currentUser?.role || null,
      });
    }
  } catch (err) {
    console.warn('[CrossTeam] Error during dependency graph walk:', err);
  }

  return primary;
}

export async function updateIncidentStatusFlow({ incidentId, newStatus, companyId, currentUser }) {
  const inc = await api.getById('incidents', incidentId);
  if (!inc || inc.status === 'resolved') return inc;

  const updateData = { status: newStatus };

  if (newStatus === 'resolved') {
    updateData.resolvedAt = new Date().toISOString();
    updateData.resolvedBy = currentUser?.name || 'Unknown User';

    const allInc = await api.get('incidents', { companyId });
    const otherOpen = allInc.filter(
      (other) => other.serviceId === inc.serviceId && other.id !== inc.id && other.status !== 'resolved'
    );
    if (otherOpen.length === 0) {
      try {
        await api.patch('services', inc.serviceId, { status: 'healthy' });
      } catch {
        // ignore
      }
    }
  }

  if (newStatus === 'acknowledged' && inc.status !== 'acknowledged') {
    updateData.acknowledgedAt = new Date().toISOString();
    updateData.acknowledgedBy = currentUser?.name || 'Unknown User';
  }

  const updated = await api.patch('incidents', incidentId, updateData);

  const eventType = newStatus === 'resolved' ? 'INCIDENT_RESOLVED' : 'INCIDENT_ACKNOWLEDGED';
  await logAction({
    action: eventType,
    details: `Incident ${incidentId} marked as ${newStatus}`,
    entityId: incidentId,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  await logEscalation({
    incidentId,
    eventType,
    userId: currentUser?.id || null,
    note: `Status changed to ${newStatus}`,
    companyId,
    actorRole: currentUser?.role || null,
  });

  return updated;
}

export async function escalateIncidentOnTimeout({ incidentId, companyId, currentUser }) {
  const nextTierMap = {
    junior: 'senior',
    senior: 'teamadmin',
    teamadmin: 'company_admin',
  };

  const inc = await api.getById('incidents', incidentId);
  if (!inc || inc.status !== 'open') return null;
  if (['company_admin', 'superadmin', 'platform_superadmin'].includes(inc.escalationTier)) {
    return null;
  }

  const nextTier = nextTierMap[inc.escalationTier || 'junior'] || 'company_admin';
  const slaMinutes = SLA_MAP[inc.severity] || 60;
  const slaDeadline = Date.now() + slaMinutes * 60 * 1000;

  let nextUser = null;
  if (inc.serviceId) {
    try {
      const svc = await api.getById('services', inc.serviceId);
      if (svc?.teamId) {
        const teamMembers = await api.get('users', { teamId: svc.teamId });
        nextUser = teamMembers.find((m) => m.role === nextTier) || null;
      }
    } catch {
      // ignore
    }
  }

  const nextUserId = nextUser ? nextUser.id : null;
  const tierLabel =
    nextTier === 'junior'
      ? 'SDE I'
      : nextTier === 'senior'
        ? 'SDE II'
        : nextTier === 'teamadmin'
          ? 'Tech Lead'
          : 'Admin';

  await api.patch('incidents', incidentId, {
    escalationTier: nextTier,
    assignedUserId: nextUserId || inc.assignedUserId,
    slaDeadline: new Date(slaDeadline).toISOString(),
  });

  const noteText =
    `Auto-escalated from ${inc.escalationTier || 'junior'} to ${nextTier}` +
    (nextUser ? ` (${nextUser.name} - ${tierLabel})` : '');

  await logAction({
    action: 'INCIDENT_ESCALATED',
    details: `${noteText} due to SLA timeout`,
    entityId: incidentId,
    userName: 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  await logEscalation({
    incidentId,
    eventType: 'INCIDENT_ESCALATED',
    userId: nextUserId,
    note: noteText,
    companyId,
    actorRole: currentUser?.role || null,
  });

  return { nextTier, nextUser };
}

export async function markSlaBreached({ incidentId, companyId, currentUser }) {
  const inc = await api.getById('incidents', incidentId);
  if (!inc || inc.slaBreached) return;
  await api.patch('incidents', incidentId, { slaBreached: true });

  await logAction({
    action: 'SLA_BREACHED',
    details: `SLA deadline breached for incident ${incidentId}`,
    entityId: incidentId,
    userName: 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  await logEscalation({
    incidentId,
    eventType: 'SLA_BREACHED',
    userId: null,
    note: 'SLA breached — no further escalation tiers available',
    companyId,
    actorRole: currentUser?.role || null,
  });
}

export async function createServiceWithDeps({
  name,
  teamId,
  dependsOn = [],
  healthEndpoint,
  checkMethod = 'GET',
  checkIntervalSeconds = 120,
  requestBody = null,
  companyId,
  currentUser,
}) {
  const newService = {
    id: generateId(),
    companyId,
    teamId,
    name,
    healthEndpoint: healthEndpoint || '',
    checkMethod: checkMethod.toUpperCase(),
    checkIntervalSeconds: parseInt(checkIntervalSeconds, 10) || 120,
    requestBody: requestBody ?? null,
    status: 'healthy',
  };

  const created = await api.post('services', newService);
  const serviceId = created.id || newService.id;

  for (const depId of dependsOn) {
    if (depId !== serviceId) {
      await api.post('dependencyGraph', {
        id: generateId(),
        companyId,
        fromServiceId: serviceId,
        toServiceId: depId,
      });
    }
  }

  await logAction({
    action: 'SERVICE_CREATED',
    details: `Service "${name}" created (${newService.checkMethod} ${healthEndpoint || 'no endpoint'}, interval: ${newService.checkIntervalSeconds}s)`,
    entityId: serviceId,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  return created;
}

export async function updateServiceWithDeps({
  serviceId,
  name,
  teamId,
  dependsOn = [],
  healthEndpoint,
  checkMethod = 'GET',
  checkIntervalSeconds = 120,
  requestBody = null,
  companyId,
  currentUser,
}) {
  await api.patch('services', serviceId, {
    name,
    teamId,
    healthEndpoint: healthEndpoint || '',
    checkMethod: checkMethod.toUpperCase(),
    checkIntervalSeconds: parseInt(checkIntervalSeconds, 10) || 120,
    requestBody: requestBody ?? null,
  });

  const existingEdges = await api.get('dependencyGraph', { companyId, fromServiceId: serviceId });
  for (const edge of existingEdges) {
    await api.delete('dependencyGraph', edge.id);
  }

  for (const depId of dependsOn) {
    if (depId !== serviceId) {
      await api.post('dependencyGraph', {
        id: generateId(),
        companyId,
        fromServiceId: serviceId,
        toServiceId: depId,
      });
    }
  }

  await logAction({
    action: 'SERVICE_UPDATED',
    details: `Service "${name}" configuration updated`,
    entityId: serviceId,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });
}

export async function deleteServiceWithDeps({ serviceId, companyId, currentUser }) {
  let serviceName = serviceId;
  try {
    const svc = await api.getById('services', serviceId);
    if (svc?.name) serviceName = svc.name;
  } catch {
    // ignore
  }

  try {
    const outgoing = await api.get('dependencyGraph', { companyId, fromServiceId: serviceId });
    for (const edge of outgoing) {
      await api.delete('dependencyGraph', edge.id).catch(() => {});
    }
    const incoming = await api.get('dependencyGraph', { companyId, toServiceId: serviceId });
    for (const edge of incoming) {
      await api.delete('dependencyGraph', edge.id).catch(() => {});
    }
  } catch {
    // ignore
  }

  await api.delete('services', serviceId);

  await logAction({
    action: 'SERVICE_DELETED',
    details: `Service "${serviceName}" deleted`,
    entityId: serviceId,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });
}

export async function createTeamAndAudit({ name, description, companyId, currentUser }) {
  const newTeam = {
    id: generateId(),
    companyId,
    name,
    description: description || '',
    memberIds: [],
  };
  const created = await api.post('teams', newTeam);

  await logAction({
    action: 'TEAM_CREATED',
    details: `Team "${name}" created`,
    entityId: created.id || newTeam.id,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });

  return created;
}

export async function createAndAssignMember({
  name,
  email,
  password,
  role = 'junior',
  teamId = null,
  companyId,
  currentUser,
  auditAction = 'MEMBER_PROVISIONED',
}) {
  const existing = await api.get('users', { email });
  if (existing.length > 0) {
    throw new Error(`An account with email "${email}" already exists.`);
  }

  const newUserId = generateId();
  const payload = {
    id: newUserId,
    companyId,
    name,
    email,
    password: password || 'pass123',
    role,
    teamId: teamId || null,
  };

  const created = await api.post('users', payload);
  const createdId = created.id || newUserId;

  if (teamId) {
    try {
      const team = await api.getById('teams', teamId);
      if (team) {
        const memberIds = Array.isArray(team.memberIds) ? [...team.memberIds] : [];
        if (!memberIds.includes(createdId)) {
          memberIds.push(createdId);
          await api.patch('teams', teamId, { memberIds });
        }
      }
    } catch {
      // ignore
    }
  }

  await logAction({
    action: auditAction,
    details: `Developer ${name} (${role}) provisioned and assigned`,
    entityId: createdId,
    userName: currentUser?.name || 'Company Admin',
    companyId,
    actorRole: currentUser?.role || null,
  });

  return created;
}

export async function assignMemberToTeam({ userId, teamId, companyId, currentUser }) {
  await api.patch('users', userId, { teamId });
  const team = await api.getById('teams', teamId);
  const memberIds = Array.isArray(team.memberIds) ? [...team.memberIds] : [];
  if (!memberIds.includes(userId)) {
    memberIds.push(userId);
    await api.patch('teams', teamId, { memberIds });
  }

  const user = await api.getById('users', userId);
  await logAction({
    action: 'MEMBER_ADDED',
    details: `${user.name} added to team ${team.name}`,
    entityId: user.id,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });
}

export async function removeMemberFromTeam({ userId, companyId, currentUser }) {
  const user = await api.getById('users', userId);
  const oldTeamId = user.teamId;

  await api.patch('users', userId, { teamId: null });

  if (oldTeamId) {
    try {
      const team = await api.getById('teams', oldTeamId);
      const memberIds = (team.memberIds || []).filter((id) => id !== userId);
      await api.patch('teams', oldTeamId, { memberIds });
    } catch {
      // ignore
    }
  }

  await logAction({
    action: 'MEMBER_REMOVED',
    details: `${user.name} removed from team`,
    entityId: user.id,
    userName: currentUser?.name || 'System',
    companyId,
    actorRole: currentUser?.role || null,
  });
}
