const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const { request } = require('./http');
const kfmy = require('./kfmy');
const secrets = require('./secrets');

const COOKIE = 'perf_session';

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// Админ портала: email/логин из ADMIN_EMAILS / CEO_EMAILS / ADMIN_LOGINS
// или системный администратор Mattermost (MM_SYSTEM_ADMINS_ARE_ADMINS, по умолчанию да).
function isAdminIdentity(u) {
  const email = String(u.email || '').toLowerCase().trim();
  const login = String(u.username || '').toLowerCase().trim();
  return !!((email && config.adminEmails.includes(email)) || (login && config.adminLogins.includes(login)) || (u.mmSystemAdmin && config.mmSystemAdminsAreAdmins));
}

async function mattermostLogin(loginId, password) {
  if (!config.mattermostUrl) throw new Error('MATTERMOST_URL не задан');
  const url = `${config.mattermostUrl}/api/v4/users/login`;
  const response = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login_id: loginId, password }),
    timeoutMs: 15000,
  });
  const text = await response.text();
  let user = null;
  try { user = text ? JSON.parse(text) : null; } catch (e) { /* handled below */ }
  if (!response.ok) {
    const message = user && (user.message || user.error);
    const err = new Error(response.status === 401 ? 'Неверный логин или пароль Mattermost' : `${new URL(url).host} HTTP ${response.status}: ${message || text.slice(0, 300)}`);
    err.status = response.status;
    throw err;
  }
  if (!user || !user.id) throw new Error('Mattermost вернул неожиданный ответ');
  const token = response.headers.get('token');
  return {
    profile: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.nickname || user.username,
      mmSystemAdmin: String(user.roles || '').split(/\s+/).includes('system_admin'),
    },
    token,
  };
}

async function upsertUser(u) {
  // Пока в портале нет ни одного админа — первый вошедший становится админом.
  const admins = (await db.one("SELECT count(*)::int AS n FROM users WHERE role='admin' AND id <> 'local:admin'")).n;
  const bootstrapAdmin = admins === 0;
  const row = await db.one(
    `INSERT INTO users (id, username, email, name, role, last_login_at)
     VALUES ($1,$2,$3,$4,$5, now())
     ON CONFLICT (id) DO UPDATE SET username=EXCLUDED.username, email=EXCLUDED.email, name=EXCLUDED.name, last_login_at=now()
     RETURNING *`,
    [u.id, u.username, u.email || null, u.name || u.username, isAdminIdentity(u) || bootstrapAdmin || u.forceAdmin ? 'admin' : 'specialist']
  );
  if ((isAdminIdentity(u) || u.forceAdmin || bootstrapAdmin) && row.role !== 'admin') {
    await db.q("UPDATE users SET role='admin' WHERE id=$1", [row.id]);
    row.role = 'admin';
  }
  console.log(`[auth] вход: ${u.username} <${u.email || 'без email'}>${u.mmSystemAdmin ? ' (MM system_admin)' : ''} → ${row.role}` +
    (row.role !== 'admin' ? ` · ADMIN_EMAILS: ${config.adminEmails.join(', ') || 'пусто'}; ADMIN_LOGINS: ${config.adminLogins.join(', ') || 'пусто'}` : ''));
  return row;
}

async function login(loginId, password) {
  if (config.localAdminPassword && loginId === 'admin') {
    const a = Buffer.from(String(password));
    const b = Buffer.from(config.localAdminPassword);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { user: await upsertUser({ id: 'local:admin', username: 'admin', name: 'Администратор', forceAdmin: true }), mmToken: null };
    }
    if (!config.mattermostUrl) throw new Error('Неверный пароль');
  }
  const authResult = await mattermostLogin(loginId, password);
  return { user: await withEffectiveRole(await upsertUser(authResult.profile)), mmToken: authResult.token };
}

async function createSession(res, user, mmToken) {
  const id = crypto.randomBytes(24).toString('base64url');
  const ttl = config.sessionTtlHours * 3600;
  const tokenEnc = mmToken && config.appSecret ? secrets.encrypt({ v: mmToken }) : null;
  await db.q("INSERT INTO sessions (id, user_id, mm_token_enc, expires_at) VALUES ($1,$2,$3, now() + ($4 || ' seconds')::interval)", [id, user.id, tokenEnc, String(ttl)]);
  res.setHeader('Set-Cookie', `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ttl}${config.cookieSecure ? '; Secure' : ''}`);
}

async function destroySession(req, res) {
  const id = parseCookies(req)[COOKIE];
  if (id) await db.q('DELETE FROM sessions WHERE id=$1', [id]);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

const RANK = { specialist: 0, lead: 1, admin: 2 };

// Итоговая роль = максимум из роли в портале и роли из my.kontentferma.
// Роль из my.kontentferma не сохраняем: сняли лидера там — здесь тоже снимется (≤5 мин).
async function withEffectiveRole(u) {
  if (!u) return u;
  const ext = await kfmy.roleFor(u).catch(() => null);
  if (ext && RANK[ext] > RANK[u.role]) return { ...u, role: ext, role_source: 'my.kontentferma', own_role: u.role };
  return { ...u, own_role: u.role };
}

async function currentUser(req) {
  const id = parseCookies(req)[COOKIE];
  if (!id) return null;
  const row = await db.one(
    `SELECT u.*, s.mm_token_enc FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id=$1 AND s.expires_at > now()`,
    [id]
  );
  if (!row) return null;
  const tokenEnc = row.mm_token_enc;
  const u = { ...row };
  delete u.mm_token_enc;
  const effective = await withEffectiveRole(u);
  let mmToken = null;
  try { mmToken = tokenEnc ? secrets.decrypt(tokenEnc).v : null; } catch (e) { console.error('[auth] не удалось расшифровать токен Mattermost из сессии'); }
  Object.defineProperty(effective, '_mmToken', { value: mmToken, enumerable: false });
  return effective;
}

function requireUser(req, res, next) {
  currentUser(req)
    .then((u) => {
      if (!u) return res.status(401).json({ error: 'not_logged_in' });
      req.user = u;
      req.mmToken = u._mmToken || null;
      next();
    })
    .catch(next);
}

function requireRole(...roles) {
  return (req, res, next) => (roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'forbidden', message: 'Недостаточно прав' }));
}

// Доступ к проекту: admin/lead — ко всем; specialist — если менеджер или участник.
async function canAccessProject(user, projectId) {
  if (user.role === 'admin' || user.role === 'lead') return true;
  const r = await db.one(
    `SELECT 1 FROM projects p WHERE p.id=$1 AND (p.manager_id=$2 OR EXISTS (SELECT 1 FROM project_members m WHERE m.project_id=p.id AND m.user_id=$2))`,
    [projectId, user.id]
  );
  return !!r;
}

function projectFilterSql(user, alias = 'p', paramIndex = 1) {
  if (user.role === 'admin' || user.role === 'lead') return { sql: 'TRUE', params: [] };
  return {
    sql: `(${alias}.manager_id = $${paramIndex} OR EXISTS (SELECT 1 FROM project_members m WHERE m.project_id=${alias}.id AND m.user_id=$${paramIndex}))`,
    params: [user.id],
  };
}

async function cleanup() {
  await db.q('DELETE FROM sessions WHERE expires_at < now()');
}

module.exports = { withEffectiveRole, login, createSession, destroySession, currentUser, requireUser, requireRole, canAccessProject, projectFilterSql, cleanup };
