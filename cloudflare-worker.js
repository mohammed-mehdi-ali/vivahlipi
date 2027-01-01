import { env } from 'cloudflare:workers';

globalThis[Symbol.for('vivahlipi.cloudflare')] = env;
for (const key of ['CONTACT_ADMIN_TOKEN','ENQUIRY_EMAIL','FORMSPREE_FORM_ID','ENQUIRY_FROM','RESEND_API_KEY']) {
  if (env[key]) process.env[key] = env[key];
}
const { handleRequest, retryPendingEnquiries } = await import('./server.js');

export default {
  async fetch(request, bindings) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && !['localhost','127.0.0.1'].includes(url.hostname)) {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 308);
    }
    const dynamic = /^\/(?:api|media|design-art)(?:\/|$)/.test(url.pathname);
    if (!dynamic) {
      if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405});
      if (/^\/i\/[A-Za-z0-9_-]{16}\/?$/.test(url.pathname) || /^\/design\/[a-z0-9-]{1,60}\/?$/.test(url.pathname)) {
        // The assets binding redirects /index.html to /. Fetch the canonical
        // root internally so the browser keeps the original design or invite URL.
        url.pathname = '/';
        return bindings.ASSETS.fetch(new Request(url, request));
      }
      return bindings.ASSETS.fetch(request);
    }
    const headers = Object.fromEntries(request.headers.entries());
    headers.host = url.host;
    const req = {
      method:request.method, url:url.pathname + url.search, headers, protocol:url.protocol,
      socket:{remoteAddress:request.headers.get('cf-connecting-ip') || 'local'},
      async *[Symbol.asyncIterator]() {
        if (!request.body) return;
        const reader = request.body.getReader(); let total = 0;
        try {
          while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > 8000000) throw Object.assign(new Error('Request is too large.'), {status:413});
            yield Buffer.from(value);
          }
        } finally { await reader.cancel().catch(() => {}); }
      }
    };
    const responseHeaders = new Headers(); let status = 200, body;
    const res = {
      setHeader(key, value) { responseHeaders.set(key, value); },
      writeHead(code, values={}) { status = code; for (const [k,v] of Object.entries(values)) responseHeaders.set(k,v); },
      end(value) { body = value; }
    };
    await handleRequest(req, res);
    return new Response(request.method === 'HEAD' ? null : body ?? null, {status, headers:responseHeaders});
  },
  async scheduled(_event, bindings) {
    await bindings.DB.prepare('DELETE FROM rate_limits WHERE expires < ?').bind(Date.now()).run();
    await retryPendingEnquiries();
  }
};
