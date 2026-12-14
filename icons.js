// ==================================================
// 의장대 키우기 - 아이콘 그림
// 이모티콘은 폰마다 모양이 달라서, 군대 느낌으로 직접 그린 그림을 써요.
// 사용법: icon("boot", 30)  →  30px 크기의 군화 그림
// ==================================================

const ICON_COLORS = {
  gold: "#d4a017",
  olive: "#4b5f3f",
  khaki: "#c8b98a",
  white: "#e9e4d0",
  steel: "#cfd3d6",
  brown: "#8b5a2b",
  red: "#c0392b",
  green: "#3fb950",
  dark: "#1a1a1a",
  bronze: "#b0753a",
  silver: "#c0c6cc"
};

const C = ICON_COLORS;

// 훈장 그림 (리본 색, 메달 색)
function medalShape(ribbon, metal) {
  return `
    <polygon points="10,2 16,2 18,14 12,14" fill="${ribbon}"/>
    <polygon points="22,2 16,2 14,14 20,14" fill="${ribbon}" opacity="0.8"/>
    <circle cx="16" cy="21" r="8.5" fill="${metal}" stroke="${C.dark}" stroke-width="1"/>
    <polygon points="16,15.5 17.6,19.2 21.4,19.4 18.4,21.8 19.4,25.5 16,23.4 12.6,25.5 13.6,21.8 10.6,19.4 14.4,19.2" fill="${C.white}" opacity="0.9"/>`;
}

