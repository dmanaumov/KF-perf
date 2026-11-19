// Платежи заказчика → «расход» во всех метриках.
//
// Клиент платит агентству (сумма до налогов, комиссий, курса), а площадка
// показывает свои траты. Каждый платёж покрывает траты площадок с даты оплаты
// до следующего платежа (или до «по дату»). Коэффициент промежутка:
//   k = платёж / траты площадок за промежуток
// и каждый день считаем как трата_площадки × k. Сумма за промежуток = платёж,
// а дневная динамика остаётся реальной.
//
// Текущий (ещё не израсходованный) платёж берёт k прошлого промежутка.
// Дни вне платежей (до первого, в разрывах) — k ближайшего промежутка, чтобы
// длинные периоды не смешивали «деньги клиента» и «траты площадки».
// Нет платежей → k нет → считаем по отчёту о тратах (как раньше).
//
// Результат пишется в spend_factors; вьюха stats_adj отдаёт spend × k.
const db = require('./db');
const { AD_PLATFORMS } = require('./platforms');
const { addDays, today } = require('./dates');

const FAR_PAST = '1900-01-01';
const FAR_FUTURE = '2999-12-31';

async function platformSpend(projectId, from, to) {
  const r = await db.one(
    `SELECT COALESCE(sum(spend),0)::float AS s FROM stats_daily WHERE project_id=$1 AND date BETWEEN $2 AND $3 AND platform = ANY($4)`,
    [projectId, from, to, AD_PLATFORMS]);
  return r.s;
}

// Разбор платежей в промежутки с коэффициентами (без записи в БД) — и для пересчёта, и для экрана.
async function segments(projectId) {
  const pays = await db.all('SELECT * FROM client_payments WHERE project_id=$1 ORDER BY date, id', [projectId]);
  // платежи в один день складываем
  const merged = [];
  for (const p of pays) {
    const last = merged[merged.length - 1];
    if (last && last.date === p.date) {
      last.amount += +p.amount;
      last.ids.push(p.id);
      if (p.until && (!last.until || p.until > last.until)) last.until = p.until;
    } else merged.push({ date: p.date, amount: +p.amount, until: p.until, ids: [p.id] });
  }
  const segs = [];
  let prevK = null;
  for (let i = 0; i < merged.length; i++) {
    const p = merged[i];
    const next = merged[i + 1];
    let to = p.until || null;
    if (next && (!to || to >= next.date)) to = addDays(next.date, -1);
    const closed = !!to;
    const spendTo = to || today();
    const spend = await platformSpend(projectId, p.date, spendTo);
    let k = null;
    let status;
    if (closed) {
      if (spend > 0) { k = p.amount / spend; status = 'closed'; } else status = 'empty';
    } else if (prevK !== null && spend * prevK > p.amount) {
      // по прошлому k вышло больше, чем заплачено, — платёж уже израсходован: больше него не насчитываем
      k = p.amount / spend; status = 'open_full';
    } else if (prevK !== null) { k = prevK; status = 'open_prev'; } else status = 'open_nobase';
    if (k !== null) prevK = k;
    segs.push({ ids: p.ids, from: p.date, to, amount: p.amount, spend, k, status,
      // сколько платежа уже «открутилось» по текущему k (для открытого промежутка)
      used: k !== null ? spend * k : null });
  }
  return segs;
}

// Пересчёт spend_factors проекта: покрываем всю ось дат без дыр.
async function recalc(projectId) {
  const segs = await segments(projectId);
  const withK = segs.filter((s) => s.k !== null);
  const rows = [];
  if (withK.length) {
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      // k для промежутка без своего k (пустой / без базы) — ближайший известный
      const k = s.k !== null ? s.k
        : ([...segs.slice(0, i)].reverse().find((x) => x.k !== null) || segs.slice(i + 1).find((x) => x.k !== null)).k;
      const from = i === 0 ? FAR_PAST : s.from;
      const nextFrom = segs[i + 1] ? addDays(segs[i + 1].from, -1) : FAR_FUTURE;
      rows.push([from, nextFrom, k]); // разрыв после «по дату» до следующего платежа — тем же k
    }
  }
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM spend_factors WHERE project_id=$1', [projectId]);
    for (const [from, to, k] of rows) {
      await client.query('INSERT INTO spend_factors (project_id, date_from, date_to, factor) VALUES ($1,$2,$3,$4)', [projectId, from, to, k]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return segs;
}

async function recalcAll() {
  const ids = await db.all('SELECT DISTINCT project_id FROM client_payments UNION SELECT DISTINCT project_id FROM spend_factors');
  for (const { project_id: id } of ids) {
    try { await recalc(id); } catch (err) { console.error(`[payments] пересчёт проекта ${id}:`, err.message); }
  }
}

async function list(projectId) {
  const [pays, segs] = await Promise.all([
    db.all(`SELECT p.*, u.name AS author FROM client_payments p LEFT JOIN users u ON u.id=p.created_by
            WHERE p.project_id=$1 ORDER BY p.date DESC, p.id DESC`, [projectId]),
    segments(projectId),
  ]);
  const segOf = new Map();
  segs.forEach((s) => s.ids.forEach((id) => segOf.set(id, s)));
  return {
    active: segs.some((s) => s.k !== null),
    payments: pays.map((p) => {
      const s = segOf.get(p.id) || {};
      return { ...p, amount: +p.amount, seg: { from: s.from, to: s.to, spend: s.spend, k: s.k, status: s.status, used: s.used, amount: s.amount } };
    }),
  };
}

module.exports = { recalc, recalcAll, list, segments };
