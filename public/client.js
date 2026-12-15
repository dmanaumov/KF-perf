/* Кабинет клиента: /c/:token — только чтение. */
(function () {
  const { F, esc, Charts } = window.KF;
  const $ = (s) => document.querySelector(s);
  const token = location.pathname.split('/')[2];
  const q = new URLSearchParams(location.search);
  const curParam = q.get('cur');
  const app = $('#app');
  const STATUS = { backlog: 'В планах', todo: 'В планах', in_progress: 'В работе', review: 'На проверке', done: 'Сделано' };
  const AREA = { ads: 'Реклама', seo: 'SEO', geo: 'GEO / AI', analytics: 'Аналитика', creative: 'Креативы', other: 'Прочее' };
  const ENG = { openai: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', anthropic: 'Claude', deepseek: 'DeepSeek', yandexgpt: 'YandexGPT' };
  let period = (q.get('from') && q.get('to') && q.get('from') <= q.get('to')) ? { from: q.get('from'), to: q.get('to') } : 'month';
  const isCustomPeriod = () => typeof period === 'object' && period && period.from && period.to;
  let today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(new Date());
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const ms = (d) => d.slice(0, 8) + '01';
  const me = (d) => { const [y, m] = d.split('-').map(Number); return d.slice(0, 8) + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0'); };
  const range = () => {
    if (isCustomPeriod()) return [period.from, period.to];
    if (period === 'month') return [ms(today), today];
    if (period === 'prev') { const p = ms(addDays(ms(today), -1)); return [p, me(p)]; }
    return [addDays(today, -(+period - 1)), today];
  };
  const applyCustomPeriod = (from, to) => {
    if (!from || !to || from > to) return false;
    period = { from, to };
    return true;
  };

  async function load() {
    const [from, to] = range();
    const qs = [`from=${from}`, `to=${to}`];
    const requestedCurrency = String(curParam || '').toUpperCase();
    if (['RUB', 'USD'].includes(requestedCurrency)) qs.push(`cur=${requestedCurrency}`);
    app.innerHTML = `<div class="client-state"><div class="client-state-card"><img src="/kote-performance-logo.png" alt=""><h1>Загружаем отчёт…</h1><p>Собираем актуальные данные по проекту.</p></div></div>`;
    try {
      const res = await fetch(`/api/client/${encodeURIComponent(token)}?${qs.join('&')}`);
      const d = await res.json().catch(() => null);
      if (res.status === 404) {
        renderLoadState('Ссылка недействительна', 'Попросите менеджера проверить доступ и прислать актуальную ссылку.', false);
        return;
      }
      if (!res.ok) throw new Error((d && d.message) || `Ошибка сервера (${res.status})`);
      if (!d || !d.project || !d.summary) throw new Error('Сервер вернул неполный отчёт.');
      render(d);
    } catch (err) {
      renderLoadState('Не удалось загрузить отчёт', 'Проверьте соединение и попробуйте ещё раз. Если проблема останется — напишите менеджеру проекта.', true);
    }
  }

  function renderLoadState(title, message, retry) {
    app.innerHTML = `<div class="client-state"><div class="client-state-card"><img src="/kote-performance-logo.png" alt="КОТЭ"><h1>${esc(title)}</h1><p>${esc(message)}</p>
      ${retry ? '<button type="button" class="btn primary" id="client-retry">Повторить</button>' : ''}</div></div>`;
    if ($('#client-retry')) $('#client-retry').onclick = load;
  }

  function render(d) {
    const requestedCurrency = String(curParam || '').toUpperCase();
    const displayCurrency = ['RUB', 'USD'].includes(requestedCurrency) ? requestedCurrency : d.project.currency;
    F.setCur(displayCurrency);
    const s = d.summary;
    const t = s.totals;
    const pv = s.prev;
    const pp = d.periodPlan || {};
    const plan = pp.plan || {};
    const periodCplTarget = pp.coverage && pp.coverage.cplComplete ? plan.cpl_target : null;
    const sales = d.project.kpi_type === 'sales';
    const traffic = d.project.kpi_type === 'traffic';
    const leadMetricLabel = sales ? 'Конверсии' : 'Лиды';
    const goalLabel = leadMetricLabel;
    const hasAds = d.project.services.includes('ads');
    const hasAdActivity = t.spend > 0 || t.leads > 0 || t.transitions > 0 || t.clicks > 0 || t.impressions > 0;
    const tasksOpen = d.tasks.filter((x) => x.status !== 'done');
    const tasksDone = d.tasks.filter((x) => x.status === 'done');
    const compare = (cur, prev, good) => {
      const delta = F.delta(cur, prev, good);
      return delta ? `${delta} к прошлому периоду` : '<span class="faint">нет данных для сравнения</span>';
    };
    const spendMethod = s.spendSource === 'payments'
      ? 'Расход распределён по дням на основе платежей клиента и данных рекламных площадок.'
      : 'Расход рассчитан по данным подключённых рекламных платформ и таблиц.';
    const currencyNote = F.cur() === 'USD' ? ' Сумма в долларах пересчитана ориентировочно по текущему курсу.' : '';
    const goalCard = `<div class="card kpi"><div class="label">${goalLabel}</div><div class="value">${F.int(t.leads)}</div><div class="foot">${compare(t.leads, pv.leads)} · CR по лидам ${F.pct(t.cr, 1)}</div></div>`;
    const transitionsCard = `<div class="card kpi"><div class="label">Целевые переходы</div><div class="value">${F.int(t.transitions)}</div><div class="foot">${compare(t.transitions, pv.transitions)}</div></div>`;
    const targetCplCard = `<div class="card kpi"><div class="label">Цена целевого действия</div><div class="value">${F.money(t.cpl)}</div><div class="foot">${compare(t.cpl, pv.cpl, 'down')}${periodCplTarget ? ` · цель ${F.money(periodCplTarget)}` : ''}<span class="client-kpi-formula">Расход ÷ (лиды + переходы)</span></div></div>`;
    const outcomeCard = sales
      ? `<div class="card kpi"><div class="label">Выручка · ROMI</div><div class="value">${F.moneyShort(t.revenue)} <small>${F.pct(t.romi)}</small></div><div class="foot">ROMI — окупаемость рекламы · ${compare(t.revenue, pv.revenue)}</div></div>`
      : `<div class="card kpi"><div class="label">Клики рекламы</div><div class="value">${F.int(t.clicks)}</div><div class="foot">${compare(t.clicks, pv.clicks)} · доля кликов от показов ${F.pct(t.ctr, 1)}</div></div>`;
    document.title = `${d.project.name} — отчёт по продвижению`;
    app.innerHTML = `
      <div class="client-top"><div class="in">
        <div class="client-brandline">
          <div class="brand" style="padding:0"><div class="brand-mark"><img src="/kote-performance-logo.png" alt=""></div><div class="brand-name">КонтентФерма<small>Реклама · продвижение</small></div></div>
          <a class="btn sm client-pdf" id="pdf" download>⬇ PDF-отчёт</a>
        </div>
        <h1>${esc(d.project.name)}</h1>
        <div class="sub client-project-meta">
          <span>${F.date(s.from)} — ${F.date(s.to)}</span>
          ${d.project.manager ? `<span>Менеджер проекта: ${esc(d.project.manager)}</span>` : ''}
          ${d.project.site_url ? `<a href="${esc(d.project.site_url)}" target="_blank" rel="noopener">Сайт проекта ↗</a>` : ''}
          <span>Последнее обновление данных: ${d.dataUpdatedAt ? F.dateTime(d.dataUpdatedAt) : 'время не указано'}</span>
        </div>
        <div class="client-toolbar">
          <div class="client-period-presets" aria-label="Быстрый выбор периода"><span class="client-period-caption">Период отчёта</span>
            <div class="seg" id="per">${[['month', 'Этот месяц'], ['prev', 'Прошлый месяц'], ['30', '30 дней'], ['90', '90 дней']].map(([k, l]) => `<button type="button" data-p="${k}" class="${(isCustomPeriod() ? false : period === k) ? 'active' : ''}">${l}</button>`).join('')}<button type="button" data-p="custom" class="${isCustomPeriod() ? 'active' : ''}">Свой период</button></div>
          </div>
          <div class="client-period-range">
            <label class="sr-only" for="from">Период отчёта: дата начала</label><input class="inp" type="date" id="from" aria-label="Дата начала периода" value="${range()[0]}">
            <span class="faint" aria-hidden="true">—</span>
            <label class="sr-only" for="to">Период отчёта: дата окончания</label><input class="inp" type="date" id="to" aria-label="Дата окончания периода" value="${range()[1]}">
            <button class="btn sm" type="button" id="apply">Применить</button>
          </div>
        </div>
      </div></div>
      <div class="client-body">
        ${hasAds ? `
        <div class="grid g-4">
          <div class="card kpi"><div class="label">Расход по рекламе</div><div class="value">${F.money(t.spend)}</div><div class="foot">${compare(t.spend, pv.spend, 'none')}</div></div>
          ${goalCard}
          ${transitionsCard}
          ${targetCplCard}
          ${outcomeCard}
          ${traffic ? `<div class="card kpi"><div class="label">Показы рекламы</div><div class="value">${F.int(t.impressions)}</div><div class="foot">${compare(t.impressions, pv.impressions)}</div></div>` : ''}
        </div>
        <div class="client-spend-note">${esc(spendMethod + currencyNote)}</div>
        ${hasAdActivity ? `<div class="card mt"><div class="card-head"><h3>Динамика за выбранный период</h3><span class="hint">Нажмите на график, чтобы увидеть значение</span></div><div class="grid g-3"><div><div class="chart-title">Расход</div><div class="chart" id="c1"></div></div><div><div class="chart-title">${goalLabel}</div><div class="chart" id="c2"></div></div><div><div class="chart-title">Целевые переходы</div><div class="chart" id="c3"></div></div></div></div>
          <div class="card mt"><div class="card-head"><h3>Результаты по каналам</h3></div><div id="hb"></div></div>` :
          '<div class="card client-no-data mt"><h3>За выбранный период нет рекламных результатов</h3><p>Проверьте период или уточните у менеджера, когда обновятся данные.</p></div>'}
        <div class="card mt"><div class="card-head"><h3>План-факт за выбранный период</h3><span class="hint">${F.date(s.from)} — ${F.date(s.to)}</span></div>
          ${!plan ? '<div class="empty">План на этот период пока не задан. Уточните его у менеджера проекта.</div>' : `
            ${plan.budget && pp.coverage && pp.coverage.budgetComplete ? bar('Расход', pp.fact.spend, plan.budget, F.money, 100) : '<div class="client-plan-note">План по расходам заполнен не для всех месяцев выбранного периода.</div>'}
            ${plan.leads && pp.coverage && pp.coverage.leadsComplete ? bar(goalLabel, traffic ? pp.fact.clicks : pp.fact.leads, plan.leads, F.int, 100) : `<div class="client-plan-note">План по ${traffic ? 'переходам' : 'заявкам/продажам'} заполнен не для всех месяцев периода.</div>`}
            ${pp.plannedMonths < pp.monthCount ? `<div class="client-plan-note">План заполнен для ${pp.plannedMonths} из ${pp.monthCount} месяцев периода.</div>` : ''}
            <div class="client-plan-note">Месячные цели распределены по календарным дням выбранного периода.</div>`}
        </div>` : ''}

        ${d.seo ? `<div class="card mt"><div class="card-head"><h3>SEO — позиции сайта</h3><span class="hint">${d.seo.lastCheck ? 'проверено ' + F.date(d.seo.lastCheck) : ''}</span></div>
          ${!d.seo.keywordsTotal ? `<div class="client-empty-note"><b>SEO пока настраивается</b><span>Поисковые запросы ещё не добавлены в проект. Менеджер сообщит, когда появятся первые данные.</span></div>`
            : !d.seo.total ? `<div class="client-empty-note"><b>Первые позиции ещё не собраны</b><span>В проекте настроено ${d.seo.keywordsTotal} запрос(ов). Данные появятся после ближайшей проверки.</span></div>`
              : `<div class="grid g-4" style="margin-bottom:16px">
                <div><div class="chart-title">Запросов в ТОП-10</div><div class="chart-big">${d.seo.top10} из ${d.seo.total}</div></div>
                <div><div class="chart-title">Запросов в ТОП-3</div><div class="chart-big">${d.seo.top3}</div></div>
                <div><div class="chart-title">Средняя позиция</div><div class="chart-big">${F.dec(d.seo.avgPosition)}</div></div>
                <div><div class="chart-title">Изменение за неделю</div><div class="chart-big"><span class="delta up" style="font-size:20px">▲${d.seo.improved}</span> <span class="delta down" style="font-size:20px">▼${d.seo.dropped}</span></div></div>
              </div>
              <div class="table-wrap"><table class="t"><thead><tr><th>Запрос</th><th class="r">Позиция</th><th class="r">За неделю</th><th>Динамика</th></tr></thead><tbody>
              ${d.seo.keywords.map((k) => `<tr><td>${esc(k.keyword)} <span class="faint" style="font-size:12px">${k.engine === 'google' ? 'Google' : 'Яндекс'}</span></td><td class="r"><span class="pos ${!k.position ? 'pn' : k.position <= 3 ? 'p3' : k.position <= 10 ? 'p10' : k.position <= 30 ? 'p30' : 'pn'}">${k.position || '—'}</span></td>
                <td class="r">${k.prev_position ? (k.position ? (k.prev_position - k.position === 0 ? '<span class="delta flat">0</span>' : `<span class="delta ${k.prev_position > k.position ? 'up' : 'down'}">${k.prev_position > k.position ? '▲' : '▼'} ${Math.abs(k.prev_position - k.position)}</span>`) : '<span class="delta down">выпал</span>') : '<span class="faint">—</span>'}</td>
                <td>${Charts.spark((k.history || []).map((h) => ({ p: h.p || 60 })), { max: 60 })}</td></tr>`).join('')}
              </tbody></table></div>`}</div>` : ''}

        ${d.geo ? `<div class="card mt"><div class="card-head"><h3>GEO — видимость в AI-ассистентах</h3><span class="hint">ChatGPT, Perplexity, Gemini, Алиса и др.</span></div>
          ${!d.geo.prompts.length ? `<div class="client-empty-note"><b>GEO пока настраивается</b><span>Вопросы для проверки ещё не добавлены в проект.</span></div>`
            : !d.geo.checks ? `<div class="client-empty-note"><b>Первые AI-проверки ещё не запускались</b><span>Как только появятся результаты, здесь будет видимость бренда и цитирование сайта.</span></div>`
              : `<div class="grid g-4" style="margin-bottom:16px">
                <div><div class="chart-title">Ответов с упоминанием бренда</div><div class="chart-big">${F.pct(d.geo.visibility)}</div></div>
                <div><div class="chart-title">Доля голоса</div><div class="chart-big">${F.pct(d.geo.shareOfVoice)}</div><div class="faint" style="font-size:12px">среди упоминаний брендов</div></div>
                <div><div class="chart-title">Сайт в источниках</div><div class="chart-big">${F.pct(d.geo.citedRate)}</div></div>
                <div><div class="chart-title">Проверено вопросов</div><div class="chart-big">${d.geo.checks}</div></div>
              </div>
              <div class="grid g-2"><div><div class="chart-title">Видимость по неделям</div><div class="chart" id="gtr"></div></div>
              <div><div class="chart-title">По AI-ассистентам</div><div id="geng"></div></div></div>`}</div>` : ''}

        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>Что делаем сейчас</h3><span class="hint">${tasksOpen.length}</span></div>
            ${tasksOpen.length ? `<div class="table-wrap"><table class="t"><tbody>${tasksOpen.map((x) => `<tr><td><b>${esc(x.title)}</b><div class="faint" style="font-size:12px">${AREA[x.area] || ''}</div></td><td><span class="chip ${x.status === 'in_progress' ? 'accent' : ''}">${STATUS[x.status]}</span></td><td class="r faint nowrap">${x.due_date ? 'до ' + F.dateShort(x.due_date) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="client-empty-note"><span>Сейчас активных задач нет.</span></div>'}
          </div>
          <div class="card"><div class="card-head"><h3>Сделано</h3><span class="hint">последние 45 дней</span></div>
            ${tasksDone.length ? `<div class="table-wrap"><table class="t"><tbody>${tasksDone.map((x) => `<tr><td><b>✓ ${esc(x.title)}</b>${x.result ? `<div class="muted" style="font-size:12.5px">${esc(x.result)}</div>` : ''}</td><td class="r faint nowrap">${x.done_at ? F.date(x.done_at.slice(0, 10)) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="client-empty-note"><span>За последние 45 дней задачи не отмечались как выполненные.</span></div>'}
          </div>
        </div>
        ${d.changelog.length ? `<div class="card mt"><div class="card-head"><h3>Журнал изменений</h3></div><div class="table-wrap"><table class="t"><tbody>
          ${d.changelog.map((c) => `<tr><td class="faint nowrap" style="width:80px">${F.date(c.date)}</td><td>${esc(c.text)}</td><td class="faint">${AREA[c.area] || ''}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
        <p class="faint" style="text-align:center;font-size:12px;margin-top:28px">Отчёт собран из источников, подключённых к проекту · КонтентФерма</p>
      </div>`;
    document.querySelectorAll('#per button').forEach((b) => { b.onclick = () => { period = b.dataset.p === 'custom' ? { from: range()[0], to: range()[1] } : b.dataset.p; load(); }; });
    $('#apply').onclick = () => { if (!applyCustomPeriod($('#from').value, $('#to').value)) return; load(); };
    $('#from').onkeydown = (e) => { if (e.key === 'Enter') $('#apply').click(); };
    $('#to').onkeydown = (e) => { if (e.key === 'Enter') $('#apply').click(); };
    const [pf, pt] = range();
    const pdfQs = new URLSearchParams({ from: pf, to: pt });
    if (['RUB', 'USD'].includes(requestedCurrency)) pdfQs.set('cur', requestedCurrency);
    $('#pdf').href = `/api/client/${encodeURIComponent(token)}/report.pdf?${pdfQs}`;
    if (hasAds) {
      Charts.bars($('#c1'), s.daily.map((x) => ({ x: x.date, y: x.spend })), { height: 180 });
      Charts.bars($('#c2'), s.daily.map((x) => ({ x: x.date, y: x.leads })), { height: 180, color: 'var(--chart-2)', axisFmt: F.int, fmt: F.int });
      Charts.bars($('#c3'), s.daily.map((x) => ({ x: x.date, y: x.transitions || 0 })), { height: 180, color: 'var(--chart-3)', axisFmt: F.int, fmt: F.int });
      const pl = Object.fromEntries(d.platforms.map((p) => [p.id, p.label]));
      Charts.hbars($('#hb'), s.byPlatform.map((r) => ({ label: pl[r.platform] || r.label, value: r.spend, valueText: F.money(r.spend), sub: `клики ${F.int(r.clicks)} · ${sales ? 'конверсии' : 'лиды'} ${F.int(r.leads)} · целевые переходы ${F.int(r.transitions || 0)} · цена цели ${F.money(r.cpl)}` })));
    }
    if (d.geo) {
      if (d.geo.trend.length) Charts.line($('#gtr'), d.geo.trend.map((x) => ({ x: x.week, y: x.visibility })), { height: 170, yMax: 100, axisFmt: (v) => v + '%', area: true, fmt: (v) => F.pct(v) });
      Charts.hbars($('#geng'), d.geo.byEngine.map((e) => ({ label: ENG[e.engine] || e.engine, value: e.visibility || 0, valueText: F.pct(e.visibility) })));
    }
  }

  function bar(label, fact, target, fmt, expPct) {
    const pct = fact / target * 100;
    return `<div style="margin-bottom:16px"><div class="row between"><b>${label}</b><span class="num">${fmt(fact)} <span class="faint">/ ${fmt(target)}</span></span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, pct)}%"></div><div class="bar-mark" style="left:${expPct}%"></div></div></div>`;
  }

  load();
})();
