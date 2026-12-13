// ==================================================
// 의장대 키우기 - 게임 로직
// 숫자(난이도, 보상, 가격)를 바꾸고 싶으면 아래 "게임 데이터" 부분만 고치면 돼요.
// ==================================================


// ==================================================
// 게임 데이터
// ==================================================

const MAX_LEVEL = 30;
const BASE_STAMINA = 100;
const REGEN_SECONDS = 20;          // 체력 1 회복에 걸리는 시간(초)
const DISCHARGE_XP_BONUS = 0.1;    // 전역 1번마다 경험치 +10%

// 계급: 레벨 범위와 계급장 줄 수
const RANKS = [
  { name: "이병", from: 1,  to: 5,  bars: 1 },
  { name: "일병", from: 6,  to: 10, bars: 2 },
  { name: "상병", from: 11, to: 20, bars: 3 },
  { name: "병장", from: 21, to: 30, bars: 4 }
];

// 다음 레벨까지 필요한 경험치
function xpNeeded(level) {
  return level * 80;
}

// 기본 훈련
const TRAININGS = [
  {
    id: "drill", icon: "🎖️", name: "제식 훈련",
    desc: "차렷, 열중쉬어, 받들어총! 제식 +1",
    cost: 10, gain: { drill: 1 }
  },
  {
    id: "fitness", icon: "🏃", name: "체력 단련",
    desc: "연병장 3바퀴. 최대 체력 +3",
    cost: 10, gain: { staminaBonus: 3 }
  },
  {
    id: "mind", icon: "📖", name: "정신 교육",
    desc: "의장대의 전통과 명예. 정신력 +1",
    cost: 10, gain: { spirit: 1 }
  }
];

// 총 돌리기 미니게임
const SPIN = {
  unlockLevel: 6,      // 일병부터
  cost: 15,
  rounds: 5
};

// 행사: diff(난이도)가 행사력보다 높을수록 실패하기 쉬워요
const EVENTS = [
  { id: "open",     icon: "🏳️", name: "부대 개방 행사",    level: 1,  diff: 12,  cost: 15, xp: 30,  points: 20 },
  { id: "farewell", icon: "🎓", name: "전역식 의장",       level: 3,  diff: 20,  cost: 20, xp: 55,  points: 35 },
  { id: "division", icon: "🚩", name: "사단 창설 기념식",   level: 6,  diff: 35,  cost: 25, xp: 100, points: 60 },
  { id: "memorial", icon: "🕯️", name: "현충일 추념식",     level: 11, diff: 60,  cost: 30, xp: 180, points: 100 },
  { id: "armedday", icon: "🎆", name: "국군의 날 시가행진", level: 16, diff: 90,  cost: 35, xp: 280, points: 150 },
  { id: "state",    icon: "🤝", name: "국빈 환영 행사",     level: 21, diff: 130, cost: 40, xp: 420, points: 230 }
];

// 보급: 장비는 한 번 사면 계속 효과가 있어요
const ITEMS = [
  { id: "boots",   icon: "👞", name: "광택 군화",     level: 1,  price: 80,   bonus: { drill: 3 } },
  { id: "gloves",  icon: "🧤", name: "흰 장갑",       level: 3,  price: 150,  bonus: { drill: 5 } },
  { id: "cap",     icon: "🎩", name: "행사모",        level: 6,  price: 300,  bonus: { spirit: 8 } },
  { id: "helmet",  icon: "⛑️", name: "백철모",        level: 11, price: 600,  bonus: { drill: 12 } },
  { id: "patch",   icon: "🐯", name: "호랑이 마크 휘장", level: 11, price: 700, bonus: { staminaBonus: 30 } },
  { id: "sword",   icon: "🗡️", name: "예도",          level: 16, price: 1000, bonus: { drill: 15, spirit: 10 } },
  { id: "rifle",   icon: "✨", name: "크롬 의장 소총", level: 21, price: 1800, bonus: { drill: 25 } }
];

// 보급: 소모품은 살 때마다 바로 체력을 채워요
const CONSUMABLES = [
  { id: "dumpling", icon: "🥟", name: "PX 냉동만두", price: 30, stamina: 15 },
  { id: "ration",   icon: "🍱", name: "전투식량",    price: 50, stamina: 30 }
];

