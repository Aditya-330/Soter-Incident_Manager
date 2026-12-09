import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Mock AuthContext and ToastContext
const mockShowToast = vi.fn();
const mockUser = {
  id: 'usr-admin-1',
  name: 'Admin User',
  email: 'admin@test.com',
  role: 'company_admin',
  companyId: 'comp-1',
  teamId: 'team-1',
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    companyId: 'comp-1',
    impersonatedCompanyId: null,
    hasPermission: () => true,
    logout: vi.fn(),
    impersonateCompany: vi.fn(),
  }),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showToast: mockShowToast,
  }),
}));

const mockApiGet = vi.fn();
const mockApiGetById = vi.fn();
const mockApiPatch = vi.fn();
const mockApiPost = vi.fn();
const mockProxyHealthCheck = vi.fn();

vi.mock('../lib/api', () => ({
  api: {
    get: (...args) => mockApiGet(...args),
    getById: (...args) => mockApiGetById(...args),
    patch: (...args) => mockApiPatch(...args),
    post: (...args) => mockApiPost(...args),
  },
  proxyHealthCheck: (...args) => mockProxyHealthCheck(...args),
}));

const mockEscalateIncidentOnTimeout = vi.fn();
const mockMarkSlaBreached = vi.fn();
const mockCreateIncidentWithFanout = vi.fn();
const mockLogAction = vi.fn();
const mockUpdateIncidentStatusFlow = vi.fn();

vi.mock('../lib/domain', () => ({
  escalateIncidentOnTimeout: (...args) => mockEscalateIncidentOnTimeout(...args),
  markSlaBreached: (...args) => mockMarkSlaBreached(...args),
  createIncidentWithFanout: (...args) => mockCreateIncidentWithFanout(...args),
  logAction: (...args) => mockLogAction(...args),
  updateIncidentStatusFlow: (...args) => mockUpdateIncidentStatusFlow(...args),
}));

import DashboardPage from './DashboardPage';

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

async function flushMicrotasks(rounds = 4) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

