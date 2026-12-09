import { api } from './api';

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function getRelativeTime(isoString) {
  if (!isoString) return 'N/A';
  const elapsed = Date.now() - new Date(isoString).getTime();
  if (Number.isNaN(elapsed)) return 'N/A';

  const msPerMinute = 60 * 1000;
  const msPerHour = msPerMinute * 60;
  const msPerDay = msPerHour * 24;
  const msPerMonth = msPerDay * 30;

  if (elapsed < msPerMinute) return 'just now';
  if (elapsed < msPerHour) return `${Math.round(elapsed / msPerMinute)} min ago`;
  if (elapsed < msPerDay) return `${Math.round(elapsed / msPerHour)} hrs ago`;
  if (elapsed < msPerMonth) return `approx ${Math.round(elapsed / msPerDay)} days ago`;
  return `approx ${Math.round(elapsed / msPerMonth)} months ago`;
}

export function formatDuration(start, end) {
  let ms = new Date(end).getTime() - new Date(start).getTime();
  if (Number.isNaN(ms)) return '00:00';
  if (ms < 0) ms = 0;
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min < 10 ? '0' : ''}${min}:${sec < 10 ? '0' : ''}${sec}`;
}

export function getTimerPercent(createdAt, deadline) {
  const start = new Date(createdAt).getTime();
  const end = new Date(deadline).getTime();
  const total = end - start;
  if (!total || Number.isNaN(total)) return 0;
  const elapsed = Date.now() - start;
  const pct = 100 - (elapsed / total) * 100;
  return Math.max(0, Math.min(100, pct));
}

export async function exportCompanyDataToJSON(companyId) {
  const data = {
    users: await api.get('users', { companyId }),
    teams: await api.get('teams', { companyId }),
    services: await api.get('services', { companyId }),
    incidents: await api.get('incidents', { companyId }),
    auditLogs: await api.get('auditLogs', { companyId }),
    escalationLogs: await api.get('escalationLogs', { companyId }),
    dependencyGraph: await api.get('dependencyGraph', { companyId }),
  };

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `oncall-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