const ICONS = {
  // ----- 능력치 -----
  boot: `
    <path d="M9 3h9v13l7 3.5c2.2 1.1 3.5 3 3.5 5.5v2H5V19l4-3z" fill="#4a4a4a" stroke="${C.steel}" stroke-width="1.2"/>
    <rect x="9" y="3" width="9" height="3" fill="${C.olive}"/>
    <rect x="5" y="25" width="23.5" height="3" fill="${C.steel}"/>
    <path d="M19 19c2.5.5 4.5 1.8 5.5 3.5" stroke="#fff" stroke-width="2" fill="none" opacity="0.9"/>`,

  flame: `
    <path d="M16 2c1 6 8 8.5 8 17a8 8 0 0 1-16 0c0-4.5 2.5-6.5 4-9 .5 3 1.5 4 3 5-1-5 0-9 1-13z" fill="${C.red}"/>
    <path d="M16 15c.5 3 4 4 4 8a4 4 0 0 1-8 0c0-2.5 2-3.5 4-8z" fill="${C.gold}"/>`,

  swords: `
    <g stroke-linecap="round">
      <line x1="6" y1="6" x2="24" y2="24" stroke="${C.steel}" stroke-width="2.5"/>
      <line x1="26" y1="6" x2="8" y2="24" stroke="${C.steel}" stroke-width="2.5"/>
      <line x1="20" y1="26" x2="26" y2="20" stroke="${C.gold}" stroke-width="3"/>
      <line x1="12" y1="26" x2="6" y2="20" stroke="${C.gold}" stroke-width="3"/>
    </g>`,

  heart: `
    <path d="M16 28S3 20 3 11.5A6.5 6.5 0 0 1 16 8a6.5 6.5 0 0 1 13 3.5C29 20 16 28 16 28z" fill="${C.green}"/>
    <path d="M6 12h5l2-4 3 8 2-4h7" stroke="${C.white}" stroke-width="1.8" fill="none" stroke-linejoin="round"/>`,

  // ----- 훈련 -----
  dumbbell: `
    <rect x="3" y="10" width="5" height="12" rx="1" fill="${C.steel}"/>
    <rect x="24" y="10" width="5" height="12" rx="1" fill="${C.steel}"/>
    <rect x="7" y="12" width="3" height="8" fill="${C.khaki}"/>
    <rect x="22" y="12" width="3" height="8" fill="${C.khaki}"/>
    <rect x="10" y="14.5" width="12" height="3" fill="${C.khaki}"/>`,

  book: `
    <path d="M3 7c5-1.5 9-1 13 2v18c-4-3-8-3.5-13-2z" fill="${C.olive}"/>
    <path d="M29 7c-5-1.5-9-1-13 2v18c4-3 8-3.5 13-2z" fill="#5d7350"/>
    <path d="M6 11c3-.5 5.5 0 8 1.5M6 15c3-.5 5.5 0 8 1.5M18 12.5c2.5-1.5 5-2 8-1.5M18 16.5c2.5-1.5 5-2 8-1.5" stroke="${C.white}" stroke-width="1" fill="none" opacity="0.7"/>
    <circle cx="16" cy="5" r="2" fill="${C.gold}"/>`,

  // ----- 행사 -----
  flag: `
    <rect x="5" y="3" width="2" height="27" fill="${C.steel}"/>
    <circle cx="6" cy="3" r="2" fill="${C.gold}"/>
    <path d="M7 5c6-2 10 2 18 0v12c-8 2-12-2-18 0z" fill="${C.white}"/>
    <path d="M7 11c6-2 10 2 18 0" stroke="${C.olive}" stroke-width="2" fill="none"/>`,

  pennant: `
    <rect x="5" y="3" width="2" height="27" fill="${C.steel}"/>
    <circle cx="6" cy="3" r="2" fill="${C.gold}"/>
    <polygon points="7,5 28,11 7,17" fill="${C.red}"/>
    <polygon points="7,8 18,11 7,14" fill="${C.gold}"/>`,

  beret: `
    <ellipse cx="16" cy="17" rx="13" ry="7" fill="${C.olive}"/>
    <path d="M4 18c4 3 20 3 24 0v4c-4 3-20 3-24 0z" fill="${C.dark}"/>
    <circle cx="11" cy="16" r="3.5" fill="${C.gold}"/>
    <circle cx="16" cy="10" r="1.5" fill="${C.dark}"/>`,

  flower: `
    <g fill="${C.white}">
      <ellipse cx="16" cy="8" rx="3" ry="5"/>
      <ellipse cx="16" cy="8" rx="3" ry="5" transform="rotate(60 16 13)"/>
      <ellipse cx="16" cy="8" rx="3" ry="5" transform="rotate(120 16 13)"/>
      <ellipse cx="16" cy="8" rx="3" ry="5" transform="rotate(180 16 13)"/>
      <ellipse cx="16" cy="8" rx="3" ry="5" transform="rotate(240 16 13)"/>
      <ellipse cx="16" cy="8" rx="3" ry="5" transform="rotate(300 16 13)"/>
    </g>
    <circle cx="16" cy="13" r="3" fill="${C.gold}"/>
    <path d="M16 20v10M16 25l-4-3" stroke="${C.olive}" stroke-width="2" fill="none"/>`,

  firework: `
    <g stroke-width="2" stroke-linecap="round">
      <line x1="16" y1="16" x2="16" y2="3" stroke="${C.gold}"/>
      <line x1="16" y1="16" x2="27" y2="9" stroke="${C.red}"/>
      <line x1="16" y1="16" x2="27" y2="23" stroke="${C.white}"/>
      <line x1="16" y1="16" x2="16" y2="29" stroke="${C.gold}"/>
      <line x1="16" y1="16" x2="5" y2="23" stroke="${C.red}"/>
      <line x1="16" y1="16" x2="5" y2="9" stroke="${C.white}"/>
    </g>
    <circle cx="16" cy="16" r="3" fill="${C.gold}"/>`,

  trumpet: `
    <path d="M3 13h15l10-7v20l-10-7H3z" fill="${C.gold}"/>
    <rect x="3" y="12" width="3" height="8" fill="#a77d10"/>
    <rect x="9" y="19" width="2" height="5" fill="#a77d10"/>
    <rect x="13" y="19" width="2" height="5" fill="#a77d10"/>
    <polygon points="6,22 22,22 22,30 14,27 6,30" fill="${C.red}" opacity="0.9"/>`,

  // ----- 장비 -----
  glove: `
    <path d="M9 30V15L7 9.5c-.5-1.5 1.5-2.5 2.5-1L12 13V5c0-1.6 2.5-1.6 2.5 0v7V3.5c0-1.6 2.5-1.6 2.5 0V12V4.5c0-1.6 2.5-1.6 2.5 0V13V7c0-1.6 2.5-1.6 2.5 0v13c0 5-2 7-3 10z" fill="${C.white}" stroke="#999" stroke-width="0.8"/>
    <rect x="9" y="26" width="11" height="4" fill="${C.steel}"/>`,

  shako: `
    <path d="M7 6h18l-1.5 18h-15z" fill="${C.white}"/>
    <rect x="8" y="19" width="16" height="3.5" fill="${C.gold}"/>
    <path d="M4 24h24c0 3-4 5-12 5S4 27 4 24z" fill="#333" stroke="${C.steel}" stroke-width="0.8"/>
    <circle cx="16" cy="12.5" r="3.5" fill="${C.gold}"/>
    <path d="M16 6c-1.5-3 0-5.5 2.5-6-1.2 2.5 0 4.5-1.2 6z" fill="${C.red}"/>`,

  helmet: `
    <path d="M5 21a11 11 0 0 1 22 0z" fill="${C.white}" stroke="${C.steel}" stroke-width="1"/>
    <rect x="3" y="21" width="26" height="3.5" rx="1.5" fill="${C.steel}"/>
    <path d="M10 13a8 8 0 0 1 6-4" stroke="#fff" stroke-width="2" fill="none" opacity="0.9"/>
    <circle cx="16" cy="16" r="2.5" fill="${C.gold}"/>`,

  sword: `
    <polygon points="23,3 28,4 27,8 12,23 8,19" fill="${C.steel}"/>
    <line x1="10" y1="21" x2="25" y2="6" stroke="#fff" stroke-width="0.8" opacity="0.8"/>
    <rect x="4" y="18" width="10" height="3" rx="1.5" fill="${C.gold}" transform="rotate(45 9 19.5)"/>
    <rect x="3" y="22" width="3" height="6" rx="1.5" fill="${C.brown}" transform="rotate(45 4.5 25)"/>
    <circle cx="3.5" cy="28.5" r="1.8" fill="${C.gold}"/>`,

  tiger: `<image href="tiger-logo.png" x="1" y="1" width="30" height="30"/>`,

  // ----- 보급 -----
  dumpling: `
    <path d="M3 21c0-7 6-12 13-12s13 5 13 12c0 2-2 3-4 3H7c-2 0-4-1-4-3z" fill="#efe6cf"/>
    <path d="M8 13l2 3M12 10.5l1 3.5M16 10v3.5M20 10.5l-1 3.5M24 13l-2 3" stroke="#bfae84" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M6 24h20" stroke="#bfae84" stroke-width="1.5"/>`,

  ration: `
    <rect x="4" y="8" width="24" height="19" rx="2" fill="${C.olive}"/>
    <rect x="4" y="8" width="24" height="5" fill="#3a4a31"/>
    <rect x="8" y="16" width="16" height="7" fill="${C.khaki}"/>
    <path d="M10 19.5h12" stroke="${C.dark}" stroke-width="1.5"/>
    <path d="M12 4l2 4M20 4l-2 4" stroke="${C.steel}" stroke-width="1.5"/>`,

  ramen: `
    <path d="M5 11h22l-3 17H8z" fill="${C.red}"/>
    <rect x="4" y="8" width="24" height="4" rx="1" fill="${C.white}"/>
    <path d="M7 18h18" stroke="${C.gold}" stroke-width="2.5"/>
    <path d="M11 8c0-3 2-3 2-6M16 8c0-3 2-3 2-6M21 8c0-3 2-3 2-6" stroke="${C.steel}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,

  chicken: `
    <ellipse cx="13" cy="14" rx="9" ry="8" fill="#c97a2b"/>
    <path d="M8 11q2-2 4 0M13 16q2-2 4 0M9 17q1-1 2 0" stroke="#a35d1c" stroke-width="1.3" fill="none"/>
    <path d="M18 19l7 7" stroke="#e8d3a8" stroke-width="3" stroke-linecap="round"/>
    <circle cx="26" cy="25" r="2.2" fill="#f2e6c9"/>
    <circle cx="24.5" cy="27.5" r="2.2" fill="#f2e6c9"/>`,

  // ----- 임무와 알림 -----
  check: `
    <circle cx="16" cy="16" r="13" fill="${C.green}"/>
    <path d="M9 16.5l5 5 9-10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,

  fail: `
    <circle cx="16" cy="16" r="13" fill="${C.red}"/>
    <path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,

  star: `
    <polygon points="16,2 20,11.5 30,12 22.5,18.5 25,28.5 16,23 7,28.5 9.5,18.5 2,12 12,11.5" fill="${C.gold}" stroke="#a77d10" stroke-width="1"/>
    <polygon points="16,7 18.5,13 16,12" fill="#fff" opacity="0.6"/>`,

  gift: `
    <rect x="4" y="12" width="24" height="17" rx="1.5" fill="${C.olive}"/>
    <rect x="3" y="9" width="26" height="5" rx="1" fill="#5d7350"/>
    <rect x="14" y="9" width="4" height="20" fill="${C.gold}"/>
    <path d="M16 9c-3-6-9-5-7-1 1 1.5 4 1 7 1zM16 9c3-6 9-5 7-1-1 1.5-4 1-7 1z" fill="${C.gold}"/>`,

  clipboard: `
    <rect x="5" y="4" width="22" height="26" rx="2" fill="${C.brown}"/>
    <rect x="8" y="7" width="16" height="20" fill="${C.white}"/>
    <rect x="11" y="2" width="10" height="5" rx="1.5" fill="${C.steel}"/>
    <path d="M10.5 12h11M10.5 16h11M10.5 20h7" stroke="#777" stroke-width="1.5"/>
    <path d="M17 22l2 2 4-5" stroke="${C.green}" stroke-width="2" fill="none"/>`,

  megaphone: `
    <path d="M4 13h5l14-8v22L9 19H4z" fill="${C.steel}"/>
    <rect x="3" y="12" width="6" height="8" rx="1" fill="${C.red}"/>
    <path d="M9 19l2 8h4l-2-7" fill="${C.dark}"/>
    <path d="M26 11c2 2 2 8 0 10M28.5 8.5c3.5 4 3.5 11 0 15" stroke="${C.gold}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,

  lock: `
    <path d="M10 14v-4a6 6 0 0 1 12 0v4" stroke="#777" stroke-width="2.5" fill="none"/>
    <rect x="7" y="14" width="18" height="14" rx="2" fill="#555"/>
    <circle cx="16" cy="20" r="2" fill="#222"/>
    <rect x="15" y="20" width="2" height="4" fill="#222"/>`,

  calendar: `
    <rect x="4" y="6" width="24" height="22" rx="2" fill="${C.white}"/>
    <rect x="4" y="6" width="24" height="7" rx="2" fill="${C.red}"/>
    <rect x="9" y="3" width="2.5" height="6" rx="1" fill="${C.steel}"/>
    <rect x="20.5" y="3" width="2.5" height="6" rx="1" fill="${C.steel}"/>
    <path d="M9 18h3M15 18h3M21 18h2M9 23h3M15 23h3" stroke="#666" stroke-width="2"/>`,

  wrench: `
    <path d="M21 3a7 7 0 0 0-6.5 9.5L4 23a2.8 2.8 0 0 0 4 4l10.5-10.5A7 7 0 0 0 28 10l-4 4-4-1-1-4 4-4a7 7 0 0 0-2-2z" fill="${C.steel}"/>`,

  envelope: `
    <rect x="3" y="7" width="26" height="18" rx="2" fill="${C.khaki}"/>
    <path d="M3 9l13 9 13-9" stroke="${C.brown}" stroke-width="1.8" fill="none"/>`,

  music: `
    <path d="M12 6l14-3v18" stroke="${C.gold}" stroke-width="2.5" fill="none"/>
    <path d="M12 6v19" stroke="${C.gold}" stroke-width="2.5"/>
    <ellipse cx="9" cy="25" rx="4" ry="3" fill="${C.gold}"/>
    <ellipse cx="23" cy="21" rx="4" ry="3" fill="${C.gold}"/>`,

  // 몰래 스트레칭: 팔을 쭉 뻗은 의장대원
  stretch: `
    <path d="M9 3l5 10M23 3l-5 10" stroke="${C.white}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="16" cy="11" r="4" fill="#e0b48a"/>
    <path d="M11.5 9a4.5 4.5 0 0 1 9 0z" fill="#fff"/>
    <rect x="11" y="15" width="10" height="9" rx="2" fill="${C.white}"/>
    <rect x="11" y="20" width="10" height="1.8" fill="${C.gold}"/>
    <rect x="11.5" y="24" width="3.5" height="6" fill="${C.dark}"/>
    <rect x="17" y="24" width="3.5" height="6" fill="${C.dark}"/>
    <path d="M25 18c2 0 3 1 3 3M27 14c2.5.5 4 2.5 4 5" stroke="${C.gold}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,

  // 던져잡기: 공중에서 도는 총과 궤적
  toss: `
    <path d="M6 29C6 12 26 12 26 29" stroke="${C.gold}" stroke-width="1.8" stroke-dasharray="3 3" fill="none"/>
    <g transform="rotate(-20 16 10)">
      <rect x="4" y="8.5" width="6" height="4" rx="1" fill="${C.brown}"/>
      <rect x="9" y="8.5" width="10" height="2.6" fill="${C.brown}"/>
      <rect x="10" y="7.5" width="12" height="1.6" fill="${C.steel}"/>
      <rect x="21" y="8" width="7" height="1" fill="${C.steel}"/>
    </g>
    <path d="M13 3l3-2 3 2" stroke="${C.white}" stroke-width="1.5" fill="none"/>`,

  personal: `
    <circle cx="13" cy="6" r="3.2" fill="${C.white}"/>
    <rect x="10" y="10" width="6" height="11" rx="2" fill="${C.olive}"/>
    <rect x="10.5" y="21" width="2.2" height="8" fill="${C.olive}"/>
    <rect x="13.3" y="21" width="2.2" height="8" fill="${C.olive}"/>
    <rect x="9" y="2.5" width="8" height="2" rx="1" fill="${C.gold}"/>
    <g transform="rotate(8 21 16)">
      <rect x="20" y="3" width="1.6" height="12" fill="${C.steel}"/>
      <rect x="19.2" y="14" width="3.2" height="8" rx="1" fill="${C.brown}"/>
      <rect x="19.6" y="21" width="2.6" height="7" rx="1" fill="${C.brown}"/>
    </g>
    <path d="M16 12l4 3" stroke="${C.white}" stroke-width="2" stroke-linecap="round"/>`,

  uniform: `
    <path d="M10 4l6 4 6-4 6 4-2 8h-3v14H9V16H6L4 8z" fill="#2b3a55"/>
    <path d="M13 5l3 6 3-6" fill="${C.white}"/>
    <path d="M16 11v18" stroke="${C.gold}" stroke-width="0.8"/>
    <circle cx="16" cy="15" r="1.1" fill="${C.gold}"/><circle cx="16" cy="20" r="1.1" fill="${C.gold}"/><circle cx="16" cy="25" r="1.1" fill="${C.gold}"/>
    <rect x="19" y="13" width="5" height="2" fill="${C.red}"/>`,

  baton: `
    <rect x="14" y="2" width="4" height="28" rx="2" fill="${C.dark}" transform="rotate(35 16 16)"/>
    <rect x="13.5" y="2" width="5" height="4" rx="1.5" fill="${C.gold}" transform="rotate(35 16 16)"/>
    <rect x="13.5" y="26" width="5" height="4" rx="1.5" fill="${C.gold}" transform="rotate(35 16 16)"/>`,

  epaulet: `
    <path d="M4 12h18a6 6 0 010 12H4z" fill="${C.gold}"/>
    <path d="M6 24v5M9 24v5M12 24v5M15 24v5M18 24v5M21 24v4" stroke="${C.gold}" stroke-width="1.6"/>
    <rect x="4" y="14" width="16" height="2" fill="#2b3a55"/>
    <circle cx="23" cy="18" r="2" fill="${C.white}"/>`,

  ncoSword: `
    <polygon points="23,3 28,4 27,8 12,23 8,19" fill="${C.white}"/>
    <line x1="10" y1="21" x2="25" y2="6" stroke="${C.gold}" stroke-width="0.8"/>
    <rect x="4" y="18" width="10" height="3" rx="1.5" fill="${C.gold}" transform="rotate(45 9 19.5)"/>
    <rect x="3" y="22" width="3" height="6" rx="1.5" fill="${C.dark}" transform="rotate(45 4.5 25)"/>
    <circle cx="3.5" cy="28.5" r="2" fill="${C.gold}"/>
    <path d="M5 26c3 2 1 5-2 4" stroke="${C.red}" stroke-width="1.2" fill="none"/>`,

  wallet: `
    <rect x="3" y="8" width="26" height="18" rx="3" fill="${C.brown}"/>
    <rect x="18" y="13" width="11" height="8" rx="2" fill="#6b4320"/>
    <circle cx="22" cy="17" r="1.6" fill="${C.gold}"/>
    <rect x="6" y="4" width="16" height="6" rx="1" fill="${C.green}" transform="rotate(-8 14 7)"/>`,

  duty: `
    <rect x="4" y="10" width="24" height="12" rx="2" fill="${C.red}"/>
    <rect x="4" y="13" width="24" height="1.2" fill="${C.white}"/>
    <rect x="4" y="18" width="24" height="1.2" fill="${C.white}"/>
    <text x="16" y="18.6" font-size="6" font-weight="bold" fill="${C.white}" text-anchor="middle" font-family="sans-serif">당직</text>`,

  stamp: `
    <rect x="12" y="3" width="8" height="12" rx="3" fill="${C.brown}"/>
    <rect x="7" y="15" width="18" height="6" rx="1.5" fill="#6b4320"/>
    <rect x="5" y="25" width="22" height="4" rx="1" fill="none" stroke="${C.red}" stroke-width="1.8"/>`,

  medalBronze: medalShape(C.olive, C.bronze),
  medalSilver: medalShape("#2c5aa0", C.silver),
  medalGold: medalShape(C.red, C.gold)
};


// 아이콘 HTML 만들기
function icon(name, size = 28) {
  if (name === "rifle" && typeof rifleSvg === "function") return rifleSvg(size);
  const body = ICONS[name];
  if (!body) return "";
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

// 계급장 (이병 1줄 ~ 병장 4줄)
function insigniaHtml(bars, size = 52) {
  const h = Math.max(4, Math.round(size / 10));
  return `<div class="insignia" style="width:${size}px;height:${size}px;gap:${Math.round(h * 0.8)}px">${
    `<span style="height:${h}px"></span>`.repeat(bars)
  }</div>`;
}

// HTML에 적어 둔 <span data-icon="이름"></span> 자리에 그림 넣기
function fillStaticIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach(el => {
    el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 14);
  });
}
