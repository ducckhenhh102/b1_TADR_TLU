import assert from 'node:assert/strict';

const BASE_URL = (process.env.BASE_URL || 'http://localhost').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.ADMIN_DEFAULT_EMAIL || 'admin@tlu.edu.vn';
const ADMIN_PASSWORD = process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@123456';

function extractCookies(res) {
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [];
  const jar = {};
  for (const entry of raw) {
    const [pair] = entry.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      jar[name] = value;
    }
  }
  return jar;
}

function serializeCookies(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function logPass(step, detail) {
  console.log(`[PASS] ${step}: ${detail}`);
}

async function run() {
  console.log(`Running E2E smoke tests against ${BASE_URL}\n`);

  let smokeUserId = null;
  let adminCookieHeader = '';
  let cleanedUp = false;

  try {
    // 1. Health check
    {
      const res = await fetch(`${BASE_URL}/api/health`);
      assert.equal(res.status, 200, `Expected 200 from /api/health, got ${res.status}`);
      const body = await res.json();
      assert.equal(body.status, 'ok', `Unexpected health status: ${JSON.stringify(body)}`);
      assert.equal(body.db, 'up', `Unexpected db status: ${JSON.stringify(body)}`);
      logPass('Check 1', `GET /api/health -> 200 ${JSON.stringify(body)}`);
    }

    // 2. User SPA & Admin SPA HTML
    {
      const userRes = await fetch(`${BASE_URL}/`);
      assert.equal(userRes.status, 200, `Expected 200 from /, got ${userRes.status}`);
      const userHtml = await userRes.text();
      assert.match(userHtml, /<div id="root"/i, 'User SPA HTML missing #root');

      const adminRes = await fetch(`${BASE_URL}/admin/`);
      assert.equal(adminRes.status, 200, `Expected 200 from /admin/, got ${adminRes.status}`);
      const adminHtml = await adminRes.text();
      assert.match(adminHtml, /<div id="root"/i, 'Admin SPA HTML missing #root');

      logPass('Check 2', 'GET / (User SPA) and GET /admin/ (Admin SPA) -> 200 HTML');
    }

    // 3. Unauthenticated audio asset access -> 401
    {
      const audioRes = await fetch(`${BASE_URL}/assets/audio/ket-5/test-1-part-1.mp3`);
      assert.equal(audioRes.status, 401, `Expected 401 without cookie, got ${audioRes.status}`);
      logPass('Check 3', 'GET /assets/audio/ket-5/test-1-part-1.mp3 without cookie -> 401');
    }

    // 4. Register & login smoke test user, then fetch audio with cookie -> 200 audio/mpeg
    const smokeEmail = `smoke-t12-${Date.now()}@tlu.edu.vn`;
    const smokePassword = 'SmokeUser@123';
    let userCookieHeader = '';
    {
      const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: smokeEmail,
          fullName: 'Smoke Test User',
          password: smokePassword,
        }),
      });
      assert.equal(regRes.status, 201, `Expected 201 from register, got ${regRes.status}`);
      const regBody = await regRes.json();
      smokeUserId = regBody.user?.id;
      assert.ok(smokeUserId, 'Missing smoke user id from register response');

      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: smokeEmail,
          password: smokePassword,
        }),
      });
      assert.equal(loginRes.status, 200, `Expected 200 from user login, got ${loginRes.status}`);
      const userCookies = extractCookies(loginRes);
      assert.ok(userCookies.access_token, 'User login did not set access_token cookie');
      userCookieHeader = serializeCookies(userCookies);

      const audioRes = await fetch(`${BASE_URL}/assets/audio/ket-5/test-1-part-1.mp3`, {
        headers: { Cookie: userCookieHeader },
      });
      assert.equal(audioRes.status, 200, `Expected 200 for authenticated audio, got ${audioRes.status}`);
      const contentType = audioRes.headers.get('content-type') || '';
      assert.match(contentType, /audio\/mpeg/i, `Expected audio/mpeg, got ${contentType}`);
      await audioRes.arrayBuffer();

      logPass('Check 4', `Registered & logged in ${smokeEmail}; authenticated audio -> 200 (${contentType})`);
    }

    // 5. Heartbeat + Admin login + SSE presence stream
    {
      const hbRes = await fetch(`${BASE_URL}/api/auth/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userCookieHeader,
        },
        body: JSON.stringify({ currentPath: '/roadmap' }),
      });
      assert.equal(hbRes.status, 200, `Expected 200 from heartbeat, got ${hbRes.status}`);

      const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
        }),
      });
      assert.equal(adminLoginRes.status, 200, `Expected 200 from admin login, got ${adminLoginRes.status}`);
      const adminCookies = extractCookies(adminLoginRes);
      assert.ok(adminCookies.access_token, 'Admin login did not set access_token cookie');
      adminCookieHeader = serializeCookies(adminCookies);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let presencePayload = null;

      try {
        const sseRes = await fetch(`${BASE_URL}/api/admin/realtime/presence`, {
          headers: {
            Cookie: adminCookieHeader,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });
        assert.equal(sseRes.status, 200, `Expected 200 from SSE endpoint, got ${sseRes.status}`);
        const ct = sseRes.headers.get('content-type') || '';
        assert.match(ct, /text\/event-stream/i, `Expected text/event-stream, got ${ct}`);

        const reader = sseRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!presencePayload) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (line.startsWith('data:')) {
              const rawJson = line.slice(5).trim();
              if (!rawJson) continue;
              const parsed = JSON.parse(rawJson);
              if (typeof parsed.onlineCount === 'number') {
                presencePayload = parsed;
                break;
              }
            }
          }
        }
      } finally {
        clearTimeout(timeout);
        controller.abort();
      }

      assert.ok(presencePayload, 'Did not receive presence payload over SSE');
      assert.ok(
        presencePayload.onlineCount >= 1,
        `Expected onlineCount >= 1, got ${presencePayload.onlineCount}`
      );
      logPass(
        'Check 5',
        `Heartbeat + Admin SSE /api/admin/realtime/presence -> text/event-stream, onlineCount=${presencePayload.onlineCount}`
      );
    }

    // 6. Admin suspends smoke user -> user's next GET /api/auth/me returns 403
    {
      const suspendRes = await fetch(`${BASE_URL}/api/admin/users/${smokeUserId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookieHeader,
        },
        body: JSON.stringify({ status: 'SUSPENDED' }),
      });
      assert.equal(suspendRes.status, 200, `Expected 200 from suspend user, got ${suspendRes.status}`);

      const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
        headers: { Cookie: userCookieHeader },
      });
      assert.equal(meRes.status, 403, `Expected 403 for suspended user /api/auth/me, got ${meRes.status}`);
      logPass('Check 6', 'Admin suspended smoke user -> GET /api/auth/me returned 403');
    }

    // 7. Cleanup: Admin deletes smoke test user
    {
      const delRes = await fetch(`${BASE_URL}/api/admin/users/${smokeUserId}`, {
        method: 'DELETE',
        headers: { Cookie: adminCookieHeader },
      });
      assert.equal(delRes.status, 200, `Expected 200 from delete user, got ${delRes.status}`);
      cleanedUp = true;
      logPass('Check 7', `Admin deleted smoke test user (${smokeUserId}) cleanly`);
    }

    console.log('\nAll 7 E2E smoke checks PASSED!');
  } finally {
    if (smokeUserId && adminCookieHeader && !cleanedUp) {
      try {
        await fetch(`${BASE_URL}/api/admin/users/${smokeUserId}`, {
          method: 'DELETE',
          headers: { Cookie: adminCookieHeader },
        });
        console.log(`[CLEANUP] Deleted smoke user ${smokeUserId} after failure.`);
      } catch {
        // Ignore cleanup errors on exit
      }
    }
  }
}

run().catch((err) => {
  console.error('\n[FAIL] Smoke test failed:', err);
  process.exit(1);
});