describe('DashboardPage — SLA Breach & Health Check Rate-Limit Protection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));

    vi.clearAllMocks();
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });

    mockApiGetById.mockResolvedValue({ id: 'comp-1', name: 'TestCo' });
    mockApiPatch.mockResolvedValue({});
    mockApiPost.mockResolvedValue({});
    mockLogAction.mockResolvedValue({});
    mockCreateIncidentWithFanout.mockResolvedValue({ id: 'inc-new' });
    mockUpdateIncidentStatusFlow.mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('does not re-trigger SLA escalation while fetchAllData is still resolving (race condition fix)', async () => {
    const overdueIncident = {
      id: 'inc-1',
      companyId: 'comp-1',
      title: 'Overdue Incident',
      serviceId: 'svc-1',
      severity: 'critical',
      status: 'open',
      escalationTier: 'junior',
      createdAt: '2026-12-08T11:50:00.000Z',
      slaDeadline: '2026-12-08T11:55:00.000Z',
      slaBreached: false,
    };

    let fetchCount = 0;
    let resolveSlowFetch;

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') {
        fetchCount += 1;
        if (fetchCount === 1) return Promise.resolve([overdueIncident]);
        // Second fetch (after escalation) stays pending for several seconds
        return new Promise((resolve) => {
          resolveSlowFetch = () => resolve([{ ...overdueIncident, escalationTier: 'senior', slaDeadline: '2026-12-08T12:05:00.000Z' }]);
        });
      }
      if (resource === 'services') return Promise.resolve([{ id: 'svc-1', name: 'API', teamId: 'team-1', status: 'down' }]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    mockEscalateIncidentOnTimeout.mockResolvedValue({ nextTier: 'senior', nextUser: null });

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance 6 seconds while the post-escalation fetchAllData() is still in-flight
    await act(async () => {
      vi.advanceTimersByTime(6000);
      await flushMicrotasks();
    });

    // Must still have been called ONLY ONCE
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Resolve the slow fetch and advance more time
    await act(async () => {
      resolveSlowFetch();
      await flushMicrotasks();
      vi.advanceTimersByTime(4000);
      await flushMicrotasks();
    });

    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);
  });

  it('applies exponential backoff on 429/500 SLA escalation errors instead of retrying every 1s', async () => {
    const overdueIncident = {
      id: 'inc-err',
      companyId: 'comp-1',
      title: 'Failing Escalation',
      serviceId: 'svc-1',
      severity: 'critical',
      status: 'open',
      escalationTier: 'junior',
      createdAt: '2026-12-08T11:50:00.000Z',
      slaDeadline: '2026-12-08T11:55:00.000Z',
      slaBreached: false,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([overdueIncident]);
      if (resource === 'services') return Promise.resolve([{ id: 'svc-1', name: 'API', teamId: 'team-1', status: 'down' }]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    const err500 = new Error('Internal Server Error');
    err500.status = 500;
    mockEscalateIncidentOnTimeout.mockRejectedValue(err500);

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance 10 seconds — should NOT retry on every 1s tick (backoff is 15s)
    await act(async () => {
      vi.advanceTimersByTime(10000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance another 6 seconds (past 15s backoff) -> retry #2 happens
    await act(async () => {
      vi.advanceTimersByTime(6000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(2);

    // Next backoff is 30s; advancing 20s should NOT trigger retry #3
    await act(async () => {
      vi.advanceTimersByTime(20000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(2);

    // Advancing another 11s (past 30s) -> retry #3 happens
    await act(async () => {
      vi.advanceTimersByTime(11000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(3);
  });

  it('stops retrying permanently when SLA escalation fails with 403', async () => {
    const overdueIncident = {
      id: 'inc-403',
      companyId: 'comp-1',
      title: 'Forbidden Escalation',
      serviceId: 'svc-1',
      severity: 'high',
      status: 'open',
      escalationTier: 'junior',
      createdAt: '2026-12-08T11:50:00.000Z',
      slaDeadline: '2026-12-08T11:55:00.000Z',
      slaBreached: false,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([overdueIncident]);
      if (resource === 'services') return Promise.resolve([{ id: 'svc-1', name: 'API', teamId: 'team-1', status: 'down' }]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    const err403 = new Error('Access denied.');
    err403.status = 403;
    mockEscalateIncidentOnTimeout.mockRejectedValue(err403);

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance 2 minutes — should NEVER retry a 403
    await act(async () => {
      vi.advanceTimersByTime(120000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);
  });

  it('skips redundant GET/PATCH/fetchAllData calls when service stays healthy', async () => {
    const healthyService = {
      id: 'svc-healthy',
      name: 'Checkout API',
      teamId: 'team-1',
      healthEndpoint: 'https://example.com/health',
      checkMethod: 'GET',
      checkIntervalSeconds: 5,
      status: 'healthy',
      lastError: null,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([]);
      if (resource === 'services') return Promise.resolve([healthyService]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    mockProxyHealthCheck.mockResolvedValue({ ok: true, status: 200 });

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    // Clear initial mount calls (company + initial 5 GETs)
    const initialGetCalls = mockApiGet.mock.calls.length;
    mockApiGetById.mockClear();
    mockApiPatch.mockClear();

    // Advance 12 seconds -> 2 health checks run (t=1s and t=6s and t=11s)
    await act(async () => {
      vi.advanceTimersByTime(12000);
      await flushMicrotasks();
    });

    expect(mockProxyHealthCheck).toHaveBeenCalled();
    // Should NOT call getById('services', ...), PATCH /services, or extra fetchAllData (still <15s)
    expect(mockApiGetById).not.toHaveBeenCalled();
    expect(mockApiPatch).not.toHaveBeenCalled();
    expect(mockApiGet.mock.calls.length).toBe(initialGetCalls);
  });

  it('prevents overlapping health checks while a /proxy request is in flight', async () => {
    const fastService = {
      id: 'svc-fast',
      name: 'Fast Poll API',
      teamId: 'team-1',
      healthEndpoint: 'https://example.com/health',
      checkMethod: 'GET',
      checkIntervalSeconds: 1,
      status: 'healthy',
      lastError: null,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([]);
      if (resource === 'services') return Promise.resolve([fastService]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    let resolveProxy;
    mockProxyHealthCheck.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveProxy = () => resolve({ ok: true, status: 200 });
        })
    );

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    // Advance 5 seconds while the first /proxy call is still pending
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flushMicrotasks();
    });

    expect(mockProxyHealthCheck).toHaveBeenCalledTimes(1);

    // Finish the in-flight check, then advance 1 second -> next check runs
    await act(async () => {
      resolveProxy();
      await flushMicrotasks();
      vi.advanceTimersByTime(1000);
      await flushMicrotasks();
    });

    expect(mockProxyHealthCheck).toHaveBeenCalledTimes(2);
  });

  it('does not create false incidents when /proxy itself returns 429 rate limit', async () => {
    const healthyService = {
      id: 'svc-rl',
      name: 'RateLimited Check',
      teamId: 'team-1',
      healthEndpoint: 'https://example.com/health',
      checkMethod: 'GET',
      checkIntervalSeconds: 1,
      status: 'healthy',
      lastError: null,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([]);
      if (resource === 'services') return Promise.resolve([healthyService]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    const err429 = new Error('Too many requests');
    err429.status = 429;
    mockProxyHealthCheck.mockRejectedValue(err429);

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flushMicrotasks();
    });

    // Called once, entered 60s cooldown, created 0 false incidents, made 0 service PATCHes
    expect(mockProxyHealthCheck).toHaveBeenCalledTimes(1);
    expect(mockCreateIncidentWithFanout).not.toHaveBeenCalled();
    expect(mockApiPatch).not.toHaveBeenCalled();
  });

  it('triggers incident creation on healthy -> down transition and auto-resolves on recovery', async () => {
    let serviceState = {
      id: 'svc-trans',
      name: 'Payment API',
      teamId: 'team-1',
      healthEndpoint: 'https://example.com/pay',
      checkMethod: 'POST',
      checkIntervalSeconds: 5,
      status: 'healthy',
      lastError: null,
    };
    let incidentsState = [];

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve(incidentsState);
      if (resource === 'services') return Promise.resolve([serviceState]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    mockApiGetById.mockImplementation((resource) => {
      if (resource === 'companies') return Promise.resolve({ id: 'comp-1', name: 'TestCo' });
      if (resource === 'services') return Promise.resolve(serviceState);
      return Promise.resolve(null);
    });

    mockApiPatch.mockImplementation(async (resource, id, body) => {
      if (resource === 'services' && id === 'svc-trans') {
        serviceState = { ...serviceState, ...body };
      }
      if (resource === 'incidents' && id === 'inc-open-1') {
        incidentsState = incidentsState.map((inc) => (inc.id === id ? { ...inc, ...body } : inc));
      }
      return {};
    });

    mockCreateIncidentWithFanout.mockImplementation(async () => {
      const inc = {
        id: 'inc-open-1',
        companyId: 'comp-1',
        title: 'Payment API - HTTP 503',
        serviceId: 'svc-trans',
        severity: 'critical',
        status: 'open',
        slaDeadline: '2026-12-08T13:00:00.000Z',
      };
      incidentsState = [inc];
      return inc;
    });

    mockProxyHealthCheck.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'HTTP 503 (Service Unavailable)',
    });

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    await act(async () => {
      // Trigger first health check at t=1s
      vi.advanceTimersByTime(1000);
      await flushMicrotasks(8);
    });

    expect(mockCreateIncidentWithFanout).toHaveBeenCalledTimes(1);
    expect(mockApiPatch).toHaveBeenCalledWith('services', 'svc-trans', {
      status: 'down',
      lastError: 'HTTP 503 (Service Unavailable)',
    });

    // Now service recovers
    mockProxyHealthCheck.mockResolvedValue({ ok: true, status: 200, error: null });

    await act(async () => {
      // Down backoff is max(5000 * 3, 60000) = 60000ms
      vi.advanceTimersByTime(60000);
      await flushMicrotasks(8);
    });

    expect(mockApiPatch).toHaveBeenCalledWith(
      'incidents',
      'inc-open-1',
      expect.objectContaining({ status: 'resolved', resolvedBy: 'Health Monitor (Auto-Recovery)' })
    );
    expect(mockApiPatch).toHaveBeenCalledWith('services', 'svc-trans', {
      status: 'healthy',
      lastError: null,
    });
  });

  it('pauses polling and health checks while tab is hidden and refreshes when visible', async () => {
    const healthyService = {
      id: 'svc-vis',
      name: 'Visibility API',
      teamId: 'team-1',
      healthEndpoint: 'https://example.com/health',
      checkMethod: 'GET',
      checkIntervalSeconds: 5,
      status: 'healthy',
      lastError: null,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([]);
      if (resource === 'services') return Promise.resolve([healthyService]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    mockProxyHealthCheck.mockResolvedValue({ ok: true, status: 200 });

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    const baselineGetCalls = mockApiGet.mock.calls.length;
    mockProxyHealthCheck.mockClear();

    // Hide the tab and advance 45 seconds
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    await act(async () => {
      vi.advanceTimersByTime(45000);
      await flushMicrotasks();
    });

    expect(mockApiGet.mock.calls.length).toBe(baselineGetCalls);
    expect(mockProxyHealthCheck).not.toHaveBeenCalled();

    // Restore visibility -> should immediately refresh once
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await flushMicrotasks();
    });

    expect(mockApiGet.mock.calls.length).toBe(baselineGetCalls + 5);
  });

  it('allows sequential tier escalation once fetchAllData updates slaDeadline', async () => {
    let currentIncident = {
      id: 'inc-seq',
      companyId: 'comp-1',
      title: 'Sequential Escalation',
      serviceId: 'svc-1',
      severity: 'critical',
      status: 'open',
      escalationTier: 'junior',
      createdAt: '2026-12-08T11:50:00.000Z',
      slaDeadline: '2026-12-08T11:55:00.000Z',
      slaBreached: false,
    };

    mockApiGet.mockImplementation((resource) => {
      if (resource === 'incidents') return Promise.resolve([currentIncident]);
      if (resource === 'services') return Promise.resolve([{ id: 'svc-1', name: 'API', teamId: 'team-1', status: 'down' }]);
      if (resource === 'teams') return Promise.resolve([{ id: 'team-1', name: 'Core' }]);
      if (resource === 'users') return Promise.resolve([mockUser]);
      return Promise.resolve([]);
    });

    mockEscalateIncidentOnTimeout.mockImplementation(async () => {
      if (currentIncident.escalationTier === 'junior') {
        currentIncident = {
          ...currentIncident,
          escalationTier: 'senior',
          slaDeadline: '2026-12-08T12:00:10.000Z', // 10s in the future from 12:00:00
        };
        return { nextTier: 'senior', nextUser: null };
      }
      currentIncident = {
        ...currentIncident,
        escalationTier: 'teamadmin',
        slaDeadline: '2026-12-08T12:05:10.000Z',
      };
      return { nextTier: 'teamadmin', nextUser: null };
    });

    await act(async () => {
      renderDashboard();
      await flushMicrotasks();
    });

    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance 5s (new deadline is at +10s, so no second escalation yet)
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(1);

    // Advance another 6s (now past 12:00:10 -> second tier escalation fires once)
    await act(async () => {
      vi.advanceTimersByTime(6000);
      await flushMicrotasks();
    });
    expect(mockEscalateIncidentOnTimeout).toHaveBeenCalledTimes(2);
  });
});
