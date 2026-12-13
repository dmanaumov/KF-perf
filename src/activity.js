const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const { request } = require('./http');

const MAX_BATCH = 100;
let flushing = false;
let timer = null;

const EVENT_RULES = new Map([
  ['POST /projects', { module: 'projects', action: 'project.created', entity: 'project' }],
  ['PUT /projects/:pid', { module: 'projects', action: 'project.settings_updated', entity: 'project' }],
  ['DELETE /projects/:pid', { module: 'projects', action: 'project.deleted', entity: 'project' }],
  ['POST /projects/:pid/client-link', { module: 'reports', entity: 'report', clientLink: true }],
  ['PUT /projects/:pid/plans', { module: 'campaigns', action: 'budget.changed', entity: 'project' }],
  ['POST /projects/:pid/payments', { module: 'campaigns', action: 'budget.payment_added', entity: 'project' }],
  ['PUT /projects/:pid/payments/:payid', { module: 'campaigns', action: 'budget.payment_updated', entity: 'project' }],
  ['DELETE /projects/:pid/payments/:payid', { module: 'campaigns', action: 'budget.payment_deleted', entity: 'project' }],
  ['POST /projects/:pid/integrations', { module: 'campaigns', action: 'integration.connected', entity: 'integration' }],
  ['PUT /projects/:pid/integrations/:iid', { module: 'campaigns', action: 'integration.settings_updated', entity: 'integration' }],
  ['DELETE /projects/:pid/integrations/:iid', { module: 'campaigns', action: 'integration.disconnected', entity: 'integration' }],
  ['POST /projects/:pid/integrations/:iid/test', { module: 'campaigns', action: 'integration.tested', entity: 'integration', requireOk: true }],
  ['POST /projects/:pid/integrations/:iid/sync', { module: 'campaigns', action: 'data.refresh_requested', entity: 'integration', requireOk: true }],
  ['POST /projects/:pid/integrations/:iid/import', { module: 'campaigns', action: 'data.imported', entity: 'integration' }],
  ['POST /projects/:pid/integrations/:iid/manual', { module: 'campaigns', action: 'data.manually_entered', entity: 'integration' }],
  ['PUT /projects/:pid/sheets', { module: 'leads', action: 'lead_sources.settings_updated', entity: 'project' }],
  ['PUT /projects/:pid/sheets/mapping', { module: 'leads', action: 'lead.field_mapping_updated', entity: 'project' }],
  ['POST /projects/:pid/sheets/test-lead-push', { module: 'leads', action: 'lead.test_push', entity: 'project', requireOk: true }],
  ['POST /tasks', { module: 'tasks', action: 'task.created', entity: 'task' }],
  ['PUT /tasks/:id', { module: 'tasks', entity: 'task', taskUpdate: true }],
  ['DELETE /tasks/:id', { module: 'tasks', action: 'task.deleted', entity: 'task' }],
  ['POST /projects/:pid/changelog', { module: 'projects', action: 'project.update_logged', entity: 'project' }],
  ['DELETE /projects/:pid/changelog/:cid', { module: 'projects', action: 'project.update_removed', entity: 'project' }],
  ['PUT /projects/:pid/secrets', { module: 'projects', action: 'project.private_notes_updated', entity: 'project' }],
  ['POST /projects/:pid/seo/keywords', { module: 'seo', action: 'seo.keywords_added', entity: 'project' }],
  ['PUT /projects/:pid/seo/keywords/:kid', { module: 'seo', action: 'seo.settings_updated', entity: 'project' }],
  ['DELETE /projects/:pid/seo/keywords/:kid', { module: 'seo', action: 'seo.keyword_removed', entity: 'project' }],
  ['POST /projects/:pid/seo/check', { module: 'seo', action: 'seo.check_requested', entity: 'project' }],
  ['POST /projects/:pid/seo/import', { module: 'seo', action: 'seo.positions_imported', entity: 'project' }],
  ['POST /projects/:pid/geo/prompts', { module: 'geo', action: 'geo.prompts_added', entity: 'project' }],
  ['PUT /projects/:pid/geo/prompts/:gid', { module: 'geo', action: 'geo.settings_updated', entity: 'project' }],
  ['DELETE /projects/:pid/geo/prompts/:gid', { module: 'geo', action: 'geo.prompt_removed', entity: 'project' }],
  ['POST /projects/:pid/geo/check', { module: 'geo', action: 'geo.check_requested', entity: 'project' }],
  ['PUT /settings', { module: 'settings', action: 'settings.updated' }],
  ['POST /settings/test/:service', { module: 'settings', action: 'settings.tested', entity: 'integration', requireOk: true }],
  ['PUT /users/:id', { module: 'team', action: 'team.role_changed', entity: 'user' }],
]);

