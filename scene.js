// Птица додо и её рабочее место. Каждое звание (3 уровня) — новый сетап.
// Подключается после core.js и в content script, и в popup.
(function (g) {
  'use strict';
  const EQ = g.EQ;

  const TIERS = [
    { upgrade: 'Коробка вместо стола и старый ноутбук' },
    { upgrade: 'Настоящий стол, монитор, лампа и календарь' },
    { upgrade: 'Офисное кресло, гарнитура, стикеры и фикус' },
    { upgrade: 'Второй монитор и постер с пиццей' },
    { upgrade: 'Окно на город, кофемашина и подсветка стола' },
    { upgrade: 'Три монитора, геймерское кресло, неон и кубок' },
    { upgrade: 'Панорамное окно, золотая гарнитура и очки' },
    { upgrade: 'Трон, корона и золотые мониторы' },
  ];
  const tierOf = level => Math.min(Math.floor((level - 1) / 3), TIERS.length - 1);
  const tierLevel = t => t * 3 + 1;

  const STYLE = `<style>
    .dq-bob { animation: dq-bob 3s ease-in-out infinite; }
    @keyframes dq-bob { 50% { transform: translateY(-1.5px); } }
    .dq-eye { transform-box: fill-box; transform-origin: center; animation: dq-blink 4.5s infinite; }
    @keyframes dq-blink { 0%, 94%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
    .dq-glow { animation: dq-glow 2.4s ease-in-out infinite; }
    .dq-twinkle { animation: dq-glow 1.7s ease-in-out infinite; }
    @keyframes dq-glow { 50% { opacity: .45; } }
    .cheer .dq-bob { animation: dq-jump .6s ease-out 2; }
    @keyframes dq-jump { 40% { transform: translateY(-9px); } }
  </style>`;

  function dodo(t) {
    const gold = t >= 6;
    const headset = t >= 2 ? `
      <path d="M91 72 Q100 52 117 63" fill="none" stroke="${gold ? '#d9a520' : '#2b2b2b'}" stroke-width="3" stroke-linecap="round"/>
      <rect x="87" y="70" width="8" height="12" rx="3.5" fill="${gold ? '#d9a520' : '#2b2b2b'}"/>
      <path d="M92 81 Q99 92 112 88" fill="none" stroke="${gold ? '#d9a520' : '#2b2b2b'}" stroke-width="2"/>
      <circle cx="113" cy="88" r="2.3" fill="#fff"/>` : '';
    const eyes = t >= 6 ? `
      <rect x="102" y="67" width="16" height="8" rx="3" fill="#111"/>
      <path d="M102 70 L93 69" stroke="#111" stroke-width="2"/>
      <path d="M106 69 L110 69" stroke="#fff" stroke-width="1.2" opacity=".6"/>` : `
      <ellipse class="dq-eye" cx="109" cy="72" rx="4.2" ry="4.2" fill="#fff"/>
      <circle class="dq-eye" cx="110.5" cy="72" r="2.1" fill="#222"/>`;
    const crown = t >= 7 ? `
      <path d="M93 62 L95 49 L100 56 L105 46 L110 56 L115 49 L116 62 Z" fill="#ffcc33" stroke="#b8860b" stroke-width="1"/>
      <circle cx="105" cy="57" r="2" fill="#c0262d"/>` : '';
    return `<g class="dq-bob">
      <g fill="#f4f1ea"><circle cx="58" cy="100" r="6"/><circle cx="55" cy="108" r="5"/><circle cx="60" cy="93" r="4"/></g>
      <ellipse cx="85" cy="108" rx="27" ry="22" fill="#ff7a1a"/>
      <ellipse cx="93" cy="114" rx="15" ry="13" fill="#ffd3a8"/>
      <ellipse cx="78" cy="106" rx="13" ry="9" fill="#e05f00" transform="rotate(-15 78 106)"/>
      <ellipse cx="99" cy="90" rx="10" ry="13" fill="#ff7a1a"/>
      <circle cx="104" cy="76" r="15" fill="#ff7a1a"/>
      <path d="M114 69 C124 66 136 70 139 81 C140 87 137 91 133 91 C134 87 132 85 128 85 L113 85 Z" fill="#fde7c0"/>
      <path d="M139 81 C140 87 137 91 133 91 C134 87 133 85 131 84 Z" fill="#d9954a"/>
      <path d="M116 78 L128 79" stroke="#d9954a" stroke-width="1" opacity=".6"/>
      ${eyes}${headset}${crown}
      <ellipse cx="80" cy="129" rx="6" ry="2.5" fill="#a83a00"/>
      <ellipse cx="95" cy="129" rx="6" ry="2.5" fill="#a83a00"/>
    </g>`;
  }

  function monitor(x, y, w, h, frame) {
    const cx = x + w / 2, iw = w - 14;
    return `
      <rect x="${cx - 3}" y="${y + h}" width="6" height="${108 - y - h}" fill="${frame}"/>
      <rect x="${cx - 11}" y="105" width="22" height="3" rx="1" fill="${frame}"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${frame}"/>
      <rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="1.5" fill="#1f3157"/>
      <rect x="${x + 7}" y="${y + 8}" width="${iw * 0.6}" height="4" rx="2" fill="#9fb4d8"/>
      <rect x="${x + w - 7 - iw * 0.55}" y="${y + 16}" width="${iw * 0.55}" height="4" rx="2" fill="#ff8a3d"/>
      <rect x="${x + 7}" y="${y + 24}" width="${iw * 0.45}" height="4" rx="2" fill="#9fb4d8"/>`;
  }

  const star = (x, y, r, fill) =>
    `<path class="dq-twinkle" d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="${fill}"/>`;

  function skyline(x, y, w, h, night) {
    const b = [];
    const body = night ? '#141a33' : '#8796b0';
    const lit = night ? '#ffd76a' : '#c9d4e6';
    const widths = [14, 10, 18, 12, 16, 9, 20, 13, 15, 11, 17, 12, 14, 10, 19, 13, 16, 12, 15, 11];
    let cx = x;
    for (let i = 0; cx < x + w; i++) {
      const bw = Math.min(widths[i % widths.length], x + w - cx);
      const bh = h * (0.35 + ((i * 37) % 50) / 100);
      b.push(`<rect x="${cx}" y="${y + h - bh}" width="${bw}" height="${bh}" fill="${body}"/>`);
      for (let wy = y + h - bh + 4; wy < y + h - 4; wy += 7) {
        if ((i + wy) % 3) b.push(`<rect x="${cx + 3}" y="${wy}" width="2.5" height="3" fill="${lit}"/>`);
      }
      cx += bw + 1;
    }
    return b.join('');
  }

  function scene(t) {
    const p = [];
    const wall = ['#efe4d2', '#e3e9f0', '#e3e9f0', '#dfe3ea', '#d9dee8', '#2c2742', '#1c1f33', '#2a1d33'][t];
    const floor = ['#b08d5f', '#c7b299', '#c7b299', '#a9a0b4', '#6b7180', '#3b3550', '#2b2f45', '#8e1f2a'][t];
    p.push(`<rect width="320" height="140" fill="${wall}"/>`);

    // Стена
    if (t === 0) {
      p.push(`<path d="M40 20 l8 12 l-5 8 l9 14" stroke="#c9b89c" fill="none" stroke-width="1.5"/>
        <line x1="210" y1="0" x2="210" y2="22" stroke="#555"/><circle cx="210" cy="27" r="5" fill="#fff6c8"/>`);
    }
    if (t >= 1 && t <= 3) {
      p.push(`<rect x="22" y="20" width="28" height="32" rx="2" fill="#fff" stroke="#c8ccd4"/>
        <rect x="22" y="20" width="28" height="8" rx="2" fill="#e5484d"/>
        <g fill="#c8ccd4">${[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c =>
          `<rect x="${26 + c * 6}" y="${32 + r * 5}" width="3" height="3"/>`).join('')).join('')}</g>`);
    }
    if (t === 3) {
      p.push(`<rect x="60" y="14" width="30" height="40" rx="2" fill="#ff6900"/>
        <path d="M66 22 L84 22 L75 46 Z" fill="#ffd27a"/><circle cx="72" cy="27" r="2" fill="#c0262d"/><circle cx="78" cy="31" r="2" fill="#c0262d"/>`);
    }
    if (t === 4 || t === 5) {
      const dusk = t === 5;
      p.push(`<defs><linearGradient id="dq-sky${t}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${dusk ? '#3b2a6b' : '#8ec5ff'}"/><stop offset="1" stop-color="${dusk ? '#f08a5d' : '#dff0ff'}"/></linearGradient></defs>
        <rect x="14" y="12" width="118" height="62" fill="url(#dq-sky${t})"/>
        ${skyline(14, 34, 118, 40, dusk)}
        <rect x="14" y="12" width="118" height="62" fill="none" stroke="#f5f5f5" stroke-width="4"/>
        <line x1="73" y1="12" x2="73" y2="74" stroke="#f5f5f5" stroke-width="3"/>`);
    }
    if (t >= 6) {
      p.push(`<rect x="8" y="8" width="304" height="90" fill="#0f1530"/>
        ${[[30, 20], [70, 14], [120, 26], [160, 12], [205, 22], [250, 16], [290, 28], [95, 40], [185, 38]].map(([x, y]) => star(x, y, 2, '#fff')).join('')}
        ${skyline(8, 46, 304, 52, true)}
        <g stroke="#3a4060" stroke-width="3"><rect x="8" y="8" width="304" height="90" fill="none"/>
        <line x1="110" y1="8" x2="110" y2="98"/><line x1="212" y1="8" x2="212" y2="98"/></g>`);
    }
    if (t >= 2 && t <= 4) {
      p.push(`<rect x="152" y="22" width="12" height="12" fill="#ffe066" transform="rotate(-6 158 28)"/>
        <rect x="168" y="20" width="12" height="12" fill="#8ce99a" transform="rotate(4 174 26)"/>
        <rect x="184" y="24" width="12" height="12" fill="#ffa8a8" transform="rotate(-3 190 30)"/>`);
    }
    if (t >= 5) {
      p.push(`<rect x="150" y="38" width="44" height="3" fill="${t >= 7 ? '#c9961a' : '#555'}"/>
        <path d="M164 22 L180 22 L178 30 Q172 36 166 30 Z" fill="#ffcc33"/>
        <rect x="170" y="33" width="4" height="3" fill="#ffcc33"/><rect x="166" y="35" width="12" height="3" fill="#d9a520"/>
        <text x="258" y="36" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="800"
          fill="none" stroke="#ff6900" stroke-width="5" opacity=".35" class="dq-glow">DODO</text>
        <text x="258" y="36" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="800"
          fill="none" stroke="#ffb07a" stroke-width="1.4">DODO</text>`);
    }

    // Пол
    p.push(`<rect y="140" width="320" height="40" fill="${floor}"/>`);
    if (t === 0) p.push(`<g stroke="#946f45" stroke-width="1"><line x1="0" y1="153" x2="320" y2="153"/><line x1="0" y1="166" x2="320" y2="166"/></g>`);
    if (t === 7) p.push(`<rect x="0" y="143" width="320" height="2" fill="#e0b23a"/><rect x="0" y="174" width="320" height="2" fill="#e0b23a"/>`);
    if (t >= 2) {
      p.push(`<rect x="12" y="124" width="18" height="17" rx="2" fill="#c2703d"/>
        <g fill="#3f9b4f"><ellipse cx="15" cy="112" rx="5" ry="12" transform="rotate(-20 15 112)"/>
        <ellipse cx="27" cy="112" rx="5" ry="12" transform="rotate(20 27 112)"/><ellipse cx="21" cy="106" rx="5" ry="14"/></g>`);
    }

    // Стул (позади додо)
    if (t <= 1) {
      p.push(`<path d="M66 136 L62 160 M104 136 L108 160 M85 136 L85 160" stroke="#6d5233" stroke-width="3"/>
        <rect x="60" y="130" width="50" height="6" rx="2" fill="#8a6a45"/>`);
    } else {
      const pole = t >= 7 ? '#c9961a' : '#555';
      p.push(`<rect x="83" y="137" width="4" height="16" fill="${pole}"/>
        <path d="M66 156 L104 156" stroke="${pole}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="66" cy="159" r="3" fill="#222"/><circle cx="104" cy="159" r="3" fill="#222"/>`);
      if (t <= 4) p.push(`<rect x="50" y="90" width="9" height="46" rx="4" fill="#3a3f4b"/><rect x="56" y="130" width="58" height="7" rx="3" fill="#3a3f4b"/>`);
      else if (t <= 6) {
        p.push(`<rect x="46" y="70" width="14" height="68" rx="6" fill="#c0262d"/><rect x="51" y="78" width="4" height="52" fill="#1b1b1b"/>
          <rect x="54" y="129" width="62" height="8" rx="3" fill="#1b1b1b"/><rect x="54" y="129" width="62" height="2" fill="#c0262d"/>`);
      } else {
        p.push(`<path d="M41 138 L41 72 Q51 50 63 72 L63 138 Z" fill="#e0b23a" stroke="#a87e1c"/>
          <circle cx="52" cy="74" r="3.2" fill="#c0262d"/>
          <rect x="52" y="128" width="66" height="9" rx="3" fill="#c0262d"/><rect x="52" y="135" width="66" height="2.5" fill="#e0b23a"/>`);
      }
    }

    // Стол
    if (t === 0) {
      p.push(`<rect x="148" y="105" width="120" height="48" fill="#c89b5c" stroke="#9c7440"/>
        <rect x="200" y="105" width="14" height="48" fill="#e2c48b" opacity=".7"/>
        <path d="M168 130 l6 -8 l6 8 M174 122 l0 14" stroke="#7a5a33" stroke-width="2" fill="none"/>
        <rect x="184" y="68" width="44" height="32" rx="2" fill="#4a4a4a"/><rect x="187" y="71" width="38" height="26" fill="#5d7a6a"/>
        <rect x="191" y="76" width="20" height="3" fill="#a8c4b4"/><rect x="200" y="83" width="20" height="3" fill="#a8c4b4"/>
        <rect x="178" y="100" width="56" height="5" rx="1" fill="#6b6b6b"/>
        <rect x="244" y="92" width="11" height="13" rx="2" fill="#fff" stroke="#bbb"/><path d="M255 95 q5 3 0 7" stroke="#bbb" fill="none"/>`);
    } else {
      const top = t <= 4 ? '#9b7653' : t <= 6 ? '#2e2e38' : '#3a2a1a';
      p.push(`<rect x="146" y="114" width="6" height="40" fill="${top}"/><rect x="293" y="114" width="6" height="40" fill="${top}"/>`);
      if (t >= 4) {
        const n = t >= 7 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          p.push(`<rect x="${205 - i * 2}" y="${131 - i * 8}" width="42" height="8" rx="1" fill="#fff" stroke="#ff6900"/>
            <rect x="${222 - i * 2}" y="${133 - i * 8}" width="8" height="4" fill="#ff6900"/>`);
        }
      }
      p.push(`<rect x="140" y="108" width="165" height="7" rx="2" fill="${top}"/>`);
      if (t >= 7) p.push(`<rect x="140" y="108" width="165" height="2" fill="#e0b23a"/>`);
      if (t >= 4) {
        const led = t >= 5 ? '#ff3d8b' : '#38bdf8';
        p.push(`<rect x="142" y="114" width="161" height="9" fill="${led}" opacity=".18" class="dq-glow"/>
          <rect x="142" y="115" width="161" height="2.5" fill="${led}" class="dq-glow"/>`);
      }
      const frame = t >= 7 ? '#c9961a' : '#222';
      if (t <= 2) p.push(monitor(182, 60, 64, 42, frame));
      else if (t <= 4) p.push(monitor(160, 60, 56, 40, frame), monitor(222, 60, 56, 40, frame));
      else p.push(monitor(148, 64, 46, 34, frame), monitor(198, 58, 50, 40, frame), monitor(252, 64, 46, 34, frame));
      p.push(`<rect x="170" y="104" width="44" height="4" rx="1" fill="${t >= 6 ? '#e0b23a' : '#4a4a4a'}"/>`);
      if (t <= 2) {
        p.push(`<rect x="146" y="104" width="14" height="4" rx="1" fill="#444"/>
          <path d="M153 104 L149 86 L161 80" stroke="#444" stroke-width="2" fill="none"/>
          <path d="M156 76 L168 80 L164 88 Z" fill="#ffb703"/>`);
      }
      if (t <= 3) p.push(`<rect x="280" y="95" width="11" height="13" rx="2" fill="#fff" stroke="#bbb"/><path d="M291 98 q5 3 0 7" stroke="#bbb" fill="none"/>`);
      if (t === 4) {
        p.push(`<rect x="283" y="80" width="19" height="28" rx="2" fill="#333"/><rect x="286" y="84" width="13" height="6" fill="#38bdf8"/>
          <rect x="288" y="96" width="9" height="9" rx="1" fill="#fff"/>`);
      }
    }

    if (t >= 7) p.push(star(32, 120, 4, '#ffcc33'), star(140, 30, 3, '#ffcc33'), star(310, 120, 4, '#ffcc33'), star(128, 135, 3, '#ffcc33'));

    p.push(dodo(t));
    return `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Рабочее место додо">${STYLE}${p.join('')}</svg>`;
  }

  // Голова додо для аватара — та же птица, только кадрированная.
  const head = t => `<svg viewBox="84 44 58 56" xmlns="http://www.w3.org/2000/svg">${STYLE}${dodo(t)}</svg>`;

  Object.assign(EQ, { TIERS, tierOf, tierLevel, dodoScene: scene, dodoHead: head });
})(globalThis);
