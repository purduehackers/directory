import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { config } from '../../../lib/server/config';
import { getDirectorySnapshot } from '../../../lib/server/id-directory';

function safeCompareSecret(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export const GET: APIRoute = async ({ request }) => {
  const expectedSecret = config.directoryApiSecret;
  if (!expectedSecret) {
    return new Response(JSON.stringify({ error: 'api_not_configured' }), {
      status: 503,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  const authHeader = request.headers.get('authorization') || '';
  const secretHeader = request.headers.get('x-directory-api-secret') || '';
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '');

  const isAuthorized =
    safeCompareSecret(bearerToken, expectedSecret) ||
    safeCompareSecret(secretHeader, expectedSecret);

  if (!isAuthorized) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  try {
    const snapshot = await getDirectorySnapshot();
    const members = snapshot.members.map((m) => ({
      sub: m.sub,
      preferred_username: m.preferred_username,
      name: m.name,
      picture: m.picture,
      roles: m.roles,
      graduation_year: m.graduation_year,
      profile: m.profile
        ? {
            headline: m.profile.headline ?? null,
            bio: m.profile.bio ?? null,
            major: m.profile.major ?? null,
            location: m.profile.location ?? null,
          }
        : null,
    }));

    return new Response(JSON.stringify({ total: members.length, members }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('[Internal Members API] Failed to load members:', err);
    return new Response(JSON.stringify({ error: 'failed_to_load_members' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  }
};
