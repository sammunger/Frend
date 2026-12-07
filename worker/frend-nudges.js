// Frend nudges: a tiny server that sends Frend's gentle daily notifications.
// It never sees names or notes. It only knows your time zone, your time windows,
// and which days have a nudge waiting. Frend on your phone writes the words.

const VAPID_SUB = 'https://sammunger.github.io/Frend/';
const ORIGINS = ['https://sammunger.github.io', 'http://localhost:8765'];
// Room for you and your friends' phones, and no more, so no one else can fill up the free storage.
const MAX_DEVICES = 30, MAX_BACKUPS = 40, MAX_BACKUP_CHARS = 4000000;
// If Frend hasn't been opened for a while, a gentle weekly nudge, for up to 12 weeks.
const LAPSED_WEEKS = 12;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, app: 'frend-nudges', key: (await keys(env)).pub });
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    let b;
    try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
    /* Encrypted backups. Frend encrypts on the phone with a passphrase only you know; this server
       only ever holds scrambled text it cannot read, stored under a code derived from that passphrase. */
    if (url.pathname.startsWith('/backup/')) {
      if (!b || typeof b.k !== 'string' || !/^[a-f0-9]{64}$/.test(b.k)) return json({ error: 'bad key' }, 400);
      const bk = 'b:' + b.k;
      if (url.pathname === '/backup/put') {
        if (typeof b.data !== 'string' || !b.data.length || b.data.length > MAX_BACKUP_CHARS) return json({ error: 'bad backup' }, 400);
        const had = await env.NUDGES.getWithMetadata(bk);
        const exists = had && had.value != null, m = (had && had.metadata) || {};
        if (!exists && (await count(env, 'b:')) >= MAX_BACKUPS) return json({ error: 'full' }, 403);
        // Two devices sharing one backup: don't let an older copy quietly replace a newer one from another device.
        if (exists && !b.force && m.dev && b.dev && m.dev !== b.dev && (m.at || 0) > (Number(b.base) || 0)) return json({ error: 'newer', at: m.at }, 409);
        const at = Date.now();
        await env.NUDGES.put(bk, b.data, { metadata: { at, dev: typeof b.dev === 'string' ? b.dev.slice(0, 32) : '' } });
        return json({ ok: true, at });
      }
      if (url.pathname === '/backup/get') {
        const r = await env.NUDGES.getWithMetadata(bk);
        if (!r || r.value == null) return json({ error: 'not found' }, 404);
        return json({ ok: true, data: r.value, at: r.metadata && r.metadata.at });
      }
      if (url.pathname === '/backup/del') { await env.NUDGES.delete(bk); return json({ ok: true }); }
      return json({ error: 'not found' }, 404);
    }
    if (!b || typeof b.id !== 'string' || !/^[a-z0-9]{16,64}$/i.test(b.id)) return json({ error: 'bad id' }, 400);
    const key = 'u:' + b.id;
    if (url.pathname === '/save') {
      const sub = b.sub;
      if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'bad subscription' }, 400);
      if (typeof b.tz !== 'string' || !validTz(b.tz)) return json({ error: 'bad time zone' }, 400);
      const old = await env.NUDGES.get(key, 'json');
      if (!old && (await count(env, 'u:')) >= MAX_DEVICES) return json({ error: 'full' }, 403);
      const days = {};
      for (const [d, v] of Object.entries(b.days || {}).slice(0, 40)) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) days[d] = { m: !!(v && v.m), e: !!(v && v.e) };
      const rec = {
        sub: { endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } },
        tz: b.tz,
        win: { m: win(b.win && b.win.m, [450, 570]), e: win(b.win && b.win.e, [1050, 1200]) },
        days,
        until: Object.keys(days).sort().pop() || '',
        sent: old && old.sent && old.sub && old.sub.endpoint === sub.endpoint ? old.sent : {},
        saved: Date.now(),
      };
      await env.NUDGES.put(key, JSON.stringify(rec));
      return json({ ok: true });
    }
    if (url.pathname === '/remove') {
      await env.NUDGES.delete(key);
      return json({ ok: true });
    }
    if (url.pathname === '/test') {
      const rec = await env.NUDGES.get(key, 'json');
      if (!rec) return json({ error: 'not found' }, 404);
      const r = await push(rec.sub, { slot: 'test' }, env);
      return json({ ok: r.ok, status: r.status });
    }
    return json({ error: 'not found' }, 404);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env, event.scheduledTime || Date.now()));
  },
};

