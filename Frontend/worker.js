/**
 * Cloudflare Worker entry point for TLU B1 Web (User SPA + Admin SPA + Backend Proxy).
 * - /api/* and /assets/* -> proxied to Render Backend (same-origin cookies + SSE + R2 audio redirect)
 * - /admin/* -> Admin SPA static assets + SPA fallback with noindex/no-store headers
 * - /* -> User SPA static assets + SPA fallback
 */
async function proxyToBackend(request, env, stripCookieDomain = false) {
  const backendBase = (env.BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!backendBase) {
    return new Response(
      JSON.stringify({
        error: {
          code: 'MISSING_BACKEND_URL',
          message: 'BACKEND_URL environment variable is not configured.',
        },
      }),
      { status: 500, headers: { 'content-type': 'application/json' } }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
  }

  const upstream = await fetch(targetUrl, init);
  if (!stripCookieDomain) {
    return upstream;
  }

  const responseHeaders = new Headers(upstream.headers);
  if (typeof upstream.headers.getSetCookie === 'function') {
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length > 0) {
      responseHeaders.delete('set-cookie');
      for (const cookie of cookies) {
        responseHeaders.append('set-cookie', cookie.replace(/;\s*Domain=[^;]+/gi, ''));
      }
    }
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

function addAdminSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      return proxyToBackend(request, env, true);
    }

    if (pathname.startsWith('/assets/audio/') || pathname.startsWith('/assets/images/')) {
      return proxyToBackend(request, env, false);
    }

    if (pathname === '/admin') {
      return Response.redirect(`${url.origin}/admin/`, 301);
    }

    if (pathname.startsWith('/admin/')) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) {
        return addAdminSecurityHeaders(assetResponse);
      }
      const fallbackUrl = new URL('/admin/index.html', url.origin);
      const fallback = await env.ASSETS.fetch(new Request(fallbackUrl, request));
      return addAdminSecurityHeaders(fallback);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return assetResponse;
    }

    const fallbackUrl = new URL('/index.html', url.origin);
    return env.ASSETS.fetch(new Request(fallbackUrl, request));
  },
};