// 의장용 소총 그림 (이모지 🔫는 폰에서 물총으로 보여서 직접 그림)
function rifleSvg(size = 30) {
  return `<svg class="rifle-svg" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <g transform="rotate(-45 32 32)">
      <rect x="2" y="29" width="14" height="8" rx="2" fill="#8b5a2b"/>
      <rect x="14" y="29" width="24" height="5" rx="1" fill="#8b5a2b"/>
      <rect x="16" y="27" width="26" height="3" fill="#cfd3d6"/>
      <rect x="40" y="28" width="16" height="2" fill="#cfd3d6"/>
      <polygon points="56,27 63,29 56,31" fill="#e9e4d0"/>
      <rect x="24" y="34" width="3" height="5" fill="#cfd3d6"/>
    </g>
  </svg>`;
}

const BONUS_NAMES ={ drill: "제식", spirit: "정신력", staminaBonus: "최대 체력" };


// ==================================================
// 게임 상태 (이게 통째로 저장돼요)
// ==================================================

function newState(name = "", discharges = 0) {
  const now = Date.now();
  return {
    version: 1,
    name,
    level: 1,
    xp: 0,
    points: 0,
    stamina: BASE_STAMINA,
    staminaBonus: 0,
    drill: 5,
    spirit: 5,
    items: {},
    discharges,
    createdAt: now,
    lastRegen: now,
    stats: {
      trainings: 0,
      spins: 0,
      spinBest: 0,
      events: 0,
      success: 0,
      great: 0,
      pointsEarned: 0
    }
  };
}

// 저장된 데이터나 저장 코드가 이상해도 게임이 깨지지 않게 정리
function cleanState(raw) {
  const base = newState();
  if (!raw || typeof raw !== "object") return base;

  const num = (v, def, min = 0, max = Infinity) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };

  const s = {
    ...base,
    name: typeof raw.name === "string" ? raw.name.slice(0, 12) : "",
    level: Math.floor(num(raw.level, 1, 1, MAX_LEVEL)),
    xp: num(raw.xp, 0),
    points: Math.floor(num(raw.points, 0)),
    stamina: num(raw.stamina, BASE_STAMINA),
    staminaBonus: num(raw.staminaBonus, 0),
    drill: num(raw.drill, 5),
    spirit: num(raw.spirit, 5),
    discharges: Math.floor(num(raw.discharges, 0)),
    createdAt: num(raw.createdAt, base.createdAt),
    lastRegen: num(raw.lastRegen, base.lastRegen, 0, Date.now()),
    items: {},
    stats: { ...base.stats }
  };

  if (raw.items && typeof raw.items === "object") {
    ITEMS.forEach(item => {
      if (raw.items[item.id]) s.items[item.id] = true;
    });
  }

  if (raw.stats && typeof raw.stats === "object") {
    Object.keys(base.stats).forEach(key => {
      s.stats[key] = Math.floor(num(raw.stats[key], 0));
    });
  }

  return s;
}

let state = cleanState(GameSave.load());


// ==================================================
// 계산 도우미
// ==================================================

function getRank(level = state.level) {
  return RANKS.find(r => level >= r.from && level <= r.to) || RANKS[RANKS.length - 1];
}

function itemBonus(key) {
  return ITEMS
    .filter(item => state.items[item.id])
    .reduce((sum, item) => sum + (item.bonus[key] || 0), 0);
}

function maxStamina() {
  return BASE_STAMINA + state.staminaBonus + itemBonus("staminaBonus");
}

function totalDrill() {
  return state.drill + itemBonus("drill");
}

function totalSpirit() {
  return state.spirit + itemBonus("spirit");
}

// 행사력 = 제식×2 + 정신력
function eventPower() {
  return totalDrill() * 2 + totalSpirit();
}

// 행사 성공 확률 (10% ~ 97%)
function successChance(ev) {
  const power = eventPower();
  const chance = 0.75 + ((power - ev.diff) / ev.diff) * 0.5;
  return Math.min(0.97, Math.max(0.1, chance));
}

// 성공했을 때 대성공(보상 2배)이 나올 확률
function greatChance() {
  return Math.min(0.35, totalSpirit() * 0.005);
}

function percent(x) {
  return Math.round(x * 100) + "%";
}