const truncate = (v, max) => String(v || '').trim().slice(0, max);
const idString = (v) => (v === null || v === undefined || v === '' ? undefined : String(v));

function eventForRequest(req, taskBefore = null) {
  const path = req.route && req.route.path;
  const rule = EVENT_RULES.get(`${req.method} ${path || ''}`);
  if (!rule) return [];
  const result = resBody(req);
  if (rule.requireOk && result && result.ok === false) return [];

  let action = rule.action;
  let entityId = req.params.iid || req.params.payid || req.params.kid || req.params.gid || req.params.id || req.params.service;
  let entityLabel = '';
  let projectId = (req.project && req.project.id) || (req.body && req.body.project_id) || null;
  let projectName = (req.project && req.project.name) || '';
  const entityType = rule.entity;
  const makeEvent = (eventAction) => ({
    module: rule.module,
    action: eventAction,
    entity_type: entityType,
    entity_id: idString(entityId),
    entity_label: entityLabel || undefined,
    project_id: idString(projectId),
    project_name: truncate(projectName, 160) || undefined,
  });

  if (rule.clientLink) {
    const actions = {
      enable: 'report.link_enabled',
      disable: 'report.link_disabled',
      regenerate: 'report.link_regenerated',
    };
    action = actions[req.body && req.body.action];
    if (!action) return [];
    entityId = projectId;
    entityLabel = 'Клиентский отчёт';
  } else if (rule.taskUpdate) {
    entityId = req.params.id;
    entityLabel = truncate((req.body && req.body.title) || (taskBefore && taskBefore.title), 240);
    projectId = (taskBefore && taskBefore.project_id) || projectId;
    projectName = (taskBefore && taskBefore.project_name) || projectName;
    const body = req.body || {};
    const changedStatus = taskBefore && Object.hasOwn(body, 'status') && body.status !== taskBefore.status;
    const changedAssignee = taskBefore && Object.hasOwn(body, 'assignee_id') && String(body.assignee_id || '') !== String(taskBefore.assignee_id || '');
    const changedFields = ['title', 'description', 'area', 'platform', 'type', 'priority', 'due_date', 'client_visible', 'result'];
    const changedOther = taskBefore && changedFields.some((key) =>
      Object.hasOwn(body, key) && String(body[key] ?? '') !== String(taskBefore[key] ?? '')
    );
    const events = [];
    if (changedStatus) events.push(makeEvent('task.status_changed'));
    if (changedAssignee) events.push(makeEvent(body.assignee_id ? 'task.assigned' : 'task.unassigned'));
    if (changedOther) events.push(makeEvent('task.updated'));
    return events.length ? events : [makeEvent('task.updated')];
  } else if (rule.entity === 'task') {
    entityId = (result && result.id) || req.params.id;
    entityLabel = truncate((result && result.title) || (req.body && req.body.title) || (taskBefore && taskBefore.title), 240);
    projectId = (result && result.project_id) || (taskBefore && taskBefore.project_id) || projectId;
  } else if (rule.entity === 'project') {
    entityId = (result && result.id) || projectId;
    projectId = entityId || projectId;
    projectName = (result && result.name) || projectName;
    entityLabel = truncate(projectName, 160);
  } else if (rule.entity === 'integration') {
    entityId = req.params.iid || (result && result.id);
    entityLabel = truncate((result && result.title) || (req.integration && req.integration.title), 160);
  } else if (rule.entity === 'user') {
    entityId = req.params.id;
    entityLabel = 'Роль сотрудника';
  }
  const events = [makeEvent(action)];
  if (req.method === 'POST' && rule.entity === 'task' && result && result.assignee_id) {
    events.push(makeEvent('task.assigned'));
  }
  return events;
}

