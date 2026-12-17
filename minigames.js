// ==================================================
// 의장대 키우기 - 미니게임 3종
//  ① 몰래 스트레칭: 간부가 안 볼 때만 꾹 눌러서 스트레칭 (체력 회복)
//  ② 총 돌리기: 움직이는 칸에 맞춰 탭
//  ③ 던져잡기: 꾹 눌러 힘을 모아 목표 높이로 던지고, 떨어질 때 잡기
//
// game.js의 함수(useStamina, addXp, showModal 등)를 같이 써요.
// 숫자를 바꿔서 난이도를 조절할 수 있어요.
// ==================================================


// ==================================================
// 미니게임 목록 (훈련 탭에 나오는 순서)
// ==================================================

const STRETCH = {
  unlockLevel: 2,       // 이병 2호봉부터
  dailyLimit: 5,        // 하루 5번까지 (체력을 안 써요)
  timeLimit: 20,        // 제한 시간(초)
  fillPerSec: 15,       // 누르고 있을 때 1초에 차는 스트레칭 게이지(%)
  maxWarnings: 3,       // 3번 걸리면 실패
  // 계급별 체력 회복량 (성공 / 한 번도 안 걸린 완벽 성공)
  heal: {
    "이병": { win: 25, perfect: 40 },
    "일병": { win: 35, perfect: 55 },
    "상병": { win: 50, perfect: 75 },
    "병장": { win: 70, perfect: 100 }
  }
};

function stretchHeal(perfect) {
  const h = STRETCH.heal[RANKS[pickedTier("stretch")].name] || STRETCH.heal["이병"];
  return perfect ? h.perfect : h.win;
}

const SPIN = {
  unlockLevel: 4,       // 일병 1호봉부터
  cost: 15,
  rounds: 5
};

const TOSS = {
  unlockLevel: 10,      // 상병 1호봉부터
  cost: 20,
  rounds: 5
};

const PERSONAL = {
  unlockLevel: 16,      // 병장 1호봉부터
  cost: 25,
  beats: 30,            // 동작 수
  startInterval: 1.15,  // 처음 박자 간격(초)
  endInterval: 0.32,    // 마지막 박자 간격(초)
  perfectMs: 55,        // 이 안에 누르면 완벽 (2점)
  goodMs: 120,          // 이 안에 누르면 성공 (1점)
  maxMiss: 3,           // 3번 실수하면 끝
  decoyFrom: 6,         // 이 동작부터 "동작 그만!" 속임수가 나와요
  decoyChance: 0.2,     // 속임수가 끼어들 확률
  jitter: 0.12          // 후반부 박자 흔들림(±12%)
};

// ==================================================
// 계급별 난이도와 보상
// 계급 단계: 0=이병, 1=일병, 2=상병, 3=병장, 4=하사, 5=중사, 6=상사, 7=원사
// 같은 미니게임도 계급이 오를수록 어려워지고(병장이 최고 난이도), 보상도 커져요.
// 간부는 병장 보상에 하사 ×1.5, 중사 ×2, 상사 ×2.5, 원사 ×3을 받아요.
// ==================================================

function rankTier() {
  return Math.max(0, RANKS.indexOf(getRank()));
}

// 게임별로 고를 수 있는 난이도 (계급 단계 [처음, 끝])
// 지금 계급까지의 난이도 중에서 골라서 할 수 있어요. 예) 병장: 일병·상병·병장 난이도
const GAME_TIERS = {
  stretch:   [0, 3],
  spin:      [1, 3],
  toss:      [2, 3],
  personal:  [3, 3],
  crackdown: [4, 7],
  command:   [5, 7],
  inspect:   [6, 7],
  patrol:    [7, 7]
};

// 지금 고를 수 있는 난이도 목록
function availTiers(game) {
  const [lo, hi] = GAME_TIERS[game];
  const top = Math.min(hi, rankTier());
  const list = [];
  for (let t = lo; t <= top; t++) list.push(t);
  return list.length ? list : [lo];
}

// 고른 난이도 (안 골랐으면 가장 높은 난이도)
function pickedTier(game) {
  const list = availTiers(game);
  const p = state.miniPick && state.miniPick[game];
  return list.includes(p) ? p : list[list.length - 1];
}

function pickMiniTier(value) {
  const [game, t] = value.split(":");
  if (!GAME_TIERS[game] || !availTiers(game).includes(Number(t))) return;
  state.miniPick[game] = Number(t);
  save();
  render();
}

// 랭킹 칸 이름: 게임_난이도 (예: spin_1 = 총 돌리기 일병 난이도)
function boardId(game, tier = pickedTier(game)) {
  return `${game}_${tier}`;
}

function bestScore(game, tier = pickedTier(game)) {
  const b = state.bests && state.bests[boardId(game, tier)];
  return b ? b.s : 0;
}

// 게임이 끝나면 그 난이도의 최고 기록을 남겨요 (랭킹에 자동으로 올라가요)
function recordBest(game, score) {
  const id = boardId(game);
  const old = state.bests[id];
  if (old && old.s >= score) return false;
  state.bests[id] = { s: Math.max(0, Math.round(score)), t: Math.floor(Date.now() / 1000) };
  return true;
}

// 만점일 때 보상 (점수 비율만큼 받아요). null = 아직 못 하는 계급
const MINI_REWARDS = {
  //          이병                          일병                                        상병                                         병장
  stretch:  [{ xp: 30,  points: 10 },       { xp: 70,  points: 20 },                     { xp: 140, points: 35 },                     { xp: 220, points: 50 }],
  spin:     [null,                          { xp: 180, points: 40,  drill: 1, spirit: 1 }, { xp: 360, points: 90,  drill: 1, spirit: 1 }, { xp: 600,  points: 150, drill: 1, spirit: 1 }],
  toss:     [null,                          null,                                        { xp: 520, points: 130, drill: 1, spirit: 1 }, { xp: 850,  points: 210, drill: 1, spirit: 1 }],
  personal: [null,                          null,                                        null,                                        { xp: 1200, points: 320, drill: 1, spirit: 2 }]
};

// ratio: 0~1 (점수 / 만점)
// 경험치는 점수 비율만큼, 포상점수는 절반 이상부터(만점이면 1.5배), 제식·정신력은 만점 보너스
// (능력치는 주로 훈련·장비로 올려요. 미니게임은 경험치·포상점수 위주)
// 간부 전용 미니게임 보상 (만점 기준). from = 해금 계급 단계, 계급이 하나 오를 때마다 +30%
const NCO_GAME_REWARDS = {
  crackdown: { from: 4, xp: 1900, points: 500,  drill: 1, spirit: 1, command: 2 },
  command:   { from: 5, xp: 2800, points: 850,  drill: 1, spirit: 1, command: 3 },
  inspect:   { from: 6, xp: 5100, points: 1200, drill: 1, spirit: 2, command: 3 },
  patrol:    { from: 7, xp: 7300, points: 1700, drill: 1, spirit: 2, command: 4 }
};

function miniReward(game, ratio) {
  const nco = NCO_GAME_REWARDS[game];
  if (nco) {
    const m = 1 + Math.max(0, pickedTier(game) - nco.from) * 0.3;
    ratio = Math.max(0, Math.min(1, ratio));
    return {
      xp: Math.round(nco.xp * m * ratio),
      points: ratio >= 0.5 ? Math.round(nco.points * m * ratio * (ratio >= 1 ? 1.5 : 1)) : 0,
      drill: Math.floor(nco.drill * ratio),
      spirit: ratio >= 1 ? nco.spirit : 0,
      command: Math.floor(nco.command * ratio)
    };
  }
  const table = MINI_REWARDS[game];
  const tier = rankTier();
  const base = table[pickedTier(game)] || table.filter(Boolean).pop();   // 고른 난이도의 보상
  const mult = tier > 3 ? 1 + (tier - 3) * 0.5 : 1;    // 간부 보상 배수
  ratio = Math.max(0, Math.min(1, ratio));
  return {
    xp: Math.round(base.xp * mult * ratio),
    points: ratio >= 0.5 ? Math.round(base.points * mult * ratio * (ratio >= 1 ? 1.5 : 1)) : 0,
    drill: Math.floor((base.drill || 0) * ratio),
    spirit: ratio >= 1 ? (base.spirit || 0) : 0
  };
}

// 보상을 실제로 주고, 결과 창에 쓸 글자를 돌려줘요
function giveMiniReward(game, ratio, extra = {}) {
  const rw = miniReward(game, ratio);
  const spirit = rw.spirit + (extra.spirit || 0);
  const xp = addXp(rw.xp);
  state.points += rw.points;
  state.stats.pointsEarned += rw.points;
  state.drill += rw.drill;
  state.spirit += spirit;
  state.command += rw.command || 0;

  const gains = [];
  if (extra.heal) gains.push(`체력 +${extra.heal}`);
  gains.push(`경험치 +${xp}`);
  if (rw.points) gains.push(`포상 +${rw.points}점`);
  if (rw.drill) gains.push(`제식 +${rw.drill}`);
  if (spirit) gains.push(`정신력 +${spirit}`);
  if (rw.command) gains.push(`지휘력 +${rw.command}`);
  return gains.join(" · ");
}

function maxRewardText(game) {
  const rw = miniReward(game, 1);
  return `만점 시 경험치 ${fmt(rw.xp)} · 포상 ${fmt(rw.points)}`;
}

// 계급 단계별 난이도
const MINI_DIFF = {
  //                       이병   일병   상병   병장
  stretch: {
    fill:      [15,   14,    13,    13],     // 1초에 차는 게이지(%)
    cue:       [1,    0.95,  0.9,   0.85],   // "흠흠" 신호 길이 배수 (작을수록 짧음)
    fake:      [0.3,  0.32,  0.35,  0.38],   // 헛기침 속임수 확률
    decay:     [0,    0,     1,     2],      // 쉬는 동안 게이지가 줄어드는 양(%/초)
    lookLong:  [2.2,  2.4,   2.5,   2.6]     // 간부가 쳐다보는 최대 시간(초)
  },
  spin: {
    widthStart:[0,    16,    15,    14],     // 첫 회차 초록 칸 너비(%)
    widthMin:  [0,    6,     5.5,   5],
    perfect:   [0,    0.24,  0.22,  0.2],    // 초록 칸 중 금색(완벽) 비율
    speedBase: [0,    110,   118,   126],
    speedStep: [0,    28,    30,    32],
    zoneFrom:  [0,    3,     3,     2],      // 이 회차부터 칸이 움직임
    wobble:    [0,    0,     0.15,  0.25]   // 막대 속도가 출렁이는 정도
  },
  toss: {
    catch:     [0,    0,     26,    22],     // 잡기 범위(px)
    perfect:   [0,    0,     9,     7],      // 완벽 범위(px)
    hPerfect:  [0,    0,     4,     3],      // 높이 정확 범위(%)
    hGood:     [0,    0,     11,    9],      // 높이 괜찮음 범위(%)
    charge:    [0,    0,     85,    100],    // 힘 차는 속도
    gravity:   [0,    0,     [1, 1.1], [0.95, 1.3]]   // 떨어지는 속도 배수 (회차마다 랜덤)
  }
};