function bonusPercent(discharges) {
  return Math.round(discharges * DISCHARGE_XP_BONUS * 100);
}

function isMaxLevel() {
  return state.level >= MAX_LEVEL;
}


// ==================================================
// 저장
// ==================================================

function save() {
  GameSave.save(state);
}


// ==================================================
// 체력 회복 (앱을 꺼 둔 동안에도 회복돼요)
// ==================================================

function regenStamina() {
  const max = maxStamina();
  const now = Date.now();

  if (state.stamina >= max) {
    state.stamina = Math.min(state.stamina, max);
    state.lastRegen = now;
    return false;
  }

  const gained = Math.floor((now - state.lastRegen) / (REGEN_SECONDS * 1000));
  if (gained <= 0) return false;

  state.stamina = Math.min(max, state.stamina + gained);
  state.lastRegen = state.stamina >= max ? now : state.lastRegen + gained * REGEN_SECONDS * 1000;
  return true;
}

function useStamina(cost) {
  regenStamina();
  if (state.stamina < cost) {
    toast(`체력이 부족해요 (필요 ${cost})`);
    return false;
  }
  // 체력이 꽉 찬 상태에서 쓰면 그때부터 회복 시간을 잰다
  if (state.stamina >= maxStamina()) state.lastRegen = Date.now();
  state.stamina -= cost;
  return true;
}

function regenText() {
  const max = maxStamina();
  if (state.stamina >= max) return "체력이 가득 찼어요";

  const perPoint = REGEN_SECONDS * 1000;
  const sinceLast = Date.now() - state.lastRegen;
  const nextIn = Math.max(0, Math.ceil((perPoint - sinceLast) / 1000));
  const fullIn = (max - state.stamina - 1) * REGEN_SECONDS + nextIn;
  const min = Math.floor(fullIn / 60);
  const sec = fullIn % 60;

  return `${nextIn}초 뒤 +1 · 가득 차기까지 ${min > 0 ? min + "분 " : ""}${sec}초`;
}


// ==================================================
// 경험치와 진급
// ==================================================

function addXp(amount) {
  if (isMaxLevel()) return 0;

  const bonus = 1 + state.discharges * DISCHARGE_XP_BONUS;
  const gained = Math.round(amount * bonus);
  const oldLevel = state.level;
  const oldRank = getRank().name;

  state.xp += gained;

  while (!isMaxLevel() && state.xp >= xpNeeded(state.level)) {
    state.xp -= xpNeeded(state.level);
    state.level++;
  }

  if (isMaxLevel()) state.xp = 0;

  if (state.level > oldLevel) {
    // 레벨이 오르면 체력을 꽉 채워 준다
    state.stamina = maxStamina();
    state.lastRegen = Date.now();

    const newRank = getRank().name;
    if (newRank !== oldRank) {
      pendingPromotion = newRank;
    } else {
      pendingLevelUp = state.level;
    }
  }

  return gained;
}

let pendingPromotion = null;
let pendingLevelUp = null;

// 결과 팝업을 닫은 뒤에 진급/레벨업 알림을 보여 준다
function showPendingLevelUp() {
  if (pendingPromotion) {
    const rank = pendingPromotion;
    pendingPromotion = null;
    pendingLevelUp = null;
    showModal(`
      <div class="big">🎉</div>
      <h2>${rank} 진급!</h2>
      <p>${escapeHtml(state.name)} ${rank}, 진급을 축하합니다!</p>
      <p>Lv.${state.level} · 체력이 모두 회복됐어요</p>
      ${isMaxLevel() ? "<p class='reward'>최고 레벨 달성! 기록 탭에서 전역할 수 있어요</p>" : ""}
      <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
    `);
    return true;
  }

  if (pendingLevelUp) {
    pendingLevelUp = null;
    toast(`⬆️ Lv.${state.level} 달성! 체력 회복`);
  }
  return false;
}


// ==================================================
// 행동: 훈련
// ==================================================

function doTraining(id) {
  const t = TRAININGS.find(x => x.id === id);
  if (!t || !useStamina(t.cost)) return;

  Object.entries(t.gain).forEach(([key, value]) => {
    state[key] += value;
  });

  state.stats.trainings++;
  const xp = addXp(10 + state.level * 2);

  save();
  render();

  if (!showPendingLevelUp()) {
    toast(`${t.icon} ${t.name} 완료! 경험치 +${xp}`);
  }
}


