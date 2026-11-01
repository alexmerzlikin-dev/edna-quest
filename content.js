// Edna Quest: читает счётчики edna chat center и начисляет XP, квесты и ачивки.
// Ничего не отправляет наружу — всё хранится в chrome.storage.local.
(() => {
  'use strict';
  if (window.__ednaQuest) return;
  window.__ednaQuest = true;

  const EQ = globalThis.EQ;
  const ME = Math.random().toString(36).slice(2);
  const KZ = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/;
  let st;
  let saveTimer;
  let lastLiveJson = '';

  
  function findFooter() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (/На смене/i.test(n.nodeValue) && n.parentElement.getClientRects().length
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
    });
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      for (let el = t.parentElement, i = 0; el && i < 8; el = el.parentElement, i++) {
        if (/\d+\s*\/\s*\d+/.test(el.innerText)) return el;
      }
    }
    return null;
  }

  const num = s => parseFloat(s.replace(',', '.'));
  function readStats() {
    const el = findFooter();
    if (!el) return null;

    let text = el.innerText;
    const out = { closed: null, total: null, rating: null, frt: null, nrt: null, shiftMin: null };
    const sm = text.match(/На смене:?\s*(\d{1,2}):(\d{2})(?::\d{2})?/i);
    if (sm) {
      out.shiftMin = +sm[1] * 60 + +sm[2];
      text = text.replace(sm[0], ' ');
    }

    text = text.replace(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/g, (all, a, b) => {
      if (/[.,]/.test(a + b)) { out.frt = num(a); out.nrt = num(b); }
      else { out.closed = +a; out.total = +b; }
      return ' ';
    });
    const rm = text.match(/(?<![\d:.,])\d+(?:[.,]\d+)?(?![\d:.,])/);
    if (rm) out.rating = num(rm[0]);
    return out;
  }

  function addXp(n) {
    const before = EQ.levelInfo(st.xp).level;
    st.xp += n;
    EQ.day(st).xp += n;
    const info = EQ.levelInfo(st.xp);
    if (info.level > before) {
      const tier = EQ.tierOf(info.level);
      if (tier > EQ.tierOf(before)) {
        ui.toast('🛠️', `Уровень ${info.level} — ${info.title}!`, `Рабочее место улучшено: ${EQ.TIERS[tier].upgrade.toLowerCase()}`, 'big');
      } else {
        ui.toast('🆙', `Уровень ${info.level}!`, `До нового сетапа: ${EQ.tierLevel(tier + 1) - info.level} ур.`, 'big');
      }
      ui.confetti(70);
    }
  }

  function gain(n, why) {
    addXp(n);
    ui.floatXp(n, why);
  }

  function onChat(live, bulk) {
    const now = Date.now();
    const d = EQ.day(st);
    const s = st.settings;
    if (!bulk && now - st.combo.last <= EQ.COMBO_WINDOW_MS) st.combo.n++;
    else st.combo.n = 1;
    st.combo.last = now;
    d.maxCombo = Math.max(d.maxCombo, st.combo.n);
    st.bestCombo = Math.max(st.bestCombo, st.combo.n);
    d.chats++;
    st.total.chats++;

    if (!bulk) {
      d.chatTimes = d.chatTimes.filter(t => now - t < 60 * 60 * 1000);
      d.chatTimes.push(now);
      d.bestHour = Math.max(d.bestHour, d.chatTimes.length);
    }

    const h = new Date().getHours();
    if (!bulk && h < 6) st.total.night++;
    if (!bulk && h >= 6 && h < 8) st.total.early++;

    let xp = Math.round(EQ.XP.chat * (1 + Math.min(st.combo.n - 1, 5) * 0.2));
    let why = st.combo.n > 1 ? `Чат закрыт · комбо x${st.combo.n}` : 'Чат закрыт';
    if (s.timeMode !== 'off' && speedOk(live, d)) {
      d.fast++;
      st.total.fast++;
      xp += EQ.XP.fastBonus;
      why += ' · в норме';
    }
    gain(xp, why);
    ui.cheer();
  }

  function speedNorms(d) {
    const s = st.settings;
    return { frt: s.frtNorm || d.frtStart, nrt: s.nrtNorm || d.nrtStart };
  }
  function speedOk(live, d) {
    if (live.frt == null || live.nrt == null) return false;
    const n = speedNorms(d);
    return n.frt != null && n.nrt != null && live.frt <= n.frt && live.nrt <= n.nrt;
  }

  function onSpeed(live) {
    const d = EQ.day(st);
    let changed = false;
    for (const [k, label] of [['frt', 'Первый ответ быстрее'], ['nrt', 'Ответы быстрее']]) {
      if (live[k] == null || live[k] === d[k]) continue;
      if (d[k + 'Start'] == null) d[k + 'Start'] = live[k];
      if (st.settings.timeMode !== 'off' && d[k] != null && live[k] < d[k] && d.speedXp < EQ.XP.speedDailyCap) {
        d.speedXp += EQ.XP.speedWin;
        gain(EQ.XP.speedWin, label);
      }
      d[k] = live[k];
      changed = true;
    }
    return changed;
  }

  function onRating(live) {
    const d = EQ.day(st);
    const mode = st.settings.ratingMode;
    if (mode !== 'off' && d.rating != null && live.rating !== d.rating) {
      const better = mode === 'up' ? live.rating > d.rating : live.rating < d.rating;
      if (better) {
        d.ratingWins++;
        st.total.ratingWins++;
        gain(EQ.XP.ratingWin, 'Оценка улучшилась');
      }
    }
    const changed = d.rating !== live.rating;
    d.rating = live.rating;
    return changed;
  }

  function onSend(text) {
    const d = EQ.day(st);
    d.msgs++;
    st.total.msgs++;
    if (KZ.test(text)) { d.kz++; st.total.kz++; }
    if (d.msgXp < EQ.XP.msgDailyCap) {
      d.msgXp += EQ.XP.msg;
      gain(EQ.XP.msg, '');
    }
    checkAll();
    save();
    ui.render();
  }

  function checkAll() {
    const k = EQ.dayKey();
    const d = EQ.day(st, k);
    const s = st.settings;
    const qs = EQ.activeQuests(s);
    let changed = false;

    for (const q of qs) {
      const [c, t] = q.prog(d, s);
      if (!d.quests[q.id] && c >= t) {
        d.quests[q.id] = true;
        changed = true;
        gain(EQ.XP.quest, 'Квест');
        ui.toast(q.icon, 'Квест выполнен!', q.name(s));
      }
    }
    if (!d.allDone && qs.every(q => d.quests[q.id])) {
      d.allDone = true;
      changed = true;
      if (st.lastStreakDay !== k) {
        st.streak = st.lastStreakDay === EQ.prevDayKey(k) ? st.streak + 1 : 1;
        st.lastStreakDay = k;
        st.bestStreak = Math.max(st.bestStreak, st.streak);
      }
      gain(EQ.XP.allQuests, 'Все квесты дня');
      ui.toast('🏆', 'Все квесты дня!', `Серия: ${st.streak} дн.`, 'big');
      ui.confetti(90);
    }
    for (const a of EQ.ACHIEVEMENTS) {
      if (!st.ach[a.id] && a.test(st, d)) {
        st.ach[a.id] = Date.now();
        changed = true;
        addXp(EQ.XP.achievement);
        ui.toast(a.icon, `Ачивка: ${a.name}`, `${a.desc} · +${EQ.XP.achievement} XP`);
        ui.confetti(50);
      }
    }
    return changed;
  }

  // После перезагрузки расширения этот экземпляр скрипта «осиротеет» — тогда выключаемся,
  // а новый экземпляр background.js вставит сам.
  const inExtension = !!(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  const alive = () => !inExtension || !!(chrome.runtime && chrome.runtime.id);
  let timer, observer, throttle;

  function stop() {
    clearInterval(timer);
    if (observer) observer.disconnect();
    ui.unmount();
  }

  function tick() {
    if (!alive()) { stop(); return; }
    // Считаем только в видимой вкладке, чтобы две открытые edna не начисляли дважды.
    if (document.hidden) return;
    const live = readStats();
    ui.setLive(live);
    if (!live) { ui.render(); return; }

    const k = EQ.dayKey();
    const d = EQ.day(st, k);
    let dirty = false;

    if (live.shiftMin != null && live.shiftMin > d.shiftMin) { d.shiftMin = live.shiftMin; dirty = true; }

    if (live.closed != null) {
      const b = st.base;
      if (!b || b.day !== k || live.closed < b.closed) {
        // Новый день или новая смена: запоминаем точку отсчёта, ничего не начисляем.
        st.base = { day: k, closed: live.closed };
        dirty = true;
      } else if (live.closed > b.closed) {
        const n = Math.min(live.closed - b.closed, 50);
        b.closed = live.closed;
        // Большой скачок — это чаты, закрытые, пока вкладка была скрыта: без комбо.
        for (let i = 0; i < n; i++) onChat(live, n > 3);
        dirty = true;
      }
    }
    if (live.rating != null && onRating(live)) dirty = true;
    if (onSpeed(live)) dirty = true;
    if (checkAll()) dirty = true;

    const json = JSON.stringify(live);
    if (json !== lastLiveJson) {
      lastLiveJson = json;
      st.live = { ...live, at: Date.now() };
      dirty = true;
      console.debug('[EdnaQuest] счётчики', live);
    }
    if (dirty) save();
    ui.render();
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!alive()) return;
      st.writer = ME;
      EQ.store.save(st).catch(e => console.warn('[EdnaQuest] не сохранилось', e));
    }, 300);
  }

  let composer = null;
  let pending = false;
  const isComposer = el => el && el.matches && el.matches('textarea, [contenteditable="true"], [contenteditable=""]');
  const composerText = el => (el ? (el.value ?? el.innerText ?? '') : '').trim();

  function watchSend() {
    const c = composer;
    const text = composerText(c);
    if (!text || pending) return;
    pending = true;
    let tries = 0;
    const check = () => {
      const now = c.isConnected ? c : document.querySelector('textarea, [contenteditable="true"], [contenteditable=""]');
      if (composerText(now) === '') { pending = false; onSend(text); return; }
      if (++tries < 8) setTimeout(check, 250);
      else pending = false;
    };
    setTimeout(check, 150);
  }

  document.addEventListener('focusin', e => { if (isComposer(e.target)) composer = e.target; }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.repeat && !e.isComposing && isComposer(e.target)) {
      composer = e.target;
      watchSend();
    }
  }, true);
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('button, [role="button"]')) watchSend();
  }, true);

  // ---------- виджет ----------

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .wrap { position: relative; font: 12px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #f4f4f6; }
    .pill { display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 8px 0 4px; border-radius: 18px;
      background: #1d1d22; border: 1px solid rgba(255,255,255,.12); box-shadow: 0 4px 16px rgba(0,0,0,.35);
      cursor: grab; user-select: none; white-space: nowrap; }
    .pill:active { cursor: grabbing; }
    .av { position: relative; width: 30px; height: 30px; flex: none; }
    .av .dodo svg { display: block; width: 30px; height: 30px; border-radius: 50%; background: #fff1e3; }
    .lv { position: absolute; right: -6px; bottom: -4px; min-width: 17px; height: 17px; padding: 0 3px; border-radius: 9px;
      display: grid; place-items: center; font-weight: 800; font-size: 10px; background: #1d1d22; border: 1.5px solid #ff6900; }
    .scene svg { display: block; width: 100%; height: auto; border-radius: 10px; }
    .next { margin: 6px 0 12px; font-size: 11px; opacity: .7; }
    .mid { width: 150px; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
    .title { font-weight: 650; }
    .xp { opacity: .65; font-size: 11px; font-variant-numeric: tabular-nums; }
    .bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
    .bar i { display: block; height: 100%; background: linear-gradient(90deg, #ff6900, #ff3d8b); transition: width .6s ease; }
    .chips { display: flex; gap: 4px; }
    .chip { padding: 3px 7px; border-radius: 10px; background: rgba(255,255,255,.08); font-variant-numeric: tabular-nums; }
    .chip.combo { background: #ff6900; animation: pulse 1.2s ease-in-out infinite; }
    .chip.warn { background: #7a2a2a; }
    @keyframes pulse { 50% { transform: scale(1.08); } }

    .panel { position: absolute; top: 42px; left: 0; width: 340px; max-height: 70vh; overflow: auto; padding: 14px;
      border-radius: 14px; background: #1d1d22; border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 30px rgba(0,0,0,.45); }
    .panel[hidden] { display: none; }
    .panel::-webkit-scrollbar { width: 6px; }
    .panel::-webkit-scrollbar-track { background: transparent; margin: 12px 0; }
    .panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 3px; }
    .panel::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.3); }
    .panel::-webkit-scrollbar-button { display: none; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 12px; }
    .grid div { background: rgba(255,255,255,.06); border-radius: 8px; padding: 8px 4px; text-align: center; }
    .grid b { display: block; font-size: 16px; font-variant-numeric: tabular-nums; }
    .grid span { opacity: .6; font-size: 10px; }
    .h { font-weight: 700; margin: 10px 0 6px; opacity: .85; }
    .q { margin-bottom: 8px; }
    .q .t { display: flex; justify-content: space-between; margin-bottom: 3px; }
    .q .t span:last-child { opacity: .7; font-variant-numeric: tabular-nums; }
    .q.done .t span:first-child { text-decoration: line-through; opacity: .6; }
    .q .bar i { background: linear-gradient(90deg, #22c55e, #84cc16); }
    .ach { display: flex; flex-wrap: wrap; gap: 4px; }
    .ach span { font-size: 18px; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; background: rgba(255,255,255,.06); }
    .ach span.off { filter: grayscale(1); opacity: .25; }
    .live { margin-top: 10px; padding: 8px; border-radius: 8px; background: rgba(255,255,255,.04); opacity: .75; font-size: 11px; white-space: normal; }
    .live.bad { background: #3a1c1c; opacity: 1; }

    .toasts { position: absolute; top: 42px; left: 0; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
    .toast { display: flex; gap: 10px; align-items: center; width: 300px; padding: 10px 12px; border-radius: 10px;
      background: #26262d; border-left: 3px solid #ff6900; box-shadow: 0 6px 20px rgba(0,0,0,.4); animation: slide .35s ease-out; }
    .toast.big { border-left-color: #e0218a; background: linear-gradient(135deg, #2c1f2b, #26262d); }
    .toast .i { font-size: 22px; }
    .toast b { display: block; margin-bottom: 2px; }
    .toast small { opacity: .7; }
    .toast.out { animation: fade .4s forwards; }
    @keyframes slide { from { transform: translateY(-8px); opacity: 0; } }
    @keyframes fade { to { opacity: 0; transform: translateY(-6px); } }

    .float { position: absolute; left: 36px; top: 4px; font-weight: 800; color: #ffb35c; pointer-events: none;
      text-shadow: 0 1px 4px rgba(0,0,0,.6); animation: up 1.5s ease-out forwards; }
    .float small { font-weight: 500; color: #fff; opacity: .8; margin-left: 4px; }
    @keyframes up { to { transform: translateY(-34px); opacity: 0; } }

    .cf { position: absolute; top: 16px; left: 160px; width: 7px; height: 11px; border-radius: 2px; pointer-events: none;
      animation: burst 1.3s cubic-bezier(.2,.6,.4,1) forwards; }
    @keyframes burst { to { transform: translate(var(--dx), var(--dy)) rotate(var(--r)); opacity: 0; } }
  `;

  const ui = (() => {
    const host = document.createElement('div');
    host.id = 'edna-quest-root';
    host.style.cssText = 'position:fixed;z-index:2147483647;top:6px;left:0;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>
      <div class="wrap">
        <div class="pill">
          <div class="av"><span class="dodo"></span><b class="lv">1</b></div>
          <div class="mid"><div class="row"><span class="title"></span><span class="xp"></span></div><div class="bar"><i></i></div></div>
          <div class="chips"></div>
        </div>
        <div class="panel" hidden><div class="scene"></div><div class="next"></div><div class="body"></div></div>
        <div class="toasts"></div>
      </div>`;
    const $ = s => root.querySelector(s);
    const wrap = $('.wrap'), pill = $('.pill'), panel = $('.panel'), toasts = $('.toasts');
    let live = null;
    let shownTier = -1;

    function place(x, y) {
      if (!innerWidth || !innerHeight) return;
      const r = pill.getBoundingClientRect();
      x = Math.max(0, Math.min(x, innerWidth - (r.width || 320)));
      y = Math.max(0, Math.min(y, innerHeight - 40));
      host.style.left = x + 'px';
      host.style.top = y + 'px';
    }

    // Перетаскивание; короткий клик открывает панель.
    let drag = null;
    pill.addEventListener('pointerdown', e => {
      drag = { sx: e.clientX, sy: e.clientY, x: host.offsetLeft, y: host.offsetTop, moved: false };
      pill.setPointerCapture(e.pointerId);
    });
    pill.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      place(drag.x + dx, drag.y + dy);
    });
    pill.addEventListener('pointerup', () => {
      if (!drag) return;
      if (drag.moved) {
        st.ui.pos = { x: host.offsetLeft, y: host.offsetTop };
        save();
      } else {
        panel.hidden = !panel.hidden;
        render();
      }
      drag = null;
    });
    // Сохранённая позиция или по центру шапки; пересчитываем при изменении окна.
    function placeHome() {
      const p = st.ui.pos;
      if (p) place(p.x, p.y);
      else place(Math.round(innerWidth / 2 - 170), 6);
    }
    addEventListener('resize', placeHome);

    function render() {
      if (!st) return;
      const info = EQ.levelInfo(st.xp);
      const d = EQ.day(st);
      const s = st.settings;
      const qs = EQ.activeQuests(s);
      const done = qs.filter(q => d.quests[q.id]).length;
      const comboOn = st.combo.n > 1 && Date.now() - st.combo.last <= EQ.COMBO_WINDOW_MS;

      // Сцену перерисовываем только при смене сетапа, чтобы не сбивать анимации.
      const tier = EQ.tierOf(info.level);
      if (tier !== shownTier) {
        shownTier = tier;
        $('.dodo').innerHTML = EQ.dodoHead(tier);
        $('.scene').innerHTML = EQ.dodoScene(tier);
        $('.next').textContent = tier < EQ.TIERS.length - 1
          ? `Следующее улучшение на ${EQ.tierLevel(tier + 1)} уровне: ${EQ.TIERS[tier + 1].upgrade.toLowerCase()}`
          : 'Максимальный сетап. Ты легенда!';
      }
      $('.lv').textContent = info.level;
      $('.title').textContent = info.title;
      $('.xp').textContent = `${info.cur} / ${info.need} XP`;
      $('.bar i').style.width = `${Math.min(100, (info.cur / info.need) * 100)}%`;
      $('.chips').innerHTML =
        (live ? '' : '<span class="chip warn" title="Не вижу счётчики edna">⚠</span>') +
        (comboOn ? `<span class="chip combo" title="Комбо: закрой следующий чат за 10 минут">⚡x${st.combo.n}</span>` : '') +
        `<span class="chip" title="Серия дней со всеми квестами">🔥 ${EQ.currentStreak(st)}</span>` +
        `<span class="chip" title="Квесты дня">📋 ${done}/${qs.length}</span>`;

      if (panel.hidden) return;
      const quests = qs.map(q => {
        const [c, t] = q.prog(d, s);
        const label = q.fmt ? q.fmt(Math.min(c, t), t) : `${Math.min(c, t)} / ${t}`;
        return `<div class="q ${d.quests[q.id] ? 'done' : ''}">
          <div class="t"><span>${q.icon} ${q.name(s)}</span><span>${label}</span></div>
          <div class="bar"><i style="width:${Math.min(100, (c / t) * 100)}%"></i></div></div>`;
      }).join('');
      const ach = EQ.ACHIEVEMENTS.map(a =>
        `<span class="${st.ach[a.id] ? '' : 'off'}" title="${a.name} — ${a.desc}">${a.icon}</span>`).join('');
      const got = EQ.ACHIEVEMENTS.filter(a => st.ach[a.id]).length;
      const liveText = live
        ? `Вижу счётчики: чаты ${live.closed ?? '—'}/${live.total ?? '—'} · первый ответ ${live.frt ?? '—'} · следующие ${live.nrt ?? '—'} · CSI ${live.rating ?? '—'} · смена ${live.shiftMin != null ? EQ.fmtMin(live.shiftMin) : '—'}`
        : 'Не нашёл блок «На смене» с счётчиками. Чаты не считаются, сообщения — да.';
      $('.body').innerHTML = `
        <div class="grid">
          <div><b>${d.chats}</b><span>чатов</span></div>
          <div><b>${d.msgs}</b><span>сообщ.</span></div>
          <div><b>${d.xp}</b><span>XP сегодня</span></div>
          <div><b>x${d.maxCombo}</b><span>комбо</span></div>
        </div>
        <div class="h">Квесты дня</div>${quests}
        <div class="h">Ачивки ${got}/${EQ.ACHIEVEMENTS.length}</div><div class="ach">${ach}</div>
        <div class="live ${live ? '' : 'bad'}">${liveText}</div>`;
    }

    function toast(icon, title, sub, kind = '') {
      const el = document.createElement('div');
      el.className = `toast ${kind}`;
      el.innerHTML = `<span class="i">${icon}</span><div><b></b><small></small></div>`;
      el.querySelector('b').textContent = title;
      el.querySelector('small').textContent = sub;
      toasts.appendChild(el);
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, kind === 'big' ? 6000 : 4000);
    }

    function floatXp(n, why) {
      const el = document.createElement('div');
      el.className = 'float';
      el.textContent = `+${n} XP`;
      if (why) { const s = document.createElement('small'); s.textContent = why; el.appendChild(s); }
      wrap.appendChild(el);
      setTimeout(() => el.remove(), 1600);
    }

    function confetti(count = 50) {
      const colors = ['#ff6900', '#ff3d8b', '#ffd23f', '#22c55e', '#38bdf8', '#a855f7'];
      for (let i = 0; i < count; i++) {
        const el = document.createElement('i');
        el.className = 'cf';
        const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 160;
        el.style.background = colors[i % colors.length];
        el.style.setProperty('--dx', `${Math.cos(a) * r}px`);
        el.style.setProperty('--dy', `${Math.sin(a) * r * 0.7 + 80}px`);
        el.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
        el.style.animationDelay = `${Math.random() * 120}ms`;
        wrap.appendChild(el);
        setTimeout(() => el.remove(), 1600);
      }
    }

    function mount() {
      // Виджет от предыдущей версии расширения остаётся в DOM — убираем его.
      document.querySelectorAll('#edna-quest-root').forEach(el => el.remove());
      document.documentElement.appendChild(host);
      placeHome();
    }

    // Додо подпрыгивает от радости.
    function cheer() {
      for (const el of [$('.dodo'), $('.scene')]) {
        el.classList.remove('cheer');
        void el.offsetWidth;
        el.classList.add('cheer');
      }
    }

    return { mount, unmount: () => host.remove(), render, toast, floatXp, confetti, cheer, setLive: l => { live = l; } };
  })();

  // ---------- старт ----------

  EQ.store.load().then(loaded => {
    st = loaded;
    ui.mount();
    EQ.store.onChange(next => {
      if (next.writer === ME) return;
      st = next;
      ui.render();
    });
    tick();
    timer = setInterval(tick, 2000);
    // Плюс реагируем на изменения страницы сразу, не чаще раза в полсекунды.
    observer = new MutationObserver(() => {
      if (throttle) return;
      throttle = setTimeout(() => { throttle = null; tick(); }, 500);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
})();
