const EQ = window.EQ;
const $ = id => document.getElementById(id);
let st;
let shownTier = -1;

function render() {
  const info = EQ.levelInfo(st.xp);
  const d = EQ.day(st);
  const tier = EQ.tierOf(info.level);
  if (tier !== shownTier) {
    shownTier = tier;
    $('scene').innerHTML = EQ.dodoScene(tier);
    $('next').textContent = tier < EQ.TIERS.length - 1
      ? `Следующее улучшение на ${EQ.tierLevel(tier + 1)} уровне: ${EQ.TIERS[tier + 1].upgrade.toLowerCase()}`
      : 'Максимальный сетап. Ты легенда!';
  }
  $('lv').textContent = info.level;
  $('title').textContent = info.title;
  $('xp').textContent = `${info.cur} / ${info.need} XP до уровня ${info.level + 1} · всего ${st.xp} XP`;
  $('bar').style.width = `${Math.min(100, (info.cur / info.need) * 100)}%`;
  $('chats').textContent = st.total.chats;
  $('msgs').textContent = st.total.msgs;
  $('streak').textContent = EQ.currentStreak(st);
  $('combo').textContent = `x${st.bestCombo}`;
  $('today').textContent = d.xp;
  $('best').textContent = Math.max(0, ...Object.values(st.days).map(x => x.chats));

  const got = EQ.ACHIEVEMENTS.filter(a => st.ach[a.id]).length;
  $('achTitle').textContent = `Ачивки ${got}/${EQ.ACHIEVEMENTS.length}`;
  $('ach').innerHTML = '';
  for (const a of EQ.ACHIEVEMENTS) {
    const el = document.createElement('span');
    el.textContent = a.icon;
    if (!st.ach[a.id]) el.className = 'off';
    el.title = `${a.name} — ${a.desc}` + (st.ach[a.id] ? `\nПолучено ${new Date(st.ach[a.id]).toLocaleDateString('ru')}` : '');
    $('ach').appendChild(el);
  }

  const l = st.live;
  $('live').textContent = l
    ? `Последние счётчики (${new Date(l.at).toLocaleTimeString('ru')}): чаты ${l.closed ?? '—'}/${l.total ?? '—'}, первый ответ ${l.frt ?? '—'}, следующие ответы ${l.nrt ?? '—'}, CSI ${l.rating ?? '—'}, смена ${l.shiftMin != null ? EQ.fmtMin(l.shiftMin) : '—'}`
    : 'Счётчики edna ещё не распознаны.';

  for (const el of document.querySelectorAll('[data-k]')) {
    if (document.activeElement !== el) el.value = st.settings[el.dataset.k];
  }
}

function save() {
  st.writer = 'popup';
  EQ.store.save(st);
}

for (const el of document.querySelectorAll('[data-k]')) {
  el.addEventListener('change', () => {
    const k = el.dataset.k;
    if (el.tagName === 'SELECT') st.settings[k] = el.value;
    else if (el.dataset.zero != null && +el.value >= 0) st.settings[k] = +el.value;
    else if (+el.value > 0) st.settings[k] = +el.value;
    save();
    render();
  });
}

$('reset').addEventListener('click', () => {
  if (!confirm('Точно сбросить уровни, ачивки и статистику?')) return;
  st = EQ.defaultState();
  save();
  render();
});

async function setupSite() {
  const btn = $('site');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url;
  try { url = new URL(tab.url); } catch { url = null; }
  if (!url || !/^https?:$/.test(url.protocol)) {
    btn.textContent = 'Открой edna и нажми сюда снова';
    btn.disabled = true;
    return;
  }
  const origin = `${url.protocol}//${url.hostname}/*`;
  const has = await chrome.permissions.contains({ origins: [origin] });
  btn.textContent = has ? `Работает на ${url.hostname} · отключить` : `Включить на ${url.hostname}`;
  btn.className = has ? 'ghost' : 'primary';
  btn.onclick = async () => {
    if (has) {
      chrome.runtime.sendMessage({ type: 'disable', origin });
    } else if (await chrome.permissions.request({ origins: [origin] })) {
      chrome.runtime.sendMessage({ type: 'enable', origin });
    }
    setupSite();
  };
}

EQ.store.load().then(loaded => {
  st = loaded;
  render();
  setupSite();
  EQ.store.onChange(next => { st = next; render(); });
});