function diff(game, key) {
  return MINI_DIFF[game][key][Math.min(3, pickedTier(game))];   // 고른 난이도 (간부도 병사 게임은 병장까지)
}

// 간부 미니게임 설정
const CRACKDOWN = { unlockLevel: 19, cost: 30, time: 25 };   // 하사: 스트레칭 단속
const COMMANDO  = { unlockLevel: 23, cost: 35, rounds: 8 };  // 중사: 구령 지휘
const INSPECT   = { unlockLevel: 28, cost: 40, rounds: 5 };  // 상사: 복장 검열
const PATROL    = { unlockLevel: 33, cost: 45, time: 30 };   // 원사: 당직 순찰

// 간부 미니게임 안에서의 난이도 단계 (해금 계급 0 → 원사까지 올라갈수록 1, 2, 3)
function ncoStep(game) {
  return Math.max(0, Math.min(3, pickedTier(game) - GAME_TIERS[game][0]));
}

const MINIGAMES = [
  {
    id: "stretch", icon: "stretch", name: "몰래 스트레칭", unlockLevel: STRETCH.unlockLevel,
    desc: () => `행사 중 간부 몰래! 체력 +${stretchHeal(false)}~${stretchHeal(true)} · 오늘 ${STRETCH.dailyLimit - stretchPlaysToday()}/${STRETCH.dailyLimit}회 남음`,
    canPlay: () => stretchPlaysToday() < STRETCH.dailyLimit,
    start: () => startStretch()
  },
  {
    id: "spin", icon: "rifle", name: "총 돌리기", unlockLevel: SPIN.unlockLevel,
    desc: () => `움직이는 칸에 맞춰 탭! 체력 ${SPIN.cost} · 최고 ${bestScore("spin")}/10점<br>${maxRewardText("spin")}`,
    canPlay: () => state.stamina >= SPIN.cost,
    start: () => startSpin()
  },
  {
    id: "toss", icon: "toss", name: "던져잡기", unlockLevel: TOSS.unlockLevel,
    desc: () => `목표 높이로 던지고 받기! 체력 ${TOSS.cost} · 최고 ${bestScore("toss")}/20점<br>${maxRewardText("toss")}`,
    canPlay: () => state.stamina >= TOSS.cost,
    start: () => startToss()
  },
  {
    id: "personal", icon: "personal", name: "개인동작", unlockLevel: PERSONAL.unlockLevel,
    desc: () => `빨라지는 박자에 맞춰 총 돌리기! "동작 그만"엔 참기 · 체력 ${PERSONAL.cost} · 최고 ${bestScore("personal")}/${PERSONAL.beats * 2}점<br>${maxRewardText("personal")}`,
    canPlay: () => state.stamina >= PERSONAL.cost,
    start: () => startPersonal()
  },
  {
    id: "crackdown", nco: true, icon: "stretch", name: "스트레칭 단속", unlockLevel: CRACKDOWN.unlockLevel,
    desc: () => `대열 속 몰래 스트레칭하는 병사를 잡아라! 체력 ${CRACKDOWN.cost} · 최고 ${bestScore("crackdown")}명<br>${maxRewardText("crackdown")}`,
    canPlay: () => state.stamina >= CRACKDOWN.cost,
    start: () => startCrackdown()
  },
  {
    id: "command", nco: true, icon: "megaphone", name: "구령 지휘", unlockLevel: COMMANDO.unlockLevel,
    desc: () => `예령·동령을 박자에 맞춰! 체력 ${COMMANDO.cost} · 최고 ${bestScore("command")}/${COMMANDO.rounds * 4}점<br>${maxRewardText("command")}`,
    canPlay: () => state.stamina >= COMMANDO.cost,
    start: () => startCommand()
  },
  {
    id: "inspect", nco: true, icon: "clipboard", name: "복장 검열", unlockLevel: INSPECT.unlockLevel,
    desc: () => `복장 불량 병사를 찾아라! 체력 ${INSPECT.cost} · 최고 ${bestScore("inspect")}명<br>${maxRewardText("inspect")}`,
    canPlay: () => state.stamina >= INSPECT.cost,
    start: () => startInspect()
  },
  {
    id: "patrol", nco: true, icon: "lock", name: "당직 순찰", unlockLevel: PATROL.unlockLevel,
    desc: () => `손전등으로 몰래 폰 하는 병사를 잡아라! 체력 ${PATROL.cost} · 최고 ${bestScore("patrol")}명<br>${maxRewardText("patrol")}`,
    canPlay: () => state.stamina >= PATROL.cost,
    start: () => startPatrol()
  }
];

function stretchPlaysToday() {
  checkDailyReset();
  return state.daily.progress.stretch || 0;
}

function renderMinigames() {
  let html = `<div class="section-title">특별 훈련 (미니게임)</div>`;

  // 간부 미니게임은 간부가 되기 전엔 안 보여요 (반전이 들키지 않게)
  html += MINIGAMES.filter(g => !g.nco || isNco()).map(g => {
    const locked = state.level < g.unlockLevel;
    return `
      <div class="action ${locked ? "locked" : ""}">
        <div class="icon">${icon(g.icon, 30)}</div>
        <div class="info">
          <div class="title">${g.name} ${locked ? icon("lock", 14) : ""}</div>
          <div class="desc">${locked ? `${rankLabel(g.unlockLevel)}부터 해금` : g.desc()}</div>
          ${locked ? "" : diffChips(g.id)}
        </div>
        <button class="btn" data-game="${g.id}" ${locked || !g.canPlay() ? "disabled" : ""}>시작</button>
      </div>
    `;
  }).join("");

  return html;
}

// 난이도 고르기 버튼 (고를 게 2개 이상일 때만)
function diffChips(game) {
  const list = availTiers(game);
  if (list.length < 2) return "";
  const now = pickedTier(game);
  return `<div class="diff-chips">난이도 ${list.map(t =>
    `<button class="diff-chip ${t === now ? "on" : ""}" data-mdiff="${game}:${t}">${RANKS[t].name}</button>`).join("")}</div>`;
}

function startMinigame(id) {
  const g = MINIGAMES.find(x => x.id === id);
  if (!g || state.level < g.unlockLevel || !g.canPlay()) return;
  g.start();
}

// 꾹 누르기 버튼 (손가락, 마우스, 스페이스바 모두)
function bindHold(button, onDown, onUp) {
  let down = false;
  const press = e => {
    if (e) e.preventDefault();
    if (down) return;
    down = true;
    button.classList.add("pressed");
    onDown();
  };
  const release = e => {
    if (e) e.preventDefault();
    if (!down) return;
    down = false;
    button.classList.remove("pressed");
    onUp();
  };
  const key = e => {
    if (e.code !== "Space" || !document.body.contains(button)) return;
    if (e.type === "keydown" && !e.repeat) press(e);
    if (e.type === "keyup") release(e);
  };

  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointerleave", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("contextmenu", e => e.preventDefault());
  document.addEventListener("keydown", key);
  document.addEventListener("keyup", key);

  // 게임이 끝나면 키보드 연결 해제
  return () => {
    document.removeEventListener("keydown", key);
    document.removeEventListener("keyup", key);
  };
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}


// ==================================================
// 그림: 간부와 의장대원
// ==================================================

// 간부 (front: 이쪽을 봄, back: 뒤돌아 있음)
function officerSvg(front) {
  const face = front
    ? `<circle cx="25.5" cy="23" r="1.6" fill="#222"/>
       <circle cx="34.5" cy="23" r="1.6" fill="#222"/>
       <path d="M22 19l6 2M38 19l-6 2" stroke="#222" stroke-width="1.8"/>
       <path d="M26 29h8" stroke="#7a3b2a" stroke-width="1.8"/>
       <rect x="24" y="8" width="12" height="4" fill="#1a1a1a"/>
       <rect x="28" y="4" width="4" height="3" fill="#d4a017"/>`
    : `<path d="M19 21a11 11 0 0 0 22 0v6a11 11 0 0 1-22 0z" fill="#2b2b2b"/>`;

  return `<svg width="96" height="128" viewBox="0 0 60 80" aria-hidden="true">
    <rect x="18" y="64" width="9" height="14" fill="#3a4a31"/>
    <rect x="33" y="64" width="9" height="14" fill="#3a4a31"/>
    <rect x="15" y="34" width="30" height="32" rx="6" fill="#4b5f3f"/>
    ${front ? `<rect x="35" y="40" width="6" height="2.5" fill="#d4a017"/><rect x="19" y="40" width="7" height="5" fill="#c8b98a"/>` : ""}
    <rect x="9" y="36" width="7" height="22" rx="3" fill="#4b5f3f"/>
    <rect x="44" y="36" width="7" height="22" rx="3" fill="#4b5f3f"/>
    <circle cx="30" cy="22" r="11" fill="#e0b48a"/>
    <path d="M18 17c0-8 24-8 24 0v-2c0-6-24-6-24 0z" fill="#4b5f3f"/>
    <rect x="17" y="13" width="26" height="5" rx="2" fill="#4b5f3f"/>
    ${face}
  </svg>`;
}

