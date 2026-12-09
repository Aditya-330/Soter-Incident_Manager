import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { proxyHealthCheck } from './api';

describe('proxyHealthCheck', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('forwards GET/HEAD without body and POST/PUT/PATCH/DELETE with body', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, status: 200 }),
    });

    await proxyHealthCheck({ url: 'https://example.com', method: 'get', body: '{"a":1}' });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      url: 'https://example.com',
      method: 'GET',
    });

    await proxyHealthCheck({ url: 'https://example.com', method: 'head', body: '{"a":1}' });
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      url: 'https://example.com',
      method: 'HEAD',
    });

    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      await proxyHealthCheck({ url: 'https://example.com', method, body: '{"ping":true}' });
      const lastCall = global.fetch.mock.calls.at(-1);
      expect(JSON.parse(lastCall[1].body)).toEqual({
        url: 'https://example.com',
        method,
        body: '{"ping":true}',
      });
    }
  });

  it('throws an error with status=429 when /proxy returns HTTP 429', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ success: false, error: 'Too many requests — please try again later.' }),
    });

    await expect(
      proxyHealthCheck({ url: 'https://example.com', method: 'GET' })
    ).rejects.toMatchObject({
      status: 429,
      message: 'Too many requests — please try again later.',
    });
  });
});
