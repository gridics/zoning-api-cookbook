import { checkParcelSelection } from './zoning-selection.mjs';
import { projectZoning, ZONING_GROUPS } from './zoning-projection.mjs';

const PUBLIC_ORIGIN = 'https://api.gridics.com';
const MAX_REQUEST_BYTES = 2 * 1024;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const messages = {
  400: 'Select a property with a canonical parcel and county ID.',
  401: 'Check the server-side Gridics API key.',
  403: 'Check the plan and entitled county for the requested zoning groups.',
  404: 'No accessible parcel was found for this selection.',
  405: 'Use POST for parcel zoning.',
  408: 'The request timed out.',
  413: 'The request is too large.',
  415: 'Send a JSON request.',
  422: 'The parcel selection or requested zoning groups are invalid.',
  429: 'Gridics quota or rate limit reached. Try again later.',
  502: 'The zoning API returned an unexpected response.',
  503: 'The zoning API or server configuration is unavailable.',
  504: 'The zoning API timed out.',
};

class RequestError extends Error {
  constructor(status) { super(messages[status] ?? messages[502]); this.status = status; }
}

// This is an example for use on the developer's own computer. Do not mount it
// on a public host without your application's own user authorization, quotas,
// and rate limiting; the server-side credential is the owning account's key.
function localRequest(req) {
  try {
    const host = new URL(`http://${req.headers.host}`);
    const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    return loopback && localHosts.has(host.hostname) &&
      (!req.headers.origin || req.headers.origin === host.origin) && req.headers['sec-fetch-site'] !== 'cross-site';
  } catch { return false; }
}

function send(res, status, payload) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
  res.end(JSON.stringify(payload));
}

function readRequest(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    req.resume(); throw new RequestError(415);
  }
  if (Number(req.headers['content-length']) > MAX_REQUEST_BYTES) {
    req.resume(); throw new RequestError(413);
  }
  return new Promise((resolve, reject) => {
    let size = 0; let settled = false;
    const chunks = [];
    const timer = setTimeout(() => finish(new RequestError(408)), 5000);
    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.removeListener('data', data);
      req.removeListener('end', end);
      req.removeListener('error', failed);
      req.removeListener('aborted', failed);
      if (error) { req.once('error', () => {}); req.resume(); reject(error); }
      else {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(new RequestError(400)); }
      }
    }
    function data(chunk) {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) finish(new RequestError(413));
      else chunks.push(chunk);
    }
    function end() { finish(); }
    function failed() { finish(new RequestError(400)); }
    req.on('data', data); req.on('end', end); req.on('error', failed); req.on('aborted', failed);
  });
}

async function readResponse(response) {
  if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel(); throw new RequestError(502);
  }
  if (!response.body) throw new RequestError(502);
  const reader = response.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) { await reader.cancel(); throw new RequestError(502); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString('utf8'));
  } finally { reader.releaseLock(); }
}

export function createZoningMiddleware({ apiKey, fetcher = fetch } = {}) {
  return async (req, res, next) => {
    if (req.url !== '/api/zoning') return next();
    const disconnected = new AbortController();
    res.once('close', () => { if (!res.writableEnded) disconnected.abort(); });
    try {
      if (!localRequest(req)) throw new RequestError(403);
      if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); throw new RequestError(405); }
      const selection = await readRequest(req);
      let selected;
      try { selected = checkParcelSelection(selection); } catch { throw new RequestError(400); }
      if (!apiKey || typeof apiKey !== 'string' || apiKey === 'replace_with_your_api_key' || /[\s\u0000-\u001f\u007f]/u.test(apiKey)) throw new RequestError(503);
      const { parcel_id, place_id, unit_system } = selected;
      const url = new URL(`/v2/parcels/${encodeURIComponent(parcel_id)}`, PUBLIC_ORIGIN);
      url.searchParams.set('place_id', place_id);
      url.searchParams.set('response_profile', 'expanded');
      url.searchParams.set('unit_system', unit_system);
      for (const group of ZONING_GROUPS) url.searchParams.append('include', group);
      const timeout = AbortSignal.timeout(10000);
      let projected;
      try {
        // Exactly one request with no redirect or retry. Never accept a URL or
        // unrestricted include list supplied by the browser.
        const response = await fetcher(url, { method: 'GET', redirect: 'error',
          headers: { 'x-api-key': apiKey, Accept: 'application/json' },
          signal: AbortSignal.any([disconnected.signal, timeout]) });
        if (!response.ok) {
          await response.body?.cancel();
          throw new RequestError([401, 403, 404, 422, 429, 503].includes(response.status) ? response.status : 502);
        }
        projected = projectZoning(await readResponse(response), selected);
      } catch (error) {
        if (error instanceof RequestError) throw error;
        throw new RequestError(timeout.aborted ? 504 : 502);
      }
      send(res, 200, projected);
    } catch (error) {
      const status = error instanceof RequestError ? error.status : 502;
      // Never send or log provider response bodies, headers, keys or stack traces.
      req.resume();
      send(res, status, { error: messages[status] });
    }
  };
}
