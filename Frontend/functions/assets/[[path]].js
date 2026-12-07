/**
 * Cloudflare Pages Function: same-origin proxy for /assets/* -> Render Backend.
 * Render verifies the user's auth cookie and responds with 302 redirect to Cloudflare R2.
 */
export async function onRequest(context) {
  const { request, env } = context;
  const backendBase = (env.BACKEND_URL || '').trim().replace(/\/+$/, '');

  if (!backendBase) {
    return new Response('BACKEND_URL not configured', { status: 500 });
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  headers.delete('host');

  return fetch(targetUrl, {
    method: request.method,
    headers,
    redirect: 'manual',
  });
}