// ==================================================
// 행동: 행사 출동
// ==================================================

function doEvent(id) {
  const ev = EVENTS.find(x => x.id === id);
  if (!ev || state.level < ev.level || !useStamina(ev.cost)) return;

  const chance = successChance(ev);
  const success = Math.random() < chance;
  const great = success && Math.random() < greatChance();

  let xp, points, title, emoji, text;

  if (great) {
    xp = ev.xp * 2;
    points = ev.points * 2;
    emoji = "🌟";
    title = "대성공!";
    text = "한 치의 흐트러짐도 없는 완벽한 의장! 관람객들의 박수가 쏟아졌어요.";
  } else if (success) {
    xp = ev.xp;
    points = ev.points;
    emoji = "✅";
    title = "성공";
    text = "실수 없이 행사를 마쳤어요. 수고했습니다!";
  } else {
    xp = Math.round(ev.xp * 0.3);
    points = 0;
    emoji = "😓";
    title = "실패…";
    text = "발이 엇갈렸어요. 훈련을 더 하고 다시 도전해 봐요.";
  }

  state.stats.events++;
  if (success) state.stats.success++;
  if (great) state.stats.great++;

  state.points += points;
  state.stats.pointsEarned += points;
  const gainedXp = addXp(xp);

  save();
  render();

  showModal(`
    <div class="big">${emoji}</div>
    <h2>${ev.name} ${title}</h2>
    <p>${text}</p>
    <p class="reward">경험치 +${gainedXp}${points ? ` · 포상점수 +${points}` : ""}</p>
    <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
  `, showPendingLevelUp);
}


// ==================================================
// 행동: 보급
// ==================================================

function buyItem(id) {
  const item = ITEMS.find(x => x.id === id);
  if (!item || state.items[id] || state.level < item.level) return;

  if (state.points < item.price) {
    toast("포상점수가 부족해요");
    return;
  }

  state.points -= item.price;
  state.items[id] = true;

  save();
  render();
  toast(`${item.icon} ${item.name} 지급 완료!`);
}

function buyConsumable(id) {
  const c = CONSUMABLES.find(x => x.id === id);
  if (!c) return;

  regenStamina();

  if (state.stamina >= maxStamina()) {
    toast("체력이 이미 가득 찼어요");
    return;
  }

  if (state.points < c.price) {
    toast("포상점수가 부족해요");
    return;
  }

  state.points -= c.price;
  state.stamina = Math.min(maxStamina(), state.stamina + c.stamina);
  if (state.stamina >= maxStamina()) state.lastRegen = Date.now();

  save();
  render();
  toast(`${c.icon} 냠냠! 체력 +${c.stamina}`);
}