async function run(env, now) {
  let cursor;
  do {
    const page = await env.NUDGES.list({ prefix: 'u:', cursor });
    for (const k of page.keys) {
      try { await check(env, k.name, now); } catch (e) { console.log('nudge error', k.name, String(e)); }
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
}

async function check(env, key, now) {
  const rec = await env.NUDGES.get(key, 'json');
  if (!rec) return;
  const { date, mins } = localNow(rec.tz, now);
  let day = rec.days && rec.days[date];
  // Past the last planned day: Frend hasn't been opened in a while. One gentle morning nudge a week.
  if (!day && rec.until && date > rec.until && now - (rec.saved || 0) < LAPSED_WEEKS * 7 * 864e5 && daysBetween(rec.until, date) % 7 === 0) day = { m: true, e: false };
  if (!day) return;
  let changed = false;
  for (const slot of ['m', 'e']) {
    if (!day[slot]) continue;
    const sent = (rec.sent || {})[date] || '';
    if (sent.includes(slot)) continue;
    const [a, b] = rec.win[slot];
    const at = a + (hash(key + date + slot) % Math.max(1, b - a));
    if (mins < at || mins > b + 60) continue;
    const r = await push(rec.sub, { slot, date }, env);
    if (r.status === 404 || r.status === 410) { await env.NUDGES.delete(key); return; }
    rec.sent = rec.sent || {};
    rec.sent[date] = sent + slot;
    changed = true;
  }
  if (changed) {
    for (const d of Object.keys(rec.sent)) if (d < addDays(date, -3)) delete rec.sent[d];
    for (const d of Object.keys(rec.days)) if (d < addDays(date, -1)) delete rec.days[d];
    await env.NUDGES.put(key, JSON.stringify(rec));
  }
}

/* The server makes its own signing keys the first time it runs, and keeps them in its storage. */
async function keys(env) {
  const k = await env.NUDGES.get('vapid', 'json');
  if (k) return k;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = b64u(await crypto.subtle.exportKey('raw', pair.publicKey));
  const out = { d: jwk.d, x: jwk.x, y: jwk.y, pub };
  await env.NUDGES.put('vapid', JSON.stringify(out));
  return out;
}

/* ---------- helpers ---------- */
function validTz(tz) { try { new Intl.DateTimeFormat('en-AU', { timeZone: tz }); return true; } catch { return false; } }
function win(v, def) {
  if (!Array.isArray(v) || v.length !== 2) return def;
  const a = Math.round(Number(v[0])), b = Math.round(Number(v[1]));
  return a >= 0 && b <= 1440 && b - a >= 30 ? [a, b] : def;
}
function localNow(tz, t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { date: p.year + '-' + p.month + '-' + p.day, mins: Number(p.hour) * 60 + Number(p.minute) };
}
async function count(env, prefix) {
  let n = 0, cursor;
  do { const p = await env.NUDGES.list({ prefix, cursor }); n += p.keys.length; cursor = p.list_complete ? null : p.cursor; } while (cursor && n < 1000);
  return n;
}
function daysBetween(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function addDays(d, n) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

/* Web Push: VAPID signature (RFC 8292) and aes128gcm payload encryption (RFC 8291). */
async function push(sub, payload, env) {
  const vk = await keys(env);
  const endpoint = new URL(sub.endpoint);
  const jwtHead = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const jwtBody = b64u(enc.encode(JSON.stringify({ aud: endpoint.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: VAPID_SUB })));
  const signKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: vk.d, x: vk.x, y: vk.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, enc.encode(jwtHead + '.' + jwtBody));
  const jwt = jwtHead + '.' + jwtBody + '.' + b64u(sig);

  const uaPublic = unb64u(sub.keys.p256dh), authSecret = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, cat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc.encode(JSON.stringify(payload)), new Uint8Array([2]))));
  const body = cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic, ct);

  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      'Authorization': 'vapid t=' + jwt + ', k=' + vk.pub,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': '5400',
      'Urgency': 'normal',
    },
    body,
  });
}