// 의장대원 (stretching: 팔을 쭉 뻗음)
function guardSvg(stretching) {
  const arms = stretching
    ? `<rect x="10" y="10" width="7" height="26" rx="3" fill="#e9e4d0" transform="rotate(-25 13 36)"/>
       <rect x="43" y="10" width="7" height="26" rx="3" fill="#e9e4d0" transform="rotate(25 47 36)"/>
       <circle cx="8" cy="9" r="3.5" fill="#fff"/>
       <circle cx="52" cy="9" r="3.5" fill="#fff"/>`
    : `<rect x="9" y="36" width="7" height="22" rx="3" fill="#e9e4d0"/>
       <rect x="44" y="36" width="7" height="22" rx="3" fill="#e9e4d0"/>
       <circle cx="12.5" cy="59" r="3.5" fill="#fff"/>
       <circle cx="47.5" cy="59" r="3.5" fill="#fff"/>`;

  return `<svg width="96" height="128" viewBox="0 0 60 80" aria-hidden="true">
    <rect x="18" y="64" width="9" height="14" fill="#1a1a1a"/>
    <rect x="33" y="64" width="9" height="14" fill="#1a1a1a"/>
    <rect x="15" y="34" width="30" height="32" rx="6" fill="#e9e4d0"/>
    <rect x="15" y="50" width="30" height="4" fill="#d4a017"/>
    ${arms}
    <circle cx="30" cy="23" r="10" fill="#e0b48a"/>
    <circle cx="26.5" cy="24" r="1.4" fill="#222"/>
    <circle cx="33.5" cy="24" r="1.4" fill="#222"/>
    <path d="M18 19a12 12 0 0 1 24 0z" fill="#fff" stroke="#cfd3d6"/>
    <rect x="16" y="18" width="28" height="3" rx="1.5" fill="#cfd3d6"/>
    ${stretching ? `<path d="M26 29q4 3 8 0" stroke="#7a3b2a" stroke-width="1.5" fill="none"/>` : `<path d="M27 29h6" stroke="#7a3b2a" stroke-width="1.5"/>`}
  </svg>`;
}


// ==================================================
// ① 몰래 스트레칭
// 간부가 뒤돌아 있을 때 꾹 눌러 스트레칭!
// 간부가 "흠흠…" 하면 곧 돌아봐요(가끔은 헛기침만 하는 속임수).
// 간부가 보고 있을 때 누르고 있으면 걸려요.
// ==================================================