// ==================================================
// 미니게임: 총 돌리기
// 게이지가 왔다 갔다 할 때 초록 칸 안에서 누르면 성공, 금색 칸이면 완벽!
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
  let running = false;
  let frameId = null;
  let lastTime = 0;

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

  function nextRound() {
    round++;
    // 라운드가 갈수록 칸이 좁아지고 빨라진다
    const width = Math.max(10, 26 - round * 3);
    const start = 5 + Math.random() * (90 - width);
    zone = { start, end: start + width, pStart: start + width * 0.35, pEnd: start + width * 0.65 };
    speed = 70 + round * 18 + state.level * 1.5;   // 1초에 움직이는 칸 수(%)
    pos = 0;
    dir = 1;

    $("spin-round").textContent = `${round} / ${SPIN.rounds} 회차`;
    $("spin-zone").style.left = zone.start + "%";
    $("spin-zone").style.width = (zone.end - zone.start) + "%";
    $("spin-perfect").style.left = zone.pStart + "%";
    $("spin-perfect").style.width = (zone.pEnd - zone.pStart) + "%";

    running = true;
    lastTime = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  function tick(time) {
    const marker = $("spin-marker");
    if (!running || !marker) {   // 팝업이 닫혔으면 멈춘다
      running = false;
      return;
    }
    const dt = (time - lastTime) / 1000;
    lastTime = time;

    pos += dir * speed * dt;
    if (pos >= 100) { pos = 100; dir = -1; }
    if (pos <= 0)   { pos = 0;   dir = 1; }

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
      msg.className = "spin-msg perfect";
    } else if (pos >= zone.start && pos <= zone.end) {
      hits++;
      msg.textContent = "성공!";
      msg.className = "spin-msg good";
    } else {
      msg.textContent = "놓쳤다…";
      msg.className = "spin-msg miss";
    }

    if (msg.className !== "spin-msg miss") {
      rifle.classList.remove("spin");
      void rifle.offsetWidth;          // 애니메이션 다시 시작
      rifle.classList.add("spin");
    }

    setTimeout(() => {
      if (!$("spin-btn")) return;      // 팝업이 닫혔으면 멈춘다
      if (round >= SPIN.rounds) finish();
      else nextRound();
    }, 700);
  }

  function finish() {
    const score = hits + perfects;     // 완벽은 2점, 성공은 1점 (최대 10점)
    const xp = addXp(score * (6 + state.level));
    const drillGain = Math.floor(hits / 2);
    const spiritGain = perfects === SPIN.rounds ? 2 : 0;

    state.drill += drillGain;
    state.spirit += spiritGain;
    state.stats.spins++;
    state.stats.spinBest = Math.max(state.stats.spinBest, score);

    save();
    render();

    const gains = [`경험치 +${xp}`];
    if (drillGain) gains.push(`제식 +${drillGain}`);
    if (spiritGain) gains.push(`정신력 +${spiritGain}`);

    showModal(`
      <div class="big">${score >= 8 ? "🏅" : score >= 4 ? "👍" : "😅"}</div>
      <h2>${score}점 / ${SPIN.rounds * 2}점</h2>
      <p>성공 ${hits}번 · 완벽 ${perfects}번</p>
      <p class="reward">${gains.join(" · ")}</p>
      <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
    `, showPendingLevelUp);
  }

  $("spin-btn").addEventListener("click", press);
  nextRound();
}


// ==================================================
// 전역 (최고 레벨에서 처음부터 다시, 대신 경험치 보너스)
// ==================================================

function discharge() {
  if (!isMaxLevel()) return;

  confirmModal(
    "🎖️ 전역하시겠어요?",
    `이병부터 다시 시작해요. 장비와 포상점수는 반납하지만,<br>
     <b class="reward">다음 복무부터 경험치 +${bonusPercent(state.discharges + 1)}%</b> 보너스를 받아요.`,
    "전역하기",
    () => {
      const keptStats = { ...state.stats };
      state = newState(state.name, state.discharges + 1);
      state.stats = keptStats;   // 복무 기록은 이어서 유지
      save();
      render();
      showModal(`
        <div class="big">🫡</div>
        <h2>전역을 축하합니다!</h2>
        <p>${escapeHtml(state.name)} 님, 그동안 수고 많으셨습니다.</p>
        <p class="reward">${state.discharges}번째 전역 · 경험치 +${bonusPercent(state.discharges)}%</p>
        <p>다시 이병으로 재입대합니다!</p>
        <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
      `);
    }
  );
}


// ==================================================
// 저장 코드 / 초기화
// ==================================================

function showExportCode() {
  regenStamina();
  const code = GameSave.exportCode(state);

  showModal(`
    <h2>📤 저장 코드</h2>
    <p class="help">아래 코드를 복사해서 메모장이나 카톡 나와의 채팅에 보관하세요.
      다른 기기에서 <b>저장 코드 불러오기</b>에 붙여넣으면 이어서 할 수 있어요.</p>
    <textarea id="export-code" readonly>${code}</textarea>
    <div class="modal-buttons">
      <button class="btn gray" data-close>닫기</button>
      <button class="btn" id="copy-code">복사하기</button>
    </div>
  `);

  const box = document.getElementById("export-code");
  box.addEventListener("focus", () => box.select());

  document.getElementById("copy-code").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast("복사했어요!");
    } catch (err) {
      // 복사 기능이 막힌 브라우저라면 직접 길게 눌러 복사
      box.focus();
      box.select();
      toast("코드를 길게 눌러서 복사해 주세요");
    }
  });
}

