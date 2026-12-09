export const ROLE_LEVELS = {
  platform_superadmin: 5,
  company_admin: 4,
  superadmin: 4,
  teamadmin: 3,
  senior: 2,
  junior: 1,
};

export const SLA_MAP = {
  critical: 5,
  high: 15,
  medium: 30,
  low: 60,
};

export const HEALTH_CHECK_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

export const CHECK_INTERVAL_OPTIONS = [
  { value: 120, label: 'Every 2 min (default)' },
  { value: 60, label: 'Every 1 min' },
  { value: 300, label: 'Every 5 min' },
  { value: 900, label: 'Every 15 min' },
  { value: 1800, label: 'Every 30 min' },
  { value: 30, label: 'Every 30 sec (testing)' },
  { value: 15, label: 'Every 15 sec (testing)' },
  { value: 1, label: 'Every 1 sec (testing)' },
];

export function getRoleDisplay(role) {
  switch (role) {
    case 'platform_superadmin':
      return 'Platform Admin';
    case 'company_admin':
    case 'superadmin':
      return 'Company Admin';
    case 'teamadmin':
      return 'Tech Lead';
    case 'senior':
      return 'SDE II (Senior)';
    case 'junior':
      return 'SDE I (Junior)';
    default:
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : 'User';
  }
}

export function getRoleBadgeClasses(role) {
  switch (role) {
    case 'platform_superadmin':
      return 'bg-purple-50 text-purple-700 border-purple-200 font-bold';
    case 'company_admin':
    case 'superadmin':
      return 'bg-pink-50 text-pink-700 border-pink-200';
    case 'teamadmin':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'senior':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'junior':
      return 'bg-green-50 text-green-700 border-green-200';
    default:
      return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  }
}

export function getSeverityBadgeClasses(severity) {
  switch (severity) {
    case 'critical':
      return 'bg-red-100 text-red-600 border-red-200';
    case 'high':
      return 'bg-orange-100 text-orange-600 border-orange-200';
    case 'medium':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    case 'low':
      return 'bg-blue-100 text-blue-600 border-blue-200';
    default:
      return 'bg-zinc-100 text-zinc-600 border-zinc-200';
  }
}

export function getStatusBadgeClasses(status) {
  switch (status) {
    case 'open':
      return 'bg-red-100 text-red-600 border-red-200';
    case 'acknowledged':
      return 'bg-orange-100 text-orange-600 border-orange-200';
    case 'escalated':
      return 'bg-purple-100 text-purple-700 border-purple-200';
    case 'resolved':
    case 'approved':
    case 'healthy':
      return 'bg-green-100 text-green-700 border-green-200';
    case 'pending':
    case 'degraded':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    case 'rejected':
    case 'down':
      return 'bg-red-100 text-red-600 border-red-200';
    default:
      return 'bg-zinc-100 text-zinc-600 border-zinc-200';
  }
}