function startStretch() {
  if (stretchPlaysToday() >= STRETCH.dailyLimit) return;

  checkDailyReset();
  state.daily.progress.stretch = (state.daily.progress.stretch || 0) + 1;
  save();
  render();

  showModal(`
    <h2>몰래 스트레칭</h2>
    <div class="spin-round">간부가 뒤돌아 있을 때만 꾹 누르세요!</div>
    <div class="stretch-hud">
      <span id="st-time">${STRETCH.timeLimit}초</span>
      <span id="st-warn"></span>
    </div>
    <div class="stretch-stage">
      <div class="officer" id="st-officer">${officerSvg(false)}</div>
      <div class="bubble" id="st-bubble"></div>
      <div class="guard" id="st-guard">${guardSvg(false)}</div>
    </div>
    <div class="bar-label"><span>스트레칭</span><span id="st-gauge-text">0%</span></div>
    <div class="bar"><div class="bar-fill stamina" id="st-gauge"></div></div>
    <div class="spin-msg" id="st-msg"></div>
    <button class="btn spin-btn hold-btn" id="st-btn">꾹 누르고 스트레칭</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);

  let officer = "back";       // back(뒤돌아 있음) → cue(흠흠) → front(보는 중)
  let phaseLeft = rand(1.5, 3);
  let fakeCue = false;
  let holding = false;
  let mustRelease = false;    // 걸린 뒤에는 손을 한 번 떼야 다시 스트레칭
  let gauge = 0;
  let warnings = 0;
  let timeLeft = STRETCH.timeLimit;
  let last = performance.now();
  let ended = false;
  const myBtn = $("st-btn");    // 이 게임의 버튼 (창이 바뀌면 멈추는 기준)
  let shownOfficer = null;
  let shownPose = null;

  const unbind = bindHold($("st-btn"),
    () => { holding = true; },
    () => { holding = false; mustRelease = false; }
  );

  function setOfficer(front) {
    if (shownOfficer === front) return;
    shownOfficer = front;
    $("st-officer").innerHTML = officerSvg(front);
  }

  function updateWarnings() {
    let html = "";
    for (let i = 0; i < STRETCH.maxWarnings; i++) {
      html += `<i class="${i < warnings ? "on" : ""}">경고</i>`;
    }
    $("st-warn").innerHTML = html;
  }
  updateWarnings();

  function nextPhase() {
    if (officer === "back") {
      // 곧 돌아볼 것 같은 신호 (가끔은 속임수)
      officer = "cue";
      fakeCue = Math.random() < diff("stretch", "fake");
      // 시간이 지날수록, 계급이 높을수록 신호가 짧아져요
      phaseLeft = Math.max(0.4, (0.65 - (STRETCH.timeLimit - timeLeft) * 0.015) * diff("stretch", "cue"));
      $("st-bubble").textContent = fakeCue ? "흠…" : "흠흠…!";
      $("st-bubble").className = "bubble show";
    } else if (officer === "cue") {
      $("st-bubble").className = "bubble";
      if (fakeCue) {
        officer = "back";
        phaseLeft = rand(0.8, 2.2);
      } else {
        officer = "front";
        phaseLeft = rand(1, diff("stretch", "lookLong"));
      }
    } else {
      officer = "back";
      phaseLeft = rand(1, 3);
    }
  }

  function tick(now) {
    if (ended) return;
    if (!document.body.contains(myBtn)) {   // 창이 닫히거나 바뀌었으면 멈춘다
      unbind();
      return;
    }

    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    timeLeft -= dt;
    phaseLeft -= dt;
    if (phaseLeft <= 0) nextPhase();

    setOfficer(officer === "front");

    const stretching = holding && !mustRelease;

    if (stretching && officer === "front") {
      // 걸렸다!
      warnings++;
      gauge = Math.max(0, gauge - 25);
      mustRelease = true;
      updateWarnings();
      $("st-msg").textContent = "야! 거기 뭐 하나!";
      FX.play("whistle");
      FX.shake();
      $("st-msg").className = "spin-msg miss";
      $("st-guard").classList.add("caught");
      setTimeout(() => $("st-guard") && $("st-guard").classList.remove("caught"), 500);
    } else if (stretching) {
      gauge = Math.min(100, gauge + diff("stretch", "fill") * dt);
      $("st-msg").textContent = "으아~ 시원하다";
      $("st-msg").className = "spin-msg good";
    } else if (officer !== "front") {
      $("st-msg").textContent = "";
    }
    // 상병부터: 쉬는 동안 몸이 다시 굳어요
    if (!stretching) gauge = Math.max(0, gauge - diff("stretch", "decay") * dt);

    const pose = stretching && officer !== "front";
    if (pose !== shownPose) {
      shownPose = pose;
      $("st-guard").innerHTML = guardSvg(pose);
    }
    $("st-gauge").style.width = gauge + "%";
    $("st-gauge-text").textContent = Math.floor(gauge) + "%";
    $("st-time").textContent = Math.ceil(Math.max(0, timeLeft)) + "초";

    if (gauge >= 100) return finish("win");
    if (warnings >= STRETCH.maxWarnings) return finish("caught");
    if (timeLeft <= 0) return finish("timeout");

    requestAnimationFrame(tick);
  }

  function finish(result) {
    ended = true;
    unbind();

    let title, text, reward = "", iconName, fxResult = "fail";

    if (result === "win") {
      const perfect = warnings === 0;
      const heal = stretchHeal(perfect);
      state.stamina = Math.min(maxStamina(), state.stamina + heal);
      if (state.stamina >= maxStamina()) state.lastRegen = Date.now();
      state.stats.stretchWins++;
      if (perfect) state.stats.stretchPerfect++;
      // 랭킹 점수: 완벽이면 1000점 + 남은 시간(0.1초 단위)
      recordBest("stretch", (perfect ? 1000 : 0) + Math.round(Math.max(0, timeLeft) * 10));
      const gainText = giveMiniReward("stretch", perfect ? 1 : 0.6, { heal, spirit: perfect ? 2 : 1 });
      iconName = perfect ? "star" : "check";
      title = perfect ? "완벽한 은폐!" : "스트레칭 성공";
      text = perfect ? "간부는 아무것도 눈치채지 못했어요." : "몇 번 걸릴 뻔했지만 몸이 한결 가벼워졌어요.";
      reward = gainText;
      fxResult = perfect ? "great" : "success";
    } else if (result === "caught") {
      state.stamina = Math.max(0, state.stamina - 10);
      iconName = "fail";
      title = "간부에게 걸렸다!";
      text = "\"행사 끝나고 따로 보자.\" 얼차려를 받았어요…";
      reward = "체력 -10";
      fxResult = "fail";
    } else {
      iconName = "fail";
      title = "행사 종료";
      text = "스트레칭을 다 하기 전에 행사가 끝났어요.";
    }

    trackDaily("train");
    save();
    render();

    showModal(`
      <div class="big">${icon(iconName, 64)}</div>
      <h2>${title}</h2>
      <p>${text}</p>
      ${reward ? `<p class="reward">${reward}</p>` : ""}
      <p class="help">오늘 남은 횟수 ${STRETCH.dailyLimit - stretchPlaysToday()}회</p>
      <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
    `, showPendingLevelUp);
    FX.play(fxResult);
    if (fxResult === "great") FX.confetti(50);
  }

  requestAnimationFrame(t => { last = t; tick(t); });
}


// ==================================================
// ② 총 돌리기
// 게이지가 왔다 갔다 할 때 초록 칸 안에서 누르면 성공, 금색 칸이면 완벽!
// 회차가 갈수록 칸이 좁아지고 빨라지고, 3회차부터는 칸도 움직여요.
// ==================================================

function startSpin() {
  if (state.level < SPIN.unlockLevel) return;
  if (!useStamina(SPIN.cost)) return;

  save();
  render();

  let round = 0;
  let hits = 0;
  let perfects = 0;
  let pos = 0;           // 0 ~ 100
  let dir = 1;
  let speed = 0;
  let zone = null;
  let zoneSpeed = 0;
  let zoneDir = 1;
  let running = false;
  let frameId = null;
  let lastTime = 0;
  let wobbleT = 0;

  showModal(`
    <h2>총 돌리기</h2>
    <div class="spin-round" id="spin-round"></div>
    <div class="spin-rifle" id="spin-rifle">${rifleSvg(72)}</div>
    <div class="spin-track" id="spin-track">
      <div class="spin-zone" id="spin-zone"></div>
      <div class="spin-zone perfect" id="spin-perfect"></div>
      <div class="spin-marker" id="spin-marker"></div>
    </div>
    <div class="spin-msg" id="spin-msg">초록 칸에서 누르세요!</div>
    <button class="btn spin-btn" id="spin-btn">돌려!</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const myBtn = $("spin-btn");  // 이 게임의 버튼 (창이 바뀌면 멈추는 기준)

  function placeZone() {
    const width = zone.end - zone.start;
    const pf = diff("spin", "perfect");
    zone.pStart = zone.start + width * (0.5 - pf / 2);
    zone.pEnd = zone.start + width * (0.5 + pf / 2);
    $("spin-zone").style.left = zone.start + "%";
    $("spin-zone").style.width = width + "%";
    $("spin-perfect").style.left = zone.pStart + "%";
    $("spin-perfect").style.width = (zone.pEnd - zone.pStart) + "%";
  }

  function nextRound() {
    round++;
    // 회차가 갈수록 칸이 좁아지고 빨라진다
    // 회차가 갈수록, 계급이 높을수록 칸이 좁아지고 빨라진다
    const width = Math.max(diff("spin", "widthMin"), diff("spin", "widthStart") - (round - 1) * 2);
    const start = 5 + Math.random() * (90 - width);
    zone = { start, end: start + width };
    speed = diff("spin", "speedBase") + round * diff("spin", "speedStep");   // 1초에 움직이는 칸 수(%)
    const zf = diff("spin", "zoneFrom");
    zoneSpeed = round >= zf ? (round - zf + 1) * 14 : 0;
    wobbleT = Math.random() * 6;
    zoneDir = Math.random() < 0.5 ? 1 : -1;
    dir = Math.random() < 0.5 ? 1 : -1;
    pos = dir === 1 ? 0 : 100;

    $("spin-round").textContent = `${round} / ${SPIN.rounds} 회차${zoneSpeed ? " · 칸이 움직여요!" : ""}${diff("spin", "wobble") ? " · 속도 변화!" : ""}`;
    placeZone();

    running = true;
    lastTime = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  function tick(time) {
    const marker = $("spin-marker");
    if (!running || !document.body.contains(myBtn)) {   // 창이 닫히거나 바뀌었으면 멈춘다
      running = false;
      return;
    }
    const dt = Math.min(0.05, (time - lastTime) / 1000);
    lastTime = time;

    // 상병부터: 막대 속도가 출렁여요
    wobbleT += dt;
    const wob = 1 + diff("spin", "wobble") * Math.sin(wobbleT * 5.5);
    pos += dir * speed * wob * dt;
    if (pos >= 100) { pos = 100; dir = -1; }
    if (pos <= 0)   { pos = 0;   dir = 1; }

    if (zoneSpeed) {
      const width = zone.end - zone.start;
      zone.start += zoneDir * zoneSpeed * dt;
      if (zone.start <= 3) { zone.start = 3; zoneDir = 1; }
      if (zone.start + width >= 97) { zone.start = 97 - width; zoneDir = -1; }
      zone.end = zone.start + width;
      placeZone();
    }

    marker.style.left = pos + "%";
    frameId = requestAnimationFrame(tick);
  }

  function press() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(frameId);

    const msg = $("spin-msg");
    const rifle = $("spin-rifle");

    if (pos >= zone.pStart && pos <= zone.pEnd) {
      hits++;
      perfects++;
      msg.textContent = "완벽! 착!";
      FX.play("perfect");
      msg.className = "spin-msg perfect";
    } else if (pos >= zone.start && pos <= zone.end) {
      hits++;
      msg.textContent = "성공!";
      FX.play("catch");
      msg.className = "spin-msg good";
    } else {
      msg.textContent = "놓쳤다…";
      FX.play("drop");
      FX.shake();
      msg.className = "spin-msg miss";
    }

    if (msg.className !== "spin-msg miss") {
      rifle.classList.remove("spin");
      void rifle.offsetWidth;          // 애니메이션 다시 시작
      rifle.classList.add("spin");
    }

    setTimeout(() => {
      if (!document.body.contains(myBtn)) return;   // 창이 닫히거나 바뀌었으면 멈춘다
      if (round >= SPIN.rounds) finish();
      else nextRound();
    }, 700);
  }

  function finish() {
    const score = hits + perfects;     // 완벽은 2점, 성공은 1점 (최대 10점)
    const gainText = giveMiniReward("spin", score / (SPIN.rounds * 2));
    state.stats.spins++;
    state.stats.spinBest = Math.max(state.stats.spinBest, score);
    recordBest("spin", score);
    trackDaily("train");               // 미니게임도 훈련 1회로 쳐요

    save();
    render();

    showModal(`
      <div class="big">${icon(score >= 8 ? "medalGold" : score >= 5 ? "medalSilver" : "medalBronze", 64)}</div>
      <h2>${score}점 / ${SPIN.rounds * 2}점</h2>
      <p>성공 ${hits}번 · 완벽 ${perfects}번</p>
      <p class="reward">${gainText}</p>
      <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
    `, showPendingLevelUp);
    if (score >= 8) { FX.play("great"); FX.confetti(50); }
    else FX.play(score >= 5 ? "success" : "fail");
  }

  // 손가락이 닿는 순간 바로 멈춰요 (click은 손을 뗄 때라 늦어요)
  myBtn.addEventListener("pointerdown", e => { e.preventDefault(); press(); });
  myBtn.addEventListener("contextmenu", e => e.preventDefault());
  nextRound();
}


// ==================================================
// ③ 던져잡기
// 1) 버튼을 꾹 눌러 힘을 모으고, 오른쪽 막대가 목표선에 닿을 때 손을 떼면 던져요.
// 2) 총이 빙글빙글 돌며 떨어질 때, 손 위치(초록 칸)에 오면 눌러서 잡아요.
// 회차당 높이 0~2점 + 받기 0~2점, 5회차 최대 20점.
// ==================================================

function startToss() {
  if (state.level < TOSS.unlockLevel) return;
  if (!useStamina(TOSS.cost)) return;

  save();
  render();

  showModal(`
    <h2>던져잡기</h2>
    <div class="spin-round" id="ts-round"></div>
    <div class="toss-wrap">
      <div class="toss-stage" id="ts-stage">
        <div class="toss-target" id="ts-target"><span>목표</span></div>
        <div class="toss-catch" id="ts-catch"></div>
        <div class="toss-rifle" id="ts-rifle">${rifleSvg(64)}</div>
        <div class="toss-guard">${guardSvg(false)}</div>
      </div>
      <div class="toss-power"><div id="ts-power"></div><i id="ts-power-target"></i></div>
    </div>
    <div class="spin-msg" id="ts-msg">꾹 눌러 힘 모으기 → 목표선에서 떼기!</div>
    <button class="btn spin-btn hold-btn" id="ts-btn">꾹 눌러 던지기</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);

  const STAGE_H = 300;      // 무대 높이(px)
  const HANDS_Y = 235;      // 총을 잡는 손 높이(위에서부터 px)
  const MAX_UP = 200;       // 힘 100%일 때 올라가는 높이(px)
  const GRAVITY_BASE = 650; // 떨어지는 빠르기
  const CATCH_RANGE = diff("toss", "catch");     // 이 거리 안에서 누르면 잡기 성공 (계급별)
  const PERFECT_RANGE = diff("toss", "perfect"); // 이 거리 안이면 완벽 (계급별)
  let GRAVITY = GRAVITY_BASE;

  let round = 0;
  let total = 0;
  let drops = 0;
  let phase = "ready";      // ready → charge → flight → result
  let power = 0;
  let target = 0;           // 목표 힘(%)
  let chargeRate = 0;
  let y = HANDS_Y;          // 총의 높이(위에서부터)
  let vy = 0;
  let flightTime = 0;
  let totalFlight = 0;
  let heightScore = 0;
  let last = 0;

  const rifleEl = $("ts-rifle");
  const myBtn = $("ts-btn");    // 이 게임의 버튼 (창이 바뀌면 멈추는 기준)

  function showRifle(angle) {
    rifleEl.style.top = (y - 32) + "px";
    rifleEl.style.transform = `translateX(-50%) rotate(${angle}deg)`;
  }

  function nextRound() {
    round++;
    phase = "ready";
    power = 0;
    target = Math.round(rand(35, 92));
    chargeRate = diff("toss", "charge") + round * 16;   // 회차가 갈수록 힘이 빨리 차요
    const g = diff("toss", "gravity");                 // 병장: 회차마다 떨어지는 속도가 달라요
    GRAVITY = GRAVITY_BASE * rand(g[0], g[1]);
    y = HANDS_Y;
    showRifle(-45);

    $("ts-round").textContent = `${round} / ${TOSS.rounds} 회차`;
    $("ts-target").style.top = (HANDS_Y - MAX_UP * target / 100) + "px";
    $("ts-power-target").style.bottom = target + "%";
    $("ts-power").style.height = "0%";
    $("ts-catch").style.top = (HANDS_Y - CATCH_RANGE) + "px";
    $("ts-catch").style.height = (CATCH_RANGE * 2) + "px";
    $("ts-msg").textContent = "꾹 눌러 힘 모으기 → 목표선에서 떼기!";
    $("ts-msg").className = "spin-msg";
    $("ts-btn").textContent = "꾹 눌러 던지기";
  }

  const unbind = bindHold(myBtn, onDown, onUp);

  function onDown() {
    if (phase === "ready") {
      phase = "charge";
      last = performance.now();
      requestAnimationFrame(tick);
    } else if (phase === "flight") {
      tryCatch();
    }
  }

  const hPerfect = diff("toss", "hPerfect");
  const hGood = diff("toss", "hGood");

  function onUp() {
    if (phase !== "charge") return;
    // 던지기!
    const off = Math.abs(power - target);
    heightScore = off <= hPerfect ? 2 : off <= hGood ? 1 : 0;
    const msg = heightScore === 2 ? "높이 정확!" : heightScore === 1 ? "높이 괜찮음" : power > target ? "너무 높다!" : "너무 낮다!";
    $("ts-msg").textContent = msg;
    $("ts-msg").className = "spin-msg " + (heightScore === 2 ? "perfect" : heightScore === 1 ? "good" : "miss");

    const up = Math.max(30, MAX_UP * power / 100);
    vy = -Math.sqrt(2 * GRAVITY * up);
    totalFlight = 2 * Math.sqrt(2 * up / GRAVITY);
    flightTime = 0;
    phase = "flight";
    $("ts-btn").textContent = "잡아!";
  }

  function tryCatch() {
    const dist = Math.abs(y - HANDS_Y);
    // 올라가는 중에는 못 잡아요
    if (vy < 0) return;

    let catchScore = 0;
    let text = "헛손질!";
    if (dist <= PERFECT_RANGE) { catchScore = 2; text = "착! 완벽하게 받았다"; }
    else if (dist <= CATCH_RANGE) { catchScore = 1; text = "잡았다!"; }

    if (catchScore === 0) {
      drops++;
      endRound(0, "헛손질… 총을 떨어뜨렸다!");
      return;
    }
    y = HANDS_Y;
    showRifle(-45);
    endRound(catchScore, text);
  }

  function endRound(catchScore, text) {
    phase = "result";
    const score = heightScore + catchScore;
    total += score;
    $("ts-msg").textContent = `${text} (+${score}점)`;
    $("ts-msg").className = "spin-msg " + (catchScore === 2 ? "perfect" : catchScore === 1 ? "good" : "miss");
    $("ts-btn").textContent = "…";
    if (catchScore === 2) FX.play("perfect");
    else if (catchScore === 1) FX.play("catch");
    else { FX.play("drop"); FX.shake(); }

    setTimeout(() => {
      if (!document.body.contains(myBtn)) return;   // 창이 닫히거나 바뀌었으면 멈춘다
      if (round >= TOSS.rounds) finish();
      else nextRound();
    }, 1100);
  }

  function tick(now) {
    if (!document.body.contains(myBtn)) {   // 창이 닫히거나 바뀌었으면 멈춘다
      unbind();
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (phase === "charge") {
      power = Math.min(100, power + chargeRate * dt);
      $("ts-power").style.height = power + "%";
      requestAnimationFrame(tick);
      return;
    }

    if (phase === "flight") {
      flightTime += dt;
      vy += GRAVITY * dt;
      y += vy * dt;
      // 두 바퀴 돌고 손에 돌아오면 다시 비스듬히
      const angle = -45 + 720 * Math.min(1.2, flightTime / totalFlight);
      showRifle(angle);

      if (y > HANDS_Y + CATCH_RANGE) {
        // 못 잡고 떨어뜨림
        drops++;
        y = STAGE_H - 30;
        showRifle(90);
        endRound(0, "툭… 총을 떨어뜨렸다!");
        return;
      }
      requestAnimationFrame(tick);
    }
  }

  function finish() {
    unbind();
    const gainText = giveMiniReward("toss", total / (TOSS.rounds * 4));
    state.stats.tosses++;
    state.stats.tossBest = Math.max(state.stats.tossBest, total);
    recordBest("toss", total);
    state.stats.tossDrops += drops;
    trackDaily("train");

    save();
    render();

    showModal(`
      <div class="big">${icon(total >= 16 ? "medalGold" : total >= 10 ? "medalSilver" : "medalBronze", 64)}</div>
      <h2>${total}점 / ${TOSS.rounds * 4}점</h2>
      <p>${drops ? `총을 ${drops}번 떨어뜨렸어요.` : "한 번도 떨어뜨리지 않았어요!"}</p>
      <p class="reward">${gainText}</p>
      <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
    `, showPendingLevelUp);
    if (total >= 16) { FX.play("great"); FX.confetti(50); }
    else FX.play(total >= 10 ? "success" : "fail");
  }

  nextRound();
}


// ==================================================
// ④ 개인동작 (병장): 총을 양손으로 빠르게 돌리기
// 바깥 링이 줄어들어 가운데 원에 딱 겹치는 순간 탭하면 총이 돌아가요.
// 처음엔 느리다가 점점 빨라져요. 완벽 2점, 성공 1점, 30회 최대 60점.
// 빨간 "동작 그만!"에는 누르면 안 돼요. 3번 실수하면 그 자리에서 끝나요.
// ==================================================

// practice: 연습 모드 (계급·체력 상관없이, 기록·보상 없이)
function startPersonal(practice = false) {
  if (!practice) {
    if (state.level < PERSONAL.unlockLevel) return;
    if (!useStamina(PERSONAL.cost)) return;
    save();
    render();
  }

  showModal(`
    <h2>개인동작${practice ? ` <span class="pd-practice">연습</span>` : ""}</h2>
    <div class="pd-hud">
      <span id="pd-count"></span>
      <span id="pd-miss"></span>
    </div>
    <div class="pd-stage">
      <div class="pd-move" id="pd-move">준비</div>
      <div class="pd-target"><div class="pd-rifle" id="pd-rifle">${rifleSvg(64)}</div></div>
      <div class="pd-ring" id="pd-ring"></div>
      <div class="pd-combo" id="pd-combo"></div>
    </div>
    <div class="spin-msg" id="pd-msg">링이 원에 겹칠 때 탭! 빨간 링엔 참기</div>
    <button class="btn spin-btn" id="pd-btn">돌려!</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const myBtn = $("pd-btn");

  // 박자 시각표 만들기: 간격이 점점 짧아지고, 중간중간 "동작 그만!" 속임수가 끼어들어요
  // beats: { time, gap, decoy, n(진짜 동작 번호) }
  const LEAD_IN = 1.2;                        // 시작 전 준비 시간(초)
  const beats = [];
  let t = LEAD_IN;
  let real = 0;
  let lastDecoy = false;
  while (real < PERSONAL.beats) {
    const k = PERSONAL.beats === 1 ? 1 : real / (PERSONAL.beats - 1);
    let gap = PERSONAL.startInterval - (PERSONAL.startInterval - PERSONAL.endInterval) * Math.pow(k, 0.8);
    // 후반부: 박자가 일정하지 않게 살짝 흔들려요
    if (k > 0.5) gap *= 1 + (Math.random() * 2 - 1) * PERSONAL.jitter;
    t += gap;
    const decoy = real >= PERSONAL.decoyFrom && !lastDecoy && Math.random() < PERSONAL.decoyChance;
    beats.push({ time: t, gap, decoy, n: real });
    lastDecoy = decoy;
    if (!decoy) real++;
  }

  let start = performance.now();
  let current = 0;          // 지금 판정할 박자 번호
  let score = 0;
  let perfects = 0;
  let goods = 0;
  let misses = 0;
  let combo = 0;
  let bestCombo = 0;
  let ended = false;

  function now() { return (performance.now() - start) / 1000; }

  function updateHud() {
    const n = current < beats.length ? beats[current].n + 1 : PERSONAL.beats;
    $("pd-count").textContent = `${Math.min(n, PERSONAL.beats)} / ${PERSONAL.beats}회`;
    let html = "";
    for (let i = 0; i < PERSONAL.maxMiss; i++) html += `<i class="${i < misses ? "on" : ""}">실수</i>`;
    $("pd-miss").innerHTML = html;
  }
  updateHud();

  function showMsg(text, cls) {
    const msg = $("pd-msg");
    msg.textContent = text;
    msg.className = "spin-msg " + cls;
  }

  function showCombo() {
    const el = $("pd-combo");
    el.textContent = combo >= 3 ? `${combo} 연속!` : "";
    el.classList.remove("pop");
    void el.offsetWidth;
    if (combo >= 3) el.classList.add("pop");
  }

  // 누를 때마다 가운데 원에서 총이 한 바퀴 (완벽이면 두 바퀴) 돌아요
  function spinRifle(turns) {
    const el = $("pd-rifle");
    if (!el) return;
    el.classList.remove("turn1", "turn2");
    void el.offsetWidth;
    el.classList.add(turns === 2 ? "turn2" : "turn1");
  }

  function flashStage(cls) {
    const stage = document.querySelector(".pd-stage");
    if (!stage) return;
    stage.classList.remove("hit-perfect", "hit-good", "hit-miss");
    void stage.offsetWidth;
    stage.classList.add(cls);
  }

  function miss(text) {
    misses++;
    combo = 0;
    showCombo();
    showMsg(text, "miss");
    flashStage("hit-miss");
    FX.play("drop");
    FX.shake();
    updateHud();
    if (misses >= PERSONAL.maxMiss) finish();
  }

  function advance() {
    current++;
    updateHud();
    if (current >= beats.length) setTimeout(finish, 350);
  }

  function press(e) {
    if (e) e.preventDefault();
    if (ended || current >= beats.length) return;
    const beat = beats[current];
    const diff = (now() - beat.time) * 1000;   // 음수면 빠름, 양수면 늦음
    const ad = Math.abs(diff);

    // 링이 나오기도 전(준비 중)에 누른 건 무시
    if (-diff / 1000 > beat.gap) return;

    spinRifle(!beat.decoy && ad <= PERSONAL.perfectMs ? 2 : 1);

    // "동작 그만!"인데 눌렀다
    if (beat.decoy) {
      miss("속았다! 동작 그만이었어요");
      if (!ended) advance();
      return;
    }

    if (ad <= PERSONAL.perfectMs) {
      score += 2; perfects++; combo++;
      showMsg("완벽! 착!", "perfect");
      flashStage("hit-perfect");
      FX.play("perfect");
    } else if (ad <= PERSONAL.goodMs) {
      score += 1; goods++; combo++;
      showMsg(diff < 0 ? "성공! (조금 빠름)" : "성공! (조금 늦음)", "good");
      flashStage("hit-good");
      FX.play("catch");
    } else if (diff < 0) {
      // 링이 줄어드는 중인데 너무 일찍 눌렀다
      miss("헛동작! 너무 빨라요");
      return;
    } else {
      return;   // 늦은 건 tick에서 처리
    }
    bestCombo = Math.max(bestCombo, combo);
    showCombo();
    advance();
  }

  function tick() {
    if (ended) return;
    if (!document.body.contains(myBtn)) { cleanup(); return; }   // 창이 닫히면 멈춘다
    const tt = now();

    // 판정 시간을 넘겨 버린 박자
    if (current < beats.length && (tt - beats[current].time) * 1000 > PERSONAL.goodMs) {
      if (beats[current].decoy) {
        // "동작 그만!"을 잘 참았다
        showMsg("잘 참았다!", "good");
        FX.play("success");
      } else {
        miss("늦었다!");
        if (ended) return;
      }
      advance();
      if (current >= beats.length) return;
    }

    if (current < beats.length) {
      const beat = beats[current];
      const left = beat.time - tt;                          // 박자까지 남은 시간
      const p = Math.max(0, Math.min(1, left / beat.gap));  // 1 → 0 으로 줄어듦
      const ring = $("pd-ring");
      ring.style.transform = `translate(-50%, -50%) scale(${1 + p * 1.6})`;
      ring.style.opacity = left > beat.gap ? 0 : 1;
      ring.classList.toggle("decoy", beat.decoy);
      const moveEl = $("pd-move");
      moveEl.classList.toggle("decoy", beat.decoy && tt >= LEAD_IN);
      moveEl.textContent = tt < LEAD_IN ? "준비" : beat.decoy ? "동작 그만!" : "";
    }
    requestAnimationFrame(tick);
  }

  function key(e) {
    if (e.code !== "Space" || e.repeat || !document.body.contains(myBtn)) return;
    press(e);
  }

  function cleanup() {
    document.removeEventListener("keydown", key);
  }

  function finish() {
    if (ended) return;
    ended = true;
    cleanup();

    const max = PERSONAL.beats * 2;
    const cleared = misses < PERSONAL.maxMiss;
    const summary = `${cleared ? `${PERSONAL.beats}회 완주!` : `${current < beats.length ? beats[current].n + 1 : PERSONAL.beats}번째에서 중단`} · 완벽 ${perfects} · 성공 ${goods} · 최고 ${bestCombo}연속`;

    if (practice) {
      showModal(`
        <div class="big">${icon(score >= 50 ? "medalGold" : score >= 35 ? "medalSilver" : "medalBronze", 64)}</div>
        <h2>${score}점 / ${max}점</h2>
        <p>${summary}</p>
        <p class="help">연습 모드라 기록과 보상은 남지 않아요.</p>
        <div class="modal-buttons">
          <button class="btn gray" data-close>그만하기</button>
          <button class="btn" id="pd-again">다시 하기</button>
        </div>
      `);
      document.getElementById("pd-again").addEventListener("click", () => startPersonal(true));
      if (score >= 50) { FX.play("great"); FX.confetti(60); }
      else FX.play(score >= 35 ? "success" : "fail");
      return;
    }

    const gainText = giveMiniReward("personal", score / max);
    state.stats.personals++;
    state.stats.personalBest = Math.max(state.stats.personalBest, score);
    recordBest("personal", score);
    trackDaily("train");

    save();
    render();

    showModal(`
      <div class="big">${icon(score >= 50 ? "medalGold" : score >= 35 ? "medalSilver" : "medalBronze", 64)}</div>
      <h2>${score}점 / ${max}점</h2>
      <p>${summary}</p>
      <p class="reward">${gainText}</p>
      <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
    `, showPendingLevelUp);
    if (score >= 50) { FX.play("great"); FX.confetti(60); }
    else FX.play(score >= 35 ? "success" : "fail");
  }

  myBtn.addEventListener("pointerdown", press);
  myBtn.addEventListener("contextmenu", e => e.preventDefault());
  document.addEventListener("keydown", key);
  requestAnimationFrame(tick);
}


// ==================================================
// 간부 미니게임 공통
// ==================================================

// 병사 그림 (크기와 복장 상태를 바꿀 수 있어요)
// opt: { w, stretch, hatTilt, glove(짝짝이), noBelt, boots(흰 전투화) }
function soldierSvg(opt = {}) {
  const w = opt.w || 56;
  const h = Math.round(w * 80 / 60);
  const glove = (x, y, dark) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${dark ? "#3a3a3a" : "#fff"}"/>`;
  const arms = opt.stretch
    ? `<rect x="10" y="10" width="7" height="26" rx="3" fill="#e9e4d0" transform="rotate(-25 13 36)"/>
       <rect x="43" y="10" width="7" height="26" rx="3" fill="#e9e4d0" transform="rotate(25 47 36)"/>
       ${glove(8, 9)}${glove(52, 9)}`
    : `<rect x="9" y="36" width="7" height="22" rx="3" fill="#e9e4d0"/>
       <rect x="44" y="36" width="7" height="22" rx="3" fill="#e9e4d0"/>
       ${glove(12.5, 59)}${glove(47.5, 59, opt.glove)}`;
  const hat = `<g ${opt.hatTilt ? 'transform="rotate(-22 30 19)"' : ""}>
      <path d="M18 19a12 12 0 0 1 24 0z" fill="#fff" stroke="#cfd3d6"/>
      <rect x="16" y="18" width="28" height="3" rx="1.5" fill="#cfd3d6"/>
    </g>`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 60 80" aria-hidden="true">
    <rect x="18" y="64" width="9" height="14" fill="${opt.boots ? "#e9e4d0" : "#1a1a1a"}"/>
    <rect x="33" y="64" width="9" height="14" fill="#1a1a1a"/>
    <rect x="15" y="34" width="30" height="32" rx="6" fill="#e9e4d0"/>
    ${opt.noBelt ? "" : `<rect x="15" y="50" width="30" height="4" fill="#d4a017"/>`}
    ${arms}
    <circle cx="30" cy="23" r="10" fill="#e0b48a"/>
    <circle cx="26.5" cy="24" r="1.4" fill="#222"/>
    <circle cx="33.5" cy="24" r="1.4" fill="#222"/>
    ${hat}
    ${opt.stretch ? `<path d="M26 29q4 3 8 0" stroke="#7a3b2a" stroke-width="1.5" fill="none"/>` : `<path d="M27 29h6" stroke="#7a3b2a" stroke-width="1.5"/>`}
  </svg>`;
}

// 결과 창 (간부 미니게임 공통)
function ncoResult(game, title, score, maxText, ratio, detail, statKey) {
  state.stats[statKey] = Math.max(state.stats[statKey] || 0, score);
  recordBest(game, score);
  const gainText = giveMiniReward(game, ratio);
  trackDaily("train");
  save();
  render();
  showModal(`
    <div class="big">${icon(ratio >= 0.85 ? "medalGold" : ratio >= 0.6 ? "medalSilver" : "medalBronze", 64)}</div>
    <h2>${title} ${maxText}</h2>
    <p>${detail}</p>
    <p class="reward">${gainText}</p>
    <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
  `, showPendingLevelUp);
  if (ratio >= 0.85) { FX.play("great"); FX.confetti(60); }
  else FX.play(ratio >= 0.6 ? "success" : "fail");
}


// ==================================================
// ⑤ 스트레칭 단속 (하사)
// 이번엔 내가 간부! 대열 속에서 몰래 기지개 켜는 병사를 탭해서 잡아요.
// 몸만 살짝 들썩이는 병사(속임수)나 가만히 있는 병사를 누르면 오인 단속.
// ==================================================

function startCrackdown() {
  if (state.level < CRACKDOWN.unlockLevel || !useStamina(CRACKDOWN.cost)) return;
  save();
  render();

  const step = ncoStep("crackdown");
  const COLS = 4;
  const ROWS = step >= 2 ? 4 : 3;
  const N = COLS * ROWS;

  showModal(`
    <h2>스트레칭 단속</h2>
    <div class="pd-hud"><span id="cd-time">${CRACKDOWN.time}초</span><span id="cd-score">단속 0</span></div>
    <div class="cd-grid" style="grid-template-columns: repeat(${COLS}, 1fr)">
      ${Array.from({ length: N }, (_, i) => `<button class="cd-cell" data-i="${i}">${soldierSvg({ w: ROWS === 4 ? 44 : 52 })}<i></i></button>`).join("")}
    </div>
    <div class="spin-msg" id="cd-msg">기지개 켜는 병사를 탭! 들썩이는 건 속임수</div>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const cells = [...document.querySelectorAll(".cd-cell")];
  const myGrid = document.querySelector(".cd-grid");
  const svgW = ROWS === 4 ? 44 : 52;

  // 병사 상태: idle / stretch / fidget
  const st = cells.map(() => ({ mode: "idle", until: 0 }));
  let caught = 0, wrong = 0, missed = 0, total = 0;
  let start = performance.now();
  let nextSpawn = 0.8;
  let ended = false;

  const now = () => (performance.now() - start) / 1000;

  function setMode(i, mode, dur) {
    st[i].mode = mode;
    st[i].until = now() + dur;
    cells[i].firstChild.outerHTML = soldierSvg({ w: svgW, stretch: mode === "stretch" });
    cells[i].classList.toggle("fidget", mode === "fidget");
  }

  function mark(i, text, cls) {
    const tag = cells[i].querySelector("i");
    tag.textContent = text;
    tag.className = cls;
    setTimeout(() => { if (tag) tag.className = ""; }, 600);
  }

  function updateHud() {
    $("cd-score").textContent = `단속 ${caught}${wrong ? ` · 오인 ${wrong}` : ""}`;
  }

  function spawn() {
    const free = st.map((x, i) => x.mode === "idle" ? i : -1).filter(i => i >= 0);
    if (!free.length) return;
    const i = free[Math.floor(Math.random() * free.length)];
    const t = now();
    // 일정 확률로 들썩이기 속임수
    if (Math.random() < 0.18 + step * 0.06) {
      setMode(i, "fidget", 0.5);
      return;
    }
    total++;
    const window = Math.max(0.5, 1.25 - t * 0.02 - step * 0.12);
    setMode(i, "stretch", window);
  }

  cells.forEach((cell, i) => cell.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (ended) return;
    if (st[i].mode === "stretch") {
      caught++;
      setMode(i, "idle", 0);
      mark(i, "잡았다!", "hit");
      FX.play("catch");
    } else {
      wrong++;
      mark(i, "오인!", "bad");
      FX.play("fail");
      FX.shake();
    }
    updateHud();
  }));

  function tick() {
    if (ended) return;
    if (!document.body.contains(myGrid)) return;
    const t = now();
    const left = CRACKDOWN.time - t;
    $("cd-time").textContent = Math.ceil(Math.max(0, left)) + "초";

    st.forEach((x, i) => {
      if (x.mode !== "idle" && t >= x.until) {
        if (x.mode === "stretch") {
          missed++;
          mark(i, "놓침", "miss");
        }
        setMode(i, "idle", 0);
      }
    });

    if (t >= nextSpawn) {
      spawn();
      // 시간이 지날수록 자주, 가끔 두 명이 동시에
      if (t > 10 && Math.random() < 0.25 + step * 0.1) spawn();
      nextSpawn = t + Math.max(0.45, 1.3 - t * 0.03 - step * 0.12) * (0.7 + Math.random() * 0.6);
    }

    if (left <= 0) return finish();
    requestAnimationFrame(tick);
  }

  function finish() {
    ended = true;
    const score = Math.max(0, caught - wrong);
    const ratio = total ? score / total : 0;
    ncoResult("crackdown", "단속", score, `${score}명 / ${total}명`, ratio,
      `잡음 ${caught} · 놓침 ${missed} · 오인 단속 ${wrong}`, "crackdownBest");
  }

  updateHud();
  requestAnimationFrame(tick);
}


