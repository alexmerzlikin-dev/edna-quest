// Общая логика Edna Quest: хранилище, уровни, квесты, ачивки.
// Подключается и в content script, и в popup.
(function (g) {
  'use strict';

  const KEY = 'ednaQuest';

  const XP = {
    chat: 20,          // за закрытый чат (умножается комбо до x2)
    fastBonus: 5,      // чат закрыт, пока скорость ответа в норме
    speedWin: 3,       // среднее время ответа уменьшилось
    speedDailyCap: 150,
    msg: 2,            // за отправленное сообщение
    msgDailyCap: 300,  // потолок XP за сообщения в день, чтобы не фармить
    ratingWin: 15,     // оценка сдвинулась в лучшую сторону
    quest: 50,
    allQuests: 150,
    achievement: 25,
  };
  const COMBO_WINDOW_MS = 10 * 60 * 1000;

  const TITLES = ['Стажёр', 'Новичок', 'Оператор', 'Опытный', 'Профи', 'Мастер чата', 'Гуру поддержки', 'Легенда Додо'];

  // Сколько XP всего нужно, чтобы достичь уровня l: 0, 100, 300, 600, 1000...
  const xpForLevel = l => 50 * l * (l - 1);

  function levelInfo(xp) {
    let level = 1;
    while (xp >= xpForLevel(level + 1)) level++;
    const base = xpForLevel(level);
    return {
      level,
      cur: xp - base,
      need: xpForLevel(level + 1) - base,
      title: TITLES[Math.min(Math.floor((level - 1) / 3), TITLES.length - 1)],
    };
  }

  function dayKey(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function prevDayKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d - 1));
  }

  function defaultState() {
    return {
      v: 2,
      xp: 0,
      total: { chats: 0, msgs: 0, kz: 0, fast: 0, ratingWins: 0, night: 0, early: 0 },
      days: {},
      ach: {},
      streak: 0,
      bestStreak: 0,
      lastStreakDay: null,
      base: null,            // { day, closed } — от чего считаем прирост закрытых чатов
      combo: { n: 0, last: 0 },
      bestCombo: 0,
      live: null,            // последние распознанные счётчики edna
      settings: {
        chatsTarget: 30,
        msgsTarget: 100,
        comboTarget: 5,
        fastTarget: 15,
        shiftHours: 4,
        // Цели по KPI edna.
        hourTarget: 13,      // среднее количество тредов, завершённых в час
        csiTarget: 4,        // CSI («3.4» внизу слева)
        ratingMode: 'up',    // CSI: 'up' — больше лучше, 'down' — меньше лучше, 'off'
        // «71.7 / 68.5» — среднее время первого ответа / последующих ответов, сек. Меньше — лучше.
        timeMode: 'on',      // 'on' — учитывать, 'off' — нет
        frtNorm: 180,        // KPI первого ответа, сек; 0 — «не хуже, чем в начале смены»
        nrtNorm: 180,        // KPI последующих ответов, сек; 0 — так же
      },
      ui: {},
    };
  }

  function normalize(saved) {
    const def = defaultState();
    if (!saved || typeof saved !== 'object') return def;
    const settings = { ...def.settings, ...saved.settings };
    if (settings.timeMode === 'lower') settings.timeMode = 'on';
    // v1 сохранял старые значения по умолчанию — переводим на KPI.
    if (!(saved.v >= 2)) {
      if (!settings.frtNorm) settings.frtNorm = def.settings.frtNorm;
      if (!settings.nrtNorm) settings.nrtNorm = def.settings.nrtNorm;
      if (settings.ratingMode === 'off') settings.ratingMode = 'up';
    }
    return {
      ...def,
      ...saved,
      v: def.v,
      total: { ...def.total, ...saved.total },
      settings,
      combo: { ...def.combo, ...saved.combo },
      ui: { ...saved.ui },
    };
  }

  function day(st, key = dayKey()) {
    const d = (st.days[key] ||= {});
    // День, начатый старой версией, дополняем новыми полями на месте (ссылки на d остаются живыми).
    const blank = {
      chats: 0, msgs: 0, msgXp: 0, xp: 0, fast: 0, maxCombo: 0,
      shiftMin: 0, ratingWins: 0, kz: 0, rating: null,
      frtStart: null, nrtStart: null, frt: null, nrt: null, speedXp: 0, quests: {}, allDone: false,
      chatTimes: [], bestHour: 0,
    };
    for (const k in blank) if (!(k in d)) d[k] = blank[k];
    return d;
  }

  function currentStreak(st) {
    if (!st.lastStreakDay) return 0;
    const t = dayKey();
    return st.lastStreakDay === t || st.lastStreakDay === prevDayKey(t) ? st.streak : 0;
  }

  const fmtMin = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

  const QUESTS = [
    { id: 'chats', icon: '💬', name: s => `Закрой ${s.chatsTarget} чатов`, prog: (d, s) => [d.chats, s.chatsTarget] },
    { id: 'msgs', icon: '✍️', name: s => `Отправь ${s.msgsTarget} сообщений`, prog: (d, s) => [d.msgs, s.msgsTarget] },
    { id: 'hour', icon: '🏎️', name: s => `${s.hourTarget} чатов за час`, prog: (d, s) => [d.bestHour, s.hourTarget] },
    {
      id: 'csi', icon: '😊', name: s => `CSI не ниже ${s.csiTarget.toFixed(2)}`,
      prog: (d, s) => [d.rating ?? 0, s.csiTarget], fmt: (c, t) => `${c.toFixed(2)} / ${t.toFixed(2)}`,
      on: s => s.ratingMode === 'up',
    },
    { id: 'combo', icon: '⚡', name: s => `Комбо из ${s.comboTarget} чатов подряд`, prog: (d, s) => [d.maxCombo, s.comboTarget] },
    {
      id: 'fast', icon: '⏱', name: s => `${s.fastTarget} чатов в норме по скорости ответа`,
      prog: (d, s) => [d.fast, s.fastTarget], on: s => s.timeMode !== 'off',
    },
    {
      id: 'shift', icon: '🕐', name: s => `${s.shiftHours} ч на смене`,
      prog: (d, s) => [d.shiftMin, s.shiftHours * 60], fmt: (c, t) => `${fmtMin(c)} / ${fmtMin(t)}`,
    },
  ];
  const activeQuests = s => QUESTS.filter(q => !q.on || q.on(s));

  const lvl = st => levelInfo(st.xp).level;
  const ACHIEVEMENTS = [
    { id: 'first', icon: '🎉', name: 'Первый пошёл', desc: 'Закрой первый чат', test: st => st.total.chats >= 1 },
    { id: 'day10', icon: '🔟', name: 'Разогрев', desc: '10 чатов за день', test: (st, d) => d.chats >= 10 },
    { id: 'day25', icon: '🔥', name: 'В потоке', desc: '25 чатов за день', test: (st, d) => d.chats >= 25 },
    { id: 'day50', icon: '🚀', name: 'Машина', desc: '50 чатов за день', test: (st, d) => d.chats >= 50 },
    { id: 't100', icon: '💯', name: 'Сотня', desc: '100 чатов всего', test: st => st.total.chats >= 100 },
    { id: 't500', icon: '🏅', name: 'Полтысячи', desc: '500 чатов всего', test: st => st.total.chats >= 500 },
    { id: 't1000', icon: '🏆', name: 'Тысячник', desc: '1000 чатов всего', test: st => st.total.chats >= 1000 },
    { id: 'm1000', icon: '💬', name: 'Болтун', desc: '1000 сообщений всего', test: st => st.total.msgs >= 1000 },
    { id: 'm5000', icon: '📚', name: 'Писатель', desc: '5000 сообщений всего', test: st => st.total.msgs >= 5000 },
    { id: 'combo5', icon: '⚡', name: 'Комбо x5', desc: '5 чатов подряд с паузой ≤10 мин', test: st => st.bestCombo >= 5 },
    { id: 'combo10', icon: '🌪️', name: 'Комбо x10', desc: '10 чатов подряд с паузой ≤10 мин', test: st => st.bestCombo >= 10 },
    { id: 'fast50', icon: '⏱', name: 'Чётко по таймингу', desc: '50 чатов в норме по скорости ответа', test: st => st.total.fast >= 50 },
    { id: 'rating10', icon: '😊', name: 'Сервис на 5', desc: '10 раз улучши оценку', test: st => st.total.ratingWins >= 10 },
    { id: 'kz', icon: '🇰🇿', name: 'Қазақша!', desc: '10 сообщений на казахском', test: st => st.total.kz >= 10 },
    { id: 'night', icon: '🦉', name: 'Сова', desc: 'Закрой чат с 0:00 до 6:00', test: st => st.total.night >= 1 },
    { id: 'early', icon: '🐓', name: 'Жаворонок', desc: 'Закрой чат с 6:00 до 8:00', test: st => st.total.early >= 1 },
    { id: 'marathon', icon: '🏃', name: 'Марафонец', desc: '8 часов на смене', test: (st, d) => d.shiftMin >= 480 },
    { id: 'allq', icon: '✅', name: 'Квест-мастер', desc: 'Выполни все квесты дня', test: (st, d) => d.allDone },
    { id: 'streak3', icon: '📅', name: 'Три дня подряд', desc: 'Серия из 3 дней со всеми квестами', test: st => st.bestStreak >= 3 },
    { id: 'streak7', icon: '🗓️', name: 'Неделя силы', desc: 'Серия из 7 дней со всеми квестами', test: st => st.bestStreak >= 7 },
    { id: 'lvl5', icon: '⭐', name: 'Уровень 5', desc: 'Дойди до 5 уровня', test: st => lvl(st) >= 5 },
    { id: 'lvl10', icon: '🌟', name: 'Уровень 10', desc: 'Дойди до 10 уровня', test: st => lvl(st) >= 10 },
    { id: 'lvl20', icon: '👑', name: 'Уровень 20', desc: 'Дойди до 20 уровня', test: st => lvl(st) >= 20 },
  ];

  // chrome.storage, а вне расширения (мок-страница для разработки) — localStorage.
  const hasChrome = !!(g.chrome && g.chrome.storage && g.chrome.storage.local);
  const store = {
    async load() {
      if (hasChrome) return normalize((await chrome.storage.local.get(KEY))[KEY]);
      try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch { return defaultState(); }
    },
    async save(st) {
      if (hasChrome) return chrome.storage.local.set({ [KEY]: st });
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* приватный режим */ }
    },
    onChange(cb) {
      if (!hasChrome) return;
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch[KEY]) cb(normalize(ch[KEY].newValue));
      });
    },
  };

  g.EQ = {
    XP, COMBO_WINDOW_MS, QUESTS, ACHIEVEMENTS, store,
    levelInfo, dayKey, prevDayKey, defaultState, normalize, day, currentStreak, activeQuests, fmtMin,
  };
})(globalThis);
