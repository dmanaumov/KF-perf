const express = require('express');
const { Readable } = require('node:stream');
const auth = require('../auth');
const chats = require('../chats');
const mm = require('../mm');

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
r.use(auth.requireUser);

function requireMattermost(req, res, next) {
  if (!req.mmToken) return res.status(503).json({ error: 'mattermost_session_missing', message: 'Для чатов выйдите из портала и войдите снова через Mattermost. Также проверьте APP_SECRET.' });
  next();
}
r.use(requireMattermost);

r.get('/', wrap(async (req, res) => res.json(await chats.list({ user: req.user, mmToken: req.mmToken }))));
r.get('/people', wrap(async (req, res) => res.json(await chats.people({ user: req.user, mmToken: req.mmToken }))));
r.post('/direct', wrap(async (req, res) => res.json(await chats.direct({ user: req.user, mmToken: req.mmToken }, req.body && req.body.userId))));

r.get('/files/:fileId', wrap(async (req, res) => {
  if (!/^[a-z0-9]{10,40}$/i.test(String(req.params.fileId))) return res.status(404).end();
  const kind = ['thumb', 'preview'].includes(req.query.kind) ? req.query.kind : '';
  const upstream = await mm.file(req.mmToken, req.params.fileId, kind, req.headers.range);
  if (upstream.status === 401) return res.status(401).json({ error: 'mattermost_session_expired' });
  if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status === 403 ? 403 : 404).json({ error: 'file_not_found' });
  res.status(upstream.status);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag', 'content-disposition']) {
    const value = upstream.headers.get(h);
    if (value) res.setHeader(h, value);
  }
  res.setHeader('Cache-Control', 'private, max-age=86400');
  if (upstream.body) Readable.fromWeb(upstream.body).pipe(res);
  else res.end();
}));

r.post('/:channelId/files', express.raw({ type: '*/*', limit: chats.MAX_FILE_BYTES }), wrap(async (req, res) => {
  const name = String(req.query.name || 'file');
  const file = await chats.upload({ user: req.user, mmToken: req.mmToken }, req.params.channelId, name, req.body, req.headers['content-type']);
  res.json(file);
}));

r.get('/:channelId/posts', wrap(async (req, res) => res.json(await chats.posts({ user: req.user, mmToken: req.mmToken }, req.params.channelId, { before: req.query.before }))));
r.get('/:channelId/threads/:postId', wrap(async (req, res) => res.json(await chats.thread({ user: req.user, mmToken: req.mmToken }, req.params.postId))));
r.post('/:channelId/posts', wrap(async (req, res) => res.json(await chats.send({ user: req.user, mmToken: req.mmToken }, req.params.channelId, req.body || {}))));

r.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number(err.status) >= 400 && Number(err.status) < 600 ? Number(err.status) : 500;
  console.error('[chats]', req.method, req.path, err.message);
  res.status(status).json({ error: 'chat_error', message: err.message || 'Ошибка чата' });
});

module.exports = r;