// ==================================================
// ⑥ 구령 지휘 (중사)
// "하나 둘 셋 넷" 다음 마디에서, 표시된 박자에 예령(받들어—)과 동령(총!)을 탭!
// 둘 다 정확하면 병사들이 칼같이 일제히, 어긋나면 제각각 움직여요.
// 한 회 최대 4점 (예령 2 + 동령 2), 8회.
// 회차가 오를수록: 빨라지고 · 박자 위치가 바뀌고 · 엇박 · 가짜 구령 · 박자 외우기.
// ==================================================

const COMMAND_CALLS = [
  ["받들어", "총"], ["세워", "총"], ["앞에", "총"], ["우로 어깨", "총"],
  ["좌로 어깨", "총"], ["검사", "총"], ["받들어", "총"], ["세워", "총"]
];

function startCommand() {
  if (state.level < COMMANDO.unlockLevel || !useStamina(COMMANDO.cost)) return;
  save();
  render();

  const step = ncoStep("command");
  const BEAT_NAMES = ["하나", "둘", "셋", "넷"];
  showModal(`
    <h2>구령 지휘</h2>
    <div class="pd-hud"><span id="cm-round"></span><span id="cm-score">0점</span></div>
    <div class="cm-squad" id="cm-squad">
      ${Array.from({ length: 5 }, () => `<div class="cm-man">${soldierSvg({ w: 50 })}</div>`).join("")}
    </div>
    <div class="cm-call" id="cm-call">준비</div>
    <div class="cm-beats" id="cm-beats">
      ${Array.from({ length: 8 }, (_, i) => `<span data-b="${i}">${BEAT_NAMES[i % 4]}</span>`).join("")}
    </div>
    <div class="spin-msg" id="cm-msg">금색 박자에 맞춰 탭! (예령 → 동령)</div>
    <button class="btn spin-btn" id="cm-btn">구령!</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const myBtn = $("cm-btn");
  const dots = [...document.querySelectorAll("#cm-beats span")];
  const men = [...document.querySelectorAll(".cm-man")];

  const WINDOW = 230;   // ms
  let PERFECT = 70, GOOD = 140;
  let round = 0, total = 0, perfects = 0, roundScore = 0, fooled = 0;
  let beatGap = 0, t0 = 0, notes = [], ended = false, call = null, hideAt = 99, shown = true;

  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  // 회차별 규칙: 위치는 반박자 단위(0~7) — 홀수면 엇박("둘+" = 둘과 셋 사이)
  function roundRule(r) {
    let pairs;
    if (r === 1) pairs = [[0, 4]];
    else if (r === 2) pairs = [[0, 4], [2, 6]];
    else if (r === 3) pairs = [[0, 6], [2, 4], [0, 2], [4, 6], [2, 6]];
    else {
      pairs = [];
      for (let a = 0; a < 8; a++) for (let b = a + 2; b < 8; b++) {
        if (r >= 5 && a % 2 === 0 && b % 2 === 0) continue;   // 5회차부터 엇박 꼭 포함
        pairs.push([a, b]);
      }
    }
    return {
      pair: pick(pairs),
      decoys: r >= 7 ? 2 : r >= 4 ? 1 : 0,        // 가짜 구령(빨간 박자)
      hideAt: r >= 7 ? 2 : r >= 5 ? 4 : 99,       // 이 박자부터 표시가 사라져요 (외워서!)
      tip: r === 2 ? "박자 위치가 바뀌어요" :
           r === 3 ? "점점 빨라져요" :
           r === 4 ? "빨간 박자는 가짜 구령! 누르면 -2점" :
           r === 5 ? "엇박(+)과 박자 외우기 시작!" :
           r === 7 ? "표시가 금방 사라져요. 가짜 구령 2개!" :
           r === 8 ? "마지막 회! 칼같이!" : ""
    };
  }

  function setupRound() {
    round++;
    roundScore = 0;
    call = pick(COMMAND_CALLS);
    // 회차와 계급이 오를수록 빨라지고 판정이 엄격해져요
    beatGap = Math.max(0.34, 0.66 - (round - 1) * 0.04 - step * 0.03);
    PERFECT = Math.max(45, 72 - round * 3 - step * 3);
    GOOD = Math.max(100, 145 - round * 4 - step * 4);

    const rule = roundRule(round);
    hideAt = rule.hideAt;
    t0 = performance.now() / 1000 + 0.5;
    const at = p => t0 + (8 + p) * beatGap / 2;
    const [a, b] = rule.pair;
    notes = [
      { pos: a, time: at(a), done: false, word: call[0] + "—" },
      { pos: b, time: at(b), done: false, word: call[1] + "!" }
    ];
    // 가짜 구령: 진짜와 다른 칸에 놓아요
    const used = new Set(notes.map(n => n.pos >> 1));
    for (let k = 0; k < rule.decoys; k++) {
      const free = [0, 1, 2, 3, 4, 5, 6, 7].filter(p => !used.has(p >> 1));
      if (!free.length) break;
      const p = pick(free);
      used.add(p >> 1);
      notes.push({ pos: p, time: at(p), done: false, fake: true });
    }
    notes.sort((x, y) => x.time - y.time);

    dots.forEach((d, i) => {
      d.className = i < 4 ? "count" : "";
      d.textContent = BEAT_NAMES[i % 4];
    });
    notes.forEach(n => {
      const d = dots[4 + (n.pos >> 1)];
      d.classList.add(n.fake ? "fake" : "target");
      if (n.pos % 2) { d.classList.add("half"); d.textContent = BEAT_NAMES[n.pos >> 1] + "+"; }
    });
    shown = true;
    $("cm-round").textContent = `${round} / ${COMMANDO.rounds}회 · ${call[0]}${call[1]}`;
    $("cm-call").textContent = "준비";
    $("cm-call").className = "cm-call";
    if (rule.tip) { $("cm-msg").textContent = rule.tip; $("cm-msg").className = "spin-msg"; }
    men.forEach(m => { m.className = "cm-man"; m.style.animationDelay = ""; });
  }

  function judge(target, dt) {
    const ad = Math.abs(dt);
    const pts = ad <= PERFECT ? 2 : ad <= GOOD ? 1 : 0;
    target.done = true;
    target.pts = pts;
    roundScore += pts;
    total += pts;
    if (pts === 2) perfects++;
    $("cm-call").textContent = target.word;
    $("cm-call").className = "cm-call " + (pts === 2 ? "perfect" : pts === 1 ? "good" : "miss");
    $("cm-msg").textContent = pts === 2 ? "칼박자!" : pts === 1 ? (dt < 0 ? "조금 빠름" : "조금 늦음") : "박자 놓침!";
    $("cm-msg").className = "spin-msg " + (pts === 2 ? "perfect" : pts === 1 ? "good" : "miss");
    FX.play(pts === 2 ? "perfect" : pts === 1 ? "catch" : "drop");
    $("cm-score").textContent = `${total}점`;
  }

  function fooledBy(n) {
    // 가짜 구령에 반응: 2점 감점
    n.done = true;
    fooled++;
    const minus = Math.min(2, total);
    total -= minus;
    roundScore -= minus;
    $("cm-call").textContent = "...?";
    $("cm-call").className = "cm-call miss";
    $("cm-msg").textContent = "가짜 구령에 속았다! -2점";
    $("cm-msg").className = "spin-msg miss";
    FX.play("drop");
    FX.shake();
    $("cm-score").textContent = `${total}점`;
  }

  function squadMove() {
    // 둘 다 정확: 일제히 / 조금 어긋남: 물결 / 엉망: 제각각
    const kind = roundScore >= 4 ? "sync" : roundScore >= 2 ? "wave" : "mess";
    men.forEach((m, i) => {
      m.className = "cm-man move";
      m.style.animationDelay = kind === "sync" ? "0s" : kind === "wave" ? `${i * 0.06}s` : `${Math.random() * 0.35}s`;
      if (kind === "mess" && i === 2) m.classList.add("drop");
    });
    if (kind === "mess") FX.shake();
  }

  const realDone = () => notes.every(n => n.fake || n.done);

  function press(e) {
    if (e) e.preventDefault();
    if (ended) return;
    const t = performance.now() / 1000;
    // 가장 가까운 박자(진짜든 가짜든)에 맞춰 판정
    let best = null, bestD = Infinity;
    notes.forEach(n => {
      if (n.done) return;
      const d = Math.abs(t - n.time) * 1000;
      if (d < bestD) { bestD = d; best = n; }
    });
    if (!best) return;
    const dt = (t - best.time) * 1000;
    if (dt < -WINDOW) return;            // 너무 일찍: 무시
    if (best.fake) {
      if (bestD > GOOD) return;          // 가짜 박자 근처가 아니면 무시
      fooledBy(best);
      return;
    }
    const wasDone = realDone();
    judge(best, dt);
    if (!wasDone && realDone()) squadMove();
  }

  function tick() {
    if (ended || !document.body.contains(myBtn)) return;
    const t = performance.now() / 1000;
    const beat = Math.floor((t - t0) / beatGap);
    dots.forEach((d, i) => d.classList.toggle("now", i === beat));

    // 외우기 회차: 표시를 지워요
    if (shown && beat >= hideAt) {
      shown = false;
      dots.forEach((d, i) => {
        d.classList.remove("target", "fake", "half");
        d.textContent = BEAT_NAMES[i % 4];
      });
    }

    // 지나간 박자 처리 (진짜는 0점, 가짜는 잘 참음)
    notes.forEach(x => {
      if (!x.done && (t - x.time) * 1000 > WINDOW) {
        if (x.fake) { x.done = true; return; }
        judge(x, WINDOW + 1);
        if (realDone()) squadMove();
      }
    });

    if (beat >= 9) {
      if (round >= COMMANDO.rounds) return finish();
      setupRound();
    }
    requestAnimationFrame(tick);
  }

  function finish() {
    ended = true;
    const max = COMMANDO.rounds * 4;
    ncoResult("command", "구령", total, `${total}점 / ${max}점`, total / max,
      `칼박자 ${perfects}번 / ${COMMANDO.rounds * 2}번 · 가짜 구령에 속음 ${fooled}번`, "commandBest");
  }

  myBtn.addEventListener("pointerdown", press);
  const key = e => { if (e.code === "Space" && !e.repeat && document.body.contains(myBtn)) press(e); };
  document.addEventListener("keydown", key);
  setupRound();
  requestAnimationFrame(tick);
}


// ==================================================
// ⑦ 복장 검열 (상사)
// 사열 대열에서 복장 불량(모자 삐뚤어짐, 장갑 짝짝이, 허리띠 없음, 전투화 색)을 찾아 탭!
// 멀쩡한 병사를 지적하면 -1점, 시간 -1초. 5회.
// ==================================================

const DEFECTS = [
  { key: "hatTilt", name: "모자" },
  { key: "glove", name: "장갑" },
  { key: "noBelt", name: "허리띠" },
  { key: "boots", name: "전투화" }
];

function startInspect() {
  if (state.level < INSPECT.unlockLevel || !useStamina(INSPECT.cost)) return;
  save();
  render();

  const step = ncoStep("inspect");
  const COLS = step >= 1 ? 4 : 3;
  const ROWS = step >= 2 ? 4 : 3;
  const N = COLS * ROWS;
  const svgW = COLS === 4 ? 46 : 56;

  showModal(`
    <h2>복장 검열</h2>
    <div class="pd-hud"><span id="in-round"></span><span id="in-time"></span></div>
    <div class="cd-grid" id="in-grid" style="grid-template-columns: repeat(${COLS}, 1fr)"></div>
    <div class="spin-msg" id="in-msg">복장 불량을 모두 찾아라!</div>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const grid = $("in-grid");
  let round = 0, found = 0, wrong = 0, totalDefects = 0;
  let timeLeft = 0, last = 0, people = [], ended = false, roundOver = false;

  function setupRound() {
    round++;
    roundOver = false;
    timeLeft = Math.max(5, 9 - step * 1 - round * 0.4);
    const count = Math.min(N - 2, 2 + Math.floor(round / 2) + step);
    const idx = [...Array(N).keys()].sort(() => Math.random() - 0.5).slice(0, count);
    people = Array.from({ length: N }, (_, i) => {
      const defect = idx.includes(i) ? DEFECTS[Math.floor(Math.random() * DEFECTS.length)] : null;
      return { defect, found: false };
    });
    totalDefects += count;
    grid.innerHTML = people.map((p, i) => `
      <button class="cd-cell" data-i="${i}">${soldierSvg({ w: svgW, ...(p.defect ? { [p.defect.key]: true } : {}) })}<i></i></button>
    `).join("");
    [...grid.children].forEach((cell, i) => cell.addEventListener("pointerdown", e => {
      e.preventDefault();
      tap(i, cell);
    }));
    $("in-round").textContent = `${round} / ${INSPECT.rounds}회 · 불량 ${count}명`;
    $("in-msg").textContent = "복장 불량을 모두 찾아라!";
    $("in-msg").className = "spin-msg";
    last = performance.now();
  }

  function tap(i, cell) {
    if (ended || roundOver) return;
    const p = people[i];
    const tag = cell.querySelector("i");
    if (p.found) return;
    if (p.defect) {
      p.found = true;
      found++;
      cell.classList.add("found");
      tag.textContent = p.defect.name + " 불량!";
      tag.className = "hit stay";
      FX.play("catch");
      if (people.every(x => !x.defect || x.found)) endRound(true);
    } else {
      wrong++;
      timeLeft -= 1;
      tag.textContent = "이상 없음";
      tag.className = "bad";
      setTimeout(() => { tag.className = ""; }, 600);
      FX.play("fail");
      FX.shake();
    }
  }

  function endRound(clear) {
    roundOver = true;
    if (!clear) {
      // 못 찾은 불량 보여 주기
      people.forEach((p, i) => {
        if (p.defect && !p.found) {
          const cell = grid.children[i];
          cell.classList.add("missed");
          const tag = cell.querySelector("i");
          tag.textContent = p.defect.name;
          tag.className = "miss stay";
        }
      });
    }
    $("in-msg").textContent = clear ? "전원 적발! 이상 무!" : "시간 종료!";
    $("in-msg").className = "spin-msg " + (clear ? "perfect" : "miss");
    if (clear) FX.play("success");
    setTimeout(() => {
      if (!document.body.contains(grid)) return;
      if (round >= INSPECT.rounds) finish();
      else setupRound();
    }, 1100);
  }

  function tick(now) {
    if (ended || !document.body.contains(grid)) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!roundOver) {
      timeLeft -= dt;
      $("in-time").textContent = Math.ceil(Math.max(0, timeLeft)) + "초";
      if (timeLeft <= 0) endRound(false);
    }
    requestAnimationFrame(tick);
  }

  function finish() {
    ended = true;
    const score = Math.max(0, found - wrong);
    ncoResult("inspect", "검열", score, `${score}명 / ${totalDefects}명`, totalDefects ? score / totalDefects : 0,
      `적발 ${found} · 놓침 ${totalDefects - found} · 잘못 지적 ${wrong}`, "inspectBest");
  }

  setupRound();
  requestAnimationFrame(tick);
}