// res.json is wrapped by the request middleware so only an allowlisted subset
// of a successful response can enrich an event. The full response/body is never stored.
function resBody(req) {
  return req._activityResponse || null;
}

async function enqueue(user, fields) {
  const actor = user && String(user.id || '');
  if (!actor || actor.startsWith('local:') || !fields) return null;
  const module = String(fields.module || '');
  const action = String(fields.action || '');
  if (!/^[a-z0-9_-]{1,40}$/.test(module) || !/^[a-z0-9._-]{1,80}$/.test(action)) return null;
  const projectId = fields.project_id ?? fields.projectId;
  const projectName = fields.project_name ?? fields.projectName;
  const event = {
    event_id: `perf:${crypto.randomUUID()}`,
    actor_user_id: actor,
    module,
    action,
    ...(fields.entity_type ? { entity_type: truncate(fields.entity_type, 60) } : {}),
    ...(fields.entity_id ? { entity_id: truncate(fields.entity_id, 160) } : {}),
    ...(fields.entity_label ? { entity_label: truncate(fields.entity_label, 240) } : {}),
    ...(projectId ? { project_id: truncate(projectId, 160) } : {}),
    ...(projectName ? { project_name: truncate(projectName, 160) } : {}),
    occurred_at: new Date().toISOString(),
  };
  await db.q(
    'INSERT INTO my_activity_outbox (event_id, payload) VALUES ($1,$2) ON CONFLICT (event_id) DO NOTHING',
    [event.event_id, event]
  );
  flush().catch((err) => console.error('[my-activity] очередь:', err.message));
  return event.event_id;
}

async function flush() {
  if (flushing || !config.myActivityToken) return;
  flushing = true;
  try {
    const rows = await db.all(
      `SELECT event_id, payload, attempts FROM my_activity_outbox
       WHERE next_attempt_at <= now() ORDER BY queued_at LIMIT $1`,
      [MAX_BATCH]
    );
    if (!rows.length) return;
    const ids = rows.map((r) => r.event_id);
    let status = 0;
    let responseBody = null;
    let responseText = '';
    try {
      const response = await request(`${config.myActivityUrl}/api/v1/activity`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.myActivityToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ events: rows.map((r) => r.payload) }),
        timeoutMs: 5000,
      });
      status = response.status;
      responseText = await response.text();
      try { responseBody = responseText ? JSON.parse(responseText) : null; } catch (e) { responseBody = null; }
      if (!response.ok) throw Object.assign(new Error((responseBody && (responseBody.message || responseBody.error)) || responseText.slice(0, 240) || `HTTP ${status}`), { status });
      await db.q('DELETE FROM my_activity_outbox WHERE event_id = ANY($1::text[])', [ids]);
      console.log(`[my-activity] доставлено: ${responseBody && responseBody.accepted !== undefined ? responseBody.accepted : ids.length}, дубликаты: ${responseBody && responseBody.duplicates !== undefined ? responseBody.duplicates : 0}`);
    } catch (err) {
      const message = truncate(err.message, 500);
      const attempts = Math.max(...rows.map((r) => (r.attempts || 0) + 1));
      const delaySeconds = Math.min(3600, 5 * (2 ** Math.min(attempts - 1, 10)));
      await db.q(
        `UPDATE my_activity_outbox SET attempts=attempts+1, last_error=$2,
           next_attempt_at=now() + ($3::int * interval '1 second')
         WHERE event_id = ANY($1::text[])`,
        [ids, `HTTP ${status || 'network'}: ${message}`, delaySeconds]
      );
      console.warn(`[my-activity] доставка не удалась (HTTP ${status || 'network'}), повтор через ${delaySeconds}с: ${message}`);
    }
  } finally {
    flushing = false;
  }
}

function start() {
  if (!config.myActivityToken) {
    console.warn('[my-activity] MY_ACTIVITY_TOKEN не задан — события будут ждать настройки токена в очереди');
  }
  if (!timer) {
    timer = setInterval(() => flush().catch((err) => console.error('[my-activity] очередь:', err.message)), 30000);
    if (timer.unref) timer.unref();
  }
  flush().catch((err) => console.error('[my-activity] очередь:', err.message));
}

module.exports = { enqueue, eventForRequest, start, flush };