function showImportCode() {
  showModal(`
    <h2>📥 저장 코드 불러오기</h2>
    <p class="help">지금 진행 상황은 <b>사라지고</b> 붙여넣은 코드의 진행 상황으로 바뀌어요.</p>
    <textarea id="import-code" placeholder="HG1. 으로 시작하는 코드를 붙여넣으세요"></textarea>
    <div class="spin-msg miss" id="import-error"></div>
    <div class="modal-buttons">
      <button class="btn gray" data-close>취소</button>
      <button class="btn" id="do-import">불러오기</button>
    </div>
  `);

  document.getElementById("do-import").addEventListener("click", () => {
    const code = document.getElementById("import-code").value.trim();
    const error = document.getElementById("import-error");

    if (!code) {
      error.textContent = "코드를 붙여넣어 주세요.";
      return;
    }

    try {
      state = cleanState(GameSave.importCode(code));
      regenStamina();
      save();
      render();
      closeModal();
      toast(`✅ ${state.name || "용사"} ${getRank().name} Lv.${state.level} 불러오기 완료!`);
    } catch (err) {
      error.textContent = err.message;
    }
  });
}

function resetGame() {
  confirmModal(
    "⚠️ 처음부터 다시 할까요?",
    "이 기기에 저장된 진행 상황이 모두 지워지고 되돌릴 수 없어요.<br>혹시 모르니 먼저 저장 코드를 복사해 두세요.",
    "모두 지우기",
    () => {
      GameSave.clear();
      state = newState();
      render();
      askName();
    },
    true
  );
}


// ==================================================
// 화면 그리기
// ==================================================

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function bonusText(bonus) {
  return Object.entries(bonus).map(([k, v]) => `${BONUS_NAMES[k]} +${v}`).join(", ");
}

function render() {
  renderStatus();
  renderTrain();
  renderEvents();
  renderShop();
  renderRecord();
}

function renderStatus() {
  const rank = getRank();
  const max = maxStamina();
  const need = xpNeeded(state.level);

  const insignia = document.getElementById("insignia");
  insignia.className = "insignia";
  insignia.innerHTML = "<span></span>".repeat(rank.bars);

  document.getElementById("rank").textContent = rank.name;
  document.getElementById("name").textContent = state.name;
  document.getElementById("level").textContent = state.level;
  document.getElementById("points").textContent = state.points.toLocaleString();

  document.getElementById("xp-text").textContent =
    isMaxLevel() ? "MAX" : `${Math.floor(state.xp)} / ${need}`;
  document.getElementById("xp-bar").style.width =
    isMaxLevel() ? "100%" : (state.xp / need * 100) + "%";

  document.getElementById("stamina-text").textContent = `${Math.floor(state.stamina)} / ${max}`;
  document.getElementById("stamina-bar").style.width = (state.stamina / max * 100) + "%";
  document.getElementById("regen-text").textContent = regenText();

  document.getElementById("stat-drill").textContent = totalDrill();
  document.getElementById("stat-spirit").textContent = totalSpirit();
  document.getElementById("stat-power").textContent = eventPower();
}

function renderTrain() {
  const spinLocked = state.level < SPIN.unlockLevel;

  let html = `<div class="section-title">기본 훈련 · 체력 10 · 경험치 +${10 + state.level * 2}</div>`;

  html += TRAININGS.map(t => `
    <div class="action">
      <div class="icon">${t.icon}</div>
      <div class="info">
        <div class="title">${t.name}</div>
        <div class="desc">${t.desc}</div>
      </div>
      <button class="btn" data-train="${t.id}" ${state.stamina < t.cost ? "disabled" : ""}>훈련</button>
    </div>
  `).join("");

  html += `
    <div class="section-title">특별 훈련</div>
    <div class="action ${spinLocked ? "locked" : ""}">
      <div class="icon">${rifleSvg(30)}</div>
      <div class="info">
        <div class="title">총 돌리기 ${spinLocked ? "🔒" : ""}</div>
        <div class="desc">
          ${spinLocked
            ? "일병 진급(Lv.6) 시 해금"
            : `타이밍 맞춰 탭! 체력 ${SPIN.cost} · 최고 ${state.stats.spinBest}점`}
        </div>
      </div>
      <button class="btn" data-spin ${spinLocked || state.stamina < SPIN.cost ? "disabled" : ""}>시작</button>
    </div>
  `;

  document.getElementById("panel-train").innerHTML = html;
}

