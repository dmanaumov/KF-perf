const config = require('./config');
const db = require('./db');
const mm = require('./mm');
const activity = require('./activity');

const DAY = 86400000;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase();
const safeName = (user) => [user.first_name, user.last_name].filter(Boolean).join(' ') || user.nickname || user.username || 'Сотрудник';

async function getTeamId(token) {
  if (config.mattermostTeamId) return config.mattermostTeamId;
  const list = await mm.teams(token);
  if (!list || !list.length) throw new Error('Пользователь не состоит в командах Mattermost');
  return list[0].id;
}

async function people(session) {
  const teamId = await getTeamId(session.mmToken);
  const members = await mm.api(session.mmToken, `/teams/${encodeURIComponent(teamId)}/members?per_page=200&page=0`);
  const ids = [...new Set((members || []).map((x) => x.user_id).filter((id) => id && id !== session.user.id))];
  const profiles = ids.length ? await mm.usersByIds(session.mmToken, ids) : [];
  return (profiles || []).map((u) => ({ id: u.id, name: safeName(u), username: u.username, initials: initials(safeName(u)) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

async function list(session) {
  const token = session.mmToken;
  const teamId = await getTeamId(token);
  const [channels, memberRows] = await Promise.all([
    mm.myChannels(token, session.user.id, teamId),
    mm.channelMembers(token, session.user.id, teamId).catch(() => []),
  ]);
  const memberById = new Map((memberRows || []).map((m) => [m.channel_id, m]));
  const since = Date.now() - 45 * DAY;
  const dms = (channels || [])
    .filter((c) => ['D', 'G'].includes(c.type) && !c.delete_at && (c.last_post_at || 0) >= since)
    .sort((a, b) => (b.last_post_at || 0) - (a.last_post_at || 0))
    .slice(0, 30);
  await Promise.all(dms.filter((c) => !memberById.has(c.id)).map(async (c) => {
    try { memberById.set(c.id, await mm.memberMe(token, c.id, session.user.id)); } catch (e) { /* hidden/inactive DM */ }
  }));
  const teamChannels = (channels || []).filter((c) => ['O', 'P'].includes(c.type) && !c.delete_at && c.team_id === teamId);
  const profiles = new Map();
  const channelRows = [...teamChannels, ...dms].map((c) => ({ c, m: memberById.get(c.id) || {} }));
  const dmIds = [...new Set(channelRows.filter(({ c }) => c.type === 'D').flatMap(({ c }) => String(c.name || '').split('__').filter((id) => id !== session.user.id)))];
  await Promise.all(dmIds.map(async (id) => {
    try { profiles.set(id, await mm.userById(token, id)); } catch (e) { /* retain fallback */ }
  }));
  const out = channelRows.map(({ c, m }) => {
    const other = c.type === 'D' ? String(c.name || '').split('__').find((id) => id !== session.user.id) : '';
    const name = c.type === 'D' ? safeName(profiles.get(other) || {}) : (c.display_name || c.name || 'Чат');
    const lastAt = c.last_post_at || 0;
    return {
      id: c.id, type: c.type, name, initials: c.type === 'D' ? initials(name) : initials(name),
      purpose: c.purpose || c.header || '',
      unread: m.msg_count === undefined ? 0 : Math.max(0, (c.total_msg_count || 0) - m.msg_count),
      mentions: m.mention_count || 0,
      muted: !!(m.notify_props && m.notify_props.mark_unread === 'mention'),
      lastPostAt: lastAt,
      lastTime: lastAt ? new Date(lastAt).toLocaleString('ru-RU', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '',
    };
  }).sort((a, b) => b.lastPostAt - a.lastPostAt);
  return {
    channels: out,
    unreadChannels: out.filter((c) => c.unread > 0 && !c.muted).length,
    mentions: out.reduce((sum, c) => sum + c.mentions, 0),
  };
}

async function renderPosts(session, list) {
  const umap = new Map((await db.all('SELECT id, name, username FROM users')).map((u) => [u.id, u.name || u.username]));
  const unknown = [...new Set(list.map((p) => p.user_id).filter((id) => !umap.has(id)))];
  await Promise.all(unknown.map(async (id) => {
    try { const u = await mm.userById(session.mmToken, id); umap.set(id, safeName(u)); } catch (e) { umap.set(id, 'Сотрудник'); }
  }));
  return list.filter((p) => p && !p.delete_at).map((p) => {
    const files = (p.metadata && p.metadata.files) || [];
    return {
      id: p.id, rootId: p.root_id || '', author: umap.get(p.user_id) || 'Сотрудник',
      initials: initials(umap.get(p.user_id)), mine: p.user_id === session.user.id,
      text: String(p.message || ''), edited: !!p.edit_at, at: p.create_at,
      time: new Date(p.create_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      system: !!p.type,
      files: files.slice(0, 10).map((f) => ({
        id: f.id, name: f.name || 'Файл', size: f.size || 0,
        mime: f.mime_type || '', ext: String(f.extension || '').toLowerCase(),
        image: /^image\//.test(f.mime_type || '') && !/svg/i.test(f.mime_type || ''),
        video: /^video\//.test(f.mime_type || ''),
      })),
    };
  });
}

async function posts(session, channelId, { before } = {}) {
  const result = await mm.posts(session.mmToken, channelId, { before, perPage: 50 });
  const order = (result && result.order) || [];
  const raw = order.map((id) => result.posts[id]).filter(Boolean).sort((a, b) => a.create_at - b.create_at);
  const rendered = await renderPosts(session, raw);
  if (!before) await mm.markViewed(session.mmToken, session.user.id, channelId).catch(() => {});
  return { posts: rendered, hasMore: order.length >= 50, oldestId: raw.length ? raw[0].id : '' };
}

async function thread(session, postId) {
  const result = await mm.thread(session.mmToken, postId);
  const order = (result && result.order) || [];
  const posts = order.map((id) => result.posts[id]).filter(Boolean).sort((a, b) => a.create_at - b.create_at);
  return { posts: await renderPosts(session, posts) };
}

async function send(session, channelId, { text, rootId, fileIds }) {
  const message = String(text || '').trim();
  const ids = (Array.isArray(fileIds) ? fileIds : []).map(String).filter((x) => /^[a-z0-9]{10,40}$/i.test(x)).slice(0, MAX_FILES);
  if (!message && !ids.length) throw Object.assign(new Error('Пустое сообщение'), { status: 400 });
  if (message.length > 16000) throw Object.assign(new Error('Слишком длинное сообщение'), { status: 400 });
  await mm.createPost(session.mmToken, { channelId, message, rootId: rootId || '', fileIds: ids });
  activity.enqueue(session.user, {
    module: 'chats',
    action: rootId ? 'conversation.reply_sent' : 'conversation.message_sent',
    entity_type: 'conversation',
    entity_id: String(channelId),
  }).catch((err) => console.error('[my-activity] сообщение в чате:', err.message));
  return posts(session, channelId);
}

async function direct(session, userId) {
  if (!userId || userId === session.user.id) throw Object.assign(new Error('Выберите коллегу'), { status: 400 });
  const allowed = (await people(session)).some((u) => u.id === String(userId));
  if (!allowed) throw Object.assign(new Error('Коллега не найден в команде Mattermost'), { status: 404 });
  const ch = await mm.direct(session.mmToken, [session.user.id, String(userId)]);
  return { id: ch.id };
}

async function upload(session, channelId, name, buffer, contentType) {
  if (!buffer || !buffer.length) throw Object.assign(new Error('Пустой файл'), { status: 400 });
  if (buffer.length > MAX_FILE_BYTES) throw Object.assign(new Error('Файл больше 50 МБ'), { status: 413 });
  const filename = String(name || 'file').replace(/[\\/\r\n]+/g, '_').slice(0, 180) || 'file';
  const result = await mm.upload(session.mmToken, channelId, filename, buffer, contentType);
  const f = result && result.file_infos && result.file_infos[0];
  if (!f) throw new Error('Mattermost не вернул загруженный файл');
  return { id: f.id, name: f.name || filename, size: f.size || buffer.length, mime: f.mime_type || contentType || '', image: /^image\//.test(f.mime_type || contentType || '') };
}

module.exports = { list, people, posts, thread, send, direct, upload, MAX_FILE_BYTES };
