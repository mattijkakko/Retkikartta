// retkikartta-proxy: keeps routing API keys out of the browser bundle.
//
// Endpoints (POST, JSON):
//   /route/ors  body { coordinates: [[lng, lat], ...] }  -> OpenRouteService foot-hiking GeoJSON
//   /route/gh   body { points: [[lng, lat], ...] }       -> GraphHopper foot route (unencoded points)
//
// Only these two fixed upstream calls are possible, so the worker can't be
// used as a general proxy. The app has no login, so abuse is limited with
// CORS (browsers) and per-IP rate limiting (everything else); the upstream
// free-tier quotas are the final cap.

const MAX_POINTS = { ors: 50, gh: 5 }; // the app chunks GraphHopper requests to 5 points

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(data, status, cors) {
  return new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Returns a cleaned [[lng, lat], ...] array, or null if invalid.
function parsePoints(value, max) {
  if (!Array.isArray(value) || value.length < 2 || value.length > max) return null;
  const out = [];
  for (const p of value) {
    if (!Array.isArray(p) || p.length < 2) return null;
    const [lng, lat] = p.map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
    out.push([+lng.toFixed(6), +lat.toFixed(6)]);
  }
  return out;
}

async function forward(url, init, cors) {
  let r;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(12000) });
  } catch (e) {
    console.error('Upstream request failed', url.split('?')[0], e);
    return json({ error: 'Reitityspalvelu ei vastannut' }, 502, cors);
  }
  const text = await r.text();
  if (!r.ok) {
    // Don't echo upstream bodies blindly (they may contain request details);
    // keep the status so the app can fall back to the other router.
    console.error('Upstream error', url.split('?')[0], r.status, text.slice(0, 500));
    return json({ error: 'Reititys epäonnistui', status: r.status }, r.status === 429 ? 429 : 502, cors);
  }
  return json(text, 200, cors);
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'Metodia ei tueta' }, 405, cors);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.RATE_LIMITER.limit({ key: ip });
    if (!success) return json({ error: 'Liian monta pyyntöä, yritä hetken päästä' }, 429, cors);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Virheellinen pyyntö' }, 400, cors);
    }

    const { pathname } = new URL(request.url);

    if (pathname === '/route/ors') {
      if (!env.ORS_KEY) return json({ error: 'Palvelin on konfiguroitu väärin' }, 500, cors);
      const coordinates = parsePoints(body?.coordinates, MAX_POINTS.ors);
      if (!coordinates) return json({ error: 'Virheelliset koordinaatit' }, 400, cors);
      return forward('https://api.heigit.org/openrouteservice/v2/directions/foot-hiking/geojson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': env.ORS_KEY },
        body: JSON.stringify({ coordinates }),
      }, cors);
    }

    if (pathname === '/route/gh') {
      if (!env.GH_KEY) return json({ error: 'Palvelin on konfiguroitu väärin' }, 500, cors);
      const points = parsePoints(body?.points, MAX_POINTS.gh);
      if (!points) return json({ error: 'Virheelliset koordinaatit' }, 400, cors);
      return forward(`https://graphhopper.com/api/1/route?key=${encodeURIComponent(env.GH_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: 'foot', points, points_encoded: false }),
      }, cors);
    }

    return json({ error: 'Ei löydy' }, 404, cors);
  },
};
