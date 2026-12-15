// Google-таблица как источник данных проекта: таблица с лидами и/или таблица
// с расходами. Читаем без ключей — через экспорт в CSV, поэтому таблица должна
// быть открыта «Всем, у кого есть ссылка → Читатель» (или опубликована в вебе).
//
// Колонки узнаём по заголовкам (регистр и порядок не важны, лишние колонки
// игнорируются):
//   дата       — обязательна (дата / день / дата заявки / created …)
//   канал      — источник / площадка / utm_source: «Директ», «VK», «Авито» … → площадка портала
//   кампания   — кампания / utm_campaign / объявление
//   расход     — расход / затраты / spend / cost
//   лиды       — лиды / заявки / количество; в таблице лидов без этой колонки 1 строка = 1 лид
//   выручка, показы, клики — по желанию
//   статус     — строки «спам», «дубль», «тест», «нецелевой» не считаются лидами
// Таблица перечитывается целиком при каждом обновлении (строки, удалённые из
// таблицы, исчезают и из портала).
const crypto = require('crypto');
const { request } = require('../http');

const fields = [];
const settingsFields = [
  { key: 'url', label: 'Ссылка на Google-таблицу' },
  { key: 'role', label: 'Что в таблице: leads | spend' },
  { key: 'default_platform', label: 'Канал по умолчанию' },
];

// ---------- ссылка → CSV ----------
function csvUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) throw new Error('Не указана ссылка на таблицу');
  let u;
  try { u = new URL(s); } catch (e) { throw new Error('Это не похоже на ссылку'); }
  if (u.hostname !== 'docs.google.com') {
    if (/\.csv($|\?)/i.test(u.pathname + u.search)) return u.toString();
    throw new Error('Нужна ссылка на Google-таблицу (docs.google.com/spreadsheets/…)');
  }
  const gid = (u.hash.match(/gid=(\d+)/) || u.search.match(/gid=(\d+)/) || [])[1];
  const pub = u.pathname.match(/\/spreadsheets\/d\/e\/([^/]+)/);
  if (pub) return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${gid ? `&gid=${gid}` : ''}`;
  const id = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (!id) throw new Error('Не нашёл ID таблицы в ссылке');
  return `https://docs.google.com/spreadsheets/d/${id[1]}/export?format=csv${gid ? `&gid=${gid}` : ''}`;
}

async function download(url) {
  const res = await request(csvUrl(url), { redirect: 'follow', headers: { Accept: 'text/csv,*/*' } });
  const text = await res.text();
  if (res.status === 401 || res.status === 403 || /^\s*<(!doctype|html)/i.test(text)) {
    throw new Error('Таблица закрыта: откройте доступ «Всем, у кого есть ссылка → Читатель» (Настройки доступа в Google Таблицах)');
  }
  if (res.status === 404) throw new Error('Таблица или лист не найдены — проверьте ссылку');
  if (!res.ok) throw new Error(`Google вернул HTTP ${res.status}`);
  return text;
}

