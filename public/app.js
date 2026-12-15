/* КонтентФерма Performance — кабинет команды (SPA без сборки). */
(function () {
  const { F, esc, Charts } = window.KF;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const S = { me: null, meta: null, projects: [], users: [], chat: { list: null, posts: {}, filter: '', people: null, draft: '', reply: null, thread: null, pending: [], tasks: null, picker: [] } };
  const app = $('#app');

  // ---------- infra ----------
  async function api(method, url, body) {
    const res = await fetch('/api' + url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* пусто */ }
    if (res.status === 401 && url !== '/login') { S.me = null; renderLogin(); throw new Error('Сессия истекла'); }
    if (!res.ok) throw new Error((data && data.message) || `Ошибка ${res.status}`);
    return data;
  }
  const get = (u) => api('GET', u);
  const post = (u, b) => api('POST', u, b || {});
  const put = (u, b) => api('PUT', u, b || {});
  const del = (u) => api('DELETE', u);

  function toast(msg, err) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), err ? 5000 : 2600);
  }
  const fail = (e) => toast(e.message || String(e), true);

  const readKoteState = (key) => { try { return sessionStorage.getItem(key); } catch (e) { return null; } };
  const saveKoteState = (key, value) => { try { sessionStorage.setItem(key, value); } catch (e) { /* private mode */ } };
  let activeKoteMessage = '';
  function nextKoteMessage() {
    const messages = window.KF_KOTE_MESSAGES || ['Крутые результаты даются только крутой команде. Ты — важная её часть.'];
    const last = readKoteState('kf-kote-last-message');
    const choices = messages.length > 1 ? messages.filter((x) => x !== last) : messages;
    activeKoteMessage = choices[Math.floor(Math.random() * choices.length)] || messages[0];
    saveKoteState('kf-kote-last-message', activeKoteMessage);
    saveKoteState('kf-kote-active-message', activeKoteMessage);
    return activeKoteMessage;
  }
  function currentKoteMessage() {
    activeKoteMessage = activeKoteMessage || readKoteState('kf-kote-active-message') || nextKoteMessage();
    return activeKoteMessage;
  }

  function showKoteMotivation() {
    if ($('.kote-motivation-backdrop')) return;
    const overlay = document.createElement('div');
    overlay.className = 'kote-motivation-backdrop';
    overlay.innerHTML = `<section class="kote-motivation" role="dialog" aria-modal="true" aria-labelledby="kote-title">
      <button type="button" class="kote-motivation-close" aria-label="Закрыть">×</button>
      <div class="kote-motivation-art">
        <span class="kote-motivation-tag">КОТЭ · PERFORMANCE</span>
        <img src="/kote-performance-logo.png" alt="КОТЭ с мегафоном — маскот рекламы и продвижения">
        <span class="kote-motivation-stamp">ИДЕИ → РОСТ</span>
      </div>
      <div class="kote-motivation-copy">
        <span class="kote-motivation-eyebrow">ТВОЯ КОМАНДА НА ТВОЕЙ СТОРОНЕ</span>
        <h2 id="kote-title">Двигаем хорошее<br>вместе.</h2>
        <p id="kote-message-text">${esc(currentKoteMessage())}</p>
        <div class="kote-motivation-line">Реклама <i>•</i> стратегия <i>•</i> рост</div>
        <div class="kote-motivation-actions">
          <button type="button" class="btn primary" id="kote-done">Вперёд!</button>
        </div>
      </div>
    </section>`;
    const previousOverflow = document.body.style.overflow;
    const close = () => {
      overlay.remove();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    overlay.addEventListener('mousedown', (event) => { if (event.target === overlay) close(); });
    $('.kote-motivation-close', overlay).onclick = close;
    $('#kote-done', overlay).onclick = close;
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.body.appendChild(overlay);
    $('.kote-motivation-close', overlay).focus();
  }

  function maybeShowKoteWelcome({ explicitLogin = false, userId = '', keepCurrent = false } = {}) {
    if (S.me && !S.me.onboarding_completed_at) {
      if (explicitLogin && !activeKoteMessage) nextKoteMessage();
      return;
    }
    const day = new Date().toISOString().slice(0, 10);
    const key = `kf-kote-welcome:${userId}:${day}`;
    if (explicitLogin) {
      try { sessionStorage.setItem(key, '1'); } catch (e) { /* private mode */ }
      if (!keepCurrent || !currentKoteMessage()) nextKoteMessage();
      window.setTimeout(showKoteMotivation, 450);
      return;
    }
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (e) { /* private mode: use one random welcome on this load */ }
    if (Math.random() < 0.48) {
      if (!currentKoteMessage()) nextKoteMessage();
      window.setTimeout(showKoteMotivation, 650);
    }
  }

  const HELP_TOUR = [
    {
      section: 'НАЧИНАЕМ',
      title: 'Добро пожаловать в Performance!',
      where: 'Это рабочее пространство команды продвижения',
      text: 'Здесь собраны проекты, реклама, результаты, задачи и командное общение. За пару минут покажу, где что находится и с чего начать.',
      target: null,
      icon: '🚀',
      demo: 'overview',
    },
    {
      section: 'ОБЗОР',
      title: 'Сначала — общая картина',
      where: 'Меню слева (на телефоне — ☰) → Обзор',
      text: 'На главной собраны основные показатели проектов: расход, лиды, CPL, темп выполнения плана и сигналы, которым нужно внимание. Это удобная точка старта на каждый день.',
      route: '#/',
      target: () => $('[data-nav="home"]'),
      icon: '📊',
      demo: 'overview',
    },
    {
      section: 'ПРОЕКТЫ',
      title: 'Работа по каждому клиенту',
      where: 'Меню слева (на телефоне — ☰) → список проектов',
      text: 'Нажми на проект, чтобы открыть его кабинет. Если списка пока нет, руководитель может создать проект кнопкой «＋ Новый проект». Специалист видит только доступные ему проекты.',
      target: () => $('#navp .nav-project') || $('#addp') || $('#navp'),
      icon: '📁',
      demo: 'projects',
    },
    {
      section: 'ОТЧЁТЫ',
      title: 'Отчёты и динамика',
      where: 'Проект → Сводка или Кампании',
      text: 'В сводке — результаты за выбранный период. Во вкладке «Кампании» можно сравнивать рекламные связки. Период и отображение ₽ / $ меняются прямо на странице проекта.',
      route: () => {
        const project = S.projects.find((p) => p.status !== 'archived');
        return project ? `#/p/${project.id}/summary` : '#/';
      },
      target: () => $('#ptabs [data-t="campaigns"]') || $('#navp .nav-project') || $('#addp') || $('#navp'),
      icon: '📈',
      demo: 'reports',
    },
    {
      section: 'ДАННЫЕ',
      title: 'Подключи рекламные данные',
      where: 'Проект → Каналы и данные',
      text: 'Здесь подключают рекламные кабинеты, Метрику и Google-таблицы с лидами или расходами. Затем можно задать план и платежи — отчёты будут опираться на эти данные.',
      route: () => {
        const project = S.projects.find((p) => p.status !== 'archived');
        return project ? `#/p/${project.id}/channels` : '#/';
      },
      target: () => $('#ptabs [data-t="channels"]') || $('#navp .nav-project') || $('#addp') || $('#navp'),
      icon: '🔌',
      demo: 'channels',
    },
    {
      section: 'ЗАДАЧИ',
      title: 'Планы превращаются в действия',
      where: 'Меню слева (на телефоне — ☰) → Задачи',
      text: 'Создавай задачи, назначай ответственного, срок и статус. В проекте есть отдельная доска его задач; общая «Задачи» помогает быстро увидеть свою работу по всем проектам.',
      route: '#/tasks',
      target: () => $('[data-nav="tasks"]'),
      icon: '✅',
      demo: 'tasks',
    },
    {
      section: 'КОМАНДА',
      title: 'Общайтесь прямо в портале',
      where: 'Меню слева (на телефоне — ☰) → Чаты команды',
      text: 'Каналы и личные сообщения синхронизированы с Mattermost. Используй @ для упоминания коллеги, / — чтобы вставить задачу, а «Ответить в тред» — для обсуждения по теме.',
      target: () => $('[data-nav="chats"]'),
      icon: '💬',
      demo: 'chat',
    },
    {
      section: 'РОСТ',
      title: 'SEO и GEO — тоже здесь',
      where: 'Меню слева (на телефоне — ☰) → SEO / GEO · внутри проекта — свои данные',
      text: 'SEO показывает позиции и органическую динамику. GEO помогает отслеживать, как бренды появляются в ответах AI. Разделы и проектные вкладки доступны, если услуга подключена.',
      route: () => S.projects.some((p) => (p.services || []).includes('geo')) ? '#/geo' : '#/seo',
      target: () => $('[data-nav="geo"]') || $('[data-nav="seo"]'),
      icon: '🔎',
      demo: 'growth',
    },
    {
      section: 'ПОМОЩЬ',
      title: 'Застрял? КОТЭ покажет дорогу',
      where: 'Кнопка «?» внизу справа',
      text: 'Нажми «?» в любой момент, чтобы пройти обучение ещё раз. Раздел «Подключения» объясняет, где получить ключи, а руководитель может настроить общие сервисы.',
      target: () => $('[data-help-tour]'),
      icon: '❔',
      demo: 'help',
    },
  ];

  const HELP_TOUR_DEMOS = {
    overview: `<div class="td-top"><span>Обзор команды</span><i>Этот месяц⌄</i></div>
      <div class="td-kpis"><div><small>Расход</small><b>₽ 480 000</b><em>план 85%</em></div><div><small>Лиды</small><b>326</b><em>+12%</em></div><div><small>CPL</small><b>₽ 1 472</b><em>в пределах цели</em></div></div>
      <div class="td-chart"><small>Динамика за месяц</small><div class="td-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
      <div class="td-alert">● <span><b>Сигнал:</b> проекту нужен новый отчёт</span></div>`,
    projects: `<div class="td-sidebar"><b>КОНТЕНТФЕРМА</b><span>Обзор</span><span>Задачи</span><span class="active">Проекты</span>
      <div class="td-project"><i></i><span><b>Сеть клиник</b><small>Реклама · SEO</small></span></div>
      <div class="td-project"><i></i><span><b>Онлайн-магазин</b><small>Performance</small></span></div>
      <div class="td-project"><i></i><span><b>B2B-сервис</b><small>GEO · Реклама</small></span></div></div>
      <div class="td-hint">Выбери проект слева — откроется его рабочее пространство.</div>`,
    reports: `<div class="td-top"><span>Сеть клиник</span><i>01–30 июня⌄</i></div>
      <div class="td-tabs"><span class="active">Сводка</span><span>Кампании</span><span>Задачи</span></div>
      <div class="td-kpis"><div><small>Расход</small><b>₽ 248 000</b><em>−4%</em></div><div><small>Заявки</small><b>184</b><em>+18%</em></div><div><small>Стоимость заявки</small><b>₽ 1 348</b><em>цель ₽ 1 500</em></div></div>
      <div class="td-chart"><small>Расход и заявки по дням</small><div class="td-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>`,
    channels: `<div class="td-top"><span>Каналы и данные</span><i>＋ Подключить</i></div>
      <div class="td-connector"><b>Яндекс Директ</b><span class="ok">● Данные обновлены</span></div>
      <div class="td-connector"><b>Google Sheets · лиды</b><span class="ok">● 248 строк</span></div>
      <div class="td-connector"><b>Google Sheets · расходы</b><span class="wait">● Нужна настройка</span></div>
      <div class="td-hint">Здесь подключаются источники, план и платежи проекта.</div>`,
    tasks: `<div class="td-kanban"><div><b>В планах</b><span>Обновить медиаплан</span><span>Собрать гипотезы</span></div>
      <div><b>В работе</b><span class="selected">Запустить кампанию</span><span>Проверить лиды</span></div>
      <div><b>Сделано</b><span>Подготовить отчёт</span></div></div>
      <div class="td-hint">Ответственный · срок · статус — всё видно на карточке.</div>`,
    chat: `<div class="td-chat"><aside><b>КАНАЛЫ</b><span class="active"># performance</span><span># общий</span><span>Личные сообщения</span></aside>
      <div class="td-chat-main"><small>Ирина · 10:42</small><p>Проверила кампанию — CPL уже ниже цели 🙌</p><div class="mine">Отлично! Добавлю задачу в тред.</div><div class="td-compose">Сообщение… <b>/</b> задача · <b>@</b> коллега　➤</div></div></div>`,
    growth: `<div class="td-growth"><div><small>SEO · Яндекс</small><b>18 из 32</b><span>запросов в ТОП-10</span><div class="td-rank">ТОП 3　ТОП 10　ТОП 30</div></div>
      <div><small>GEO · AI-ассистенты</small><b>42%</b><span>ответов упоминают бренд</span><div class="td-ai"><i>ChatGPT</i><i>Gemini</i><i>Perplexity</i></div></div></div>
      <div class="td-hint">SEO — позиции в поиске. GEO — видимость бренда в ответах AI.</div>`,
    help: `<div class="td-help"><span class="td-question">?</span><div><b>Помощь и обучение</b><small>Повторить тур · инструкции · подключение сервисов</small></div></div>
      <div class="td-hint">Кнопка «?» всегда остаётся внизу справа.</div>`,
  };

  function helpTourDemo(id) {
    return `<div class="help-tour-demo"><div class="help-tour-demo-label">УПРОЩЁННЫЙ ПРИМЕР ЭКРАНА</div><div class="help-tour-demo-window">${HELP_TOUR_DEMOS[id] || ''}</div></div>`;
  }

  function showHelpTour({ mandatory = false } = {}) {
    if ($('.help-tour-backdrop')) return;
    let stepIndex = 0;
    const startHash = location.hash || '#/';
    let priorTarget = null;
    let liftedSidebar = null;
    const previousOverflow = document.body.style.overflow;
    const overlay = document.createElement('div');
    overlay.className = 'help-tour-backdrop';
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    const clearHighlight = () => {
      if (priorTarget) priorTarget.classList.remove('help-tour-target', 'help-tour-button-target');
      priorTarget = null;
      if (liftedSidebar) liftedSidebar.classList.remove('help-tour-lift');
      liftedSidebar = null;
    };
    const close = () => {
      clearHighlight();
      overlay.remove();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      if ((location.hash || '#/') !== startHash) {
        history.replaceState(null, '', startHash);
        route();
      }
    };
    const complete = async (button) => {
      if (button) { button.disabled = true; button.textContent = 'Сохраняю…'; }
      try {
        const firstCompletion = !S.me.onboarding_completed_at;
        const r = await put('/me/onboarding', {});
        S.me.onboarding_completed_at = r.completed_at || new Date().toISOString();
        close();
        toast('Обучение пройдено — хорошей работы!');
        if (firstCompletion) maybeShowKoteWelcome({ explicitLogin: true, userId: S.me.id, keepCurrent: true });
      } catch (err) {
        if (button) { button.disabled = false; button.textContent = 'Завершить обучение'; }
        fail(err);
      }
    };
    const renderStep = () => {
      clearHighlight();
      const step = HELP_TOUR[stepIndex];
      const isLast = stepIndex === HELP_TOUR.length - 1;
      overlay.innerHTML = `<section class="help-tour-card" role="dialog" aria-modal="true" aria-labelledby="help-tour-title">
        <header class="help-tour-head"><div class="help-tour-brand"><img src="/kote-performance-logo.png" alt=""><span><b>КОТЭ-навигатор</b><small>Быстрое обучение порталу</small></span></div>
          <button type="button" class="help-tour-close" aria-label="Закрыть обучение">×</button></header>
        <div class="help-tour-progress"><span style="width:${Math.round(((stepIndex + 1) / HELP_TOUR.length) * 100)}%"></span></div>
        <div class="help-tour-content">
          <div class="help-tour-copy">
            <span class="help-tour-section">${esc(step.section)} · ШАГ ${stepIndex + 1} ИЗ ${HELP_TOUR.length}</span>
            <div class="help-tour-icon">${step.icon}</div>
            <h2 id="help-tour-title">${esc(step.title)}</h2>
            <p>${esc(step.text)}</p>
            <div class="help-tour-where"><small>ГДЕ НАЙТИ</small><b>${esc(step.where)}</b></div>
          </div>
          ${helpTourDemo(step.demo)}
        </div>
        <footer class="help-tour-actions">
          <button type="button" class="btn ghost" id="help-tour-back" ${stepIndex === 0 ? 'disabled' : ''}>← Назад</button>
          <button type="button" class="btn ghost help-tour-skip" id="help-tour-skip">${mandatory && !S.me.onboarding_completed_at ? 'Пропустить пока' : 'Закрыть'}</button>
          <button type="button" class="btn primary" id="help-tour-next">${isLast ? 'Завершить обучение' : 'Далее →'}</button>
        </footer>
      </section>`;
      const target = typeof step.target === 'function' ? step.target() : null;
      if (target) {
        priorTarget = target;
        target.classList.add(target.matches('[data-help-tour]') ? 'help-tour-button-target' : 'help-tour-target');
        liftedSidebar = target.closest('.sidebar');
        if (liftedSidebar && window.innerWidth > 860) {
          liftedSidebar.classList.add('help-tour-lift');
        } else liftedSidebar = null;
      }
      $('.help-tour-close', overlay).onclick = close;
      $('#help-tour-skip', overlay).onclick = close;
      $('#help-tour-back', overlay).onclick = () => { if (stepIndex > 0) changeStep(stepIndex - 1); };
      $('#help-tour-next', overlay).onclick = (event) => {
        if (isLast) complete(event.currentTarget);
        else changeStep(stepIndex + 1);
      };
      if (stepIndex === 0) $('.help-tour-next', overlay).focus();
    };
    const changeStep = async (nextIndex) => {
      stepIndex = nextIndex;
      const destination = typeof HELP_TOUR[stepIndex].route === 'function' ? HELP_TOUR[stepIndex].route() : HELP_TOUR[stepIndex].route;
      if (destination && (location.hash || '#/') !== destination) {
        history.replaceState(null, '', destination);
        await route();
      }
      renderStep();
    };
    const onKey = (event) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight' && stepIndex < HELP_TOUR.length - 1) changeStep(stepIndex + 1);
      else if (event.key === 'ArrowLeft' && stepIndex > 0) changeStep(stepIndex - 1);
    };
    overlay.addEventListener('mousedown', (event) => { if (event.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    renderStep();
  }

  function modal(title, body, { wide, onMount } = {}) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="modal-head"><h2>${esc(title)}</h2><button class="x" aria-label="Закрыть">×</button></div><div class="modal-body">${body}</div></div>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
    $('.x', bg).onclick = close;
    document.body.appendChild(bg);
    if (onMount) onMount(bg, close);
    const first = $('input,select,textarea', bg);
    if (first) first.focus();
    return { el: bg, close };
  }

  function formData(root) {
    const o = {};
    $$('[name]', root).forEach((el) => {
      if (el.type === 'checkbox') {
        if (el.dataset.multi) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked;
      } else o[el.name] = el.value;
    });
    return o;
  }

  const plat = (id) => (S.meta.platforms.find((p) => p.id === id) || { label: id, short: id, color: '#999' });
  const pchip = (id) => { const p = plat(id); return `<span class="chip"><span class="pdot" style="background:${p.color}"></span>${esc(p.short)}</span>`; };
  const areaLabel = (id) => (S.meta.areas.find((a) => a.id === id) || { label: id }).label;
  const statusLabel = (id) => (S.meta.taskStatuses.find((a) => a.id === id) || { label: id }).label;
  const SVC = { ads: 'Реклама', seo: 'SEO', geo: 'GEO' };
  const svcChips = (arr) => (arr || []).map((s) => `<span class="chip accent svc">${SVC[s] || s}</span>`).join(' ');
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
  const userOpts = (cur, empty = '— не назначен —') => opt('', empty, cur) + S.users.map((u) => opt(u.id, u.name || u.username, cur)).join('');
  const canManage = () => S.me && (S.me.role === 'admin' || S.me.role === 'lead');
  const today = () => S.meta.today;
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const monthStart = (d) => d.slice(0, 8) + '01';
  const prevMonth = (d) => monthStart(addDays(monthStart(d), -1));
  const monthEnd = (d) => { const [y, m] = d.split('-').map(Number); return `${d.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };
  const inkOn = (hex) => { const n = parseInt(hex.slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.62 ? '#1d1d1d' : '#fff'; };
  const pctClass = (p, lo = 85, hi = 110) => (p === null || p === undefined ? '' : p > hi ? 'bad' : p < lo ? 'warn' : '');
  function attachTip(el, text) {
    let tip;
    const show = () => {
      if (tip) return;
      tip = document.createElement('div');
      tip.className = 'float-tip';
      tip.textContent = text;
      document.body.appendChild(tip);
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth || 280;
      const th = tip.offsetHeight || 40;
      const left = Math.min(Math.max(r.left + r.width / 2 - tw / 2, 10), window.innerWidth - tw - 10);
      const top = Math.max(r.bottom + 10, 10);
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    };
    const hide = () => { if (tip) { tip.remove(); tip = null; } };
    el.addEventListener('mouseenter', show);
    el.addEventListener('mouseleave', hide);
    el.addEventListener('focus', show);
    el.addEventListener('blur', hide);
  }

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    seo: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    geo: '<path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z"/>',
    team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.8.7 3 2.5 3.5 5.4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
  };
  const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;

  // ---------- login ----------
  function renderLogin() {
    app.innerHTML = `
      <div class="login"><div class="login-card">
        <div class="brand" style="padding:0"><button type="button" class="login-kote" aria-label="Открыть мотивирующее сообщение от КОТЭ"><img src="/kote-performance-logo.png" alt=""></button><div class="brand-name" style="color:#fff">КонтентФерма<small>Реклама · продвижение</small></div></div>
        <h1>Продвижение под контролем</h1>
        <p>Реклама, SEO и GEO всех проектов — бюджеты, результаты и задачи в одном месте.</p>
        <form class="card form" id="lf">
          <label class="f">Логин или email Mattermost<input class="inp" name="login" autocomplete="username" required></label>
          <label class="f">Пароль<input class="inp" name="password" type="password" autocomplete="current-password" required></label>
          <div class="err-line" id="lerr"></div>
          <button class="btn primary" style="justify-content:center">Войти</button>
        </form>
      </div></div>`;
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      $('#lerr').textContent = '';
      try {
        const r = await post('/login', formData(e.target));
        S.me = r.user;
        await boot();
        maybeShowKoteWelcome({ explicitLogin: true, userId: S.me.id });
      } catch (err) { $('#lerr').textContent = err.message; }
    };
    $('.login-kote').onclick = showKoteMotivation;
  }

  // ---------- shell ----------
  async function loadProjects() { S.projects = await get('/projects'); }

  function shell() {
    app.innerHTML = `
      <div class="mobile-bar"><button id="mnav" aria-label="Открыть меню">☰</button><button type="button" class="mobile-kote" aria-label="Открыть КОТЭ и получить поддержку"><img src="/kote-performance-logo.png" alt=""></button><span class="mobile-brand"><b>КонтентФерма</b><small>Реклама · продвижение</small></span></div>
      <div class="app">
        <aside class="sidebar" id="sb">
          <div class="brand">
            <button type="button" class="brand-mark" title="Нажми — КОТЭ поделится поддержкой" aria-label="Открыть мотивирующее сообщение от КОТЭ">
              <img src="/kote-performance-logo.png" alt="КОТЭ — реклама и продвижение">
            </button>
            <div class="brand-name">КонтентФерма<small>Реклама · продвижение</small></div>
          </div>
          <a class="nav-item" href="#/" data-nav="home">${icon('home')}Обзор</a>
          <a class="nav-item" href="#/tasks" data-nav="tasks">${icon('tasks')}Задачи<span class="count hidden" id="mytasks"></span></a>
          <a class="nav-item" href="#/chats" data-nav="chats">${icon('chat')}Чаты команды<span class="count hidden" id="chat-unread"></span></a>
          <a class="nav-item" href="#/seo" data-nav="seo">${icon('seo')}SEO</a>
          <a class="nav-item" href="#/geo" data-nav="geo">${icon('geo')}GEO / AI</a>
          ${S.me.role === 'admin' ? `<a class="nav-item" href="#/team" data-nav="team">${icon('team')}Команда</a>` : ''}
          ${canManage() ? `<a class="nav-item" href="#/settings" data-nav="settings">${icon('key')}Сервисы и ключи</a>` : ''}
          <a class="nav-item" href="#/help" data-nav="help">${icon('help')}Подключения</a>
          <div class="nav-sep">Проекты</div>
          <div id="navp"></div>
          ${canManage() ? '<button class="nav-item nav-project" id="addp" style="opacity:.75">＋ Новый проект</button>' : ''}
          <div class="sidebar-foot"><div class="who">${esc(S.me.name || S.me.username)}</div><div class="faint" style="color:rgba(255,255,255,.6);font-size:12px;margin-bottom:6px">${{ admin: 'Администратор', lead: 'Руководитель', specialist: 'Специалист' }[S.me.role]}</div><button id="logout">Выйти</button></div>
        </aside>
        <main class="main" id="main"></main>
      </div>
      <button type="button" class="help-tour-fab" id="help-tour-fab" data-help-tour aria-label="Помощь и обучение" title="Помощь и обучение">?</button>`;
    $('#logout').onclick = async () => { await post('/logout'); S.me = null; renderLogin(); };
    $('#mnav').onclick = () => $('#sb').classList.toggle('open');
    $('.brand-mark').onclick = showKoteMotivation;
    $('.mobile-kote').onclick = showKoteMotivation;
    $('#help-tour-fab').onclick = () => showHelpTour();
    if ($('#addp')) $('#addp').onclick = () => projectModal();
    renderNavProjects();
  }

  function renderNavProjects() {
    const el = $('#navp');
    if (!el) return;
    el.innerHTML = S.projects.filter((p) => p.status !== 'archived').map((p) =>
      `<a class="nav-item nav-project" href="#/p/${p.id}" data-nav="p${p.id}"><span class="dot ${p._bad ? 'bad' : ''}"></span>${esc(p.name)}</a>`).join('') || '<div class="faint" style="padding:6px 12px;color:rgba(255,255,255,.5)">Пока нет проектов</div>';
    markNav();
  }

  // «Поделиться»: ссылка на текущий отчёт/фильтр. Состояние — в query после хеша:
  // #/p/<id>/<вкладка>?per=30&ad=<компания>&cmp=[[platform,campaign_id],…]&ax=day&m=spend · #/?m=2026-10-01
  const hashQuery = () => new URLSearchParams((location.hash.split('?')[1]) || '');
  const ICON_LINK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
  const shareBtn = (id, what) => `<button type="button" class="share-ic" id="${id}" title="Скопировать ссылку на ${what} — отправить команде" aria-label="Скопировать ссылку">${ICON_LINK}</button>`;
  async function copyLink(path, params, what) {
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.set(k, v); });
    const url = `${location.origin}/#/${path}${q.toString() ? `?${q}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(`Ссылка на ${what} скопирована — вставьте в чат команды`);
    } catch (e) {
      window.prompt('Скопируйте ссылку и отправьте команде:', url);
    }
  }

  function markNav() {
    const h = (location.hash || '#/').split('?')[0];
    const key = h.startsWith('#/p/') ? 'p' + h.split('/')[2] : (h.split('/')[1] || 'home');
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  }

  const chatTypeLabel = { O: 'Канал', P: 'Закрытый канал', D: 'Личные сообщения', G: 'Групповой чат' };
  const chatTaskStatus = (id) => (S.meta.taskStatuses.find((x) => x.id === id) || {}).label || id;
  const chatText = (value) => {
    let s = esc(value || '');
    s = s.replace(/\[([^\]]+)\]\(#\/p\/(\d+)\/tasks(?:\?task=(\d+))?\)/g,
      (_, title, projectId, taskId) => {
        const task = taskId && (S.chat.tasks || []).find((t) => String(t.id) === String(taskId));
        const status = task ? chatTaskStatus(task.status) : '';
        return `<a class="chat-task-link" href="#/p/${projectId}/tasks${taskId ? `?task=${taskId}` : ''}" title="${taskId ? `Задача #${taskId}` : 'Открыть задачи проекта'}">☑ ${title}${status ? ` <small>${esc(status)}</small>` : ''}</a>`;
      });
    s = s.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    return s.replace(/\n/g, '<br>');
  };
  async function loadChatList() {
    S.chat.list = await get('/chats');
    const badge = $('#chat-unread');
    if (badge) {
      const n = S.chat.list.unreadChannels || 0;
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.classList.toggle('hidden', !n);
    }
  }
  async function loadChatPosts(channelId, { silent = false, before = '' } = {}) {
    const current = S.chat.posts[channelId] || { posts: [] };
    if (!before && !silent) S.chat.posts[channelId] = { ...current, loading: true };
    try {
      const data = await get(`/chats/${encodeURIComponent(channelId)}/posts${before ? `?before=${encodeURIComponent(before)}` : ''}`);
      const prev = S.chat.posts[channelId] || {};
      const map = new Map([...(prev.posts || []), ...(data.posts || [])].map((p) => [p.id, p]));
      S.chat.posts[channelId] = { posts: [...map.values()].sort((a, b) => a.at - b.at), hasMore: data.hasMore, oldestId: data.oldestId };
      const ch = S.chat.list && S.chat.list.channels.find((x) => x.id === channelId);
      if (ch) {
        ch.unread = 0;
        ch.mentions = 0;
        S.chat.list.unreadChannels = S.chat.list.channels.filter((x) => x.unread > 0 && !x.muted).length;
        const badge = $('#chat-unread');
        if (badge) {
          const n = S.chat.list.unreadChannels;
          badge.textContent = n > 99 ? '99+' : String(n);
          badge.classList.toggle('hidden', !n);
        }
      }
    } catch (err) {
      if (!silent) S.chat.posts[channelId] = { error: err.message, posts: [] };
      else throw err;
    }
  }
  function chatFileHtml(files) {
    if (!files || !files.length) return '';
    return `<div class="team-chat-files">${files.map((f) => f.image
      ? `<a href="/api/chats/files/${encodeURIComponent(f.id)}?download=1" target="_blank" rel="noopener"><img src="/api/chats/files/${encodeURIComponent(f.id)}?kind=thumb" alt="${esc(f.name)}"></a>`
      : `<a class="team-chat-file" href="/api/chats/files/${encodeURIComponent(f.id)}?download=1">📎 ${esc(f.name)}</a>`).join('')}</div>`;
  }
  async function pageChats(main, channelId) {
    try {
      await loadChatList();
      if (channelId && (!S.chat.posts[channelId] || !S.chat.posts[channelId].posts.length)) await loadChatPosts(channelId);
    } catch (err) {
      main.innerHTML = `<div class="empty"><span class="em">⚠️</span>${esc(err.message)}${err.message.includes('выйдите') ? '<div class="mt"><button class="btn" id="chat-relogin">Выйти и войти</button></div>' : ''}</div>`;
      if ($('#chat-relogin', main)) $('#chat-relogin', main).onclick = async () => { await post('/logout'); S.me = null; renderLogin(); };
      return;
    }
    const C = S.chat;
    const selected = C.list.channels.find((c) => c.id === channelId);
    const query = C.filter.toLowerCase().trim();
    const channels = C.list.channels.filter((c) => !query || c.name.toLowerCase().includes(query));
    const data = channelId ? C.posts[channelId] : null;
    const compose = (channelId && selected) ? `<section class="team-chat-room">
      <header class="team-chat-head"><a class="team-chat-back" href="#/chats">←</a><div><b>${esc(selected.name)}</b><small>${esc(chatTypeLabel[selected.type] || 'Чат')}${selected.purpose ? ` · ${esc(selected.purpose)}` : ''}</small></div>
        ${S.me.links && S.me.links.mattermost ? `<a class="btn ghost sm" href="${esc(S.me.links.mattermost)}" target="_blank" rel="noopener">Открыть Mattermost ↗</a>` : ''}</header>
      <div class="team-chat-stream" id="team-chat-stream">
        ${data && data.hasMore ? `<div class="team-chat-older"><button class="btn ghost sm" id="chat-older">Показать раньше</button></div>` : ''}
        ${!data || data.loading ? '<div class="empty">Загружаем переписку…</div>' : data.error ? `<div class="empty">${esc(data.error)}</div>` : (data.posts || []).map((p) => `
          <article class="team-chat-post${p.mine ? ' mine' : ''}${p.rootId ? ' reply-post' : ''}">
            <div class="team-chat-avatar">${esc(p.initials || '?')}</div><div class="team-chat-bubble">
              <div class="team-chat-meta"><b>${p.mine ? 'Вы' : esc(p.author)}</b><small>${esc(p.time)}${p.edited ? ' · изменено' : ''}</small></div>
              ${p.rootId ? '<div class="team-chat-replyhint">ответ в треде</div>' : ''}
              ${p.text ? `<div class="team-chat-text">${chatText(p.text)}</div>` : ''}
              ${chatFileHtml(p.files)}
              ${!p.rootId ? `<button type="button" class="team-chat-thread" data-thread="${esc(p.id)}">Ответить в тред</button>` : ''}
            </div>
          </article>`).join('') || '<div class="empty">Сообщений пока нет — напишите первым.</div>'}
      </div>
      ${C.thread ? `<aside class="team-chat-thread-panel"><div class="row between"><b>Тред</b><button id="chat-thread-close" class="icon-btn" type="button">×</button></div>
        ${(C.thread.posts || []).map((p) => `<div class="team-chat-thread-post"><b>${p.mine ? 'Вы' : esc(p.author)}</b><small>${esc(p.time)}</small><div>${chatText(p.text)}</div></div>`).join('')}</aside>` : ''}
      ${C.reply ? `<div class="team-chat-replying">Ответ в тред · ${esc(C.reply.author)} <button id="chat-cancel-reply" type="button">×</button></div>` : ''}
      <form class="team-chat-compose" id="team-chat-form">
        <input id="team-chat-file" type="file" multiple hidden>
        <button type="button" id="team-chat-attach" class="btn ghost" title="Прикрепить файл">📎</button>
        <textarea id="team-chat-input" rows="1" placeholder="Сообщение… / — вставить задачу">${esc(C.draft)}</textarea>
        <button class="btn primary" type="submit">Отправить</button>
        <div class="team-chat-pending">${C.pending.map((f) => `<span>${esc(f.name)} <button type="button" data-file-remove="${esc(f.id)}">×</button></span>`).join('')}</div>
        <div class="team-chat-task-pick" id="team-chat-task-pick"></div>
      </form>
    </section>` : `<section class="team-chat-empty"><div>💬<p>Выберите чат слева</p></div></section>`;
    main.innerHTML = `<div class="page-head"><div><h1>Чаты команды</h1><div class="sub">Каналы, группы и личные сообщения Mattermost</div></div></div>
      <div class="team-chat-layout"><aside class="team-chat-list"><div class="team-chat-list-head"><input id="team-chat-search" class="inp" placeholder="Найти чат…" value="${esc(C.filter)}"><button id="team-chat-new" class="btn ghost" type="button" title="Написать коллеге">＋</button></div>
        <div class="team-chat-items">${channels.map((c) => `<a class="team-chat-item${c.id === channelId ? ' active' : ''}${c.unread ? ' unread' : ''}" href="#/chats/${encodeURIComponent(c.id)}">
          <span class="team-chat-channel-icon">${c.type === 'O' || c.type === 'P' ? '#' : esc(c.initials || '•')}</span><span><b>${esc(c.name)}</b><small>${esc(chatTypeLabel[c.type] || 'Чат')}${c.lastTime ? ` · ${esc(c.lastTime)}` : ''}</small></span>
          ${c.mentions ? `<i>@${c.mentions}</i>` : c.unread ? `<i>${c.unread > 99 ? '99+' : c.unread}</i>` : ''}</a>`).join('') || '<div class="empty">Чатов не найдено</div>'}</div>
      </aside>${compose}</div>`;
    const input = $('#team-chat-input', main);
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      input.oninput = () => { C.draft = input.value; updateChatPicker(input); };
      input.onkeydown = (e) => {
        const pick = $('#team-chat-task-pick', main);
        if (pick && pick.dataset.open === '1' && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault();
          const max = (C.pickerItems || []).length - 1;
          C.pickerIndex = Math.max(0, Math.min(max, (C.pickerIndex || 0) + (e.key === 'ArrowDown' ? 1 : -1)));
          updatePickerSelection(pick);
        } else if (pick && pick.dataset.open === '1' && ['Enter', 'Tab'].includes(e.key)) {
          e.preventDefault();
          const chosen = pick.querySelector(`[data-pick-index="${C.pickerIndex || 0}"]`);
          if (chosen) chosen.click();
        } else if (pick && pick.dataset.open === '1' && e.key === 'Escape') {
          e.preventDefault(); pick.innerHTML = ''; pick.dataset.open = '0';
        } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          sendTeamChat(channelId);
        }
      };
      if (!C.chatTimer) C.chatTimer = setInterval(async () => {
        const activeId = decodeURIComponent((location.hash.split('?')[0].split('/')[2] || ''));
        if (document.hidden || !activeId || !location.hash.startsWith('#/chats/')) return;
        try { await loadChatPosts(activeId, { silent: true }); await loadChatList(); if (!document.activeElement || document.activeElement.id !== 'team-chat-input') pageChats($('#main'), activeId); } catch (e) { /* next poll retries */ }
      }, 10000);
    }
    const search = $('#team-chat-search', main);
    if (search) search.oninput = () => { C.filter = search.value; const pos = search.selectionStart; pageChats(main, channelId).then(() => { const next = $('#team-chat-search', main); if (next) { next.focus(); next.setSelectionRange(pos, pos); } }); };
    if ($('#team-chat-older', main)) $('#team-chat-older', main).onclick = async () => {
      const cur = C.posts[channelId];
      if (cur && cur.oldestId) {
        const stream = $('#team-chat-stream', main);
        const oldHeight = stream ? stream.scrollHeight : 0;
        const oldTop = stream ? stream.scrollTop : 0;
        await loadChatPosts(channelId, { before: cur.oldestId });
        await pageChats(main, channelId);
        const next = $('#team-chat-stream', main);
        if (next) next.scrollTop = oldTop + next.scrollHeight - oldHeight;
      }
    };
    if ($('#team-chat-attach', main)) $('#team-chat-attach', main).onclick = () => $('#team-chat-file', main).click();
    if ($('#team-chat-file', main)) $('#team-chat-file', main).onchange = async (e) => {
      const files = [...e.target.files].slice(0, Math.max(0, 5 - C.pending.length));
      for (const file of files) {
        try {
          const res = await fetch(`/api/chats/${encodeURIComponent(channelId)}/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
          const body = await res.json();
          if (!res.ok) throw new Error(body.message || 'Не удалось приложить файл');
          C.pending.push(body);
        } catch (err) { fail(err); }
      }
      e.target.value = ''; pageChats(main, channelId);
    };
    $$('[data-file-remove]', main).forEach((b) => { b.onclick = () => { C.pending = C.pending.filter((f) => f.id !== b.dataset.fileRemove); pageChats(main, channelId); }; });
    $$('.team-chat-thread', main).forEach((b) => { b.onclick = async () => { try { C.thread = await get(`/chats/${encodeURIComponent(channelId)}/threads/${encodeURIComponent(b.dataset.thread)}`); C.reply = { id: b.dataset.thread, author: 'сообщение' }; pageChats(main, channelId); } catch (e) { fail(e); } }; });
    if ($('#chat-thread-close', main)) $('#chat-thread-close', main).onclick = () => { C.thread = null; C.reply = null; pageChats(main, channelId); };
    if ($('#chat-cancel-reply', main)) $('#chat-cancel-reply', main).onclick = () => { C.reply = null; pageChats(main, channelId); };
    if ($('#team-chat-form', main)) $('#team-chat-form', main).onsubmit = (e) => { e.preventDefault(); sendTeamChat(channelId); };
    if ($('#team-chat-new', main)) $('#team-chat-new', main).onclick = () => openTeamDirect(main);
    const stream = $('#team-chat-stream', main);
    if (stream && !data?.loading) stream.scrollTop = stream.scrollHeight;
  }
  async function updateChatPicker(input) {
    const host = $('#team-chat-task-pick');
    if (!host) return;
    const beforeCaret = input.value.slice(0, input.selectionStart);
    const taskMatch = /(?:^|\s)\/([^\s/]*)$/.exec(beforeCaret);
    const mentionMatch = /(?:^|\s)@([^\s@]*)$/.exec(beforeCaret);
    if (!taskMatch && !mentionMatch) { host.innerHTML = ''; host.dataset.open = '0'; return; }
    if (mentionMatch) {
      if (!S.chat.people) S.chat.people = await get('/chats/people').catch(() => []);
      const q = mentionMatch[1].toLowerCase();
      const people = S.chat.people.filter((u) => `${u.name} ${u.username || ''}`.toLowerCase().includes(q)).slice(0, 8);
      S.chat.pickerItems = people.map((u) => ({ kind: 'mention', user: u }));
      S.chat.pickerIndex = 0;
      host.dataset.open = people.length ? '1' : '0';
      host.innerHTML = people.length ? `<div class="team-chat-pick-list">${people.map((u, i) => `<button type="button" data-pick-index="${i}" data-mention="${esc(u.username || '')}"><b>${esc(u.name)}</b><small>@${esc(u.username || '')}</small></button>`).join('')}</div>` : '<span>Коллеги не найдены</span>';
      $$('[data-mention]', host).forEach((b) => { b.onclick = () => {
        const start = input.selectionStart;
        const prefix = input.value.slice(0, start).replace(/(?:^|\s)@[^\s@]*$/, (m) => m.startsWith(' ') ? ' ' : '');
        const link = `@${b.dataset.mention} `;
        input.value = `${prefix}${link}${input.value.slice(start)}`;
        input.focus(); input.setSelectionRange(prefix.length + link.length, prefix.length + link.length);
        S.chat.draft = input.value; host.innerHTML = ''; host.dataset.open = '0';
      }; });
      return;
    }
    if (!S.chat.tasks) S.chat.tasks = await get('/tasks').catch(() => []);
    const q = taskMatch[1].toLowerCase();
    const tasks = S.chat.tasks.filter((t) => !q || `${t.title} ${t.project_name} ${t.assignee_name || ''}`.toLowerCase().includes(q)).slice(0, 8);
    S.chat.pickerItems = tasks.map((t) => ({ kind: 'task', task: t }));
    S.chat.pickerIndex = 0;
    host.dataset.open = tasks.length ? '1' : '0';
    host.innerHTML = tasks.length ? `<div class="team-chat-pick-list">${tasks.map((t, i) => `<button type="button" data-pick-index="${i}" data-task-link="${esc(t.id)}" data-task-title="${esc(t.title)}" data-project-id="${esc(t.project_id)}"><b>${esc(t.title)}</b><small>${esc(t.project_name)} · ${esc(chatTaskStatus(t.status))}${t.due_date ? ` · до ${esc(t.due_date)}` : ''}</small></button>`).join('')}</div>
      <div class="team-chat-pick-preview"><small>ЗАДАЧА</small><b>${esc(tasks[0].title)}</b><span>${esc(tasks[0].project_name)} · ${esc(chatTaskStatus(tasks[0].status))}</span>${tasks[0].due_date ? `<span>Срок: ${esc(tasks[0].due_date)}</span>` : ''}${tasks[0].assignee_name ? `<span>Ответственный: ${esc(tasks[0].assignee_name)}</span>` : ''}</div>` : '<span>Задачи не найдены</span>';
    $$('[data-task-link]', host).forEach((b) => { b.onclick = () => {
      const start = input.selectionStart;
      const prefix = input.value.slice(0, start).replace(/(?:^|\s)\/[^\s/]*$/, (m) => m.startsWith(' ') ? ' ' : '');
      const suffix = input.value.slice(start);
      const link = `[${b.dataset.taskTitle}](#/p/${b.dataset.projectId}/tasks?task=${b.dataset.taskLink})`;
      input.value = `${prefix}${link}${suffix ? ' ' + suffix : ''}`;
      input.focus(); input.setSelectionRange(prefix.length + link.length, prefix.length + link.length);
      S.chat.draft = input.value; host.innerHTML = ''; host.dataset.open = '0';
    }; });
    updatePickerSelection(host);
  }
  function updatePickerSelection(host) {
    const items = S.chat.pickerItems || [];
    const selected = items[S.chat.pickerIndex || 0];
    $$('[data-pick-index]', host).forEach((b) => b.classList.toggle('selected', Number(b.dataset.pickIndex) === (S.chat.pickerIndex || 0)));
    if (selected && selected.kind === 'task') {
      const t = selected.task;
      const preview = $('.team-chat-pick-preview', host);
      if (preview) preview.innerHTML = `<small>ЗАДАЧА</small><b>${esc(t.title)}</b><span>${esc(t.project_name)} · ${esc(chatTaskStatus(t.status))}</span>${t.due_date ? `<span>Срок: ${esc(t.due_date)}</span>` : ''}${t.assignee_name ? `<span>Ответственный: ${esc(t.assignee_name)}</span>` : ''}`;
    }
  }
  async function sendTeamChat(channelId) {
    const C = S.chat;
    const input = $('#team-chat-input');
    const text = String(input ? input.value : C.draft).trim();
    if (!text && !C.pending.length) return;
    const body = { text, rootId: C.reply && C.reply.id || '', fileIds: C.pending.map((f) => f.id) };
    try {
      await post(`/chats/${encodeURIComponent(channelId)}/posts`, body);
      C.draft = ''; C.pending = []; C.reply = null; C.thread = null;
      await loadChatPosts(channelId); await loadChatList();
      pageChats($('#main'), channelId);
    } catch (err) { fail(err); }
  }
  async function openTeamDirect(main) {
    try {
      if (!S.chat.people) S.chat.people = await get('/chats/people');
      const people = S.chat.people;
      if (!people.length) return toast('В Mattermost не найдено коллег', true);
      const dlg = modal('Написать коллеге', `<label class="f">Коллега<select id="chat-person" class="inp">${people.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select></label><div class="modal-foot"><button id="chat-open-direct" class="btn primary" type="button">Открыть чат</button></div>`);
      $('#chat-open-direct', dlg.el).onclick = async () => {
        try { const r = await post('/chats/direct', { userId: $('#chat-person', dlg.el).value }); dlg.close(); location.hash = `#/chats/${encodeURIComponent(r.id)}`; }
        catch (e) { fail(e); }
      };
    } catch (err) { fail(err); }
  }

  async function route() {
    const main = $('#main');
    if (!main) return;
    $('#sb').classList.remove('open');
    markNav();
    const parts = (location.hash || '#/').split('?')[0].slice(2).split('/');
    main.innerHTML = '<div class="empty">Загрузка…</div>';
    try {
      if (!parts[0]) await pageOverview(main);
      else if (parts[0] === 'tasks') await pageTasks(main);
      else if (parts[0] === 'chats') await pageChats(main, parts[1] || '');
      else if (parts[0] === 'seo') await pageSeoAll(main);
      else if (parts[0] === 'geo') await pageGeoAll(main);
      else if (parts[0] === 'team') await pageTeam(main);
      else if (parts[0] === 'help') await pageHelp(main);
      else if (parts[0] === 'settings') await pageSettings(main);
      else if (parts[0] === 'p') await pageProject(main, +parts[1], parts[2] || 'summary');
      else main.innerHTML = '<div class="empty">Страница не найдена</div>';
    } catch (e) {
      main.innerHTML = `<div class="empty"><span class="em">⚠️</span>${esc(e.message)}</div>`;
    }
    window.scrollTo(0, 0);
  }

  // ---------- overview ----------
  let overviewMonth = null;
  async function pageOverview(main) {
    const hq = hashQuery();
    if (hq.get('m') && /^\d{4}-\d{2}-01$/.test(hq.get('m'))) overviewMonth = hq.get('m');
    overviewMonth = overviewMonth || monthStart(today());
    if (location.hash.includes('?')) history.replaceState(null, '', location.hash.split('?')[0]);
    const d = await get(`/overview?month=${overviewMonth}`);
    const isCur = overviewMonth === monthStart(today());
    const t = d.totals;
    // итоги — в общей валюте проектов; разные валюты сложить нельзя честно, предупреждаем
    const curs = [...new Set(d.projects.map((x) => x.currency || 'RUB'))];
    F.setCur(curs.length === 1 ? curs[0] : 'RUB');
    const mixedCur = curs.length > 1;
    const spendPct = t.budget ? t.spend / t.budget * 100 : null;
    const elapsed = isCur ? +today().slice(8) : +monthEnd(overviewMonth).slice(8);
    const expected = t.budget ? t.budget * elapsed / +monthEnd(overviewMonth).slice(8) : null;
    const badIds = new Set(d.projects.filter((p) => p.alertsHigh).map((p) => p.id));
    S.projects.forEach((p) => { p._bad = badIds.has(p.id); });
    renderNavProjects();

    main.innerHTML = `
      <div class="page-head">
        <div><h1>Обзор</h1><div class="sub">${esc(F.month(overviewMonth))}${isCur ? ` · ${elapsed}-й день месяца` : ' · итог месяца'}</div></div>
        <div class="row">
          ${shareBtn('share-ov', 'обзор за этот месяц')}
          <div class="seg" id="mseg">
            <button data-m="${monthStart(today())}" class="${isCur ? 'active' : ''}">Этот месяц</button>
            <button data-m="${prevMonth(today())}" class="${overviewMonth === prevMonth(today()) ? 'active' : ''}">Прошлый</button>
            <button data-m="${prevMonth(prevMonth(today()))}" class="${overviewMonth === prevMonth(prevMonth(today())) ? 'active' : ''}">${esc(F.month(prevMonth(prevMonth(today()))).split(' ')[0])}</button>
          </div>
          ${canManage() ? '<button class="btn primary" id="np">＋ Проект</button>' : ''}
        </div>
      </div>
      <div class="grid g-5">
        <div class="card kpi"><div class="label">Расход${mixedCur ? ' <span title="Проекты ведутся в разных валютах — итог сложен без пересчёта" style="cursor:help">⚠</span>' : ''}</div><div class="value">${F.money(t.spend)}</div>
          <div class="foot">${t.budget ? `из ${F.money(t.budget)} · ${F.pct(spendPct)}` : 'план не задан'}</div>
          ${t.budget ? `<div class="bar-track"><div class="bar-fill ${pctClass(spendPct / (expected / t.budget), 85, 112)}" style="width:${Math.min(100, spendPct)}%"></div>${expected ? `<div class="bar-mark" style="left:${Math.min(100, expected / t.budget * 100)}%" title="Ожидаемый расход на сегодня"></div>` : ''}</div>` : ''}
        </div>
        <div class="card kpi"><div class="label">Лиды</div><div class="value">${F.int(t.leads)}</div><div class="foot">по всем рекламным каналам</div></div>
        <div class="card kpi"><div class="label">Целевые переходы</div><div class="value">${F.int(t.transitions)}</div><div class="foot">по всем проектам</div></div>
        <div class="card kpi"><div class="label">Средний CPL</div><div class="value">${F.money(t.cpl)}</div><div class="foot">${t.revenue ? `выручка ${F.money(t.revenue)}` : 'стоимость лида'}</div></div>
        <div class="card kpi"><div class="label">Проекты</div><div class="value">${t.projects}</div><div class="foot">${d.alerts.length ? `<span class="chip ${d.alerts.some((a) => a.level === 'high') ? 'bad' : 'warn'}">${d.alerts.length} сигнал(ов)</span>` : '<span class="chip good">всё спокойно</span>'}</div></div>
      </div>
      <div class="grid g-21 mt">
        <div class="card"><div class="card-head"><h3>Расход по дням · 30 дней</h3><span class="hint">все проекты</span></div><div class="chart" id="ch-spend"></div></div>
        <div class="card"><div class="card-head"><h3>Требует внимания</h3><span class="hint">${d.alerts.length}</span></div>
          <div class="alerts" style="max-height:236px;overflow:auto">${d.alerts.length ? d.alerts.map(alertHtml).join('') : '<div class="empty"><span class="em">🌱</span>Сигналов нет</div>'}</div></div>
      </div>
      <div class="card mt">
        <div class="card-head"><h3>Проекты</h3><span class="hint">пейсинг = прогноз расхода к концу месяца относительно плана</span></div>
        <div class="table-wrap"><table class="t"><thead><tr>
          <th>Проект</th><th>Каналы</th><th>Расход / план</th><th class="r">Прогноз</th><th class="r">Лиды</th><th class="r">Целевые переходы</th><th class="r">CPL · все цели</th><th class="r">SEO ТОП-10</th><th class="r">GEO</th><th class="r">Задачи</th><th></th>
        </tr></thead><tbody>
        ${d.projects.map((p) => {
          const pc = p.pacing;
          return `<tr class="click" data-href="#/p/${p.id}">
            <td><div class="pname">${esc(p.name)}<small>${esc(p.client_name || '')}${p.status === 'paused' ? ' · на паузе' : ''}</small></div><div class="row" style="gap:4px;margin-top:4px">${svcChips(p.services)}</div></td>
            <td><div class="row" style="gap:4px">${p.platforms.filter((x) => x !== 'metrika').map(pchip).join('') || '<span class="faint">—</span>'}</div></td>
            <td class="nowrap"><div class="num" style="font-weight:700">${F.moneyShort(pc.spend)} <span class="faint">/ ${pc.budget ? F.moneyShort(pc.budget) : '—'} ${F.sym(p.currency)}</span></div>
              ${pc.budget ? `<span class="mini-bar"><span class="${pctClass(pc.pacePct, 85, 112)}" style="width:${Math.min(100, pc.spendPct)}%"></span></span>` : ''}</td>
            <td class="r">${pc.pacePct ? `<span class="chip ${pctClass(pc.pacePct, 85, 112) || 'good'}">${F.pct(pc.pacePct)}</span>` : '—'}</td>
            <td class="r num"><b>${F.int(pc.leads)}</b>${pc.leadsPlan ? `<span class="faint"> / ${F.int(pc.leadsPlan)}</span>` : ''}</td>
            <td class="r num"><b>${F.int(pc.transitions || 0)}</b></td>
            <td class="r num nowrap"><b class="${pc.cplTarget && pc.cpl > pc.cplTarget * 1.1 ? 'overdue' : ''}">${F.money(pc.cpl, F.sym(p.currency))}</b>${pc.cplTarget ? `<div class="faint" style="font-size:12px">цель ${F.money(pc.cplTarget, F.sym(p.currency))}</div>` : ''}</td>
            <td class="r num">${p.seo ? `${p.seo.top10}<span class="faint"> / ${p.seo.total}</span>` : '<span class="faint">—</span>'}</td>
            <td class="r num">${p.geo && p.geo.checks ? F.pct(p.geo.visibility) : '<span class="faint">—</span>'}</td>
            <td class="r num">${p.tasks.open}${p.tasks.overdue ? ` <span class="overdue" title="просрочено">· ⚠${p.tasks.overdue}</span>` : ''}</td>
            <td class="r">${p.alerts ? `<span class="chip ${p.alertsHigh ? 'bad' : 'warn'}">${p.alerts}</span>` : ''}</td>
          </tr>`;
        }).join('') || '<tr><td colspan="11"><div class="empty"><span class="em">🌱</span>Проектов пока нет</div></td></tr>'}
        </tbody></table></div>
      </div>`;
    $('#share-ov', main).onclick = () => copyLink('', { m: overviewMonth }, 'обзор');
    $$('#mseg button', main).forEach((b) => { b.onclick = () => { overviewMonth = b.dataset.m; route(); }; });
    if ($('#np')) $('#np').onclick = () => projectModal();
    $$('tr[data-href]', main).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
    Charts.bars($('#ch-spend'), d.daily.map((x) => ({ x: x.date, y: x.spend, leads: x.leads })), {
      height: 220,
      tip: (x) => `${F.date(x.x)}<br>Расход <b>${F.money(x.y)}</b><br>Лиды <b>${F.int(x.leads)}</b><br>Целевые переходы <b>${F.int(x.transitions || 0)}</b>`,
    });
  }

  function alertHtml(a) {
    const lv = { high: 'важно', mid: 'внимание', low: 'инфо' }[a.level];
    return `<div class="alert ${a.level}"><span class="lvl">${lv}</span><div>${a.project ? `<a href="#/p/${a.project_id}">${esc(a.project)}</a> · ` : ''}${esc(a.text)}</div></div>`;
  }

  // ---------- project modal ----------
  function projectForm(p = {}) {
    const svcs = p.services || ['ads'];
    return `<form class="form" id="pf">
      <div class="two"><label class="f">Название проекта<input class="inp" name="name" value="${esc(p.name)}" required></label>
      <label class="f">Клиент (юрлицо / бренд)<input class="inp" name="client_name" value="${esc(p.client_name)}"></label></div>
      <div class="two"><label class="f">Сайт<input class="inp" name="site_url" value="${esc(p.site_url)}" placeholder="https://"></label>
      <label class="f">Менеджер проекта<select class="inp" name="manager_id">${userOpts(p.manager_id || (p.id ? '' : S.me.id), '— нет —')}</select></label></div>
      <div class="three">
        <label class="f">Главный KPI<select class="inp" name="kpi_type">${opt('leads', 'Лиды / заявки', p.kpi_type)}${opt('sales', 'Продажи / выручка', p.kpi_type)}${opt('traffic', 'Трафик / охват', p.kpi_type)}</select></label>
        <label class="f">Статус<select class="inp" name="status">${opt('active', 'Активен', p.status)}${opt('paused', 'На паузе', p.status)}${opt('archived', 'Архив', p.status)}</select></label>
        <label class="f">Валюта<select class="inp" name="currency">${opt('RUB', '₽ RUB', p.currency)}${opt('USD', '$ USD', p.currency)}</select></label>
      </div>
      <div class="f" style="font-size:12.5px;font-weight:700;color:var(--ink-2)">Услуги<div class="row" style="margin-top:6px;gap:16px">
        ${['ads', 'seo', 'geo'].map((s) => `<label class="checkline"><input type="checkbox" name="services" data-multi="1" value="${s}" ${svcs.includes(s) ? 'checked' : ''}>${SVC[s]}</label>`).join('')}</div></div>
      <label class="f">Как называют бренд <span class="help">через запятую — для GEO и поиска упоминаний</span><input class="inp" name="brand_terms" value="${esc((p.brand_terms || []).join(', '))}"></label>
      <label class="f">Конкуренты <span class="help">через запятую; синонимы через «|», напр. «Риалвеб|Realweb»</span><input class="inp" name="competitors" value="${esc((p.competitors || []).join(', '))}"></label>
      ${p.id ? `<div class="f" style="font-size:12.5px;font-weight:700;color:var(--ink-2)">Команда проекта <span class="help" style="font-weight:500;color:var(--ink-3)">специалисты видят только свои проекты</span><div class="row" style="margin-top:6px;gap:14px">
        ${S.users.map((u) => `<label class="checkline"><input type="checkbox" name="member_ids" data-multi="1" value="${esc(u.id)}" ${(p.members || []).some((m) => m.id === u.id) ? 'checked' : ''}>${esc(u.name || u.username)}</label>`).join('')}</div></div>` : ''}
      <label class="f">Заметки<textarea class="inp" name="notes" style="min-height:60px">${esc(p.notes)}</textarea></label>
      <div class="modal-foot">${p.id && S.me.role === 'admin' ? '<button type="button" class="btn danger ghost" id="pdel" style="margin-right:auto">Удалить проект</button>' : ''}<button class="btn primary">${p.id ? 'Сохранить' : 'Создать проект'}</button></div>
    </form>`;
  }

  function projectModal(p) {
    modal(p ? 'Настройки проекта' : 'Новый проект', projectForm(p), {
      wide: true,
      onMount: (el, close) => {
        $('#pf', el).onsubmit = async (e) => {
          e.preventDefault();
          try {
            const body = formData(e.target);
            const r = p ? await put(`/projects/${p.id}`, body) : await post('/projects', body);
            close();
            await loadProjects();
            renderNavProjects();
            toast(p ? 'Сохранено' : 'Проект создан');
            if (p) route(); else location.hash = `#/p/${r.id}/channels`;
          } catch (err) { fail(err); }
        };
        if ($('#pdel', el)) $('#pdel', el).onclick = async () => {
          if (!confirm(`Удалить проект «${p.name}» со всей статистикой, задачами и историей? Это необратимо.`)) return;
          try { await del(`/projects/${p.id}`); close(); await loadProjects(); renderNavProjects(); location.hash = '#/'; } catch (err) { fail(err); }
        };
      },
    });
  }

  // ---------- project page ----------
  const PERIODS = [
    ['month', 'Этот месяц'], ['prev', 'Прошлый месяц'], ['7', '7 дней'], ['30', '30 дней'], ['90', '90 дней'],
  ];
  let period = 'month';
  const isCustomPeriod = () => typeof period === 'object' && period && period.from && period.to;
  function periodRange() {
    if (isCustomPeriod()) return [period.from, period.to];
    const t = today();
    if (period === 'month') return [monthStart(t), t];
    if (period === 'prev') return [prevMonth(t), monthEnd(prevMonth(t))];
    return [addDays(t, -(+period - 1)), t];
  }
  const periodQuery = () => {
    if (isCustomPeriod()) return { from: period.from, to: period.to };
    return { per: period };
  };
  const applyCustomPeriod = (from, to) => {
    if (!from || !to || from > to) return false;
    period = { from, to };
    return true;
  };

  async function pageProject(main, id, tab) {
    const p = await get(`/projects/${id}`);
    const hq = hashQuery();
    if (hq.get('from') && hq.get('to') && hq.get('from') <= hq.get('to')) applyCustomPeriod(hq.get('from'), hq.get('to'));
    else if (hq.get('per') && PERIODS.some(([k]) => k === hq.get('per'))) period = hq.get('per');
    if (hq.has('ad')) adFilter[id] = hq.get('ad');
    if (hq.get('cur')) projectCurView[id] = normCur(hq.get('cur'));
    const cur = projectCurView[id] || normCur(p.currency);
    F.setCur(cur);
    const tabs = [['summary', 'Сводка'], ['campaigns', 'Кампании'], ['tasks', 'Задачи']];
    if (p.services.includes('seo')) tabs.push(['seo', 'SEO']);
    if (p.services.includes('geo')) tabs.push(['geo', 'GEO / AI']);
    tabs.push(['log', 'Журнал'], ['channels', 'Каналы и данные'], ['plan', 'План и платежи'], ['secrets', '🔒 Секретики']);
    main.innerHTML = `
      <div class="crumbs"><a href="#/">Обзор</a> / ${esc(p.client_name || 'Проект')}</div>
      <div class="page-head">
        <div><h1>${esc(p.name)}</h1><div class="sub row" style="gap:6px">${svcChips(p.services)}<div class="row" style="gap:6px;align-items:center"><select id="pcur" class="cur-pick" title="Валюта отображения">${currencyOpts(cur)}</select><span class="info-badge" id="curinfo" tabindex="0" title="О конвертации">i</span></div>${p.site_url ? `<a class="faint" href="${esc(p.site_url)}" target="_blank" rel="noopener">${esc(p.site_url.replace(/^https?:\/\//, ''))}</a>` : ''}${p.manager ? `<span class="faint">· ${esc(p.manager.name)}</span>` : ''}</div></div>
        <div class="row"><button class="btn primary" id="ptask">＋ Задача</button><button class="btn" id="ppdf" title="Отчёт об эффективности лидогенерации за выбранный на «Сводке» период и компанию">⬇ PDF-отчёт</button><button class="btn" id="clink">Кабинет клиента</button><button class="btn" id="pset">Настройки</button></div>
      </div>
      <div class="tabs" id="ptabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div id="pbody"><div class="empty">Загрузка…</div></div>`;
    $$('#ptabs button').forEach((b) => { b.onclick = () => { location.hash = `#/p/${id}/${b.dataset.t}`; }; });
    if (p.has_secrets) $('#ptabs [data-t="secrets"]').classList.add('filled');
    $('#pset').onclick = () => projectModal(p);
    $('#clink').onclick = () => clientLinkModal(p);
    $('#ppdf').onclick = () => {
      const [from, to] = periodRange();
      const a = document.createElement('a');
      a.href = `/api/projects/${p.id}/report.pdf?from=${from}&to=${to}${adQ(p)}${curQ(cur)}`;
      a.download = '';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Готовлю PDF…');
    };
    // Валюта прямо из шапки: это переключатель отображения сумм (₽ / $)
    $('#pcur').onchange = async (e) => {
      projectCurView[id] = normCur(e.target.value);
      route();
    };
    attachTip($('#curinfo'), 'Выбор валюты меняет только отображение. Пересчёт в ₽ использует курс из настроек таблицы расходов; оценка в рублях носит ориентировочный характер, не опирается на исторический валютный ряд и грубо учитывает налоги.');
    // Задача прямо из шапки проекта (на любой вкладке). После создания вкладка «Задачи»
    // перерисовывается, на остальных — просто тост, чтобы не сбрасывать то, что смотрят.
    $('#ptask').onclick = () => taskModal({ project_id: p.id }, () => {
      if (tab === 'tasks') tabTasks($('#pbody'), p);
      if (S.me) get('/tasks?open=1&assignee=me').then((t) => { const el = $('#mytasks'); if (el) { el.textContent = t.length; el.classList.toggle('hidden', !t.length); } }).catch(() => {});
    });
    const body = $('#pbody');
    const T = { summary: tabSummary, campaigns: tabCampaigns, tasks: tabTasks, seo: tabSeo, geo: tabGeo, log: tabLog, channels: tabChannels, plan: tabPlan, secrets: tabSecrets };
    await (T[tab] || tabSummary)(body, p);
    // состояние из ссылки применено — убираем его из адреса, чтобы дальше не перебивало выбор пользователя
    if (location.hash.includes('?')) history.replaceState(null, '', location.hash.split('?')[0]);
  }

  function clientLinkModal(p) {
    const canManageLink = !!p.canManageClientLink;
    const render = (el, token, enabled) => {
      const url = `${location.origin}/c/${token}`;
      $('.modal-body', el).innerHTML = `
        <p class="muted" style="margin-top:0">Клиент видит сводку, план/факт, задачи и журнал, отмеченные «видно клиенту», а также SEO и GEO. Без доступов и внутренних заметок.</p>
        ${token && enabled ? `<label class="f">Ссылка<input class="inp" readonly value="${esc(url)}" onclick="this.select()"></label>
          ${canManageLink ? '<p class="faint" style="font-size:12px">Ссылка — секретный доступ к клиентскому отчёту. Передавайте её только клиенту.</p>' : '<p class="faint" style="font-size:12px">Ссылку можно открыть и скопировать. Отключить или перевыпустить её может менеджер проекта или руководитель.</p>'}
          <div class="modal-foot">${canManageLink ? '<button class="btn danger ghost" data-a="disable">Отключить</button><button class="btn" data-a="regenerate">Перевыпустить</button>' : ''}<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Открыть</a><button class="btn primary" data-a="copy">Скопировать</button></div>`
        : `<p class="muted">${canManageLink ? 'Включите ссылку, чтобы открыть клиенту отчёт только для чтения.' : 'Ссылку на клиентский отчёт может включить менеджер проекта или руководитель.'}</p>
          ${canManageLink ? '<div class="modal-foot"><button class="btn primary" data-a="enable">Включить ссылку</button></div>' : ''}`}`;
      $$('[data-a]', el).forEach((b) => {
        b.onclick = async () => {
          if (b.dataset.a === 'copy') {
            try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); }
            catch (e) { window.prompt('Скопируйте ссылку на клиентский отчёт:', url); }
            return;
          }
          if (b.dataset.a === 'regenerate' && !confirm('Старая ссылка перестанет работать. Продолжить?')) return;
          try { const r = await post(`/projects/${p.id}/client-link`, { action: b.dataset.a }); p.client_token = r.token; p.client_enabled = r.enabled; render(el, r.token, r.enabled); } catch (e) { fail(e); }
        };
      });
    };
    modal('Кабинет клиента', '', { onMount: (el) => render(el, p.client_token, p.client_enabled) });
  }

  function periodSeg(cb) {
    const [from, to] = periodRange();
    const act = (k) => (isCustomPeriod() ? k === 'custom' : k === period);
    return `<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
      <div class="seg" id="perseg">${PERIODS.map(([k, l]) => `<button data-p="${k}" class="${act(k) ? 'active' : ''}">${l}</button>`).join('')}<button data-p="custom" class="${act('custom') ? 'active' : ''}">Свой период</button></div>
      <div class="row" style="gap:6px;align-items:center">
        <input class="inp" type="date" id="pfrom" value="${from}" style="width:auto">
        <span class="faint">—</span>
        <input class="inp" type="date" id="pto" value="${to}" style="width:auto">
        <button class="btn sm" type="button" id="papply">Применить</button>
      </div>
    </div>`;
  }
  function bindPeriod(root, cb) {
    $$('#perseg button', root).forEach((b) => {
      b.onclick = () => {
        if (b.dataset.p === 'custom') {
          const [from, to] = periodRange();
          period = { from, to };
        } else period = b.dataset.p;
        cb();
      };
    });
    $('#papply', root).onclick = () => {
      const from = $('#pfrom', root).value;
      const to = $('#pto', root).value;
      if (!applyCustomPeriod(from, to)) return toast('Укажите корректный период', true);
      cb();
    };
    $('#pfrom', root).onkeydown = (e) => { if (e.key === 'Enter') $('#papply', root).click(); };
    $('#pto', root).onkeydown = (e) => { if (e.key === 'Enter') $('#papply', root).click(); };
  }

  // KPI-плитки + график — используются и в клиентском кабинете (см. client.js)
  // Фильтр «Объявление» (ad_name) — один на проект, общий для «Сводки» и «Кампаний»
  const adFilter = {};
  const adQ = (p) => (adFilter[p.id] ? `&ad=${encodeURIComponent(adFilter[p.id])}` : '');
  const curQ = (cur) => (cur ? `&cur=${encodeURIComponent(cur)}` : '');
  const normCur = (cur) => (String(cur || '').toUpperCase() === 'USD' ? 'USD' : 'RUB');
  const projectCurView = {};
  const currencyOpts = (cur) => [['RUB', '₽ RUB'], ['USD', '$ USD']].map(([c, l]) => opt(c, l, cur)).join('');
  const adSeg = (s, p) => (s.adNames && s.adNames.length ? `<div class="row ad-seg" style="margin:-4px 0 16px;gap:6px">
      <span class="faint" style="font-size:12.5px;font-weight:700">Кампания / объявление / креатив:</span>
      <div class="ad-scroll">
        <button type="button" class="ad-arr" data-dir="-1" aria-label="Прокрутить влево">‹</button>
        <div class="seg" id="adseg"><button data-ad="" class="${!s.ad ? 'active' : ''}">Все</button>${s.adNames.map((a) => `<button data-ad="${esc(a)}" class="${s.ad === a ? 'active' : ''}">${esc(a)}</button>`).join('')}</div>
        <button type="button" class="ad-arr" data-dir="1" aria-label="Прокрутить вправо">›</button>
      </div>
      <span class="faint nowrap" style="font-size:12px">${s.adNames.length} шт.</span>
    </div>` : '');
  // Стрелки у ленты компаний: видны, только когда есть куда листать
  function initAdScroll(root) {
    const wrap = $('.ad-scroll', root);
    if (!wrap) return;
    const strip = $('#adseg', wrap);
    const [l, r] = $$('.ad-arr', wrap);
    const upd = () => {
      l.classList.toggle('off', strip.scrollLeft <= 2);
      r.classList.toggle('off', strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2);
    };
    [l, r].forEach((b) => { b.onclick = () => strip.scrollBy({ left: +b.dataset.dir * strip.clientWidth * 0.7, behavior: 'smooth' }); });
    strip.addEventListener('scroll', upd, { passive: true });
    strip.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    const act = $('button.active', strip);
    if (act) strip.scrollLeft = act.offsetLeft - strip.clientWidth / 2 + act.clientWidth / 2;
    upd();
    if (wrap._ro) wrap._ro.disconnect();
    wrap._ro = new ResizeObserver(upd);
    wrap._ro.observe(strip);
  }
  const bindAd = (root, p, again) => { $$('#adseg button, [data-adrow]', root).forEach((b) => { b.onclick = () => { adFilter[p.id] = b.dataset.ad ?? b.dataset.adrow; again(); }; }); initAdScroll(root); };

  function adTable(s, sales) {
    if (!s.byAd || !s.byAd.length) return '';
    const sum = s.byAd.reduce((o, r) => { ['impressions', 'clicks', 'spend', 'leads', 'transitions', 'revenue'].forEach((k) => { o[k] += r[k] || 0; }); return o; }, { impressions: 0, clicks: 0, spend: 0, leads: 0, transitions: 0, revenue: 0 });
    const d = (x) => {
      const targetActions = (x.leads || 0) + (x.transitions || 0);
      return { ...x, ctr: x.impressions ? x.clicks / x.impressions * 100 : null, cpl: targetActions ? x.spend / targetActions : null, cr: x.clicks ? x.leads / x.clicks * 100 : null, targetActions };
    };
    const line = (r, name, key, cls = '') => `<tr class="click ${cls} ${s.ad === key ? 'ad-active' : ''}" data-adrow="${esc(key)}"><td class="strong">${name}</td>
      <td class="r">${F.money(r.spend)}</td><td class="r">${F.int(r.impressions)}</td><td class="r">${F.int(r.clicks)}</td><td class="r">${F.pct(r.ctr, 2)}</td>
      <td class="r strong">${F.int(r.leads)}</td><td class="r">${F.int(r.transitions)}</td><td class="r strong">${F.money(r.cpl)}</td><td class="r">${F.pct(r.cr, 1)}</td>
      <td style="width:120px"><span class="mini-bar"><span style="width:${sum.targetActions ? r.targetActions / sum.targetActions * 100 : 0}%"></span></span></td></tr>`;
    return `<div class="card mt"><div class="card-head"><h3>Раскладка по кампаниям / объявлениям / креативам</h3><span class="hint">за период · клик по строке — показать только его</span></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Кампания / объявление / креатив</th><th class="r">Расход</th><th class="r">Показы</th><th class="r">Клики рекламы</th><th class="r">CTR</th><th class="r">${sales ? 'Конв.' : 'Лиды'}</th><th class="r">Целевые переходы</th><th class="r">CPL · все цели</th><th class="r">CR лидов</th><th>Доля целей</th></tr></thead><tbody>
      ${line(d(sum), 'Все (суммарно)', '', 'ad-total')}
      ${s.byAd.map((r) => line(d(r), r.ad_name ? esc(r.ad_name) : '<span class="faint">без компании</span>', r.ad_name || '')).join('')}
      </tbody></table></div></div>`;
  }

  async function tabSummary(body, p) {
    const [from, to] = periodRange();
    const cur = projectCurView[p.id] || normCur(p.currency);
    const s = await get(`/projects/${p.id}/summary?from=${from}&to=${to}${adQ(p)}${curQ(cur)}`);
    const t = s.totals;
    const pv = s.prev;
    const pc = s.pacing;
    const plan = pc.plan || {};
    const sales = p.kpi_type === 'sales';
    body.innerHTML = `
      <div class="row between" style="margin-bottom:16px"><div class="row" style="gap:8px">${periodSeg()}${shareBtn('share-sum', 'сводку с этим периодом и компанией')}</div><span class="faint">${F.date(s.from)} — ${F.date(s.to)} · сравнение с ${F.date(s.prevFrom)} — ${F.date(s.prevTo)}</span></div>
      ${adSeg(s, p)}
      <div class="card" style="padding:10px 14px;margin-bottom:14px;background:var(--surface-2);border-style:dashed"><div class="faint" style="font-size:12.5px;line-height:1.45">
        Оценка в рублях носит ориентировочный характер: мы не используем исторический валютный ряд, а пересчитываем по текущему курсу из настроек таблицы расходов и грубо учитываем налоги.
      </div></div>
      <div class="grid g-5">
        <div class="card kpi"><div class="label">Расход${s.spendSource === 'payments' ? ' <span class="chip good svc" title="Посчитан от платежей заказчика (вкладка «План и платежи»), разложен по дням пропорционально тратам площадок">по платежам</span>' : ''}</div><div class="value">${F.money(t.spend)}</div><div class="foot">${F.delta(t.spend, pv.spend, 'none')} <span>${s.spendSource === 'payments' ? `площадки ${F.money(t.spend_platform)}` : `было ${F.money(pv.spend)}`}</span></div></div>
        <div class="card kpi"><div class="label">${sales ? 'Продажи' : 'Лиды'}</div><div class="value">${F.int(t.leads)}</div><div class="foot">${F.delta(t.leads, pv.leads)} <span>CR по лидам ${F.pct(t.cr, 1)}</span></div></div>
        <div class="card kpi"><div class="label">Целевые переходы</div><div class="value">${F.int(t.transitions)}</div><div class="foot">${F.delta(t.transitions, pv.transitions)} <span>действия по целевой ссылке</span></div></div>
        <div class="card kpi"><div class="label">CPL · цена целевого действия</div><div class="value">${F.money(t.cpl)}</div><div class="foot">${F.delta(t.cpl, pv.cpl, 'down')} <span>расход ÷ (лиды + переходы)</span> ${plan.cpl_target ? `<span>цель ${F.money(plan.cpl_target)}</span>` : ''}</div></div>
        ${sales ? `<div class="card kpi"><div class="label">Выручка · ROMI</div><div class="value">${F.moneyShort(t.revenue)} <small>${F.pct(t.romi)}</small></div><div class="foot">${F.delta(t.revenue, pv.revenue)} <span>ROMI было ${F.pct(pv.romi)}</span></div></div>`
          : `<div class="card kpi"><div class="label">Клики · CTR</div><div class="value">${F.int(t.clicks)} <small>${F.pct(t.ctr, 2)}</small></div><div class="foot">${F.delta(t.clicks, pv.clicks)} <span>CPC ${F.money(t.cpc)}</span></div></div>`}
      </div>
      <div class="grid g-21 mt">
        <div class="card">
          <div class="card-head"><h3>Динамика</h3><span class="hint">наведите на график для значений по дням</span></div>
          <div class="grid g-4">
            <div><div class="chart-title">Расход</div><div class="chart" id="c1"></div></div>
            <div><div class="chart-title">${sales ? 'Конверсии' : 'Лиды'}</div><div class="chart" id="c2"></div></div>
            <div><div class="chart-title">Целевые переходы</div><div class="chart" id="c4"></div></div>
            <div><div class="chart-title">CPL · цена целевого действия</div><div class="chart" id="c3"></div></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>План на ${esc(F.month(pc.month).split(' ')[0])}</h3><a class="hint" href="#/p/${p.id}/plan">изменить</a></div>
          ${s.ad ? '<div class="faint" style="font-size:12px;margin:-8px 0 10px">план и прогноз — по проекту целиком, без фильтра компании</div>' : ''}
          ${pc.plan ? pacingHtml(pc) : `<div class="empty">План на месяц не задан.<br><a class="btn sm mt" href="#/p/${p.id}/plan">Задать план</a></div>`}
        </div>
      </div>
      ${adTable(s, sales)}
      <div class="grid g-2 mt">
        <div class="card"><div class="card-head"><h3>Каналы</h3><span class="hint">расход и ${sales ? 'конверсии' : 'лиды'} за период</span></div><div id="hb"></div>
          ${s.byPlatform.length ? `<div class="table-wrap mt"><table class="t"><thead><tr><th>Канал</th><th class="r">Клики рекламы</th><th class="r">CTR</th><th class="r">CPC</th><th class="r">${sales ? 'Конв.' : 'Лиды'}</th><th class="r">Целевые переходы</th><th class="r">CPL · все цели</th>${sales ? '<th class="r">ROMI</th>' : ''}</tr></thead><tbody>
          ${s.byPlatform.map((r) => `<tr><td>${pchip(r.platform)}</td><td class="r">${F.int(r.clicks)}</td><td class="r">${F.pct(r.ctr, 2)}</td><td class="r">${F.money(r.cpc)}</td><td class="r strong">${F.int(r.leads)}</td><td class="r strong">${F.int(r.transitions)}</td><td class="r strong">${F.money(r.cpl)}</td>${sales ? `<td class="r">${F.pct(r.romi)}</td>` : ''}</tr>`).join('')}
          </tbody></table></div>` : ''}
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h3>Сигналы</h3></div><div class="alerts">${s.alerts.length ? s.alerts.map((a) => alertHtml({ ...a, project: null })).join('') : '<div class="empty"><span class="em">🌱</span>Всё в норме</div>'}</div></div>
          ${s.traffic.length ? `<div class="card"><div class="card-head"><h3>Трафик сайта по источникам</h3><span class="hint">Яндекс Метрика</span></div><div id="tr"></div></div>` : ''}
        </div>
      </div>`;
    bindPeriod(body, () => tabSummary(body, p));
    bindAd(body, p, () => tabSummary(body, p));
    $('#share-sum', body).onclick = () => copyLink(`p/${p.id}/summary`, { ...periodQuery(), ad: adFilter[p.id], cur: projectCurView[p.id] || normCur(p.currency) }, 'сводку');
    const daysInMonth = +monthEnd(pc.month).slice(8);
    Charts.bars($('#c1'), s.daily.map((d) => ({ x: d.date, y: d.spend })), { height: 170, ref: plan.budget ? plan.budget / daysInMonth : null, refLabel: plan.budget ? 'план/день' : '' });
    Charts.bars($('#c2'), s.daily.map((d) => ({ x: d.date, y: d.leads })), { height: 170, color: 'var(--chart-2)', axisFmt: F.int, fmt: F.int });
      Charts.bars($('#c4'), s.daily.map((d) => ({ x: d.date, y: d.transitions })), { height: 170, color: 'var(--chart-3)', axisFmt: F.int, fmt: F.int });
      Charts.line($('#c3'), s.daily.map((d) => { const actions = (d.leads || 0) + (d.transitions || 0); return { x: d.date, y: actions ? d.spend / actions : null }; }), { height: 170, axisFmt: F.moneyShort, fmt: F.money, ref: plan.cpl_target, refLabel: plan.cpl_target ? 'цель' : '', color: 'var(--chart-3)' });
    Charts.hbars($('#hb'), s.byPlatform.map((r) => ({ label: plat(r.platform).short, dot: plat(r.platform).color, value: r.spend, valueText: F.money(r.spend), sub: `${F.int(r.leads)} ${sales ? 'конв.' : 'лид.'} + ${F.int(r.transitions)} переходов · ${F.money(r.cpl)} за целевое действие` })), { empty: 'Нет данных за период — подключите рекламные кабинеты или Google-таблицы с лидами и расходами на вкладке «Каналы и данные»' });
    if (s.traffic.length) Charts.hbars($('#tr'), s.traffic.map((r) => ({ label: r.name, value: r.visits, valueText: F.int(r.visits), sub: r.leads ? `${F.int(r.leads)} целей` : '' })));
  }

  function pacingHtml(pc) {
    const plan = pc.plan;
    const line = (label, fact, target, fmt, forecast) => {
      const pct = target ? fact / target * 100 : null;
      const exp = pc.elapsed / pc.total * 100;
      return `<div style="margin-bottom:16px"><div class="row between"><b>${label}</b><span class="num">${fmt(fact)} <span class="faint">/ ${fmt(target)}</span></span></div>
        <div class="bar-track"><div class="bar-fill ${pct !== null && forecast / target * 100 > 112 ? 'bad' : pct !== null && forecast / target * 100 < 85 ? 'warn' : ''}" style="width:${Math.min(100, pct || 0)}%"></div><div class="bar-mark" style="left:${exp}%"></div></div>
        <div class="faint" style="font-size:12px;margin-top:5px">${F.pct(pct)} выполнено · прогноз ${fmt(forecast)} (${F.pct(forecast / target * 100)})</div></div>`;
    };
    return `<div class="faint" style="font-size:12px;margin-bottom:14px">День ${pc.elapsed} из ${pc.total} · черта — где должны быть по плану</div>
      ${plan.budget ? line('Бюджет', pc.fact.spend, plan.budget, F.money, pc.forecastSpend) : ''}
      ${plan.leads ? line('Лиды', pc.fact.leads, plan.leads, F.int, pc.forecastLeads) : ''}
      ${plan.cpl_target ? `<div class="row between"><b>CPL</b><span class="num"><b class="${pc.fact.cpl > plan.cpl_target * 1.1 ? 'overdue' : ''}">${F.money(pc.fact.cpl)}</b> <span class="faint">/ цель ${F.money(plan.cpl_target)}</span></span></div>` : ''}
      ${pc.platforms.length ? `<div class="mt" style="border-top:1px solid var(--line);padding-top:12px">${pc.platforms.map((x) => `<div class="row between" style="font-size:13px;margin-bottom:6px">${pchip(x.platform)}<span class="num">${F.moneyShort(x.spend)} / ${F.moneyShort(x.budget)} · <b>${F.pct(x.spendPct)}</b></span></div>`).join('')}</div>` : ''}`;
  }

  // ---------- campaigns ----------
  async function tabCampaigns(body, p) {
    const [from, to] = periodRange();
    const cur = projectCurView[p.id] || normCur(p.currency);
    const s = await get(`/projects/${p.id}/summary?from=${from}&to=${to}${adQ(p)}${curQ(cur)}`);
    const hasAd = s.byCampaign.some((c) => c.ad_name);
    let filter = '';
    let sort = 'spend';
    // выбор гипотез для сравнения (ключ platform::campaign_id), переживает сортировку/фильтр
    const sel = cmpSel[p.id] || (cmpSel[p.id] = new Set());
    const keyOf = (c) => `${c.platform}::${c.campaign_id}`;
    const MAXC = Charts.SERIES.length;
    const bar = () => {
      $('#cmpbar').innerHTML = `<span class="faint">Сравнение гипотез: отметьте 2–${MAXC} строки</span>
        <span class="chip ${sel.size >= 2 ? 'accent' : ''}">выбрано ${sel.size}</span>
        ${sel.size ? '<button class="btn ghost sm" id="cmpclr">Сбросить</button>' : ''}
        <button class="btn primary sm" id="cmpgo" ${sel.size >= 2 ? '' : 'disabled'}>⇄ Сравнить</button>`;
      $('#cmpgo').onclick = () => compareModal(p, [...sel].map((k) => { const i = k.indexOf('::'); return [k.slice(0, i), k.slice(i + 2)]; }));
      if ($('#cmpclr')) $('#cmpclr').onclick = () => { sel.clear(); draw(); };
    };
    const draw = () => {
      const rows = s.byCampaign.filter((c) => !filter || c.platform === filter).sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
      const tot = rows.reduce((o, r) => { ['impressions', 'clicks', 'spend', 'leads', 'transitions', 'revenue'].forEach((k) => { o[k] += r[k] || 0; }); return o; }, { impressions: 0, clicks: 0, spend: 0, leads: 0, transitions: 0, revenue: 0 });
      $('#ctab').innerHTML = `<table class="t"><thead><tr><th style="width:30px"></th><th>Канал</th><th>Кампания / объявление / креатив</th>${hasAd ? '<th>Компания</th>' : ''}
  ${[['impressions', 'Показы'], ['clicks', 'Клики рекламы'], ['ctr', 'CTR'], ['spend', 'Расход'], ['leads', 'Лиды'], ['transitions', 'Целевые переходы'], ['cpl', 'CPL · все цели'], ['cr', 'CR лидов']].map(([k, l]) => `<th class="r" style="cursor:pointer" data-s="${k}">${l}${sort === k ? ' ↓' : ''}</th>`).join('')}</tr></thead><tbody>
          ${rows.map((c) => `<tr class="${sel.has(keyOf(c)) ? 'cmp-on' : ''}"><td><input type="checkbox" class="cmp-ck" data-k="${esc(keyOf(c))}" ${sel.has(keyOf(c)) ? 'checked' : ''} ${!sel.has(keyOf(c)) && sel.size >= MAXC ? 'disabled' : ''}></td><td>${pchip(c.platform)}</td><td class="strong">${esc(c.campaign_name || c.campaign_id || '—')}</td>${hasAd ? `<td>${esc(c.ad_name || '')}</td>` : ''}<td class="r">${F.int(c.impressions)}</td><td class="r">${F.int(c.clicks)}</td><td class="r">${F.pct(c.ctr, 2)}</td><td class="r strong">${F.money(c.spend)}</td><td class="r strong">${F.int(c.leads)}</td><td class="r">${F.int(c.transitions)}</td><td class="r">${F.money(c.cpl)}</td><td class="r">${F.pct(c.cr, 1)}</td></tr>`).join('') || `<tr><td colspan="${hasAd ? 12 : 11}"><div class="empty">Нет данных за период</div></td></tr>`}
        </tbody>${rows.length ? `<tfoot><tr><td colspan="${hasAd ? 4 : 3}">Итого</td><td class="r">${F.int(tot.impressions)}</td><td class="r">${F.int(tot.clicks)}</td><td class="r">${F.pct(tot.impressions ? tot.clicks / tot.impressions * 100 : null, 2)}</td><td class="r">${F.money(tot.spend)}</td><td class="r">${F.int(tot.leads)}</td><td class="r">${F.int(tot.transitions)}</td><td class="r">${F.money((tot.leads + tot.transitions) ? tot.spend / (tot.leads + tot.transitions) : null)}</td><td class="r">${F.pct(tot.leads / tot.clicks * 100, 1)}</td></tr></tfoot>` : ''}</table>`;
      $$('#ctab th[data-s]').forEach((th) => { th.onclick = () => { sort = th.dataset.s; draw(); }; });
      $$('#ctab .cmp-ck').forEach((ck) => { ck.onchange = () => { if (ck.checked) sel.add(ck.dataset.k); else sel.delete(ck.dataset.k); draw(); }; });
      bar();
    };
    const pls = [...new Set(s.byCampaign.map((c) => c.platform))];
    body.innerHTML = `<div class="row between" style="margin-bottom:16px"><div class="row" style="gap:8px">${periodSeg()}${shareBtn('share-camp', 'кампании с этим периодом и компанией')}</div>
        <select class="inp" id="cpf" style="width:auto">${opt('', 'Все каналы', '')}${pls.map((x) => opt(x, plat(x).label, '')).join('')}</select></div>
      ${adSeg(s, p)}
      <div class="card"><div class="row cmp-bar" id="cmpbar"></div><div class="table-wrap" id="ctab"></div></div>`;
    bindPeriod(body, () => tabCampaigns(body, p));
    bindAd(body, p, () => tabCampaigns(body, p));
    $('#share-camp', body).onclick = () => copyLink(`p/${p.id}/campaigns`, { ...periodQuery(), ad: adFilter[p.id], cur: projectCurView[p.id] || normCur(p.currency) }, 'кампании');
    // ссылка на сравнение: отмечаем гипотезы и сразу открываем попап
    const hq = hashQuery();
    if (hq.get('cmp') && !body.dataset.cmpOpened) {
      body.dataset.cmpOpened = '1';
      try {
        const items = JSON.parse(hq.get('cmp'));
        if (Array.isArray(items) && items.length >= 2) {
          sel.clear();
          items.forEach(([pl, cid]) => sel.add(`${pl}::${cid}`));
          draw();
        compareModal(p, items, { axis: hq.get('ax') === 'day' ? 'day' : 'date', metric: ['leads', 'transitions', 'spend', 'cpl'].includes(hq.get('m')) ? hq.get('m') : 'leads' });
        }
      } catch (e) { /* битая ссылка — просто показываем кампании */ }
    }
    $('#cpf').onchange = (e) => { filter = e.target.value; draw(); };
    draw();
  }

  // ---------- сравнение гипотез ----------
  const cmpSel = {};
  async function compareModal(p, items, init = {}) {
    const [from, to] = periodRange();
    const cur = projectCurView[p.id] || normCur(p.currency);
    const qs = `from=${from}&to=${to}&cur=${encodeURIComponent(cur)}&items=${encodeURIComponent(JSON.stringify(items))}`;
    let d;
    try { d = await get(`/projects/${p.id}/compare?${qs}`); } catch (e) { fail(e); return; }
    const list = d.items.map((x, i) => ({ ...x, color: Charts.SERIES[i % Charts.SERIES.length], label: x.ad_name ? `${x.name} · ${x.ad_name}` : x.name }));
    const T = (x) => x.totals;
    const best = {
      leads: Math.max(...list.map((x) => T(x).leads)),
      transitions: Math.max(...list.map((x) => T(x).transitions || 0)),
      cpl: Math.min(...list.map((x) => T(x).cpl).filter((v) => v !== null && isFinite(v))),
      cr: Math.max(...list.map((x) => T(x).cr || 0)),
    };
    const td = (cond) => (cond ? '<td class="r cmp-best">' : '<td class="r">');
    const sw = (c) => `<span class="cmp-sw" style="background:${c}"></span>`;
    modal('Сравнение гипотез', `
      <div class="row between" style="margin:-6px 0 14px"><span class="row faint" style="gap:8px">${F.date(d.from)} — ${F.date(d.to)} · гипотез: ${list.length} ${shareBtn('share-cmp', 'это сравнение')}</span>
        <a class="btn primary sm" id="cmppdf" href="/api/projects/${p.id}/compare.pdf?${qs}" download>⬇ Сохранить в PDF</a></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Гипотеза</th><th class="r">Расход</th><th class="r">Лиды</th><th class="r">Целевые переходы</th><th class="r">CPL · все цели</th><th class="r">Клики рекламы</th><th class="r">CR лидов</th></tr></thead><tbody>
        ${list.map((x) => `<tr><td class="strong">${sw(x.color)}${esc(x.label)} <span class="faint" style="font-weight:500;font-size:12px">${esc(plat(x.platform).short)}</span></td>
          <td class="r">${F.money(T(x).spend)}</td>${td(T(x).leads === best.leads && T(x).leads > 0)}${F.int(T(x).leads)}</td>
          ${td((T(x).transitions || 0) === best.transitions && best.transitions > 0)}${F.int(T(x).transitions || 0)}</td>
          ${td(T(x).cpl === best.cpl)}${F.money(T(x).cpl)}</td><td class="r">${F.int(T(x).clicks)}</td>${td(T(x).cr === best.cr && T(x).cr > 0)}${F.pct(T(x).cr, 1)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="faint" style="font-size:12px;margin:6px 0 0">Зелёным — лучшее значение среди выбранных.</p>
      <div class="grid g-4 mt">
        <div><div class="chart-title">Сумма расхода</div><div id="cb-spend"></div></div>
        <div><div class="chart-title">Количество лидов</div><div id="cb-leads"></div></div>
        <div><div class="chart-title">Целевые переходы</div><div id="cb-transitions"></div></div>
        <div><div class="chart-title">CPL · все цели</div><div id="cb-cpl"></div></div>
      </div>
      <div class="row between mt"><div class="chart-title" style="margin:0">Динамика по дням</div>
        <div class="row" style="gap:8px">
          <div class="seg" id="cmpx"><button data-x="date" class="active">По датам</button><button data-x="day" title="День 1 — первый день с показами, расходом или лидами у каждой гипотезы">По дню кампании</button></div>
           <div class="seg" id="cmpm"><button data-m="leads" class="active">Лиды</button><button data-m="transitions">Целевые переходы</button><button data-m="spend">Расход</button><button data-m="cpl">CPL · все цели</button></div>
        </div></div>
      <div class="faint hidden" id="cmpxhint" style="font-size:12px;margin-top:6px">День 1 — первый день активности каждой гипотезы (показы, расход или лиды за всю историю). Так гипотезы, запущенные в разные даты, сравниваются с одной точки старта.</div>
      <div class="chart" id="cmpchart" style="margin-top:8px"></div>
      <div class="legend" id="cmpleg"></div>`, {
      wide: true,
      onMount: (el) => {
        el.querySelector('.modal').classList.add('xwide');
        const hb = (id, key, fmt) => Charts.hbars($(id, el), list.map((x) => ({ label: x.label, value: T(x)[key] || 0, valueText: fmt(T(x)[key]), color: x.color })));
        hb('#cb-spend', 'spend', F.money);
        hb('#cb-leads', 'leads', F.int);
        hb('#cb-transitions', 'transitions', F.int);
        hb('#cb-cpl', 'cpl', F.money);
        let metric = init.metric || 'leads';
        let axis = init.axis || 'date';
        $$('#cmpm button', el).forEach((x) => x.classList.toggle('active', x.dataset.m === metric));
        $$('#cmpx button', el).forEach((x) => x.classList.toggle('active', x.dataset.x === axis));
        $('#share-cmp', el).onclick = () => copyLink(`p/${p.id}/campaigns`, { ...periodQuery(), ad: adFilter[p.id], cur, cmp: JSON.stringify(items), ax: axis === 'day' ? 'day' : '', m: metric !== 'leads' ? metric : '' }, 'сравнение');
        const val = (dd, m) => (m === 'cpl' ? ((dd.leads || 0) + (dd.transitions || 0) ? dd.spend / ((dd.leads || 0) + (dd.transitions || 0)) : null) : dd[m]);
        const drawLine = () => {
          const byDay = axis === 'day';
          Charts.multiLine($('#cmpchart', el), list.map((x) => ({
            name: x.label,
            color: x.color,
            points: byDay
              ? x.life.map((dd) => ({ x: dd.day, y: val(dd, metric), sub: F.dateShort(dd.date) }))
              : x.daily.map((dd) => ({ x: dd.date, y: val(dd, metric) })),
          })), {
            height: 240,
            axisFmt: ['leads', 'transitions'].includes(metric) ? F.int : F.moneyShort,
            fmt: ['leads', 'transitions'].includes(metric) ? F.int : F.money,
            xFmt: byDay ? (d) => `д.${d.x}` : undefined,
            titleFmt: byDay ? (d) => `День ${d.x}` : undefined,
          });
          $('#cmpleg', el).innerHTML = list.map((x) => `<span><i style="background:${x.color}"></i>${esc(x.label)}${byDay && x.start ? ` <span class="faint">· старт ${F.date(x.start)}</span>` : ''}${byDay && !x.start ? ' <span class="faint">· нет активности</span>' : ''}</span>`).join('');
          $('#cmpxhint', el).classList.toggle('hidden', !byDay);
          $('#cmppdf', el).href = `/api/projects/${p.id}/compare.pdf?${qs}${byDay ? '&axis=day' : ''}`;
        };
        drawLine();
        $$('#cmpm button', el).forEach((b) => { b.onclick = () => { $$('#cmpm button', el).forEach((x) => x.classList.toggle('active', x === b)); metric = b.dataset.m; drawLine(); }; });
        $$('#cmpx button', el).forEach((b) => { b.onclick = () => { $$('#cmpx button', el).forEach((x) => x.classList.toggle('active', x === b)); axis = b.dataset.x; drawLine(); }; });
        $('#cmppdf', el).onclick = () => toast('Готовлю PDF…');
      },
    });
  }


  // ---------- tasks ----------
  function taskForm(t = {}, { projectSelect } = {}) {
    const platforms = S.meta.platforms.filter((x) => x.kind === 'ads');
    return `<form class="form" id="tf">
      ${projectSelect ? `<label class="f">Проект<select class="inp" name="project_id" required>${opt('', '— выберите —', t.project_id)}${S.projects.filter((p) => p.status !== 'archived').map((p) => opt(p.id, p.name, t.project_id)).join('')}</select></label>` : ''}
      <label class="f">Задача<input class="inp" name="title" value="${esc(t.title)}" required></label>
      <label class="f">Описание<textarea class="inp" name="description">${esc(t.description)}</textarea></label>
      <div class="three">
        <label class="f">Направление<select class="inp" name="area">${S.meta.areas.map((a) => opt(a.id, a.label, t.area || 'ads')).join('')}</select></label>
        <label class="f">Канал<select class="inp" name="platform">${opt('', '—', t.platform)}${platforms.map((x) => opt(x.id, x.label, t.platform)).join('')}</select></label>
        <label class="f">Тип<select class="inp" name="type">${opt('task', 'Задача', t.type)}${opt('hypothesis', 'Гипотеза / тест', t.type)}${opt('report', 'Отчёт', t.type)}</select></label>
      </div>
      <div class="three">
        <label class="f">Исполнитель<select class="inp" name="assignee_id">${userOpts(t.id ? t.assignee_id : (t.assignee_id || S.me.id))}</select></label>
        <label class="f">Срок<input class="inp" type="date" name="due_date" value="${esc(t.due_date || '')}"></label>
        <label class="f">Приоритет<select class="inp" name="priority">${opt('normal', 'Обычный', t.priority)}${opt('high', 'Высокий', t.priority)}${opt('low', 'Низкий', t.priority)}</select></label>
      </div>
      <div class="two">
        <label class="f">Статус<select class="inp" name="status">${S.meta.taskStatuses.map((s) => opt(s.id, s.label, t.status || 'todo')).join('')}</select></label>
        <label class="checkline" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="client_visible" ${t.client_visible === false ? '' : 'checked'}>Видно клиенту</label>
      </div>
      <label class="f">Результат <span class="help">для гипотез — что показал тест</span><textarea class="inp" name="result" style="min-height:60px">${esc(t.result)}</textarea></label>
      <div class="modal-foot">${t.id ? '<button type="button" class="btn danger ghost" id="tdel" style="margin-right:auto">Удалить</button>' : ''}<button class="btn primary">${t.id ? 'Сохранить' : 'Создать'}</button></div>
    </form>`;
  }

  function taskModal(t, after, opts = {}) {
    modal(t.id ? 'Задача' : 'Новая задача', taskForm(t, opts), {
      wide: true,
      onMount: (el, close) => {
        $('#tf', el).onsubmit = async (e) => {
          e.preventDefault();
          const b = formData(e.target);
          if (!opts.projectSelect) b.project_id = t.project_id;
          try { if (t.id) await put(`/tasks/${t.id}`, b); else await post('/tasks', b); close(); toast('Сохранено'); after(); } catch (err) { fail(err); }
        };
        if ($('#tdel', el)) $('#tdel', el).onclick = async () => { if (!confirm('Удалить задачу?')) return; try { await del(`/tasks/${t.id}`); close(); after(); } catch (err) { fail(err); } };
      },
    });
  }

  const userName = (id) => { const u = S.users.find((x) => x.id === id); return u ? (u.name || u.username) : ''; };
  const TYPE_ICON = { hypothesis: '🧪', report: '📄', task: '' };

  async function tabTasks(body, p) {
    const tasks = await get(`/tasks?project_id=${p.id}`);
    let area = '';
    const draw = () => {
      const list = tasks.filter((t) => !area || t.area === area);
      $('#kb').innerHTML = S.meta.taskStatuses.map((s) => {
        const items = list.filter((t) => t.status === s.id);
        return `<div class="kcol" data-s="${s.id}"><div class="kcol-head">${s.label}<span>${items.length}</span></div>
          ${items.map((t) => `<div class="tcard ${t.priority === 'high' ? 'high' : ''}" draggable="true" data-id="${t.id}">
            <div class="tt">${TYPE_ICON[t.type]} ${esc(t.title)}</div>
            <div class="meta"><span class="chip svc">${areaLabel(t.area)}</span>${t.platform ? pchip(t.platform) : ''}
            ${t.due_date ? `<span class="${t.status !== 'done' && t.due_date < today() ? 'overdue' : ''}">до ${F.dateShort(t.due_date)}</span>` : ''}
            ${t.assignee_name ? `<span>· ${esc(t.assignee_name)}</span>` : ''}${t.client_visible ? '' : '<span title="Не видно клиенту">🔒</span>'}</div>
          </div>`).join('')}</div>`;
      }).join('');
      $$('.tcard', body).forEach((c) => {
        c.onclick = () => taskModal(tasks.find((t) => t.id === +c.dataset.id), () => tabTasks(body, p));
        c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', c.dataset.id); };
      });
      $$('.kcol', body).forEach((col) => {
        col.ondragover = (e) => { e.preventDefault(); col.classList.add('drop'); };
        col.ondragleave = () => col.classList.remove('drop');
        col.ondrop = async (e) => {
          e.preventDefault();
          col.classList.remove('drop');
          const t = tasks.find((x) => x.id === +e.dataTransfer.getData('text/plain'));
          if (!t || t.status === col.dataset.s) return;
          t.status = col.dataset.s;
          draw();
          try { await put(`/tasks/${t.id}`, { status: t.status }); } catch (err) { fail(err); tabTasks(body, p); }
        };
      });
    };
    body.innerHTML = `<div class="row between" style="margin-bottom:16px">
        <div class="seg" id="aseg"><button data-a="" class="active">Все</button>${S.meta.areas.map((a) => `<button data-a="${a.id}">${a.label}</button>`).join('')}</div>
        <button class="btn primary" id="nt">＋ Задача</button></div>
      <div class="kanban" id="kb"></div>
      <p class="faint" style="font-size:12px">Перетаскивайте карточки между колонками. 🧪 — гипотеза, 📄 — отчёт, 🔒 — не видно клиенту.</p>`;
    $$('#aseg button', body).forEach((b) => { b.onclick = () => { area = b.dataset.a; $$('#aseg button', body).forEach((x) => x.classList.toggle('active', x === b)); draw(); }; });
    $('#nt').onclick = () => taskModal({ project_id: p.id }, () => tabTasks(body, p));
    draw();
    const linkedTaskId = Number(hashQuery().get('task'));
    const linkedTask = linkedTaskId && tasks.find((t) => Number(t.id) === linkedTaskId);
    if (linkedTask && !body.dataset.openedChatTask) {
      body.dataset.openedChatTask = '1';
      taskModal(linkedTask, () => tabTasks(body, p));
    }
  }

  let taskScope = 'me';
  async function pageTasks(main) {
    const tasks = await get(`/tasks?open=1${taskScope === 'me' ? '&assignee=me' : ''}`);
    const t0 = today();
    const groups = [
      ['Просрочено', (t) => t.due_date && t.due_date < t0],
      ['Сегодня', (t) => t.due_date === t0],
      ['На этой неделе', (t) => t.due_date && t.due_date > t0 && t.due_date <= addDays(t0, 7)],
      ['Позже', (t) => t.due_date && t.due_date > addDays(t0, 7)],
      ['Без срока', (t) => !t.due_date],
    ];
    main.innerHTML = `<div class="page-head"><div><h1>Задачи</h1><div class="sub">Открытые задачи по всем проектам</div></div>
      <div class="row"><div class="seg" id="tsc"><button data-s="me" class="${taskScope === 'me' ? 'active' : ''}">Мои</button><button data-s="all" class="${taskScope === 'all' ? 'active' : ''}">Все</button></div><button class="btn primary" id="nt">＋ Задача</button></div></div>
      ${tasks.length ? groups.map(([label, fn]) => {
        const list = tasks.filter(fn);
        if (!list.length) return '';
        return `<div class="card tlist mt"><div class="card-head"><h3 class="${label === 'Просрочено' ? 'overdue' : ''}">${label}</h3><span class="hint">${list.length}</span></div><div class="table-wrap"><table class="t"><tbody>
          ${list.map((t) => `<tr class="click" data-id="${t.id}"><td style="width:28px"><span class="check" data-done="${t.id}" title="Отметить выполненной"></span></td>
            <td><b>${TYPE_ICON[t.type]} ${esc(t.title)}</b><div class="faint" style="font-size:12px">${esc(t.project_name)} · ${areaLabel(t.area)} · ${statusLabel(t.status)}</div></td>
            <td>${t.platform ? pchip(t.platform) : ''}</td><td class="muted">${esc(t.assignee_name || '')}</td>
            <td class="r nowrap ${t.due_date && t.due_date < t0 ? 'overdue' : ''}">${t.due_date ? F.date(t.due_date) : ''}</td></tr>`).join('')}
          </tbody></table></div></div>`;
      }).join('') : '<div class="card"><div class="empty"><span class="em">🌱</span>Открытых задач нет</div></div>'}`;
    $$('#tsc button', main).forEach((b) => { b.onclick = () => { taskScope = b.dataset.s; route(); }; });
    $('#nt').onclick = () => taskModal({}, route, { projectSelect: true });
    $$('tr[data-id]', main).forEach((tr) => {
      tr.onclick = (e) => {
        const t = tasks.find((x) => x.id === +tr.dataset.id);
        if (e.target.dataset.done) {
          e.stopPropagation();
          e.target.classList.add('on');
          e.target.textContent = '✓';
          put(`/tasks/${t.id}`, { status: 'done' }).then(() => { toast('Готово'); setTimeout(route, 400); }).catch(fail);
          return;
        }
        taskModal(t, route);
      };
    });
  }

  // ---------- SEO ----------
  const posCls = (p) => (!p ? 'pn' : p <= 3 ? 'p3' : p <= 10 ? 'p10' : p <= 30 ? 'p30' : 'pn');
  const posHtml = (p) => `<span class="pos ${posCls(p)}">${p || '—'}</span>`;
  const posDelta = (cur, prev) => {
    if (!prev) return '<span class="faint">—</span>';
    if (!cur) return '<span class="delta down">выпал</span>';
    const d = prev - cur;
    return d === 0 ? '<span class="delta flat">0</span>' : `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
  };

  async function tabSeo(body, p) {
    const s = await get(`/projects/${p.id}/seo`);
    let engine = 'all';
    const draw = () => {
      const kws = s.keywords.filter((k) => engine === 'all' || k.engine === engine);
      $('#kwt').innerHTML = `<table class="t"><thead><tr><th>Запрос</th><th>Группа</th><th class="r">Частота</th><th class="r">Позиция</th><th class="r">За 7 дней</th><th>Динамика</th><th>Страница</th><th></th></tr></thead><tbody>
        ${kws.map((k) => `<tr><td class="strong">${esc(k.keyword)} <span class="faint" style="font-weight:500;font-size:12px">${k.engine === 'google' ? 'Google' : 'Яндекс'}${k.region && k.region !== 213 ? ' · ' + k.region : ''}</span></td>
          <td class="muted">${esc(k.group_name || '')}</td><td class="r muted">${F.int(k.frequency)}</td>
          <td class="r">${k.date ? posHtml(k.position) : '<span class="faint">не проверен</span>'}</td><td class="r">${posDelta(k.position, k.prev_position)}</td>
          <td>${Charts.spark((k.history || []).map((h) => ({ p: h.p || 60 })), { max: 60 })}</td>
          <td class="faint" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px">${esc((k.found_url || '').replace(/^https?:\/\/[^/]+/, '') || '')}</td>
          <td class="r"><button class="btn ghost sm" data-kdel="${k.id}" title="Удалить">×</button></td></tr>`).join('') || '<tr><td colspan="8"><div class="empty">Добавьте запросы для отслеживания</div></td></tr>'}
        </tbody></table>`;
      $$('[data-kdel]', body).forEach((b) => { b.onclick = async () => { if (!confirm('Удалить запрос и его историю?')) return; await del(`/projects/${p.id}/seo/keywords/${b.dataset.kdel}`).catch(fail); tabSeo(body, p); }; });
    };
    const dist = [['ТОП-3', s.top3, 'var(--chart-1)'], ['4–10', s.top10 - s.top3, '#6fb7ae'], ['11–30', s.top30 - s.top10, 'var(--warn)'], ['>30 / нет', s.total - s.top30, 'var(--line-strong)']];
    body.innerHTML = `
      <div class="row between" style="margin-bottom:16px">
        <div class="faint">${s.lastCheck ? `Последний съём: ${F.date(s.lastCheck)}` : 'Позиции ещё не снимались'}${s.lastRun && s.lastRun.status === 'running' ? ' · идёт проверка…' : ''}${s.configured ? '' : ' · <span class="overdue">Yandex Search API не настроен — доступен только CSV-импорт</span>'}</div>
        <div class="row"><button class="btn" id="simp">Импорт CSV</button><button class="btn" id="schk" ${s.configured ? '' : 'disabled'}>Снять позиции</button><button class="btn primary" id="skw">＋ Запросы</button></div>
      </div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">В ТОП-10</div><div class="value">${s.top10} <small>из ${s.total}</small></div><div class="foot">${F.pct(s.total ? s.top10 / s.total * 100 : null)} запросов</div></div>
        <div class="card kpi"><div class="label">В ТОП-3</div><div class="value">${s.top3}</div><div class="foot">${F.pct(s.total ? s.top3 / s.total * 100 : null)} запросов</div></div>
        <div class="card kpi"><div class="label">Средняя позиция</div><div class="value">${F.dec(s.avgPosition)}</div><div class="foot">среди найденных</div></div>
        <div class="card kpi"><div class="label">За неделю</div><div class="value"><span class="delta up" style="font-size:24px">▲${s.improved}</span> <span class="delta down" style="font-size:24px">▼${s.dropped}</span></div><div class="foot">выросли / упали</div></div>
      </div>
      <div class="grid g-2 mt">
        <div class="card"><div class="card-head"><h3>Органический трафик</h3><span class="hint">визиты из поиска по неделям · Метрика</span></div><div class="chart" id="org"></div></div>
        <div class="card"><div class="card-head"><h3>Распределение позиций</h3></div>
          <div style="display:flex;height:22px;border-radius:999px;overflow:hidden;gap:2px;margin:18px 0 6px">${dist.map(([l, v, c]) => (v ? `<div title="${l}: ${v}" style="flex:${v};background:${c}"></div>` : '')).join('')}</div>
          <div class="legend">${dist.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l}: <b>${v}</b></span>`).join('')}</div>
        </div>
      </div>
      <div class="card mt"><div class="card-head"><h3>Запросы</h3><div class="seg" id="eseg"><button data-e="all" class="active">Все</button><button data-e="yandex">Яндекс</button><button data-e="google">Google</button></div></div><div class="table-wrap" id="kwt"></div></div>`;
    if (s.organic.length) Charts.bars($('#org'), s.organic.map((w) => ({ x: w.week, y: w.visits, leads: w.leads })), { height: 190, axisFmt: F.moneyShort, tip: (x) => `Неделя с ${F.date(x.x)}<br>Визиты <b>${F.int(x.y)}</b><br>Цели <b>${F.int(x.leads)}</b>` });
    else $('#org').innerHTML = '<div class="empty">Подключите Яндекс Метрику на вкладке «Каналы и данные»</div>';
    $$('#eseg button', body).forEach((b) => { b.onclick = () => { engine = b.dataset.e; $$('#eseg button', body).forEach((x) => x.classList.toggle('active', x === b)); draw(); }; });
    $('#skw').onclick = () => modal('Добавить запросы', `<form class="form" id="kf">
        <label class="f">Запросы <span class="help">по одному в строке</span><textarea class="inp" name="keywords" style="min-height:160px" required></textarea></label>
        <div class="three"><label class="f">Поисковик<select class="inp" name="engine">${opt('yandex', 'Яндекс')}${opt('google', 'Google (CSV)')}</select></label>
        <label class="f">Регион Яндекса<input class="inp" name="region" value="213"><span class="help">213 — Москва, 2 — СПб, 162 — Алматы</span></label>
        <label class="f">Группа<input class="inp" name="group_name"></label></div>
        <div class="modal-foot"><button class="btn primary">Добавить</button></div></form>`, {
      onMount: (el, close) => { $('#kf', el).onsubmit = async (e) => { e.preventDefault(); try { const r = await post(`/projects/${p.id}/seo/keywords`, formData(e.target)); close(); toast(`Добавлено: ${r.added}`); tabSeo(body, p); } catch (err) { fail(err); } }; },
    });
    $('#schk').onclick = async () => { try { await post(`/projects/${p.id}/seo/check`); toast('Проверка запущена — обновите вкладку через пару минут'); } catch (e) { fail(e); } };
    $('#simp').onclick = () => modal('Импорт позиций', `<form class="form" id="if">
        <p class="muted" style="margin:0">Для Google или выгрузок из Topvisor / SE Ranking. Формат строки: <span class="code">запрос;google;2026-09-30;7;https://site/page</span> (позиция пустая — не найден).</p>
        <textarea class="inp" name="csv" style="min-height:200px" required></textarea>
        <div class="modal-foot"><button class="btn primary">Импортировать</button></div></form>`, {
      onMount: (el, close) => { $('#if', el).onsubmit = async (e) => { e.preventDefault(); try { const r = await post(`/projects/${p.id}/seo/import`, formData(e.target)); close(); toast(`Импортировано строк: ${r.rows}`); tabSeo(body, p); } catch (err) { fail(err); } }; },
    });
    draw();
  }

  // ---------- GEO ----------
  const engLabel = (id) => ({ openai: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', anthropic: 'Claude', deepseek: 'DeepSeek', yandexgpt: 'YandexGPT' }[id] || id);

  async function tabGeo(body, p) {
    const g = await get(`/projects/${p.id}/geo`);
    const enabled = g.enginesAvailable.filter((e) => e.enabled);
    const ORDER = g.enginesAvailable.map((e) => e.id);
    const engines = [...new Set([...g.engines, ...enabled.map((e) => e.id)])].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    body.innerHTML = `
      <div class="row between" style="margin-bottom:16px">
        <div class="faint">${g.lastCheck ? `Последняя проверка: ${F.dateTime(g.lastCheck)}` : 'Проверок ещё не было'}${g.lastRun && g.lastRun.status === 'running' ? ' · идёт проверка…' : ''}
          · движки: ${g.enginesAvailable.map((e) => `<span class="chip ${e.enabled ? 'good' : ''}" style="padding:1px 8px">${e.label}</span>`).join(' ')}</div>
        <div class="row"><button class="btn" id="gchk" ${enabled.length ? '' : 'disabled title="Лидер Performance подключает AI-движки в разделе «Сервисы и ключи»"'}>Проверить сейчас</button><button class="btn primary" id="gadd">＋ Промпты</button></div>
      </div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">Видимость в AI</div><div class="value">${F.pct(g.visibility)}</div><div class="foot">ответов упоминают бренд</div></div>
        <div class="card kpi"><div class="label">Доля голоса</div><div class="value">${F.pct(g.shareOfVoice)}</div><div class="foot">среди упоминаний бренда и конкурентов</div></div>
        <div class="card kpi"><div class="label">Цитирование сайта</div><div class="value">${F.pct(g.citedRate)}</div><div class="foot">сайт в источниках ответа</div></div>
        <div class="card kpi"><div class="label">Среднее место</div><div class="value">${F.dec(g.avgRank)}</div><div class="foot">порядок упоминания среди брендов</div></div>
      </div>
      <div class="grid g-2 mt">
        <div class="card"><div class="card-head"><h3>Видимость по неделям</h3></div><div class="chart" id="gtr"></div></div>
        <div class="card"><div class="card-head"><h3>Бренд vs конкуренты</h3><span class="hint">сколько ответов упоминают</span></div><div id="gcomp"></div></div>
      </div>
      <div class="card mt"><div class="card-head"><h3>Промпты × AI-движки</h3><span class="hint">✓ упомянут · ★ упомянут и сайт в источниках · цифра — место среди брендов · клик — ответ целиком</span></div>
        <div class="table-wrap"><table class="t matrix"><thead><tr><th>Промпт</th>${engines.map((e) => `<th class="r" style="text-align:center">${engLabel(e)}</th>`).join('')}<th></th></tr></thead><tbody>
        ${g.prompts.map((pr) => `<tr style="${pr.active ? '' : 'opacity:.5'}"><td style="min-width:260px"><b>${esc(pr.prompt)}</b>${pr.topic ? `<div class="faint" style="font-size:12px">${esc(pr.topic)}</div>` : ''}</td>
          ${engines.map((e) => {
            const c = g.matrix.find((m) => m.prompt_id === pr.id && m.engine === e);
            if (!c) return '<td class="cell"><span class="mcell none">·</span></td>';
            return `<td class="cell"><span class="mcell ${c.cited ? 'cited' : c.mentioned ? 'yes' : 'no'}" data-c="${c.id}" title="${c.competitors.length ? 'Конкуренты: ' + esc(c.competitors.join(', ')) : ''}">${c.cited ? '★' : c.mentioned ? '✓' : '—'}${c.rank ? ' ' + c.rank : ''}</span></td>`;
          }).join('')}
          <td class="r nowrap"><button class="btn ghost sm" data-gt="${pr.id}" data-on="${pr.active ? 0 : 1}">${pr.active ? 'Пауза' : 'Вкл'}</button><button class="btn ghost sm" data-gd="${pr.id}">×</button></td></tr>`).join('') || `<tr><td colspan="${engines.length + 2}"><div class="empty">Добавьте промпты — вопросы, которые клиенты задают AI-ассистентам</div></td></tr>`}
        </tbody></table></div></div>
      <div class="grid g-2 mt">
        <div class="card"><div class="card-head"><h3>Что цитируют AI</h3><span class="hint">домены-источники в ответах — площадки для публикаций</span></div><div id="gsrc"></div></div>
        <div class="card"><div class="card-head"><h3>Трафик из AI на сайт</h3><span class="hint">30 дней · Метрика</span></div><div id="gai"></div></div>
      </div>`;
    if (g.trend.length) Charts.line($('#gtr'), g.trend.map((t) => ({ x: t.week, y: t.visibility, n: t.checks })), { height: 190, yMax: 100, axisFmt: (v) => v + '%', area: true, tip: (x) => `Неделя с ${F.date(x.x)}<br>Видимость <b>${F.pct(x.y)}</b><br>${x.n} проверок` });
    else $('#gtr').innerHTML = '<div class="empty">Нет данных</div>';
    const brandRow = { label: p.brand_terms[0] || p.name, value: g.matrix.filter((m) => m.mentioned).length, color: 'var(--kf-coral)' };
    Charts.hbars($('#gcomp'), [brandRow, ...g.competitors.slice(0, 7).map((c) => ({ label: c.name, value: c.count }))].sort((a, b) => b.value - a.value).map((r) => ({ ...r, valueText: `${r.value}`, sub: g.checks ? F.pct(r.value / g.checks * 100) : '' })), { empty: 'Нет проверок' });
    Charts.hbars($('#gsrc'), g.topSources.map((s) => ({ label: s.host, value: s.count, valueText: s.count, color: s.host === (p.site_url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*/, '') ? 'var(--kf-coral)' : null })), { empty: 'Движки не вернули источников' });
    Charts.hbars($('#gai'), g.aiTraffic.map((s) => ({ label: s.name, value: s.visits, valueText: F.int(s.visits), sub: s.leads ? `${F.int(s.leads)} целей` : '' })), { empty: 'Нет переходов из AI-сервисов (или Метрика не подключена)' });
    $$('[data-c]', body).forEach((c) => { c.onclick = () => geoAnswer(p, +c.dataset.c); });
    $$('[data-gt]', body).forEach((b) => { b.onclick = async () => { await put(`/projects/${p.id}/geo/prompts/${b.dataset.gt}`, { active: b.dataset.on === '1' }).catch(fail); tabGeo(body, p); }; });
    $$('[data-gd]', body).forEach((b) => { b.onclick = async () => { if (!confirm('Удалить промпт и историю проверок?')) return; await del(`/projects/${p.id}/geo/prompts/${b.dataset.gd}`).catch(fail); tabGeo(body, p); }; });
    $('#gchk').onclick = async () => { try { await post(`/projects/${p.id}/geo/check`); toast('Проверка запущена — результаты появятся через несколько минут'); } catch (e) { fail(e); } };
    $('#gadd').onclick = () => modal('Добавить промпты', `<form class="form" id="gf">
        <p class="muted" style="margin:0">Формулируйте как реальный клиент: «Какую клинику выбрать для чекапа в Москве?». Бренд в промпт не включайте.</p>
        <label class="f">Промпты <span class="help">по одному в строке</span><textarea class="inp" name="prompts" style="min-height:160px" required></textarea></label>
        <label class="f">Тема<input class="inp" name="topic" placeholder="напр. «Выбор клиники»"></label>
        <div class="modal-foot"><button class="btn primary">Добавить</button></div></form>`, {
      onMount: (el, close) => { $('#gf', el).onsubmit = async (e) => { e.preventDefault(); try { await post(`/projects/${p.id}/geo/prompts`, formData(e.target)); close(); tabGeo(body, p); } catch (err) { fail(err); } }; },
    });
  }

  async function geoAnswer(p, id) {
    const c = await get(`/projects/${p.id}/geo/checks/${id}`).catch(fail);
    if (!c) return;
    const terms = [...(p.brand_terms || []), p.name].filter(Boolean);
    let html = esc(c.answer || '');
    terms.forEach((t) => { html = html.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`); });
    modal(`${engLabel(c.engine)}: ответ`, `
      <p style="margin-top:0"><b>${esc(c.prompt)}</b></p>
      <div class="row" style="margin-bottom:12px">${c.mentioned ? '<span class="chip good">бренд упомянут</span>' : '<span class="chip bad">бренда нет</span>'}${c.cited ? '<span class="chip good">сайт в источниках</span>' : ''}${c.rank ? `<span class="chip">место ${c.rank}</span>` : ''}<span class="faint">${F.dateTime(c.checked_at)}</span></div>
      <div class="answer">${html || '<span class="faint">Пустой ответ</span>'}</div>
      ${c.sources.length ? `<p class="muted" style="font-size:12.5px"><b>Источники:</b> ${c.sources.map(esc).join(', ')}</p>` : ''}
      ${c.competitors.length ? `<p class="muted" style="font-size:12.5px"><b>Конкуренты в ответе:</b> ${c.competitors.map(esc).join(', ')}</p>` : ''}
      ${c.history.length > 1 ? `<p class="faint" style="font-size:12px">История: ${c.history.map((h) => `${F.dateShort(h.checked_at.slice(0, 10))} ${h.cited ? '★' : h.mentioned ? '✓' : '—'}`).join(' · ')}</p>` : ''}`, { wide: true });
  }

  // ---------- changelog ----------
  async function tabLog(body, p) {
    const list = await get(`/projects/${p.id}/changelog`);
    body.innerHTML = `<div class="grid g-21">
      <div class="card"><div class="card-head"><h3>Журнал изменений</h3><span class="hint">что и когда меняли — чтобы связывать изменения с результатом</span></div>
        ${list.length ? `<div class="table-wrap"><table class="t"><tbody>${list.map((c) => `<tr><td class="nowrap faint" style="width:80px">${F.date(c.date)}</td>
          <td><div>${esc(c.text)}</div><div class="faint" style="font-size:12px">${areaLabel(c.area)}${c.author_name ? ' · ' + esc(c.author_name) : ''}${c.client_visible ? '' : ' · 🔒 только команда'}</div></td>
          <td>${c.platform ? pchip(c.platform) : ''}</td><td class="r"><button class="btn ghost sm" data-d="${c.id}">×</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><span class="em">📝</span>Записей пока нет</div>'}
      </div>
      <div class="card"><h3 style="margin-bottom:14px">Новая запись</h3><form class="form" id="lf">
        <label class="f">Что сделали<textarea class="inp" name="text" required placeholder="Подняли ставки в поиске на 15%…"></textarea></label>
        <div class="two"><label class="f">Дата<input class="inp" type="date" name="date" value="${today()}"></label>
        <label class="f">Направление<select class="inp" name="area">${S.meta.areas.map((a) => opt(a.id, a.label, 'ads')).join('')}</select></label></div>
        <label class="f">Канал<select class="inp" name="platform">${opt('', '—', '')}${S.meta.platforms.filter((x) => x.kind === 'ads').map((x) => opt(x.id, x.label, '')).join('')}</select></label>
        <label class="checkline"><input type="checkbox" name="client_visible" checked>Видно клиенту</label>
        <button class="btn primary">Добавить</button></form></div></div>`;
    $('#lf').onsubmit = async (e) => { e.preventDefault(); try { await post(`/projects/${p.id}/changelog`, formData(e.target)); tabLog(body, p); } catch (err) { fail(err); } };
    $$('[data-d]', body).forEach((b) => { b.onclick = async () => { if (!confirm('Удалить запись?')) return; await del(`/projects/${p.id}/changelog/${b.dataset.d}`).catch(fail); tabLog(body, p); }; });
  }

  // ---------- «Секретики» ----------
  async function tabSecrets(body, p) {
    const d = await get(`/projects/${p.id}/secrets`);
    body.innerHTML = `<div class="card secrets-card">
      <div class="card-head"><h3>🔒 Секретики — критичная информация проекта</h3>
        <span class="hint">${d.updated_at ? `изменено ${F.dateTime(d.updated_at)}${d.updated_by ? ' · ' + esc(d.updated_by) : ''}` : 'пока пусто'}</span></div>
      <p class="muted" style="margin:0 0 12px;font-size:13px">Логины, почты, пароли, доступы к кабинетам и сайту — всё, что раньше пересылали в чатах. Видит и правит команда проекта. Хранится зашифрованным отдельно от остальных данных, клиенту не показывается; каждая правка попадает в историю (её видят админ, лидер Performance и менеджер проекта).</p>
      <textarea class="inp secrets-text" id="sec-text" spellcheck="false" autocomplete="off" placeholder="Например:&#10;&#10;Хостинг — login@example.com / пароль&#10;Регистратор домена — …&#10;Яндекс Директ (логин клиента) — …&#10;Instagram Business — …">${esc(d.secrets)}</textarea>
      <div class="row between mt">
        <div class="row">${d.canSeeLog ? '<button class="btn ghost sm" id="sec-log-btn">🕓 История правок</button>' : ''}<span class="faint" id="sec-state" style="font-size:12px"></span></div>
        <button class="btn primary" id="sec-save">Сохранить</button>
      </div>
      <div id="sec-log" class="hidden mt"></div>
    </div>`;
    const ta = $('#sec-text');
    let saved = d.secrets;
    const state = () => { $('#sec-state').textContent = ta.value !== saved ? 'есть несохранённые изменения' : ''; };
    ta.addEventListener('input', state);
    const save = async () => {
      try { await put(`/projects/${p.id}/secrets`, { secrets: ta.value }); saved = ta.value; state(); toast('Секретики сохранены'); if (!$('#sec-log').classList.contains('hidden')) loadLog(); } catch (e) { fail(e); }
    };
    $('#sec-save').onclick = save;
    ta.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } });
    const loadLog = async () => {
      const box = $('#sec-log');
      box.innerHTML = '<div class="faint">Загружаем…</div>';
      try {
        const log = await get(`/projects/${p.id}/secrets/log`);
        box.innerHTML = log.length ? log.map((e) => `<div class="sec-log-entry">
            <div class="row between" style="font-size:12px;margin-bottom:6px"><b>${esc(e.actor || '—')}</b><span class="faint">${F.dateTime(e.changed_at)}</span></div>
            <div class="sec-diff"><div><div class="sec-lbl">Было</div><pre class="old">${e.old ? esc(e.old) : '(пусто)'}</pre></div><div><div class="sec-lbl">Стало</div><pre class="new">${e.new ? esc(e.new) : '(пусто)'}</pre></div></div>
          </div>`).join('') : '<div class="faint">Правок пока не было.</div>';
      } catch (e) { box.innerHTML = ''; fail(e); }
    };
    if ($('#sec-log-btn')) $('#sec-log-btn').onclick = () => {
      const box = $('#sec-log');
      const open = box.classList.toggle('hidden') === false;
      $('#sec-log-btn').textContent = open ? '🕓 Скрыть историю' : '🕓 История правок';
      if (open) loadLog();
    };
    window.onbeforeunload = () => (ta.isConnected && ta.value !== saved ? true : undefined);
  }

  // ---------- Google-таблицы: лиды и расходы ----------
  async function sheetsBlock(box, p, onSaved) {
    const d = await get(`/projects/${p.id}/sheets`);
    const adPl = S.meta.platforms.filter((x) => x.kind === 'ads');
    const LEAD_FIELDS = [
      ['date', 'Метка времени'],
      ['externalId', 'External ID'],
      ['company', 'Компания'],
      ['contact', 'Контакт / имя'],
      ['email', 'Email'],
      ['phone', 'Телефон'],
      ['source', 'Источник'],
      ['platform', 'Платформа'],
      ['stage', 'Стадия'],
      ['value', 'Сумма'],
      ['nextAction', 'Следующее действие'],
      ['nextActionAt', 'Дата следующего действия'],
      ['utm_source', 'UTM source'],
      ['utm_medium', 'UTM medium'],
      ['utm_campaign', 'UTM campaign'],
      ['utm_content', 'UTM content'],
      ['utm_term', 'UTM term'],
      ['product', 'Продукт'],
      ['query', 'Запрос'],
      ['ad_id', 'ad_id'],
      ['campaign_id', 'campaign_id'],
      ['adset_id', 'adset_id'],
      ['form_id', 'form_id'],
    ];
    const LEAD_DEFAULT_FIELDS = [
      ['company', 'Компания'],
      ['source', 'Источник'],
      ['platform', 'Платформа'],
      ['stage', 'Стадия'],
      ['nextAction', 'Следующее действие'],
      ['nextActionAt', 'Дата следующего действия'],
    ];
    const STAT_FIELDS = [
      ['leads', 'Лиды'],
      ['transitions', 'Целевые переходы'],
    ];
    const st = (x) => {
      if (!x) return '<span class="faint">не подключена</span>';
      if (x.status === 'error') return `<span class="chip bad">ошибка</span> <span class="err" style="color:var(--bad);font-size:12.5px">${esc(x.last_error || '')}</span>`;
      if (x.status === 'never') return '<span class="chip warn">ещё не загружена</span>';
      return `<span class="chip good">загружено</span> <span class="faint" style="font-size:12.5px">${F.int(x.rows)} строк${x.first_date ? ` · ${F.date(x.first_date)} — ${F.date(x.last_date)}` : ''} · обновлено ${F.ago(x.last_sync_at)}</span>`;
    };
    const mapCount = (x) => Object.keys((x && x.field_map) || {}).length + Object.keys((x && x.lead_defaults) || {}).length;
    const leadMapModal = async () => {
      try {
        const prev = d.leads && d.leads.field_map ? d.leads.field_map : {};
        const prevDefaults = d.leads && d.leads.lead_defaults ? d.leads.lead_defaults : {};
        const preview = await get(`/projects/${p.id}/sheets/preview?role=leads`);
        const headers = (preview.headers || []).filter(Boolean);
        const optHeader = (v) => `<option value="${esc(v)}">${esc(v)}</option>`;
        const sourceValues = (v) => Array.isArray(v) ? v.filter(Boolean) : v ? [v] : [];
        const isTransitionHeader = (header) => {
          const n = String(header || '').toLowerCase().replace(/ё/g, 'е').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
          return /^(link clicks?|messaging conversations? started|целевые переходы|переходы по ссылке|клики по ссылке)(\s|$)/.test(n);
        };
        const autoStatHeader = (field) => headers.find((h) => {
          const n = String(h || '').toLowerCase().replace(/ё/g, 'е').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
          return field === 'transitions' ? isTransitionHeader(h) : /^(лид(ы|ов)?|заявк(и|ок)?|leads?|results?|результаты|количество лидов|кол во лидов|обращения|конверсии)(\s|$)/.test(n);
        });
        const statSelect = (field, value, options) => `<div class="stat-map-row">
          <select class="inp" data-stat-map="${field}" aria-label="Колонка для ${field === 'leads' ? 'лидов' : 'целевых переходов'}">
            <option value="">— не выбрана —</option>
            ${options.map((h) => `<option value="${esc(h)}" ${h === value ? 'selected' : ''}>${esc(h)}</option>`).join('')}
          </select>
          ${field === 'leads' ? '<button type="button" class="btn ghost sm" data-remove-stat-map="leads" aria-label="Убрать колонку лидов">−</button>' : ''}
        </div>`;
        const statRows = STAT_FIELDS.map(([field, label]) => {
          const savedRaw = sourceValues(prev[field]);
          const preferred = autoStatHeader(field);
          const saved = field === 'transitions' && savedRaw.length
            ? [savedRaw.find(isTransitionHeader) || preferred || savedRaw[0]]
            : savedRaw;
          const values = saved.length ? saved : [preferred || ''];
          const options = [...new Set([...headers, ...saved])];
          return `<div class="stat-map-field"><div class="stat-map-head"><b>${label}</b>
              ${field === 'leads' ? '<button type="button" class="btn ghost sm" data-add-stat-map="leads">＋ Добавить колонку</button>' : '<span class="stat-map-single">одна исходная колонка</span>'}</div>
            <div class="stat-map-list" data-stat-list="${field}">${values.map((v) => statSelect(field, v, options)).join('')}</div>
              <div class="faint stat-map-help">${field === 'leads' ? 'Выбранные колонки суммируются как количество лидов.' : 'Переходы берём из одной колонки: Link Clicks или Messaging Conversations Started. Если её нет — 0.'}</div>
            </div>`;
        }).join('');
        const rows = LEAD_FIELDS.map(([field, label]) => `<tr>
          <td class="strong">${esc(label)}</td>
          <td>
            <select class="inp" data-field="${field}" style="width:100%">
              <option value="">— не использовать —</option>
              ${field === 'date' ? '<option value="__now__">Текущее время</option>' : ''}
              ${(() => {
                const extra = prev[field] && !headers.includes(prev[field]) ? [prev[field]] : [];
                return [...headers, ...extra].filter((v, i, a) => a.indexOf(v) === i).map(optHeader).join('');
              })()}
            </select>
            <input class="inp" data-value="${field}" placeholder="${field === 'date' ? 'или фиксированная дата' : 'или фиксированное значение'}" style="width:100%;margin-top:6px">
          </td>
        </tr>`).join('');
        modal('Конструктор полей таблицы лидов', `
          <p class="muted" style="margin-top:0">В каждой строке можно выбрать колонку из таблицы или ввести фиксированное значение. Всё, что не сопоставлено, уйдёт в <code>meta</code>.</p>
          <section class="stats-map-panel"><div class="stats-map-title"><b>Метрики для отчёта</b><span>Отдельно от CRM-полей</span></div><div class="stats-map-grid">${statRows}</div></section>
          <div class="table-wrap"><table class="t"><thead><tr><th>Сущность</th><th>Колонка / значение</th></tr></thead><tbody>${rows}</tbody></table></div>
          <div class="modal-foot"><button class="btn primary" id="fm-save">Сохранить сопоставление</button></div>`, {
          wide: true,
          onMount: (el, close) => {
            $('#fm-save', el).onclick = () => {
              const map = {};
              const defaults = {};
              $$('select[data-field]', el).forEach((s) => {
                const field = s.dataset.field;
                const v = String(s.value || '').trim();
                const fixed = String(($(`input[data-value="${field}"]`, el) || {}).value || '').trim();
                if (fixed) defaults[field] = fixed;
                else if (v) {
                  if (v === '__now__') defaults[field] = '__now__';
                  else map[field] = v;
                }
              });
              STAT_FIELDS.forEach(([field]) => {
                const values = $$(`select[data-stat-map="${field}"]`, el).map((s) => String(s.value || '').trim()).filter(Boolean);
                const unique = [...new Set(values)];
                if (unique.length) map[field] = field === 'transitions' ? unique.slice(0, 1) : unique;
              });
              $('#fm-save', el).disabled = true;
              $('#fm-save', el).textContent = 'Сохраняю…';
              put(`/projects/${p.id}/sheets/mapping`, { role: 'leads', field_map: map, lead_defaults: defaults })
                .then((r) => {
                  const inp = $(`input[name="leads_field_map"]`, box);
                  if (inp) inp.value = JSON.stringify(r.field_map || map);
                  const dinp = $(`input[name="leads_lead_defaults"]`, box);
                  if (dinp) dinp.value = JSON.stringify(r.lead_defaults || defaults);
                  d.leads = d.leads || {};
                  d.leads.field_map = r.field_map || map;
                  d.leads.lead_defaults = r.lead_defaults || defaults;
                  const cnt = $('#leads-map-count', box);
                  if (cnt) cnt.textContent = `${Object.keys(d.leads.field_map || {}).length + Object.keys(d.leads.lead_defaults || {}).length} полей`;
                  if (r.refresh && r.refresh.ok) toast(`Сопоставление сохранено · строк: ${F.int(r.refresh.rows)} · целевые переходы: ${F.int(r.refresh.transitions)}`);
                  else toast(`Сопоставление сохранено, но таблицу не удалось перечитать${r.refresh && r.refresh.error ? `: ${r.refresh.error}` : ''}`, true);
                  close();
                  onSaved();
                })
                .catch(fail)
                .finally(() => {
                  $('#fm-save', el).disabled = false;
                  $('#fm-save', el).textContent = 'Сохранить сопоставление';
                });
            };
            $$('select[data-field]', el).forEach((s) => {
              const field = s.dataset.field;
              const val = prevDefaults[field] === '__now__' ? '__now__' : prev[field];
              if (val) s.value = val;
            });
            $$('input[data-value]', el).forEach((i) => {
              const field = i.dataset.value;
              if (prevDefaults[field] && prevDefaults[field] !== '__now__') i.value = prevDefaults[field];
            });
            const bindStatMapButtons = () => {
              $$('[data-remove-stat-map]', el).forEach((button) => {
                button.onclick = () => {
                  const list = $(`[data-stat-list="${button.dataset.removeStatMap}"]`, el);
                  const item = button.closest('.stat-map-row');
                  if ($$('.stat-map-row', list).length === 1) $('select', item).value = '';
                  else item.remove();
                };
              });
            };
            $$('[data-add-stat-map]', el).forEach((button) => {
              button.onclick = () => {
                const field = button.dataset.addStatMap;
                const list = $(`[data-stat-list="${field}"]`, el);
                const options = [...new Set([...headers, ...sourceValues(prev[field])])];
                list.insertAdjacentHTML('beforeend', statSelect(field, '', options));
                bindStatMapButtons();
              };
            });
            bindStatMapButtons();
          },
        });
      } catch (e) { fail(e); }
    };
    const row = (role, title, hint) => {
      const x = d[role];
      return `<div class="sheet-row">
        <div class="sheet-title"><b>${title}</b><div class="faint" style="font-size:12px">${hint}</div></div>
        <div class="stack" style="gap:6px">
          <textarea class="inp sheet-urls" name="${role}_url" rows="${Math.max(1, (x ? x.url.split('\n').length : 1))}" placeholder="https://docs.google.com/spreadsheets/d/… (несколько листов или таблиц — по одной ссылке в строке)">${esc(x ? x.url : '')}</textarea>
          <input type="hidden" name="${role}_field_map" value="${esc(JSON.stringify(x && x.field_map ? x.field_map : {}))}">
          <input type="hidden" name="${role}_lead_defaults" value="${esc(JSON.stringify(x && x.lead_defaults ? x.lead_defaults : {}))}">
          <div class="row" style="gap:14px">
            <label class="checkline" style="font-size:12.5px"><input type="checkbox" name="${role}_all" ${x && x.all_sheets ? 'checked' : ''}>все листы таблицы</label>
            <label class="checkline" style="font-size:12.5px">курс валюты ×<input class="inp" name="${role}_rate" value="${esc(x ? x.rate : '')}" placeholder="1" style="width:80px;padding:4px 8px" inputmode="decimal"></label>
            ${role === 'spend' ? `<label class="checkline" style="font-size:12.5px">+ НДС<input class="inp" name="${role}_vat" value="${esc(x ? x.vat : '')}" placeholder="0" style="width:56px;padding:4px 8px" inputmode="decimal">%</label>` : ''}
          </div>
          ${role === 'leads' ? `<div class="row" style="gap:10px;align-items:center">
            <button type="button" class="btn sm" id="leads-map-btn">Конструктор полей</button>
            <button type="button" class="btn sm" id="leads-test-btn">Тестовая отправка</button>
            <span class="faint" id="leads-map-count">${mapCount(x)} полей</span>
          </div>` : ''}
        </div>
        <label class="f" style="min-width:170px">Канал, если не указан<select class="inp" name="${role}_platform">${adPl.map((o) => opt(o.id, o.label, x ? x.default_platform : 'other')).join('')}</select></label>
        <div class="sheet-status">${st(x)}</div>
      </div>`;
    };
    box.innerHTML = `<form class="card" id="sheets-form">
      <div class="card-head"><h3>📊 Google-таблицы с данными</h3><div class="row">${d.leads || d.spend ? '<button type="button" class="btn sm" id="sheets-sync">Обновить из таблиц</button>' : ''}<button class="btn primary sm">Сохранить и загрузить</button></div></div>
      <p class="muted" style="margin:0 0 12px;font-size:13px">Если лиды и расходы ведутся в Google-таблицах — вставьте ссылки, и графики, CPL и план/факт будут считаться по ним. Таблицы перечитываются автоматически вместе с остальными каналами.</p>
      ${row('leads', 'Таблица лидов', 'одна строка = один лид, или колонка «Лиды» с количеством')}
      ${row('spend', 'Таблица расходов', 'колонки «Дата» и «Расход» по дням')}
      ${KF_GUIDES.html('gsheet', { compact: true })}
    </form>`;
    if ($('#leads-map-btn', box)) $('#leads-map-btn', box).onclick = leadMapModal;
    if ($('#leads-test-btn', box)) $('#leads-test-btn', box).onclick = async () => {
      const btn = $('#leads-test-btn', box);
      btn.disabled = true;
      btn.textContent = 'Отправляю…';
      try {
        const r = await post(`/projects/${p.id}/sheets/test-lead-push`, { role: 'leads' });
        toast(`Тестовая отправка: ${r.result && r.result.status === 201 ? 'создан' : 'обновлён'} лид`);
      } catch (e) { fail(e); } finally { btn.disabled = false; btn.textContent = 'Тестовая отправка'; }
    };
    $('#sheets-form', box).onsubmit = async (e) => {
      e.preventDefault();
      const v = formData(e.target);
      const btn = $('button.primary', e.target);
      btn.disabled = true; btn.textContent = 'Загружаю…';
      try {
        const body = {};
        ['leads', 'spend'].forEach((role) => { body[role] = { url: v[`${role}_url`], default_platform: v[`${role}_platform`], rate: v[`${role}_rate`], vat: v[`${role}_vat`], all_sheets: v[`${role}_all`], field_map: v[`${role}_field_map`], lead_defaults: v[`${role}_lead_defaults`] }; });
        const r = await put(`/projects/${p.id}/sheets`, body);
        const msgs = Object.entries(r.results).map(([role, x]) => {
          const name = role === 'leads' ? 'Лиды' : 'Расходы';
          if (x.removed !== undefined) return x.removed ? `${name}: таблица отключена` : '';
          if (!x.ok) return `${name}: ${x.error}`;
          const m = x.meta || {};
          return `${name}: ${m.sheets > 1 ? `листов ${m.sheets}, ` : ""}${m.used ?? x.rows} записей${m.junk ? `, спам/дубли ${m.junk}` : ''}${m.badDate ? `, без даты ${m.badDate}` : ''}`;
        }).filter(Boolean);
        toast(msgs.join(' · ') || 'Сохранено', Object.values(r.results).some((x) => x.ok === false));
        onSaved();
      } catch (err) { fail(err); btn.disabled = false; btn.textContent = 'Сохранить и загрузить'; }
    };
    if ($('#sheets-sync', box)) $('#sheets-sync', box).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = 'Обновляю…';
      const ids = ['leads', 'spend'].map((r) => d[r] && d[r].id).filter(Boolean);
      for (const id of ids) await post(`/projects/${p.id}/integrations/${id}/sync`).catch(fail);
      toast('Таблицы перечитаны');
      onSaved();
    };
  }

  // ---------- channels / integrations ----------
  async function tabChannels(body, p) {
    const [list, runs] = await Promise.all([get(`/projects/${p.id}/integrations`), get(`/projects/${p.id}/syncs`)]);
    const stCh = (i) => ({
      ok: '<span class="chip good">синхронизировано</span>', error: '<span class="chip bad">ошибка</span>', never: '<span class="chip warn">ещё не синхронизировано</span>',
      manual: '<span class="chip">ручной ввод / CSV</span>',
    }[i.status] || '');
    body.innerHTML = `<div id="sheets-box"></div><div class="grid g-21 mt">
      <div class="card"><div class="card-head"><h3>Подключённые каналы</h3><button class="btn primary sm" id="ai">＋ Подключить канал</button></div>
        ${list.length ? list.map((i) => {
          const pl = plat(i.platform);
          return `<div class="integ"><div class="logo" style="background:${pl.color};color:${inkOn(pl.color)}">${esc(pl.short.slice(0, 2))}</div>
            <div><div class="row" style="gap:8px"><b>${esc(i.title || pl.label)}</b>${stCh(i)}${i.enabled ? '' : '<span class="chip">выключен</span>'}${i.settings && i.settings.demo ? '<span class="chip warn">демо-данные</span>' : ''}</div>
              <div class="meta">${esc(pl.label)} · обновлено ${F.ago(i.last_sync_at)}${i.first_date ? ` · данные ${F.date(i.first_date)} — ${F.date(i.last_date)}` : ' · данных нет'}</div>
              ${i.status === 'error' && i.last_error ? `<div class="err">${esc(i.last_error)}</div>` : ''}</div>
            <div class="row" style="gap:4px;justify-content:flex-end">
              ${i.hasApi && (i.credKeys.length || i.noCreds) ? `<button class="btn sm" data-sync="${i.id}">Обновить</button><button class="btn ghost sm" data-test="${i.id}">Проверить</button>` : ''}
              ${i.platform !== 'metrika' && i.platform !== 'gsheet' ? `<button class="btn ghost sm" data-csv="${i.id}">CSV</button><button class="btn ghost sm" data-man="${i.id}">＋ день</button>` : ''}
              <button class="btn ghost sm" data-edit="${i.id}">⚙</button></div></div>`;
        }).join('') : '<div class="empty"><span class="em">🔌</span>Подключите рекламные кабинеты и Метрику</div>'}
      </div>
      <div class="card"><div class="card-head"><h3>История обновлений</h3></div>
        ${runs.length ? `<div class="table-wrap"><table class="t"><tbody>${runs.map((r) => `<tr><td class="faint nowrap" style="font-size:12px">${F.dateTime(r.started_at)}</td>
          <td style="font-size:12.5px"><b>${r.kind === 'ads' ? esc(r.title || plat(r.platform).label) : r.kind.toUpperCase()}</b>${r.error && r.status !== 'error' ? ` <span class="faint">${esc(r.error)}</span>` : ''}${r.status === 'error' ? `<div class="err" style="color:var(--bad);font-size:12px">${esc((r.error || '').slice(0, 140))}</div>` : ''}</td>
          <td class="r">${r.status === 'ok' ? `<span class="chip good">${r.rows ?? ''}</span>` : r.status === 'running' ? '<span class="chip warn">идёт</span>' : '<span class="chip bad">ошибка</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Пока пусто</div>'}
      </div></div>`;
    const reload = () => tabChannels(body, p);
    sheetsBlock($('#sheets-box'), p, reload);
    $('#ai').onclick = () => integrationModal(p, null, reload);
    $$('[data-edit]', body).forEach((b) => { b.onclick = () => integrationModal(p, list.find((i) => i.id === +b.dataset.edit), reload); });
    $$('[data-sync]', body).forEach((b) => {
      b.onclick = async () => {
        b.disabled = true; b.textContent = 'Обновляю…';
        try { const r = await post(`/projects/${p.id}/integrations/${b.dataset.sync}/sync`); toast(`Загружено строк: ${r.rows} (${F.date(r.from)} — ${F.date(r.to)})`); } catch (e) { fail(e); }
        reload();
      };
    });
    $$('[data-test]', body).forEach((b) => { b.onclick = async () => { b.disabled = true; try { const r = await post(`/projects/${p.id}/integrations/${b.dataset.test}/test`); toast(r.message, !r.ok); } catch (e) { fail(e); } b.disabled = false; }; });
    $$('[data-csv]', body).forEach((b) => {
      b.onclick = () => modal('Импорт статистики из CSV', `<form class="form" id="cf">
        <p class="muted" style="margin:0">Первая строка — заголовки. Понимаем: <span class="code">дата; кампания; показы; клики; расход; лиды; выручка</span> (или date, campaign, impressions, clicks, spend, leads, revenue). Разделитель ; , или таб. Повторная загрузка тех же дней перезаписывает их.</p>
        <label class="f">Файл<input class="inp" type="file" accept=".csv,.tsv,.txt" id="cfile"></label>
        <label class="f">…или вставьте текст<textarea class="inp" name="csv" style="min-height:180px" placeholder="дата;кампания;показы;клики;расход;лиды&#10;01.09.2026;Посевы в каналах;120000;950;48000;31"></textarea></label>
        <div class="modal-foot"><button class="btn primary">Загрузить</button></div></form>`, {
        onMount: (el, close) => {
          $('#cfile', el).onchange = async (e) => { const f = e.target.files[0]; if (f) $('[name=csv]', el).value = await f.text(); };
          $('#cf', el).onsubmit = async (e) => {
            e.preventDefault();
            try { const r = await post(`/projects/${p.id}/integrations/${b.dataset.csv}/import`, formData(e.target)); close(); toast(`Загружено строк: ${r.rows}${r.errors.length ? `, пропущено: ${r.errors.length}` : ''}`); reload(); } catch (err) { fail(err); }
          };
        },
      });
    });
    $$('[data-man]', body).forEach((b) => {
      b.onclick = () => modal('Данные за день', `<form class="form" id="mf">
        <div class="two"><label class="f">Дата<input class="inp" type="date" name="date" value="${addDays(today(), -1)}" required></label><label class="f">Кампания<input class="inp" name="campaign" placeholder="необязательно"></label></div>
        <div class="three"><label class="f">Показы<input class="inp" name="impressions" inputmode="numeric"></label><label class="f">Клики<input class="inp" name="clicks" inputmode="numeric"></label><label class="f">Расход, ${F.sym()}<input class="inp" name="spend" inputmode="decimal"></label></div>
        <div class="two"><label class="f">Лиды<input class="inp" name="leads" inputmode="numeric"></label><label class="f">Выручка, ${F.sym()}<input class="inp" name="revenue" inputmode="decimal"></label></div>
        <div class="modal-foot"><button class="btn primary">Сохранить</button></div></form>`, {
        onMount: (el, close) => { $('#mf', el).onsubmit = async (e) => { e.preventDefault(); const v = formData(e.target); ['impressions', 'clicks', 'spend', 'leads', 'revenue'].forEach((k) => { v[k] = String(v[k]).replace(/\s/g, '').replace(',', '.'); }); try { await post(`/projects/${p.id}/integrations/${b.dataset.man}/manual`, v); close(); toast('Сохранено'); reload(); } catch (err) { fail(err); } }; },
      });
    });
  }

  function integrationModal(p, i, after) {
    const isNew = !i;
    let platform = i ? i.platform : 'yandex_direct';
    const fieldsHtml = () => {
      const c = S.meta.connectors[platform];
      const pl = plat(platform);
      if (!c) return `<div class="alert low"><span class="lvl">CSV</span><div>У «${esc(pl.label)}» нет открытого API статистики. Данные загружаются выгрузкой CSV из кабинета или вводом по дням — кнопки «CSV» и «＋ день» в списке каналов.</div></div>${KF_GUIDES.html(platform, { open: true })}`;
      return `<div class="alert low"><span class="lvl">API</span><div>Данные будут подтягиваться автоматически.</div></div>${KF_GUIDES.html(platform, { open: isNew })}
        ${c.fields.map((f) => `<label class="f">${esc(f.label)}${f.secret && i && i.credKeys.includes(f.key) ? ' <span class="help">сохранено — оставьте пустым, чтобы не менять</span>' : ''}
          <input class="inp" name="cred_${f.key}" ${f.secret ? 'type="password" autocomplete="new-password"' : ''} value="${f.secret ? '' : ''}" ${f.required && isNew ? 'required' : ''}></label>`).join('')}
        ${c.settingsFields.map((f) => `<label class="f">${esc(f.label)}<input class="inp" name="set_${f.key}" value="${esc((i && i.settings && i.settings[f.key]) || '')}" placeholder="${esc(f.placeholder || '')}"></label>`).join('')}`;
    };
    modal(isNew ? 'Подключить канал' : `Канал: ${plat(platform).label}`, `<form class="form" id="inf">
      ${isNew ? `<label class="f">Площадка<select class="inp" name="platform" id="ipl">${S.meta.platforms.filter((x) => x.kind !== 'source').map((x) => opt(x.id, `${x.label}${x.sync === 'api' ? '' : ' — CSV / вручную'}`, platform)).join('')}</select></label>` : ''}
      <label class="f">Название <span class="help">напр. «Директ — агентский кабинет»</span><input class="inp" name="title" value="${esc(i ? i.title : '')}"></label>
      <div id="ifields" class="form">${fieldsHtml()}</div>
      ${!isNew ? `<label class="checkline"><input type="checkbox" name="enabled" ${i.enabled ? 'checked' : ''}>Включён (участвует в автообновлении)</label>` : ''}
      <div class="modal-foot">${!isNew ? '<button type="button" class="btn danger ghost" id="idel" style="margin-right:auto">Удалить с данными</button>' : ''}<button class="btn primary">${isNew ? 'Подключить' : 'Сохранить'}</button></div></form>`, {
      onMount: (el, close) => {
        if ($('#ipl', el)) $('#ipl', el).onchange = (e) => { platform = e.target.value; $('#ifields', el).innerHTML = fieldsHtml(); };
        $('#inf', el).onsubmit = async (e) => {
          e.preventDefault();
          const v = formData(e.target);
          const credentials = {};
          const settings = { ...(i ? i.settings : {}) };
          Object.entries(v).forEach(([k, val]) => {
            if (k.startsWith('cred_')) credentials[k.slice(5)] = val.trim();
            if (k.startsWith('set_')) settings[k.slice(4)] = val.trim();
          });
          try {
            if (isNew) {
              const r = await post(`/projects/${p.id}/integrations`, { platform, title: v.title, credentials, settings });
              close();
              if (r.hasApi && r.credKeys.length) {
                toast('Подключено, загружаю статистику…');
                await post(`/projects/${p.id}/integrations/${r.id}/sync`).then((x) => toast(`Загружено строк: ${x.rows}`)).catch(fail);
              } else toast('Канал добавлен');
            } else {
              await put(`/projects/${p.id}/integrations/${i.id}`, { title: v.title, credentials, settings, enabled: v.enabled });
              close();
              toast('Сохранено');
            }
            after();
          } catch (err) { fail(err); }
        };
        if ($('#idel', el)) $('#idel', el).onclick = async () => {
          if (!confirm('Удалить канал вместе со всей загруженной статистикой?')) return;
          try { await del(`/projects/${p.id}/integrations/${i.id}`); close(); after(); } catch (err) { fail(err); }
        };
      },
    });
  }

  // ---------- plan ----------
  async function tabPlan(body, p, month) {
    month = month || monthStart(today());
    const [plans, integ] = await Promise.all([get(`/projects/${p.id}/plans?month=${month}`), get(`/projects/${p.id}/integrations`)]);
    const platforms = [...new Set(integ.map((i) => i.platform).filter((x) => x !== 'metrika'))];
    const rowFor = (pl) => plans.rows.find((r) => r.platform === pl) || {};
    const months = [addDays(monthStart(today()), 40), monthStart(today()), prevMonth(today()), prevMonth(prevMonth(today()))].map(monthStart);
    const line = (pl, label) => { const r = rowFor(pl); return `<tr data-pl="${pl}"><td class="strong">${label}</td>
      <td><input class="inp num" name="budget" value="${r.budget ?? ''}" inputmode="decimal"></td><td><input class="inp num" name="leads" value="${r.leads ?? ''}" inputmode="numeric"></td>
      <td><input class="inp num" name="cpl_target" value="${r.cpl_target ?? ''}" inputmode="decimal"></td><td><input class="inp num" name="revenue" value="${r.revenue ?? ''}" inputmode="decimal"></td></tr>`; };
    body.innerHTML = `<div class="card">
      <div class="card-head"><h3>План / KPI на месяц</h3><select class="inp" id="pm" style="width:auto">${months.map((m) => opt(m, F.month(m), month)).join('')}</select></div>
      <div class="table-wrap"><table class="t" id="pt"><thead><tr><th>Уровень</th><th>Бюджет, ${F.sym(p.currency)}</th><th>Лиды</th><th>Целевой CPL, ${F.sym(p.currency)}</th><th>Выручка, ${F.sym(p.currency)}</th></tr></thead><tbody>
        ${line('', 'Проект целиком')}${platforms.map((x) => line(x, plat(x).label)).join('')}
      </tbody></table></div>
      <p class="faint" style="font-size:12px">План по проекту — основа пейсинга и сигналов. Разбивка по каналам — по желанию. Пустые строки не сохраняются.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn primary" id="psave">Сохранить план</button></div></div>
      <div id="paybox" class="mt"></div>`;
    paymentsCard($('#paybox', body), p);
    $('#pm').onchange = (e) => tabPlan(body, p, e.target.value);
    $('#psave').onclick = async () => {
      const rows = $$('#pt tr[data-pl]').map((tr) => ({ platform: tr.dataset.pl, ...Object.fromEntries($$('input', tr).map((x) => [x.name, x.value.replace(/\s/g, '').replace(',', '.')])) }));
      try { await put(`/projects/${p.id}/plans`, { month, rows }); toast('План сохранён'); } catch (e) { fail(e); }
    };
  }

  // ---------- платежи заказчика ----------
  // Клиент вносит деньги (до налогов/комиссий) — расход во всех отчётах считается от них:
  // платёж раскладывается по дням пропорционально тратам площадок до следующего платежа.
  async function paymentsCard(box, p, d) {
    d = d || await get(`/projects/${p.id}/payments`);
    const segText = (x) => {
      const s = x.seg || {};
      if (s.status === 'closed') return `<span class="chip good">распределён</span>`;
      if (s.status === 'open_prev') return `<span class="chip accent">идёт</span> <span class="faint">освоено ≈ ${F.money(s.used, F.sym(p.currency))} из ${F.money(s.amount, F.sym(p.currency))}</span>`;
      if (s.status === 'open_full') return `<span class="chip bad">израсходован</span> <span class="faint">траты площадок уже покрыли платёж — дальше расход не растёт, внесите следующий платёж</span>`;
      if (s.status === 'open_nobase') return `<span class="chip">идёт</span> <span class="faint">пока считаем по отчёту о тратах — нет прошлого платежа для коэффициента. Закроется следующим платежом или датой «по»</span>`;
      if (s.status === 'empty') return `<span class="chip bad">не распределён</span> <span class="faint">за эти даты нет трат площадок</span>`;
      return '';
    };
    const range = (s) => (s.from ? `${F.date(s.from)} — ${s.to ? F.date(s.to) : 'сейчас'}` : '');
    box.innerHTML = `<div class="card">
      <div class="card-head"><h3>Платежи заказчика</h3><span class="hint">${d.active ? '<span class="chip good">расход считается от платежей</span>' : 'платежей нет — расход по отчётам площадок'}</span></div>
      <p class="muted" style="margin-top:0">Суммы, которые внёс клиент (до налогов и комиссий), в валюте проекта (${F.sym(p.currency)}). Платёж покрывает траты площадок с даты оплаты до следующего платежа
        и раскладывается по дням пропорционально им: коэффициент = платёж ÷ траты площадок за промежуток. Отсюда считаются расход, CPL, план/факт, сравнение и PDF.
        Текущий платёж, который ещё откручивается, берёт коэффициент прошлого. Дни до первого платежа — по коэффициенту ближайшего.</p>
      <form class="pay-form" id="payf">
        <label class="f">Дата платежа<input class="inp" type="date" name="date" value="${today()}" required></label>
        <label class="f">Сумма, ${F.sym(p.currency)}<input class="inp num" name="amount" inputmode="decimal" placeholder="1 000 000" required></label>
        <label class="f" title="Необязательно: если платёж закончился раньше следующего — последний день, который он покрывает">Покрывает по<input class="inp" type="date" name="until"></label>
        <label class="f">Комментарий<input class="inp" name="note" placeholder="счёт №, за что"></label>
        <button class="btn primary">Добавить</button>
      </form>
      ${d.payments.length ? `<div class="table-wrap mt"><table class="t"><thead><tr><th>Дата</th><th class="r">Сумма</th><th>Покрывает</th><th class="r" title="Траты по отчётам площадок за промежуток (с курсом и НДС из настроек таблиц)">Траты площадок</th><th class="r" title="платёж ÷ траты площадок">Коэф.</th><th>Статус</th><th></th></tr></thead><tbody>
        ${d.payments.map((x) => `<tr><td class="nowrap strong">${F.date(x.date)}</td><td class="r strong">${F.money(x.amount, F.sym(p.currency))}</td>
          <td class="nowrap faint">${range(x.seg)}${x.until ? ' · по дату' : ''}</td><td class="r">${F.money(x.seg.spend, F.sym(p.currency))}</td>
          <td class="r">${x.seg.k != null ? '×' + F.dec(x.seg.k, 3) : '—'}</td>
          <td>${segText(x)}${x.note ? `<div class="faint" style="font-size:12px">${esc(x.note)}</div>` : ''}</td>
          <td class="r nowrap"><button class="btn ghost sm" data-pe="${x.id}" title="Изменить">✎</button><button class="btn ghost sm" data-pd="${x.id}" title="Удалить">×</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Платежей пока нет — расход, CPL и план/факт считаются по отчётам о тратах площадок.</div>'}
    </div>`;
    const clean = (o) => ({ ...o, amount: String(o.amount || '').replace(/\s/g, '').replace(',', '.') });
    $('#payf', box).onsubmit = async (e) => {
      e.preventDefault();
      try { paymentsCard(box, p, await post(`/projects/${p.id}/payments`, clean(formData(e.target)))); toast('Платёж добавлен — метрики пересчитаны'); } catch (err) { fail(err); }
    };
    $$('[data-pd]', box).forEach((b) => { b.onclick = async () => {
      if (!confirm('Удалить платёж? Метрики пересчитаются.')) return;
      try { paymentsCard(box, p, await del(`/projects/${p.id}/payments/${b.dataset.pd}`)); } catch (err) { fail(err); }
    }; });
    $$('[data-pe]', box).forEach((b) => { b.onclick = () => {
      const x = d.payments.find((y) => String(y.id) === b.dataset.pe);
      modal('Платёж заказчика', `<form class="form" id="pef">
        <div class="two"><label class="f">Дата платежа<input class="inp" type="date" name="date" value="${esc(x.date)}" required></label>
        <label class="f">Сумма, ${F.sym(p.currency)}<input class="inp num" name="amount" value="${x.amount}" inputmode="decimal" required></label></div>
        <label class="f">Покрывает по (необязательно)<input class="inp" type="date" name="until" value="${esc(x.until || '')}"></label>
        <label class="f">Комментарий<input class="inp" name="note" value="${esc(x.note || '')}"></label>
        <div class="modal-foot"><button class="btn primary">Сохранить</button></div></form>`, {
        onMount: (el, close) => {
          $('#pef', el).onsubmit = async (e) => {
            e.preventDefault();
            try { paymentsCard(box, p, await put(`/projects/${p.id}/payments/${x.id}`, clean(formData(e.target)))); close(); toast('Платёж сохранён — метрики пересчитаны'); } catch (err) { fail(err); }
          };
        },
      });
    }; });
  }

  // ---------- cross-project SEO / GEO ----------
  async function pageSeoAll(main) {
    const d = await get(`/overview`);
    const list = d.projects.filter((p) => p.services.includes('seo'));
    main.innerHTML = `<div class="page-head"><div><h1>SEO</h1><div class="sub">Позиции и органика по проектам</div></div></div>
      <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Проект</th><th class="r">Запросов</th><th class="r">В ТОП-10</th><th class="r">Доля ТОП-10</th><th class="r">Средняя позиция</th><th class="r">Задачи SEO</th></tr></thead><tbody>
      ${list.map((p) => `<tr class="click" data-href="#/p/${p.id}/seo"><td class="pname">${esc(p.name)}<small>${esc(p.client_name || '')}</small></td><td class="r">${p.seo.total}</td><td class="r strong">${p.seo.top10}</td>
        <td class="r"><span class="mini-bar"><span style="width:${p.seo.total ? p.seo.top10 / p.seo.total * 100 : 0}%"></span></span> ${F.pct(p.seo.total ? p.seo.top10 / p.seo.total * 100 : null)}</td><td class="r">${F.dec(p.seo.avgPosition)}</td><td class="r">${p.tasks.open}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">Нет проектов с услугой SEO — включите её в настройках проекта</div></td></tr>'}
      </tbody></table></div></div>`;
    $$('tr[data-href]', main).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
  }

  async function pageGeoAll(main) {
    const d = await get(`/overview`);
    const list = d.projects.filter((p) => p.services.includes('geo'));
    main.innerHTML = `<div class="page-head"><div><h1>GEO / AI</h1><div class="sub">Видимость брендов в ответах ChatGPT, Perplexity, Gemini, Алисы и других</div></div></div>
      <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Проект</th><th class="r">Проверок</th><th class="r">Видимость</th><th class="r">Доля голоса</th></tr></thead><tbody>
      ${list.map((p) => `<tr class="click" data-href="#/p/${p.id}/geo"><td class="pname">${esc(p.name)}<small>${esc(p.client_name || '')}</small></td><td class="r">${p.geo.checks}</td>
        <td class="r strong"><span class="mini-bar"><span style="width:${p.geo.visibility || 0}%"></span></span> ${F.pct(p.geo.visibility)}</td><td class="r">${F.pct(p.geo.shareOfVoice)}</td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">Нет проектов с услугой GEO</div></td></tr>'}
      </tbody></table></div></div>
      <div class="card mt"><h3>Как читать</h3><p class="muted" style="margin-bottom:0"><b>Видимость</b> — доля ответов AI на промпты проекта, где упомянут бренд. <b>Доля голоса</b> — бренд среди всех упоминаний (бренд + конкуренты). <b>Цитирование</b> — сайт клиента в источниках ответа: именно оно приводит трафик. Промпты прогоняются автоматически раз в ${'неделю'}.</p></div>`;
    $$('tr[data-href]', main).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
  }

  // ---------- team ----------
  async function pageTeam(main) {
    S.users = await get('/users');
    main.innerHTML = `<div class="page-head"><div><h1>Команда</h1><div class="sub">Пользователи появляются после первого входа через Mattermost</div></div></div>
      <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Сотрудник</th><th>Логин</th><th>Последний вход</th><th>Роль</th></tr></thead><tbody>
      ${S.users.map((u) => `<tr><td class="strong">${esc(u.name)}</td><td class="muted">${esc(u.username)}${u.email ? ' · ' + esc(u.email) : ''}</td><td class="faint">${F.ago(u.last_login_at)}</td>
        <td>${u.role_source ? `<span class="chip accent" title="Роль приходит из «Настроек» my.kontentferma (CEO / лидер направления Performance). Поменять — там.">${{ admin: 'Администратор', lead: 'Руководитель' }[u.role]} · из my.kontentferma</span>`
          : `<select class="inp" data-u="${esc(u.id)}" style="width:auto">${opt('specialist', 'Специалист — свои проекты', u.role)}${opt('lead', 'Руководитель — все проекты', u.role)}${opt('admin', 'Администратор', u.role)}</select>`}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    $$('[data-u]', main).forEach((s) => { s.onchange = async () => { try { await put(`/users/${encodeURIComponent(s.dataset.u)}`, { role: s.value }); toast('Роль обновлена'); } catch (e) { fail(e); route(); } }; });
  }

  // ---------- help ----------
  async function pageHelp(main) {
    const section = (title, sub, keys) => `<div class="card mt"><h2>${title}</h2><p class="muted" style="margin:4px 0 14px">${sub}</p><div class="stack" style="gap:10px">${keys.map((k) => KF_GUIDES.html(k)).join('')}</div></div>`;
    main.innerHTML = `<div class="page-head"><div><h1>Подключения</h1><div class="sub">Где и как получить каждый ключ. Те же инструкции открываются прямо в формах ввода.</div></div></div>
      ${section('1. Каналы клиента', 'Вводятся в проекте → «Каналы и данные» → «Подключить канал». Делает специалист проекта.', ['yandex_direct', 'metrika', 'google_ads', 'vk_ads', 'meta', 'telegram_ads', 'avito', 'twogis', 'yandex_maps', 'ozon', 'wb', 'other'])}
      ${section('2. Общие ключи агентства', 'Вводятся один раз в разделе «Сервисы и ключи». Делает лидер Performance.', ['seo', 'google', 'meta_settings'])}
      ${section('3. AI-движки для GEO', 'Тоже «Сервисы и ключи». Достаточно 2–3 движков; Perplexity и ChatGPT — самые показательные.', ['ai_perplexity', 'ai_openai', 'ai_gemini', 'ai_yandexgpt', 'ai_anthropic', 'ai_deepseek'])}
      <div class="card mt"><h3>Автообновление</h3><p class="muted" style="margin-bottom:0">Реклама и Метрика — каждые несколько часов (последние дни перезаписываются, т.к. конверсии «доезжают»), SEO — раз в сутки, GEO — раз в неделю. Интервалы — в «Сервисы и ключи». Для n8n: <span class="code">POST /api/cron/sync | seo | geo</span> с заголовком <span class="code">X-Api-Key</span>.</p></div>`;
  }

  // ---------- settings (лидер Performance) ----------
  async function pageSettings(main) {
    const d = await get('/settings');
    const SRC = { db: '<span class="chip good svc">задано</span>', env: '<span class="chip svc" title="Значение из переменных окружения сервера — можно переопределить здесь">из env</span>', default: '' };
    const input = (f) => {
      if (f.type === 'bool') return `<label class="checkline" style="margin-top:8px"><input type="checkbox" name="${f.key}" ${f.value ? 'checked' : ''}>${esc(f.label)}</label>`;
      if (f.secret) return `<label class="f"><span class="row" style="gap:6px">${esc(f.label)} ${SRC[f.source]}</span>
          <input class="inp" name="${f.key}" type="password" autocomplete="new-password" placeholder="${f.masked ? esc(f.masked) : 'не задан'}" title="Пустое поле при сохранении — ключ не меняется">
          ${f.help ? `<span class="help">${esc(f.help)}</span>` : ''}
          ${f.source === 'db' ? `<a href="#" class="help" style="align-self:flex-start;color:var(--bad)" data-clear="${f.key}">удалить ключ</a>` : ''}</label>`;
      return `<label class="f"><span class="row" style="gap:6px">${esc(f.label)} ${SRC[f.source]}</span><input class="inp" name="${f.key}" value="${esc(f.value ?? '')}" ${f.type === 'int' ? 'inputmode="numeric"' : ''}>${f.help ? `<span class="help">${esc(f.help)}</span>` : ''}</label>`;
    };
    const testBtn = (svc) => `<button type="button" class="btn sm" data-test="${svc}">Проверить</button>`;
    const groupHtml = (g) => {
      const fs = d.fields.filter((f) => f.group === g.id);
      let inner;
      if (g.id === 'ai') {
        const engines = [...new Set(fs.map((f) => f.engine))];
        inner = engines.map((e) => {
          const ef = fs.filter((f) => f.engine === e);
          const key = ef.find((f) => f.secret);
          return `<div style="border-top:1px solid var(--line);padding:14px 0">
            <div class="row between" style="margin-bottom:8px"><b>${esc(key.label.split(' — ')[0])}</b><div class="row">${key.isSet ? '<span class="chip good">подключён</span>' : e === 'yandexgpt' && d.fields.find((f) => f.key === 'YANDEX_SEARCH_API_KEY').isSet ? '<span class="chip accent">ключ Search API</span>' : '<span class="chip">выключен</span>'}${testBtn(e)}</div></div>
            ${KF_GUIDES.html(KF_GUIDES.AI_GUIDE[e], { compact: true })}
            <div class="three" style="margin-top:10px">${ef.map((f) => input({ ...f, label: f.secret ? 'API-ключ' : f.label })).join('')}</div></div>`;
        }).join('');
      } else {
        inner = `<div class="${fs.length > 2 ? 'three' : 'two'}">${fs.map(input).join('')}</div>`;
      }
      return `<form class="card form" data-g="${g.id}">
        <div class="card-head" style="margin-bottom:0"><h3>${esc(g.label)}</h3><div class="row">${g.id === 'seo' ? testBtn('seo') : g.id === 'google' ? testBtn('google') : ''}<button class="btn primary sm">Сохранить</button></div></div>
        <p class="muted" style="margin:0;font-size:13px">${esc(g.help)}</p>${KF_GUIDES.GROUP_GUIDE[g.id] ? KF_GUIDES.html(KF_GUIDES.GROUP_GUIDE[g.id], { compact: true }) : ''}${inner}</form>`;
    };
    main.innerHTML = `<div class="page-head"><div><h1>Сервисы и ключи</h1><div class="sub">Общие доступы агентства — настраивает лидер Performance. Ключи хранятся зашифрованными и после сохранения не показываются.</div></div></div>
      <div class="stack">${d.groups.map(groupHtml).join('')}</div>
      <p class="faint" style="font-size:12px">Доступы конкретных клиентов (токены Директа, VK, Meta, refresh token Google, счётчики Метрики) вводятся в проекте → «Каналы и данные».</p>`;
    $$('form[data-g]', main).forEach((form) => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const values = {};
        $$('[name]', form).forEach((el) => { values[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
        try { await put('/settings', { values }); toast('Сохранено'); S.meta = await get('/meta'); pageSettings(main); } catch (err) { fail(err); }
      };
    });
    $$('[data-clear]', main).forEach((a) => {
      a.onclick = async (e) => {
        e.preventDefault();
        if (!confirm('Удалить сохранённый ключ?')) return;
        try { await put('/settings', { values: { [a.dataset.clear]: null } }); S.meta = await get('/meta'); pageSettings(main); } catch (err) { fail(err); }
      };
    });
    $$('[data-test]', main).forEach((b) => {
      b.onclick = async () => {
        b.disabled = true; const t = b.textContent; b.textContent = 'Проверяю…';
        try { const r = await post(`/settings/test/${b.dataset.test}`); toast(r.message, !r.ok); } catch (err) { fail(err); }
        b.disabled = false; b.textContent = t;
      };
    });
  }

  // ---------- boot ----------
  async function boot() {
    [S.meta, S.users] = await Promise.all([get('/meta'), get('/users')]);
    await loadProjects();
    shell();
    loadChatList().catch(() => {});
    get('/tasks?open=1&assignee=me').then((t) => { const el = $('#mytasks'); if (el && t.length) { el.textContent = t.length; el.classList.remove('hidden'); } }).catch(() => {});
    route();
    if (!S.me.onboarding_completed_at) window.setTimeout(() => showHelpTour({ mandatory: true }), 700);
  }

  window.addEventListener('hashchange', () => { if (S.me) route(); });
  setInterval(() => {
    if (S.me && !document.hidden) loadChatList().catch(() => {});
  }, 60000);
  get('/me')
    .then((r) => { S.me = r.user; return boot(); })
    .then(() => maybeShowKoteWelcome({ userId: S.me && S.me.id }))
    .catch(() => renderLogin());
})();
