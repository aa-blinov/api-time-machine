// Pure cassette model and replay simulation. The browser shell fetches
// and renders; everything that decides what a replay means lives here so
// plain Node can test it.

let idCounter = 0;

export function pathOf(url) {
  const raw = String(url ?? '');
  try {
    return new URL(raw).pathname;
  } catch {
    return raw.split('?')[0] || '/';
  }
}

export function createEntry({ method = 'GET', url = '', status = 0, headers = {}, body = '', durationMs = 0, error = null } = {}) {
  idCounter += 1;
  const path = pathOf(url);
  return {
    id: `rec_${Date.now().toString(36)}_${idCounter}`,
    method: String(method).toUpperCase(),
    url: String(url),
    path,
    status: Number(status) || 0,
    headers: { ...headers },
    body: String(body ?? ''),
    durationMs: Math.round(durationMs) || 0,
    error: error ? String(error) : null,
    recordedAt: new Date().toISOString(),
  };
}

// Matches a path against a template where `:name` segments capture one
// path segment. Returns the params object on a match, null otherwise.
export function matchTemplate(pattern, path) {
  const wanted = String(pattern).split('?')[0].split('/').filter(Boolean);
  const actual = String(path).split('?')[0].split('/').filter(Boolean);
  if (wanted.length !== actual.length) return null;
  const params = {};
  for (let i = 0; i < wanted.length; i += 1) {
    const segment = wanted[i];
    if (segment.startsWith(':')) {
      params[segment.slice(1)] = actual[i];
    } else if (segment !== actual[i]) {
      return null;
    }
  }
  return params;
}

export function findEntry(entries, method, path) {
  const wantedMethod = String(method).toUpperCase();
  for (const entry of entries) {
    if (entry.method !== wantedMethod) continue;
    const params = matchTemplate(entry.path, path);
    if (params) return { entry, params };
  }
  return null;
}

export function planDelay(baseMs, jitterMs, rng = Math.random) {
  const base = Math.max(0, Number(baseMs) || 0);
  const jitter = Math.max(0, Number(jitterMs) || 0);
  return Math.round(base + rng() * jitter);
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function locateParent(obj, field) {
  const parts = String(field).split('.').filter(Boolean);
  if (!parts.length) return null;
  let parent = obj;
  for (const part of parts.slice(0, -1)) {
    if (!parent || typeof parent !== 'object' || !(part in parent)) return null;
    parent = parent[part];
  }
  return { parent, key: parts[parts.length - 1] };
}

function driftValue(value) {
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'string') {
    const asNumber = Number(value);
    return value.trim() !== '' && Number.isFinite(asNumber) ? asNumber : value;
  }
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return value;
}

// Applies one contract drift to a JSON body. Unknown fields and non-JSON
// bodies pass through untouched: a drift that cannot apply must not
// corrupt the recording it was asked to break.
export function applyContract(body, drift) {
  if (!drift || !drift.mode || !drift.field) return body;
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return body;
  }
  if (!parsed || typeof parsed !== 'object') return body;
  const located = locateParent(parsed, drift.field);
  if (!located || !(located.key in located.parent)) return body;
  const { parent, key } = located;
  if (drift.mode === 'drop-field') {
    delete parent[key];
  } else if (drift.mode === 'rename-field') {
    const to = String(drift.to || '').trim();
    if (!to || to === key) return body;
    parent[to] = parent[key];
    delete parent[key];
  } else if (drift.mode === 'change-type') {
    parent[key] = driftValue(parent[key]);
  } else {
    return body;
  }
  return JSON.stringify(parsed, null, 2);
}

export class SimulatedFailure extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'SimulatedFailure';
    this.kind = kind; // 'offline' | 'network' | 'recorded'
  }
}

// Replays one entry under the given simulation options. Resolves with the
// response the client would see, or throws SimulatedFailure for the
// outage simulations. HTTP-error simulation resolves: a 500 is a valid
// response, unlike a dropped connection.
export async function simulate(entry, options = {}) {
  const {
    delayMs = 0,
    jitterMs = 0,
    failure = 'none',
    errorStatus = 500,
    contract = null,
    rng = Math.random,
  } = options;
  const started = Date.now();
  await sleep(planDelay(delayMs, jitterMs, rng));

  if (failure === 'offline') {
    throw new SimulatedFailure('offline', 'Simulated offline: the network is gone.');
  }
  if (failure === 'network') {
    throw new SimulatedFailure('network', 'Simulated network drop: connection reset by peer.');
  }
  if (entry.error || entry.status === 0) {
    throw new SimulatedFailure('recorded', entry.error || 'Recorded attempt failed with no response.');
  }
  if (failure === 'http') {
    const status = Number(errorStatus) || 500;
    return {
      status,
      headers: { 'content-type': 'application/json', 'x-time-machine': 'simulated-error' },
      body: JSON.stringify({ error: `Simulated ${status} from the time machine` }, null, 2),
      durationMs: Date.now() - started,
    };
  }
  return {
    status: entry.status,
    headers: { ...entry.headers, 'x-time-machine': 'replayed' },
    body: applyContract(entry.body, contract),
    durationMs: Date.now() - started,
  };
}

export function serializeCassette(entries, { name = 'cassette', exportedAt = new Date().toISOString() } = {}) {
  return JSON.stringify({ app: 'api-time-machine', version: 1, exportedAt, name, entries }, null, 2);
}

export function parseCassette(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Cassette is not valid JSON.');
  }
  if (!parsed || parsed.app !== 'api-time-machine') {
    throw new Error('Not an API Time Machine cassette.');
  }
  if (parsed.version !== 1) {
    throw new Error(`Unsupported cassette version ${parsed.version}.`);
  }
  if (!Array.isArray(parsed.entries)) {
    throw new Error('Cassette has no entries array.');
  }
  return parsed.entries.map((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new Error(`Entry ${i + 1} is not an object.`);
    const entry = createEntry({
      method: raw.method || 'GET',
      url: raw.url || raw.path || '/',
      status: raw.status ?? 0,
      headers: raw.headers && typeof raw.headers === 'object' ? raw.headers : {},
      body: typeof raw.body === 'string' ? raw.body : JSON.stringify(raw.body ?? ''),
      durationMs: raw.durationMs ?? 0,
      error: raw.error ?? null,
    });
    entry.id = typeof raw.id === 'string' && raw.id ? raw.id : entry.id;
    entry.recordedAt = typeof raw.recordedAt === 'string' ? raw.recordedAt : entry.recordedAt;
    return entry;
  });
}

export function summarize(entries) {
  let bytes = 0;
  let errors = 0;
  for (const entry of entries) {
    bytes += entry.body.length;
    if (entry.status >= 400 || entry.status === 0) errors += 1;
  }
  return { count: entries.length, errors, bytes };
}

export function seedTape() {
  const mk = (data) => createEntry(data);
  return [
    mk({
      method: 'GET',
      url: 'https://api.example.dev/v1/users/42',
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 42, name: 'Ada Lovelace', role: 'admin', active: true }, null, 2),
      durationMs: 84,
    }),
    mk({
      method: 'POST',
      url: 'https://api.example.dev/v1/orders',
      status: 201,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId: 'ord_9042', total: 129.5, currency: 'EUR', status: 'created' }, null, 2),
      durationMs: 212,
    }),
    mk({
      method: 'GET',
      url: 'https://api.example.dev/v1/status',
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ok: true, version: '2.4.1', uptimeSec: 86400 }, null, 2),
      durationMs: 31,
    }),
  ];
}