// ---------- CSV (кавычки, переносы строк внутри ячеек) ----------
function parseCsvTable(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

const TZ = process.env.TZ_REPORTS || 'Europe/Moscow';
function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}
function nowIso() {
  return new Date().toISOString();
}
function parseDate(v) {
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const t = new Date(s);
    if (!isNaN(t)) return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t);
  }
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    const mo = +m[2];
    const d = +m[1];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const MONTHS = ['янв', 'фев', 'мар', 'апр', 'ма', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  m = /^(\d{1,2})\s+([а-яё]+)\.?\s+(\d{4})/i.exec(s);
  if (m) {
    const w = m[2].toLowerCase();
    const idx = MONTHS.findIndex((p, i) => (i === 4 ? /^ма[йя]/.test(w) : w.startsWith(p)));
    if (idx >= 0) return `${m[3]}-${String(idx + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

function parseNumber(v) {
  let s = String(v || '').replace(/[\s ]/g, '').replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

// ---------- заголовки ----------
const ALIASES = {
  // created_time/campaign_name/platform — выгрузка лид-форм Meta; Day/Amount Spent/Results — отчёт Ads Manager
  date: ['дата', 'день', 'date', 'дата заявки', 'дата лида', 'дата создания', 'создано', 'создан', 'created_time', 'created', 'created_at', 'day', 'reporting starts', 'начало отчетности'],
  channel: ['канал', 'источник', 'площадка', 'source', 'utm_source', 'канал привлечения', 'рекламный канал', 'откуда', 'channel', 'платформа', 'platform'],
  campaign: ['кампания', 'campaign_name', 'campaign name', 'название кампании', 'campaign', 'utm_campaign', 'рк'],
  // ad_name — название объявления (у Meta так называют продукт/креатив): раскладка «по объявлениям»
  ad: ['ad_name', 'ad name', 'название объявления', 'объявление'],
  spend: ['расход', 'расходы', 'затраты', 'spend', 'amount spent', 'потраченная сумма', 'cost', 'потрачено', 'сумма расхода', 'расход руб', 'бюджет'],
  leads: ['лиды', 'лидов', 'заявки', 'заявок', 'leads', 'results', 'результаты', 'кол-во лидов', 'количество лидов', 'количество', 'конверсии', 'обращения'],
  impressions: ['показы', 'impressions', 'просмотры'],
  clicks: ['клики', 'clicks', 'link clicks', 'клики по ссылке', 'переходы'],
  transitions: ['целевые переходы', 'переходы по ссылке'],
  revenue: ['выручка', 'доход', 'revenue', 'сумма сделки', 'сумма продажи', 'сумма'],
  status: ['статус', 'status', 'качество', 'квалификация', 'стадия'],
  company: ['company', 'компания', 'клиент', 'бренд', 'юрлицо', 'организация', 'brand'],
  contact: ['contact', 'контакт', 'имя', 'фио', 'fullname', 'full_name', 'name'],
  email: ['email', 'e-mail', 'почта', 'mail', 'электронная почта'],
  phone: ['phone', 'телефон', 'mobile', 'tel', 'whatsapp', 'тел'],
  stage: ['stage', 'стадия', 'этап', 'lead_stage', 'status_stage'],
  nextAction: ['nextaction', 'next_action', 'следующее действие', 'следующий шаг', 'звонок', 'комментарий'],
  nextActionAt: ['nextactionat', 'next_action_at', 'next action at', 'дата следующего действия', 'follow_up_date', 'дата звонка'],
  externalId: ['externalid', 'external_id', 'id', 'lead_id', 'leadid'],
  value: ['value', 'сумма', 'сделка', 'amount', 'amount_value'],
  product: ['product', 'продукт', 'товар'],
  query: ['query', 'запрос', 'search_query'],
};
const norm = (h) => String(h || '').toLowerCase().replace(/ё/g, 'е').replace(/[,()₽*:]/g, ' ').replace(/\s+/g, ' ').trim();
const TRANSITION_HEADER = /^(link clicks?|messaging conversations? started|целевые переходы|переходы по ссылке|клики по ссылке)(\s|$)/;

function mapHeader(head, role = 'spend') {
  const h = head.map(norm);
  const aliases = role === 'leads'
    ? { ...ALIASES, clicks: [], transitions: ['link clicks', 'link click', 'messaging conversations started', 'messaging conversation started', 'целевые переходы', 'переходы по ссылке', 'клики по ссылке'] }
    : ALIASES;
  const col = {};
  const used = new Set();
  const pass = (test) => {
    for (const [field, fieldAliases] of Object.entries(aliases)) {
      if (col[field] !== undefined) continue;
      const i = h.findIndex((x, idx) => !used.has(idx) && x && fieldAliases.some((a) => test(x, a)));
      if (i >= 0) { col[field] = i; used.add(i); }
    }
  };
  // ID-колонки (campaign_id, ad_id…) и «стоимость за …» в нестрогих проходах не берём
  const loose = (x) => !/(^|[ _])id$/.test(x) && !/^(cost per|cpc|cpm|ctr|стоимость за|цена за)/.test(x);
  pass((x, a) => x === a);
  pass((x, a) => loose(x) && (x.startsWith(a + ' ') || x.startsWith(a)));
  pass((x, a) => loose(x) && a.length >= 4 && x.includes(a));
  return col;
}

function parseFieldMap(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try { return JSON.parse(String(raw)); } catch (e) { return {}; }
}

function hashLeadId(seed) {
  return `perf-${crypto.createHash('sha1').update(String(seed)).digest('hex').slice(0, 20)}`;
}

function toLeadPayload(row, col, head, platform, fallback, settings, rowNo) {
  const get = (f) => (col[f] !== undefined ? row[col[f]] : '');
  const used = new Set(Object.values(col).flatMap((i) => Array.isArray(i) ? i : [i]).filter((i) => i !== undefined));
  const defaults = parseFieldMap(settings.lead_defaults);
  const platformLabel = (platform || fallback || 'other');
  const slug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9а-яё]+/gi, '_').replace(/^_+|_+$/g, '');
  const sourceText = String(get('channel') || get('source') || defaults.source || platformLabel || '').trim();
  const platformText = String(get('platform') || defaults.platform || sourceText || platformLabel || fallback || '').trim();
  const utm = {};
  ['source', 'medium', 'campaign', 'content', 'term'].forEach((k) => {
    const v = get(`utm_${k}`) || get(`utm${k}`);
    if (String(v || '').trim()) utm[k] = String(v).trim();
  });
  const meta = {};
  head.forEach((h, i) => {
    if (used.has(i)) return;
    const v = row[i];
    const key = String(h || '').trim();
    if (String(v || '').trim()) meta[key || `col_${i + 1}`] = String(v).trim();
  });
  const timestamp = String(defaults.date || get('date') || '').trim();
  if (timestamp) meta.timestamp = timestamp === '__now__' ? nowIso() : timestamp;
  ['ad_id', 'campaign_id', 'adset_id', 'form_id'].forEach((k) => {
    const v = get(k);
    if (String(v || '').trim()) meta[k] = String(v).trim();
  });
  return {
    externalId: String(get('externalId') || hashLeadId(`${settings._sheetKey || ''}|${rowNo}`)),
    company: String(get('company') || defaults.company || '').trim() || undefined,
    contact: String(get('contact') || '').trim() || undefined,
    email: String(get('email') || '').trim() || undefined,
    phone: String(get('phone') || '').trim() || undefined,
    source: sourceText || undefined,
    platform: slug(platformText) || slug(sourceText) || slug(platformLabel) || 'other',
    stage: String(get('stage') || defaults.stage || 'new').trim() || 'new',
    value: String(get('value') || '').trim() ? parseNumber(get('value')) : undefined,
    nextAction: String(get('nextAction') || defaults.nextAction || '').trim() || undefined,
    nextActionAt: parseDate(get('nextActionAt') || defaults.nextActionAt) || undefined,
    ...(Object.keys(utm).length ? { utm } : {}),
    ...(Object.keys(meta).length ? { meta } : {}),
  };
}

// ---------- канал → площадка портала ----------
const CHANNEL_RULES = [
  ['yandex_maps', /карт|яндекс\s*бизнес|yandex\s*(maps|business)|геосервис/],
  ['yandex_direct', /директ|direct|рся|яндекс|yandex|ya\.ru/],
  ['google_ads', /google|гугл|adwords|g-ads/],
  ['vk_ads', /вконтакте|vkontakte|mytarget|май\s*таргет|(^|[^a-zа-я])(vk|вк)([^a-zа-я]|$)/],
  ['meta', /instagram|инстаграм|инста|insta|facebook|фейсбук|(^|[^a-zа-я])(meta|fb|ig)([^a-zа-я]|$)/],
  ['telegram_ads', /telegram|телеграм|(^|[^a-zа-я])(tg|тг)([^a-zа-я]|$)/],
  ['avito', /авито|avito/],
  ['twogis', /2\s*гис|2\s*gis|дубль\s*гис/],
  ['ozon', /ozon|озон/],
  ['wb', /wildberries|вайлдберриз|(^|[^a-zа-я])(wb|вб)([^a-zа-я]|$)/],
];
function channelToPlatform(text) {
  const t = String(text || '').toLowerCase().replace(/ё/g, 'е');
  if (!t) return null;
  const hit = CHANNEL_RULES.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}

const JUNK = /спам|spam|дубл|duplicate|тест|test|нецелев|не\s*целев|мусор|ошибк/i;

// Разбор таблицы → строки stats_daily (с полем platform у каждой строки)
function toRows(text, settings = {}) {
  const role = settings.role === 'spend' ? 'spend' : 'leads';
  // Курс: таблица в другой валюте (отчёт Meta в $) → умножаем расход и выручку
  const rate = parseNumber(settings.rate) > 0 ? parseNumber(settings.rate) : 1;
  // НДС сверху на расход (Meta выставляет без НДС, а платим с НДС): 20 → ×1,2
  const vat = parseNumber(settings.vat) > 0 ? parseNumber(settings.vat) : 0;
  const spendK = rate * (1 + vat / 100);
  const fallback = settings.default_platform || 'other';
  const table = parseCsvTable(text);
  if (!table.length) throw new Error('Таблица пустая');
  const fieldMap = parseFieldMap(settings.field_map);
  const leadDefaults = parseFieldMap(settings.lead_defaults);
  const fixedDate = String(leadDefaults.date || '').trim();
  const fixedDateNow = fixedDate === '__now__';
  const fixedDateValue = fixedDateNow ? todayStr() : parseDate(fixedDate);
  // заголовок — первая из первых 10 строк, где нашлась колонка с датой
  let headIdx = -1;
  let col = null;
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const c = mapHeader(table[i], role);
    if (c.date !== undefined) { headIdx = i; col = c; break; }
    if (fieldMap.date) {
      const idx = table[i].findIndex((h) => norm(h) === norm(fieldMap.date));
      if (idx >= 0) { headIdx = i; col = { ...c, date: idx }; break; }
    }
  }
  if (headIdx < 0) throw new Error('Не нашёл колонку с датой. Назовите её «Дата» в первой строке листа');
  if (role === 'spend' && col.spend === undefined) throw new Error('В таблице расходов нет колонки «Расход» (или «Затраты»)');
  if (fixedDate && !fixedDateNow && !fixedDateValue) throw new Error('Для поля «Метка времени» указано невалидное значение');
  const head = table[headIdx].map((h) => String(h || '').trim());
  Object.entries(fieldMap).forEach(([field, rawHeaders]) => {
    let headers = [...new Set((Array.isArray(rawHeaders) ? rawHeaders : [rawHeaders]).map((h) => String(h || '').trim()).filter(Boolean))];
    // Переходы — одна целевая метрика, а не сумма нескольких похожих кликовых
    // колонок. Невалидный старый маппинг вроде Clicks (All) игнорируем, чтобы
    // автоопределение взяло Link Clicks / Messaging Conversations Started.
    if (field === 'transitions') {
      const canonical = headers.find((header) => TRANSITION_HEADER.test(norm(header)));
      headers = canonical ? [canonical] : [];
    }
    if (!headers.length) return;
    const indexes = headers.map((header) => head.findIndex((h) => norm(h) === norm(header))).filter((idx) => idx >= 0);
    if (!indexes.length) return;
    col[field] = ['leads', 'transitions'].includes(field) ? indexes : indexes[0];
  });

  const merged = new Map();
  const leadRows = [];
  const stat = { read: 0, used: 0, badDate: 0, junk: 0, unknownChannels: new Set(), leadRows: 0 };
  for (const r of table.slice(headIdx + 1)) {
    const rowNo = stat.read + 2;
    stat.read++;
    const date = fixedDate ? fixedDateValue : parseDate(r[col.date]);
    if (!date) { stat.badDate++; continue; }
    if (col.status !== undefined && JUNK.test(r[col.status] || '')) { stat.junk++; continue; }
    if (r.some((c) => /^(тест|test|тестовый лид|test lead)$/i.test(c))) { stat.junk++; continue; }
    const chText = col.channel !== undefined ? r[col.channel] : '';
    const mapped = channelToPlatform(chText);
    if (chText && !mapped) stat.unknownChannels.add(chText);
    const platform = mapped || fallback;
    const campaign = (col.campaign !== undefined && r[col.campaign]) || (!mapped && chText) || '';
    const ad = (col.ad !== undefined && String(r[col.ad] || '').trim()) || '';
    // Роль решает, какие цифры берём: таблица лидов → лиды и выручка, таблица
    // расходов → расход, показы, клики. Поэтому одну и ту же таблицу можно
    // указать в обеих ролях — ничего не задвоится.
    const num = (f) => {
      const indexes = col[f] === undefined ? [] : Array.isArray(col[f]) ? col[f] : [col[f]];
      return indexes.reduce((sum, idx) => sum + parseNumber(r[idx]), 0);
    };
    const isLeads = role === 'leads';
    const row = {
      date, platform,
      campaign_id: `${campaign}${ad ? `||${ad}` : ''}`.toLowerCase().slice(0, 240),
      campaign_name: campaign || chText || null,
      ad_name: ad || null,
      impressions: isLeads ? 0 : num('impressions'),
      clicks: isLeads ? 0 : num('clicks'),
      transitions: isLeads ? num('transitions') : 0,
      spend: isLeads ? 0 : num('spend') * spendK,
      leads: isLeads ? (col.leads !== undefined ? num('leads') : 1) : 0,
      revenue: isLeads ? num('revenue') * rate : 0,
    };
    const k = `${date}|${platform}|${row.campaign_id}`;
    const prev = merged.get(k);
    if (prev) ['impressions', 'clicks', 'transitions', 'spend', 'leads', 'revenue'].forEach((f) => { prev[f] += row[f]; });
    else merged.set(k, row);
    if (role === 'leads') {
      leadRows.push(toLeadPayload(r, col, head, platform, fallback, settings, rowNo));
      stat.leadRows++;
    }
    stat.used++;
  }
  const rows = [...merged.values()].map((x) => ({ ...x, campaign_id: `${x.platform}|${x.campaign_id}` }));
  rows.meta = { ...stat, unknownChannels: [...stat.unknownChannels].slice(0, 10), columns: Object.keys(col), headers: head };
  if (role === 'leads') rows.leads = leadRows;
  return rows;
}

// Ссылки: по одной в строке (разные листы / разные таблицы). Галочка «все листы» —
// берём каждую вкладку таблицы (список вкладок — со страницы htmlview).
function urlList(raw) {
  return String(raw || '').split(/[\n\s]+/).map((x) => x.trim()).filter(Boolean);
}

async function sheetGids(url) {
  const id = (String(url).match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/) || [])[1];
  if (!id) return [url];
  const res = await request(`https://docs.google.com/spreadsheets/d/${id}/htmlview`, { redirect: 'follow' });
  const html = await res.text();
  const gids = [...new Set([...html.matchAll(/gid[=:]\s*"?(\d+)/g)].map((m) => m[1]))];
  if (!res.ok || !gids.length) return [url];
  return gids.map((g) => `https://docs.google.com/spreadsheets/d/${id}/edit#gid=${g}`);
}

async function fetchStats(cred, settings) {
  let urls = urlList(settings.url);
  if (!urls.length) throw new Error('Не указана ссылка на таблицу');
  if (String(settings.all_sheets) === 'true') urls = (await Promise.all(urls.map(sheetGids))).flat();
  urls = [...new Set(urls.map(csvUrl))];
  const all = [];
  const leads = [];
  const meta = { read: 0, used: 0, badDate: 0, junk: 0, leadRows: 0, unknownChannels: [], columns: [], headers: [], sheets: 0, errors: [] };
  for (const u of urls) {
    try {
      const rows = toRows(await download(u), { ...settings, _sheetKey: u });
      all.push(...rows);
      if (rows.leads && rows.leads.length) leads.push(...rows.leads);
      ['read', 'used', 'badDate', 'junk', 'leadRows'].forEach((k) => { meta[k] += rows.meta[k] || 0; });
      meta.unknownChannels = [...new Set([...meta.unknownChannels, ...rows.meta.unknownChannels])].slice(0, 10);
      meta.columns = [...new Set([...meta.columns, ...rows.meta.columns])];
      meta.headers = [...new Set([...(meta.headers || []), ...(rows.meta.headers || [])])];
      meta.sheets++;
    } catch (err) {
      // с несколькими листами пустой/служебный лист не валит всю загрузку
      if (urls.length === 1) throw err;
      meta.errors.push(err.message);
    }
  }
  if (!meta.sheets) throw new Error(meta.errors[0] || 'Ни один лист не прочитан');
  // одинаковые (дата, канал, кампания) с разных листов — суммируем
  const merged = new Map();
  for (const r of all) {
    const k = `${r.date}|${r.campaign_id}`;
    const p = merged.get(k);
       if (p) ['impressions', 'clicks', 'transitions', 'spend', 'leads', 'revenue'].forEach((f) => { p[f] += r[f]; });
    else merged.set(k, { ...r });
  }
  const out = [...merged.values()];
  out.meta = meta;
  if (leads.length) out.leads = leads;
  return out;
}

async function preview(settings) {
  let urls = urlList(settings.url);
  if (!urls.length) throw new Error('Не указана ссылка на таблицу');
  if (String(settings.all_sheets) === 'true') urls = (await Promise.all(urls.map(sheetGids))).flat();
  urls = [...new Set(urls.map(csvUrl))];
  const headers = [];
  const errors = [];
  for (const u of urls) {
    try {
      const table = parseCsvTable(await download(u));
      const head = (table[0] || []).map((h) => String(h || '').trim()).filter(Boolean);
      head.forEach((h) => { if (!headers.includes(h)) headers.push(h); });
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (!headers.length && errors.length) throw new Error(errors[0]);
  return { headers, errors };
}

async function test(cred, settings) {
  const rows = await fetchStats(cred, settings);
  const m = rows.meta;
  const sum = (f) => Math.round(rows.reduce((s, r) => s + r[f], 0));
  const parts = [`листов ${m.sheets}`, `строк ${m.used} из ${m.read}`, `колонки: ${m.columns.join(', ')}`];
  if (settings.role === 'spend') parts.push(`расход ${sum('spend').toLocaleString('ru')}`);
  else parts.push(`лидов ${sum('leads')}`);
  if (m.badDate) parts.push(`без даты: ${m.badDate}`);
  if (m.junk) parts.push(`спам/дубли: ${m.junk}`);
  if (m.errors.length) parts.push(`пропущены листы: ${m.errors.join('; ')}`);
  if (m.unknownChannels.length) parts.push(`каналы без сопоставления → «по умолчанию»: ${m.unknownChannels.join(', ')}`);
  return parts.join(' · ');
}

module.exports = {
  platform: 'gsheet', fields, settingsFields, fetchStats, test,
  noCreds: true, replace: true, csvUrl, urlList, toRows, channelToPlatform, parseDate, preview,
};
