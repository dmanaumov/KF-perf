const crypto = require('crypto');
const config = require('./config');
const settings = require('./settings');
const db = require('./db');
const { request } = require('./http');

const norm = (v) => String(v || '').trim();
const lower = (v) => norm(v).toLowerCase();
function portalLog(level, event, data) {
  const line = `[sales] ${event} ${JSON.stringify(data)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
function summarizeLead(payload) {
  if (!payload) return {};
  return {
    externalId: payload.externalId,
    source: payload.source,
    platform: payload.platform,
    stage: payload.stage,
    company: payload.company,
    contact: payload.contact,
    email: payload.email,
    phone: payload.phone,
  };
}
const dateStr = (v) => {
  if (!v) return undefined;
  const s = String(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return s;
};

function hashId(seed) {
  return `perf-${crypto.createHash('sha1').update(String(seed)).digest('hex').slice(0, 20)}`;
}

function pick(obj, keys) {
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  return undefined;
}

function leadPayload(lead, { project, sheetKey, rowNo }) {
  const ext = pick(lead, ['externalId', 'external_id', 'id', 'lead_id']) || hashId(`${sheetKey}|${rowNo}`);
  const prepared = !!(lead && (lead.externalId || lead.company || lead.contact || lead.email || lead.phone || lead.utm || lead.meta));
  const utm = prepared ? (lead.utm || {}) : {};
  const meta = prepared ? (lead.meta || {}) : {};
  if (!prepared) {
    ['source', 'medium', 'campaign', 'content', 'term'].forEach((k) => {
      const v = pick(lead, [`utm_${k}`, `utm${k}`, `utm:${k}`]);
      if (v !== undefined && v !== null && String(v).trim() !== '') utm[k] = String(v);
    });
    ['ad_id', 'campaign_id', 'adset_id', 'form_id'].forEach((k) => {
      const v = pick(lead, [k]);
      if (v !== undefined && v !== null && String(v).trim() !== '') meta[k] = String(v);
    });
  }
  return {
    externalId: String(ext),
    company: norm(lead.company || project.client_name || project.name),
    contact: norm(lead.contact),
    email: norm(lead.email),
    phone: norm(lead.phone),
    source: norm(lead.source || lead.platform_label || lead.platform || 'Unknown'),
    platform: norm(lead.platform || 'other'),
    project: norm(lead.project || project.name || 'Performance'),
    stage: norm(lead.stage || 'new') || 'new',
    ...(lead.value !== undefined && lead.value !== null && String(lead.value).trim() !== '' ? { value: Number(lead.value) || 0 } : {}),
    ...(lead.nextAction ? { nextAction: norm(lead.nextAction) } : {}),
    ...(lead.nextActionAt ? { nextActionAt: dateStr(lead.nextActionAt) } : {}),
    ...(Object.keys(utm).length ? { utm } : {}),
    ...(Object.keys(meta).length ? { meta } : {}),
  };
}

async function pushLead(payload) {
  const baseUrl = settings.get('SALES_PORTAL_URL') || config.salesPortalUrl;
  const apiKey = settings.get('SALES_PORTAL_API_KEY') || config.salesPortalApiKey;
  if (!baseUrl || !apiKey) {
    portalLog('warn', 'ingest-skip', { reason: 'missing-config', baseUrl: !!baseUrl, apiKey: !!apiKey, lead: summarizeLead(payload) });
    return { skipped: true };
  }
  const res = await request(`${baseUrl}/api/ingest/leads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': apiKey,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch (e) { body = { raw: text }; }
  portalLog(res.ok ? 'log' : 'error', 'ingest-response', {
    url: `${baseUrl}/api/ingest/leads`,
    status: res.status,
    ok: res.ok,
    lead: summarizeLead(payload),
    response: body,
    raw: text,
  });
  return { status: res.status, ok: res.ok, body };
}

async function pushLeads(project, leads, { sheetKey = '' } = {}) {
  if (!Array.isArray(leads) || !leads.length) return { sent: 0, created: 0, updated: 0, skipped: true };
  const baseUrl = settings.get('SALES_PORTAL_URL') || config.salesPortalUrl;
  const apiKey = settings.get('SALES_PORTAL_API_KEY') || config.salesPortalApiKey;
  if (!baseUrl || !apiKey) {
    portalLog('warn', 'bulk-skip', { reason: 'missing-config', baseUrl: !!baseUrl, apiKey: !!apiKey, projectId: project.id });
    return { sent: 0, created: 0, updated: 0, skipped: true };
  }
  const out = { sent: 0, created: 0, updated: 0, errors: [] };
  for (let i = 0; i < leads.length; i++) {
    const payload = leadPayload(leads[i], { project, sheetKey, rowNo: i + 1 });
    try {
      const r = await pushLead(payload);
      out.sent++;
      if (r && r.ok && r.status === 201) out.created++;
      else if (r && r.ok && r.status === 200) out.updated++;
      await logAttempt(project.id, payload, r, { sheetKey, status: r.ok ? (r.status === 201 ? 'created' : 'updated') : 'error', error: r.ok ? null : (r.body && (r.body.message || r.body.error)) || `HTTP ${r.status}` });
    } catch (err) {
      await logAttempt(project.id, payload, null, { sheetKey, status: 'error', error: err.message });
      out.errors.push({ externalId: payload.externalId, error: err.message });
    }
  }
  return out;
}

async function listLogs(projectId, limit = 50) {
  return db.all(
    `SELECT id, project_id, external_id, sheet_key, status, http_status, error, payload, response, created_at
       FROM lead_push_log WHERE project_id=$1 ORDER BY id DESC LIMIT $2`,
    [projectId, Math.max(1, Math.min(200, limit))]
  );
}

async function logAttempt(projectId, payload, result, { sheetKey = null, status = null, error = null } = {}) {
  const httpStatus = result && typeof result.status === 'number' ? result.status : 0;
  await db.q(
    `INSERT INTO lead_push_log (project_id, external_id, sheet_key, status, http_status, payload, response, error)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [projectId, payload.externalId, sheetKey, status || (error ? 'error' : 'sent'), httpStatus, payload, result && result.body ? result.body : null, error]
  );
}

module.exports = { pushLeads, leadPayload, pushLead, listLogs, logAttempt };