// ==================================================
// ⑧ 당직 순찰 (원사)
// 불 꺼진 생활관. 화면을 문질러 손전등을 비추고,
// 불빛 안에서 몰래 폰 하는 병사가 보이면 "잡아!" 버튼.
// 빈 곳을 단속하면 자는 병사를 깨워서 -1점.
// ==================================================

function bedSvg(phone) {
  return `<svg viewBox="0 0 80 46" width="100%" aria-hidden="true">
    <rect x="2" y="6" width="76" height="38" rx="5" fill="#3b3326"/>
    <rect x="6" y="10" width="20" height="14" rx="4" fill="#d9d2bf"/>
    <circle cx="16" cy="17" r="6.5" fill="#e0b48a"/>
    <rect x="22" y="12" width="52" height="28" rx="5" fill="#4b5f3f"/>
    <path d="M26 20h44M26 28h44" stroke="#3d4e33" stroke-width="2"/>
    ${phone ? `<rect x="22" y="12" width="9" height="13" rx="2" fill="#bfe6ff"/>
      <circle cx="22" cy="17" r="16" fill="#7cc8ff" opacity="0.35"/>` : ""}
  </svg>`;
}

function startPatrol() {
  if (state.level < PATROL.unlockLevel || !useStamina(PATROL.cost)) return;
  save();
  render();

  const COLS = 2, ROWS = 4;
  const N = COLS * ROWS;

  showModal(`
    <h2>당직 순찰</h2>
    <div class="pd-hud"><span id="pt-time">${PATROL.time}초</span><span id="pt-score">0명</span></div>
    <div class="pt-room" id="pt-room">
      <div class="pt-beds">${Array.from({ length: N }, (_, i) => `<div class="pt-bed" data-i="${i}">${bedSvg(false)}<i></i></div>`).join("")}</div>
      <div class="pt-dark" id="pt-dark"></div>
    </div>
    <div class="spin-msg" id="pt-msg">화면을 문질러 손전등! 폰 불빛이 보이면 잡아!</div>
    <button class="btn spin-btn" id="pt-btn">잡아!</button>
  `, null, { closeOnBackground: false });

  const $ = id => document.getElementById(id);
  const room = $("pt-room");
  const dark = $("pt-dark");
  const beds = [...room.querySelectorAll(".pt-bed")];
  const myBtn = $("pt-btn");
  const RADIUS = 62;

  const st = beds.map(() => ({ phone: false, until: 0 }));
  let light = { x: room.clientWidth / 2, y: room.clientHeight / 2 };
  let caught = 0, woke = 0, missed = 0, total = 0, ended = false;
  const start = performance.now();
  let nextSpawn = 1.2;
  const now = () => (performance.now() - start) / 1000;

  function drawLight() {
    dark.style.background = `radial-gradient(circle ${RADIUS + 18}px at ${light.x}px ${light.y}px,
      rgba(0,0,0,0) 0, rgba(0,0,0,0) ${RADIUS}px, rgba(4,6,12,0.95) ${RADIUS + 18}px)`;
  }

  function moveLight(e) {
    const r = room.getBoundingClientRect();
    light = { x: Math.max(0, Math.min(r.width, e.clientX - r.left)), y: Math.max(0, Math.min(r.height, e.clientY - r.top)) };
    drawLight();
  }
  room.addEventListener("pointerdown", e => { e.preventDefault(); moveLight(e); try { room.setPointerCapture(e.pointerId); } catch (err) {} });
  room.addEventListener("pointermove", e => { e.preventDefault(); moveLight(e); });

  function lit(i) {
    const rr = room.getBoundingClientRect();
    const b = beds[i].getBoundingClientRect();
    const cx = b.left - rr.left + b.width * 0.25;   // 얼굴(베개) 쪽
    const cy = b.top - rr.top + b.height * 0.4;
    return Math.hypot(cx - light.x, cy - light.y) <= RADIUS;
  }

  function setPhone(i, on, dur = 0) {
    st[i].phone = on;
    st[i].until = now() + dur;
    beds[i].firstChild.outerHTML = bedSvg(on);
  }

  function mark(i, text, cls) {
    const tag = beds[i].querySelector("i");
    tag.textContent = text;
    tag.className = cls;
    setTimeout(() => { tag.className = ""; }, 700);
  }

  function press(e) {
    if (e) e.preventDefault();
    if (ended) return;
    const hits = st.map((x, i) => x.phone && lit(i) ? i : -1).filter(i => i >= 0);
    if (hits.length) {
      hits.forEach(i => { caught++; setPhone(i, false); mark(i, "폰 압수!", "hit"); });
      FX.play("whistle");
      $("pt-msg").textContent = "현장 적발!";
      $("pt-msg").className = "spin-msg perfect";
    } else {
      woke++;
      const near = beds.findIndex((_, i) => lit(i));
      if (near >= 0) mark(near, "zzZ… 네?!", "bad");
      FX.play("fail");
      FX.shake();
      $("pt-msg").textContent = "자는 병사를 깨웠다…";
      $("pt-msg").className = "spin-msg miss";
    }
    $("pt-score").textContent = `${caught}명${woke ? ` · 깨움 ${woke}` : ""}`;
  }

  function tick() {
    if (ended || !document.body.contains(myBtn)) return;
    const t = now();
    const left = PATROL.time - t;
    $("pt-time").textContent = Math.ceil(Math.max(0, left)) + "초";

    st.forEach((x, i) => {
      if (x.phone && t >= x.until) { missed++; setPhone(i, false); }
    });

    if (t >= nextSpawn) {
      const free = st.map((x, i) => x.phone ? -1 : i).filter(i => i >= 0);
      if (free.length) {
        const i = free[Math.floor(Math.random() * free.length)];
        total++;
        setPhone(i, true, Math.max(1.1, 2.4 - t * 0.03));
      }
      nextSpawn = t + Math.max(0.7, 1.8 - t * 0.03) * (0.7 + Math.random() * 0.6);
    }

    if (left <= 0) return finish();
    requestAnimationFrame(tick);
  }

  function finish() {
    ended = true;
    const score = Math.max(0, caught - woke);
    ncoResult("patrol", "순찰", score, `${score}명 / ${total}명`, total ? score / total : 0,
      `적발 ${caught} · 놓침 ${missed} · 깨운 병사 ${woke}`, "patrolBest");
  }

  myBtn.addEventListener("pointerdown", press);
  drawLight();
  requestAnimationFrame(tick);
}