function renderEvents() {
  let html = `<div class="section-title">내 행사력 ${eventPower()} (제식×2 + 정신력) · 대성공 확률 ${percent(greatChance())}</div>`;

  html += EVENTS.map(ev => {
    const locked = state.level < ev.level;
    return `
      <div class="action ${locked ? "locked" : ""}">
        <div class="icon">${ev.icon}</div>
        <div class="info">
          <div class="title">${ev.name} ${locked ? "🔒" : ""}</div>
          <div class="desc">
            ${locked
              ? `Lv.${ev.level} (${getRank(ev.level).name}) 부터 출동 가능`
              : `난이도 ${ev.diff} · 성공 <span class="chance">${percent(successChance(ev))}</span><br>
                 체력 ${ev.cost} · 경험치 ${ev.xp} · 포상 ${ev.points}점`}
          </div>
        </div>
        <button class="btn" data-event="${ev.id}" ${locked || state.stamina < ev.cost ? "disabled" : ""}>출동</button>
      </div>
    `;
  }).join("");

  document.getElementById("panel-event").innerHTML = html;
}

function renderShop() {
  let html = `<div class="section-title">장비 (한 번 사면 계속 적용) · 보유 ${state.points.toLocaleString()}점</div>`;

  html += ITEMS.map(item => {
    const owned = state.items[item.id];
    const locked = state.level < item.level;
    let button;

    if (owned) button = `<button class="btn gray" disabled>보유</button>`;
    else if (locked) button = `<button class="btn" disabled>Lv.${item.level}</button>`;
    else button = `<button class="btn" data-buy="${item.id}" ${state.points < item.price ? "disabled" : ""}>${item.price}점</button>`;

    return `
      <div class="action ${locked && !owned ? "locked" : ""}">
        <div class="icon">${item.icon}</div>
        <div class="info">
          <div class="title">${item.name}</div>
          <div class="desc">${bonusText(item.bonus)}</div>
        </div>
        ${button}
      </div>
    `;
  }).join("");

  html += `<div class="section-title">PX (바로 체력 회복)</div>`;

  html += CONSUMABLES.map(c => `
    <div class="action">
      <div class="icon">${c.icon}</div>
      <div class="info">
        <div class="title">${c.name}</div>
        <div class="desc">체력 +${c.stamina}</div>
      </div>
      <button class="btn" data-consume="${c.id}" ${state.points < c.price ? "disabled" : ""}>${c.price}점</button>
    </div>
  `).join("");

  document.getElementById("panel-shop").innerHTML = html;
}

function renderRecord() {
  const s = state.stats;
  const days = Math.floor((Date.now() - state.createdAt) / 86400000) + 1;
  const successRate = s.events ? percent(s.success / s.events) : "-";
  const bonus = bonusPercent(state.discharges);

  const box = (label, value) =>
    `<div><span class="stat-label">${label}</span><b>${value}</b></div>`;

  let html = `
    <div class="section-title">복무 기록</div>
    <div class="records">
      ${box("📅 복무일", days + "일째")}
      ${box("🎖️ 전역 횟수", state.discharges + "회" + (bonus ? ` (경험치 +${bonus}%)` : ""))}
      ${box("🏋️ 훈련", s.trainings + "회")}
      ${box("🎯 총 돌리기 최고", s.spinBest + "점")}
      ${box("🚩 행사 출동", s.events + "회")}
      ${box("✅ 행사 성공률", successRate)}
      ${box("🌟 대성공", s.great + "회")}
      ${box("🏅 누적 포상점수", s.pointsEarned.toLocaleString() + "점")}
    </div>
  `;

  if (isMaxLevel()) {
    html += `
      <div class="section-title">전역</div>
      <div class="card">
        <p class="help">최고 레벨을 달성했어요! 전역하면 이병부터 다시 시작하는 대신
          다음 복무 동안 경험치를 더 받아요.</p>
        <button class="btn wide" data-discharge>🫡 전역하기</button>
      </div>
    `;
  }

  html += `
    <div class="section-title">저장</div>
    <div class="card">
      <p class="help">진행 상황은 <b>이 기기의 이 브라우저</b>에 자동으로 저장돼요.
        폰을 바꾸거나 다른 브라우저로 옮길 때는 저장 코드를 복사해서 옮기세요.</p>
      <button class="btn wide" data-export>📤 저장 코드 복사</button>
      <button class="btn wide gray" data-import>📥 저장 코드 불러오기</button>
      <button class="btn wide gray" data-rename>✏️ 이름 바꾸기</button>
      <button class="btn wide red" data-reset>처음부터 다시 하기</button>
    </div>
  `;

  document.getElementById("panel-record").innerHTML = html;
}


