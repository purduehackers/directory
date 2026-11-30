import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createClient } from '@libsql/client/sqlite3';
import { resetDbForTesting } from '../../../lib/server/db';
import { GET } from './members';

describe('GET /api/internal/members', () => {
  const savedSecret = process.env.DIRECTORY_API_SECRET;
  const savedMock = process.env.USE_MOCK_DIRECTORY;

  beforeEach(async () => {
    process.env.USE_MOCK_DIRECTORY = 'true';
    const client = createClient({ url: ':memory:' });
    await resetDbForTesting(client);
  });

  afterEach(async () => {
    if (savedSecret === undefined) {
      delete process.env.DIRECTORY_API_SECRET;
    } else {
      process.env.DIRECTORY_API_SECRET = savedSecret;
    }
    if (savedMock === undefined) {
      delete process.env.USE_MOCK_DIRECTORY;
    } else {
      process.env.USE_MOCK_DIRECTORY = savedMock;
    }
    await resetDbForTesting();
  });

  test('returns 503 when DIRECTORY_API_SECRET is not configured', async () => {
    delete process.env.DIRECTORY_API_SECRET;
    const res = await GET({
      request: new Request('http://localhost:4321/api/internal/members'),
    } as any);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'api_not_configured' });
  });

  test('returns 401 when bearer token is missing or invalid', async () => {
    process.env.DIRECTORY_API_SECRET = 'test-dir-secret-123';

    const missing = await GET({
      request: new Request('http://localhost:4321/api/internal/members'),
    } as any);
    expect(missing.status).toBe(401);

    const wrong = await GET({
      request: new Request('http://localhost:4321/api/internal/members', {
        headers: { Authorization: 'Bearer wrong-secret' },
      }),
    } as any);
    expect(wrong.status).toBe(401);
  });

  test('returns non-PII member summaries when authorized', async () => {
    process.env.DIRECTORY_API_SECRET = 'test-dir-secret-123';

    const res = await GET({
      request: new Request('http://localhost:4321/api/internal/members', {
        headers: { Authorization: 'Bearer test-dir-secret-123' },
      }),
    } as any);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      total: number;
      members: Array<Record<string, any>>;
    };
    expect(data.total).toBeGreaterThan(0);
    expect(data.members.length).toBe(data.total);

    const first = data.members[0];
    expect(typeof first.sub).toBe('string');
    expect(typeof first.preferred_username).toBe('string');
    expect(typeof first.name).toBe('string');
    expect(Array.isArray(first.roles)).toBe(true);

    // Must never leak PII
    expect(first.email).toBeUndefined();
    expect(first.emails).toBeUndefined();
    expect(first.phone_number).toBeUndefined();
    expect(first.discord_id).toBeUndefined();
    expect(first.discord).toBeUndefined();
  });
});
