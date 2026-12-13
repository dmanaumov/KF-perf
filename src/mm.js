const config = require('./config');
const { request } = require('./http');

function base() {
  if (!config.mattermostUrl) throw new Error('MATTERMOST_URL не задан');
  return `${config.mattermostUrl}/api/v4`;
}

async function api(token, path, { method = 'GET', body, headers = {} } = {}) {
  if (!token) throw Object.assign(new Error('Сессия Mattermost не сохранена. Выйдите и войдите снова.'), { status: 401 });
  const opts = { method, headers: { Authorization: `Bearer ${token}`, ...headers } };
  if (body !== undefined) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      opts.body = body;
    } else {
      opts.headers['Content-Type'] = opts.headers['Content-Type'] || 'application/json';
      opts.body = opts.headers['Content-Type'] === 'application/json' ? JSON.stringify(body) : body;
    }
  }
  const res = await request(`${base()}${path}`, opts);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text.slice(0, 300) }; }
  if (!res.ok) {
    const err = new Error((data && (data.message || data.error)) || `Mattermost HTTP ${res.status}`);
    err.status = res.status;
    err.mmSessionExpired = res.status === 401;
    throw err;
  }
  return data;
}

async function teams(token) { return api(token, '/users/me/teams'); }
async function myChannels(token, userId, teamId) {
  return api(token, `/users/${encodeURIComponent(userId)}/teams/${encodeURIComponent(teamId)}/channels`);
}
async function channelMembers(token, userId, teamId) {
  return api(token, `/users/${encodeURIComponent(userId)}/teams/${encodeURIComponent(teamId)}/channels/members?per_page=200&page=0`);
}
async function memberMe(token, channelId, userId) {
  return api(token, `/users/${encodeURIComponent(userId)}/channels/${encodeURIComponent(channelId)}/members/me`);
}
async function userById(token, userId) {
  return api(token, `/users/${encodeURIComponent(userId)}`);
}
async function usersByIds(token, userIds) {
  return api(token, '/users/ids', { method: 'POST', body: userIds });
}
async function posts(token, channelId, { before, perPage = 50 } = {}) {
  const q = new URLSearchParams({ per_page: String(perPage), page: '0' });
  if (before) q.set('before', String(before));
  return api(token, `/channels/${encodeURIComponent(channelId)}/posts?${q}`);
}
async function thread(token, postId) {
  return api(token, `/posts/${encodeURIComponent(postId)}/thread`);
}
async function createPost(token, { channelId, message, rootId, fileIds }) {
  return api(token, '/posts', { method: 'POST', body: { channel_id: channelId, message, root_id: rootId || '', file_ids: fileIds || [] } });
}
async function markViewed(token, userId, channelId) {
  return api(token, `/channels/members/${encodeURIComponent(userId)}/view`, {
    method: 'POST', body: { channel_id: channelId, prev_channel_id: '' },
  });
}
async function direct(token, userIds) {
  return api(token, '/channels/direct', { method: 'POST', body: userIds });
}

async function upload(token, channelId, filename, buffer, contentType) {
  const form = new FormData();
  form.append('channel_id', channelId);
  form.append('files', new Blob([buffer], { type: contentType || 'application/octet-stream' }), filename);
  return api(token, '/files', {
    method: 'POST',
    body: form,
  });
}

async function file(token, fileId, kind, range) {
  const suffix = kind === 'thumb' ? '/thumbnail' : kind === 'preview' ? '/preview' : '';
  const headers = { Authorization: `Bearer ${token}` };
  if (range) headers.Range = range;
  return request(`${base()}/files/${encodeURIComponent(fileId)}${suffix}`, { headers });
}

module.exports = { api, teams, myChannels, channelMembers, memberMe, userById, usersByIds, posts, thread, createPost, markViewed, direct, upload, file };