// ==================================================
// 팝업과 알림
// ==================================================

const modalBg = document.getElementById("modal-bg");
const modalBox = document.getElementById("modal");
let onModalClose = null;
let modalCloseOnBg = true;

function showModal(html, onClose = null, options = {}) {
  modalBox.innerHTML = html;
  onModalClose = onClose;
  modalCloseOnBg = options.closeOnBackground !== false;
  modalBg.classList.add("show");
}

function closeModal() {
  modalBg.classList.remove("show");
  modalBox.innerHTML = "";
  const callback = onModalClose;
  onModalClose = null;
  if (callback) callback();
}

function confirmModal(title, text, okLabel, onOk, danger = false) {
  showModal(`
    <h2>${title}</h2>
    <p>${text}</p>
    <div class="modal-buttons">
      <button class="btn gray" data-close>취소</button>
      <button class="btn ${danger ? "red" : ""}" id="confirm-ok">${okLabel}</button>
    </div>
  `);
  document.getElementById("confirm-ok").addEventListener("click", () => {
    closeModal();
    onOk();
  });
}

modalBg.addEventListener("click", e => {
  if (e.target.closest("[data-close]")) closeModal();
  else if (e.target === modalBg && modalCloseOnBg) closeModal();
});

let toastTimer = null;

function toast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}


// ==================================================
// 이름 정하기 (처음 시작할 때)
// ==================================================

function askName(isRename = false) {
  showModal(`
    <div class="big">🐯</div>
    <h2>${isRename ? "이름 바꾸기" : "의장대 입대를 환영합니다!"}</h2>
    <p>${isRename ? "새 이름을 입력하세요." : "이병으로 시작해서 병장까지 진급해 보세요.<br>이름을 알려 주세요."}</p>
    <input type="text" id="name-input" maxlength="12" placeholder="예: 홍길동" value="${escapeHtml(state.name)}">
    <div class="modal-buttons"><button class="btn" id="name-ok">${isRename ? "바꾸기" : "입대하기"}</button></div>
  `, null, { closeOnBackground: isRename });

  const input = document.getElementById("name-input");
  const ok = () => {
    const name = input.value.trim().slice(0, 12);
    if (!name) {
      input.focus();
      return;
    }
    state.name = name;
    save();
    render();
    closeModal();
    if (!isRename) toast(`충성! ${name} 이병, 입대를 환영합니다`);
  };

  document.getElementById("name-ok").addEventListener("click", ok);
  input.addEventListener("keydown", e => { if (e.key === "Enter") ok(); });
  setTimeout(() => input.focus(), 50);
}


// ==================================================
// 버튼 연결
// ==================================================

document.querySelectorAll(".gtab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".gtab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("panel-" + tab.dataset.panel).classList.add("active");
  });
});

// 패널 안의 버튼은 다시 그려지므로 한 곳에서 처리
document.querySelector(".container").addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn || btn.disabled) return;
  const d = btn.dataset;

  if (d.train) doTraining(d.train);
  else if (d.event) doEvent(d.event);
  else if (d.buy) buyItem(d.buy);
  else if (d.consume) buyConsumable(d.consume);
  else if ("spin" in d) startSpin();
  else if ("discharge" in d) discharge();
  else if ("export" in d) showExportCode();
  else if ("import" in d) showImportCode();
  else if ("rename" in d) askName(true);
  else if ("reset" in d) resetGame();
});


// ==================================================
// 시작
// ==================================================

regenStamina();     // 꺼 둔 동안 회복된 체력 반영
save();
render();

if (!state.name) askName();

// 1초마다 체력 회복 확인
setInterval(() => {
  if (regenStamina()) {
    save();
    render();
  } else {
    document.getElementById("regen-text").textContent = regenText();
  }
}, 1000);

// 앱을 닫거나 다른 앱으로 넘어갈 때 한 번 더 저장
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") save();
});
window.addEventListener("pagehide", save);
