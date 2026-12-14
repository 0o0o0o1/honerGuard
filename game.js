// ==================================================
// 의장대 키우기 - 게임 로직
// 숫자(난이도, 보상, 가격)를 바꾸고 싶으면 아래 "게임 데이터" 부분만 고치면 돼요.
// ==================================================


// ==================================================
// 게임 데이터
// ==================================================

const MAX_LEVEL = 18;              // 이병 3 + 일병 6 + 상병 6 + 병장 3 = 18호봉
const BASE_STAMINA = 100;
const REGEN_SECONDS = 20;          // 체력 1 회복에 걸리는 시간(초)
const DISCHARGE_XP_BONUS = 0.1;    // 전역 1번마다 경험치 +10%
// 게임을 고칠 때마다 이 날짜를 바꿔 주세요 (기록 탭 맨 아래에 표시)
const LAST_UPDATED = "2026.12.14";

const MAX_ITEM_LEVEL = 10;         // 장비 최대 강화 단계

// 계급: 레벨 범위, 계급장 줄 수, 다음 계급으로 가기 위한 진급 심사 조건
// 실제 호봉 체계: 이병 1~3호봉, 일병 1~6호봉, 상병 1~6호봉, 병장 1~3호봉
const RANKS = [
  { name: "이병", from: 1,  to: 3,  bars: 1, exam: { drill: 15, spirit: 10, success: 3 } },
  { name: "일병", from: 4,  to: 9,  bars: 2, exam: { drill: 45, spirit: 30, success: 20, spinBest: 6 } },
  { name: "상병", from: 10, to: 15, bars: 3, exam: { drill: 100, spirit: 65, success: 60, tossBest: 18 } },
  { name: "병장", from: 16, to: 18, bars: 4, exam: null }
];

const EXAM_NAMES = {
  drill: "제식",
  spirit: "정신력",
  success: "행사 성공 (누적)",
  spinBest: "총 돌리기 최고점",
  tossBest: "던져잡기 최고점"
};

// 다음 호봉까지 필요한 경험치 (레벨 = 이병 1호봉부터 센 순서)
// 숫자를 바꾸면 그 호봉에 걸리는 시간이 바뀌어요.
const XP_TABLE = {
  // 이병 (빠르게 적응)          합계 1,350
  1: 200,   2: 450,   3: 700,
  // 일병                         합계 8,750
  4: 900,   5: 1100,  6: 1300,  7: 1550,  8: 1800,  9: 2100,
  // 상병 (가장 오래 머무는 구간)  합계 24,500
  10: 2600, 11: 3100, 12: 3700, 13: 4300, 14: 5000, 15: 5800,
  // 병장 (전역까지 마지막 고비)    합계 21,000
  16: 9000, 17: 12000
};

function xpNeeded(level) {
  return XP_TABLE[level] || XP_TABLE[MAX_LEVEL - 1];
}

// 훈련 1회 경험치
function trainingXp() {
  return 10 + state.level * 4;
}

// 제한이 있는 훈련을 이번 복무에서 몇 번 했는지 (늘어난 능력치로 계산)
function trainingCount(t) {
  const [key, value] = Object.entries(t.gain)[0];
  return Math.floor((state[key] || 0) / value);
}

function trainingMaxed(t) {
  return !!t.limit && trainingCount(t) >= t.limit;
}

// 기본 훈련
const TRAININGS = [
  {
    id: "drill", icon: "boot", name: "제식 훈련",
    desc: "차렷, 열중쉬어, 받들어총! 제식 +1",
    cost: 10, gain: { drill: 1 }
  },
  {
    id: "fitness", icon: "dumbbell", name: "체력 단련",
    desc: "연병장 3바퀴. 최대 체력 +3",
    cost: 10, gain: { staminaBonus: 3 },
    limit: 200          // 복무 1회당 200번까지 (최대 체력 +600까지)
  },
  {
    id: "mind", icon: "book", name: "정신 교육",
    desc: "의장대의 전통과 명예. 정신력 +1",
    cost: 10, gain: { spirit: 1 }
  }
];

// 행사: diff(난이도)가 행사력보다 높을수록 실패하기 쉬워요
const EVENTS = [
  // level: 출동 가능한 호봉 (1=이병1, 2=이병2, 4=일병1, 7=일병4, 10=상병1, 13=상병4, 16=병장1)
  { id: "open",      icon: "flag", name: "부대 개방 행사",    level: 1,  diff: 12,  cost: 15, xp: 30,  points: 20 },
  { id: "farewell",  icon: "beret", name: "전역식 의장",       level: 2,  diff: 20,  cost: 20, xp: 60,  points: 35 },
  { id: "battalion", icon: "pennant", name: "대대 창설 기념식",   level: 4,  diff: 40,  cost: 25, xp: 120, points: 60 },
  { id: "memorial",  icon: "flower", name: "현충일 추념식",     level: 7,  diff: 75,  cost: 30, xp: 220, points: 110 },
  { id: "armedday",  icon: "firework", name: "국군의 날 시가행진", level: 10, diff: 120, cost: 35, xp: 380, points: 170 },
  { id: "state",     icon: "trumpet", name: "국빈 환영 행사",     level: 13, diff: 180, cost: 40, xp: 600, points: 260 }
];

// 보급: 장비는 사면(+1) 계속 효과가 있고, 강화할수록 효과가 커져요
const ITEMS = [
  { id: "boots",  icon: "boot", name: "광택 군화",        level: 1,  price: 80,   bonus: { drill: 2 } },
  { id: "gloves", icon: "glove", name: "흰 장갑",          level: 2,  price: 150,  bonus: { spirit: 2 } },
  { id: "cap",    icon: "shako", name: "행사모",           level: 4,  price: 300,  bonus: { drill: 3, spirit: 2 } },
  { id: "patch",  icon: "tiger", name: "호랑이 마크 휘장",  level: 6,  price: 450,  bonus: { staminaBonus: 8 } },
  { id: "helmet", icon: "helmet", name: "백철모",           level: 10, price: 700,  bonus: { drill: 6 } },
  { id: "sword",  icon: "sword", name: "예도",             level: 13, price: 1200, bonus: { drill: 6, spirit: 5 } },
  { id: "rifle",  icon: "rifle", name: "크롬 의장 소총",    level: 16, price: 2000, bonus: { drill: 12 } }
];

// 강화 비용: +1(구매)은 정가, 그 뒤로는 단계마다 1.5배씩 비싸져요
// 예) 광택 군화: 80 → 120 → 180 → 270 → … → +10 강화는 3,075점
function upgradeCost(item, currentLevel) {
  return Math.round(item.price * Math.pow(1.5, currentLevel));
}

// 보급: 소모품은 살 때마다 바로 체력을 채워요
const CONSUMABLES = [
  { id: "ration",   icon: "ration",   name: "전투식량",    price: 30,  stamina: 15,  dailyLimit: 5 },
  { id: "dumpling", icon: "dumpling", name: "PX 냉동만두", price: 50,  stamina: 30,  dailyLimit: 3 },
  { id: "ramen",    icon: "ramen",    name: "PX 컵라면",   price: 200, stamina: 50,  dailyLimit: 3 },
  { id: "chicken",  icon: "chicken",  name: "PX 냉동치킨", price: 300, stamina: 100, dailyLimit: 3 }
];

// 일일 임무 (매일 0시에 초기화)
const DAILY_MISSIONS = [
  { id: "train",   icon: "dumbbell", name: "훈련 5회",      goal: 5, points: 30 },
  { id: "event",   icon: "pennant", name: "행사 출동 3회",  goal: 3, points: 50 },
  { id: "success", icon: "check", name: "행사 성공 2회",  goal: 2, points: 60 }
];
const DAILY_ALL_BONUS = 50;   // 3개 모두 끝내면 추가 포상 + 체력 회복

// 훈장 (한 번 받으면 전역해도 유지돼요)
const MEDALS = [
  { id: "first_event", icon: "medalBronze", name: "첫 행사",        desc: "행사 첫 성공",          points: 50,   check: s => s.stats.success >= 1 },
  { id: "train50",     icon: "medalBronze", name: "땀방울",          desc: "훈련 50회",            points: 100,  check: s => s.stats.trainings >= 50 },
  { id: "train300",    icon: "medalSilver", name: "연병장의 주인",    desc: "훈련 300회",           points: 500,  check: s => s.stats.trainings >= 300 },
  { id: "success30",   icon: "medalSilver", name: "행사 베테랑",      desc: "행사 성공 30회",        points: 300,  check: s => s.stats.success >= 30 },
  { id: "success150",  icon: "medalGold", name: "행사의 신",        desc: "행사 성공 150회",       points: 1000, check: s => s.stats.success >= 150 },
  { id: "great10",     icon: "medalSilver", name: "박수갈채",        desc: "대성공 10회",           points: 400,  check: s => s.stats.great >= 10 },
  { id: "spin7",       icon: "medalBronze", name: "손목 스냅",        desc: "총 돌리기 7점 이상",     points: 200,  check: s => s.stats.spinBest >= 7 },
  { id: "spin10",      icon: "medalSilver", name: "칼각 총 돌리기",   desc: "총 돌리기 10점 만점",    points: 300,  check: s => s.stats.spinBest >= 10 },
  { id: "rank2",       icon: "medalBronze", name: "일병 진급",        desc: "일병 달성",            points: 100,  check: s => s.stats.bestLevel >= RANKS[1].from },
  { id: "rank3",       icon: "medalSilver", name: "상병 진급",        desc: "상병 달성",            points: 300,  check: s => s.stats.bestLevel >= RANKS[2].from },
  { id: "rank4",       icon: "medalGold", name: "병장 진급",        desc: "병장 달성",            points: 600,  check: s => s.stats.bestLevel >= RANKS[3].from },
  { id: "stretch20",   icon: "medalSilver", name: "근무 요령",        desc: "몰래 스트레칭 20회 성공",  points: 400,  check: s => s.stats.stretchWins >= 20 },
  { id: "stretch_p10", icon: "medalGold",   name: "투명 인간",        desc: "한 번도 안 걸리고 10회",   points: 800,  check: s => s.stats.stretchPerfect >= 10 },
  { id: "personal50", icon: "medalGold",   name: "개인동작의 정석",   desc: "개인동작 50점 이상",       points: 1500, check: s => s.stats.personalBest >= 50 },
  { id: "toss18",      icon: "medalGold",   name: "던져잡기 달인",     desc: "던져잡기 18점 이상",       points: 1000, check: s => s.stats.tossBest >= 18 },
  { id: "toss20",      icon: "medalGold",   name: "하늘이 내린 손",    desc: "던져잡기 20점 만점",       points: 2000, check: s => s.stats.tossBest >= 20 },
  { id: "upgrade5",    icon: "medalSilver", name: "장비 관리병",      desc: "장비 하나를 +5 강화",    points: 400,  check: s => Object.values(s.items).some(lv => lv >= 5) },
  { id: "upgrade10",   icon: "medalGold", name: "광택의 달인",      desc: "장비 하나를 +10 강화",   points: 1500, check: s => Object.values(s.items).some(lv => lv >= 10) },
  { id: "attend7",     icon: "medalBronze", name: "개근",            desc: "일일 점호 7일 연속",     points: 300,  check: s => s.attendance.best >= 7 },
  { id: "attend30",    icon: "medalGold", name: "한 달 개근",       desc: "일일 점호 30일 연속",    points: 1500, check: s => s.attendance.best >= 30 },
  { id: "discharge1",  icon: "medalGold", name: "만기 전역",        desc: "첫 전역",              points: 1000, check: s => s.discharges >= 1 }
];

const BONUS_NAMES = { drill: "제식", spirit: "정신력", staminaBonus: "최대 체력" };

// 의장용 소총 그림 (이모티콘 대신 직접 그림, 나머지 그림은 icons.js)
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


// ==================================================
// 날짜 도우미 (일일 점호, 일일 임무)
// ==================================================

function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dateKey(d);
}

function newDaily() {
  return { date: dateKey(), progress: { train: 0, event: 0, success: 0, stretch: 0 }, claimed: {}, bought: {} };
}


// ==================================================
// 게임 상태 (이게 통째로 저장돼요)
// ==================================================

function newState(name = "", discharges = 0) {
  const now = Date.now();
  return {
    version: 3,
    name,
    level: 1,
    xp: 0,
    points: 0,
    stamina: BASE_STAMINA,
    staminaBonus: 0,
    drill: 5,
    spirit: 5,
    items: {},             // { 장비id: 강화 단계(1~10) }
    examsPassed: 0,        // 이번 복무에서 통과한 진급 심사 수
    discharges,
    createdAt: now,
    lastRegen: now,
    medals: {},            // { 훈장id: true }
    daily: newDaily(),
    attendance: { last: "", streak: 0, best: 0 },
    stats: {
      trainings: 0,
      spins: 0,
      spinBest: 0,
      stretchWins: 0,
      stretchPerfect: 0,
      tosses: 0,
      tossBest: 0,
      tossDrops: 0,
      personals: 0,
      personalBest: 0,
      events: 0,
      success: 0,
      great: 0,
      pointsEarned: 0,
      bestLevel: 1
    }
  };
}

// 저장된 데이터나 저장 코드가 이상해도 게임이 깨지지 않게 정리
// (예전 버전 저장도 여기서 새 버전으로 바뀌어요)
// 예전 버전(병장 10호봉까지 30단계) 레벨 → 지금(18호봉) 레벨
// 같은 계급 안에서 비슷한 위치의 호봉으로 옮겨요.
function convertOldLevel(oldLevel) {
  const OLD = [[1, 5], [6, 10], [11, 20], [21, 30]];
  const i = OLD.findIndex(([a, b]) => oldLevel >= a && oldLevel <= b);
  if (i < 0) return 1;
  const [a, b] = OLD[i];
  const r = RANKS[i];
  return r.from + Math.floor((oldLevel - a) * (r.to - r.from + 1) / (b - a + 1));
}

function cleanState(raw) {
  const base = newState();
  if (!raw || typeof raw !== "object") return base;

  // 버전 1, 2 저장 → 새 호봉 체계로 변환 (경험치는 진행한 비율대로)
  if ((Number(raw.version) || 1) < 3) {
    const oldLevel = Math.min(30, Math.max(1, Math.floor(Number(raw.level) || 1)));
    const oldNeed = 60 * oldLevel + 8 * oldLevel * oldLevel;
    const ratio = Math.min(0.99, Math.max(0, (Number(raw.xp) || 0) / oldNeed));
    const newLevel = convertOldLevel(oldLevel);
    raw = {
      ...raw,
      level: newLevel,
      xp: newLevel >= MAX_LEVEL ? 0 : Math.floor(ratio * xpNeeded(newLevel)),
      stats: { ...(raw.stats || {}), bestLevel: convertOldLevel(Number(raw.stats && raw.stats.bestLevel) || oldLevel) }
    };
  }

  const num = (v, def, min = 0, max = Infinity) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const int = (v, def, min, max) => Math.floor(num(v, def, min, max));

  const s = {
    ...base,
    name: typeof raw.name === "string" ? raw.name.slice(0, 12) : "",
    level: int(raw.level, 1, 1, MAX_LEVEL),
    xp: num(raw.xp, 0),
    points: int(raw.points, 0),
    stamina: num(raw.stamina, BASE_STAMINA),
    staminaBonus: num(raw.staminaBonus, 0, 0, 600),   // 체력 단련 200번(+3씩)까지
    drill: num(raw.drill, 5),
    spirit: num(raw.spirit, 5),
    discharges: int(raw.discharges, 0),
    createdAt: num(raw.createdAt, base.createdAt),
    lastRegen: num(raw.lastRegen, base.lastRegen, 0, Date.now()),
    items: {},
    medals: {},
    stats: { ...base.stats }
  };

  // 장비: 예전 버전은 true(보유)로 저장돼 있었어요 → +1
  if (raw.items && typeof raw.items === "object") {
    ITEMS.forEach(item => {
      const v = raw.items[item.id];
      if (v === true) s.items[item.id] = 1;
      else if (v) s.items[item.id] = int(v, 0, 0, MAX_ITEM_LEVEL);
      if (!s.items[item.id]) delete s.items[item.id];
    });
  }

  if (raw.stats && typeof raw.stats === "object") {
    Object.keys(base.stats).forEach(key => {
      s.stats[key] = int(raw.stats[key], base.stats[key]);
    });
  }
  s.stats.bestLevel = Math.max(s.stats.bestLevel, s.level);

  // 진급 심사: 예전 저장은 지금 계급까지는 통과한 것으로 처리
  const rankIndex = RANKS.indexOf(getRank(s.level));
  s.examsPassed = Math.max(int(raw.examsPassed, 0, 0, RANKS.length), rankIndex);

  if (raw.medals && typeof raw.medals === "object") {
    MEDALS.forEach(m => {
      if (raw.medals[m.id]) s.medals[m.id] = true;
    });
  }

  const a = raw.attendance || {};
  s.attendance = {
    last: typeof a.last === "string" ? a.last : "",
    streak: int(a.streak, 0),
    best: int(a.best, 0)
  };

  const d = raw.daily || {};
  if (d.date === dateKey()) {
    s.daily = newDaily();
    Object.keys(s.daily.progress).forEach(key => {
      s.daily.progress[key] = int(d.progress && d.progress[key], 0);
    });
    if (d.claimed && typeof d.claimed === "object") {
      [...DAILY_MISSIONS.map(m => m.id), "all"].forEach(id => {
        if (d.claimed[id]) s.daily.claimed[id] = true;
      });
    }
    CONSUMABLES.forEach(c => {
      s.daily.bought[c.id] = int(d.bought && d.bought[c.id], 0);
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

// 호봉: 계급 안에서 몇 번째 레벨인지 (이병 1~5호봉, 일병 1~5호봉, 상병·병장 1~10호봉)
function hobong(level = state.level) {
  return level - getRank(level).from + 1;
}

// "이병 3호봉" 같은 표시
function rankLabel(level = state.level) {
  return `${getRank(level).name} ${hobong(level)}호봉`;
}

// 계급 진급(병장은 전역)까지 얼마나 왔는지
function rankProgress() {
  const rank = getRank();
  const lastLevel = rank.exam ? rank.to : MAX_LEVEL - 1;
  let total = 0;
  let done = 0;

  for (let lv = rank.from; lv <= lastLevel; lv++) {
    total += xpNeeded(lv);
    if (lv < state.level) done += xpNeeded(lv);
  }
  if (state.level <= lastLevel) done += Math.min(state.xp, xpNeeded(state.level));

  return { done: Math.min(done, total), total };
}

function itemLevel(id) {
  return state.items[id] || 0;
}

function itemBonus(key) {
  return ITEMS.reduce((sum, item) => sum + (item.bonus[key] || 0) * itemLevel(item.id), 0);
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
  return Math.min(0.35, totalSpirit() * 0.004);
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

function fmt(n) {
  return Math.floor(n).toLocaleString();
}


// ==================================================
// 진급 심사
// 계급의 마지막 호봉(이병 3호봉, 일병 6호봉, 상병 6호봉)에서는
// 경험치가 다 차도 심사에 합격해야 다음 계급으로 올라가요.
// ==================================================

// 지금 진급 심사 때문에 레벨업이 막혀 있는지
function isExamBlocked() {
  const rank = getRank();
  const index = RANKS.indexOf(rank);
  return state.level === rank.to && !!rank.exam && state.examsPassed <= index;
}

function examRequirements() {
  const exam = getRank().exam;
  if (!exam) return [];

  const have = {
    drill: totalDrill(),
    spirit: totalSpirit(),
    success: state.stats.success,
    spinBest: state.stats.spinBest,
    tossBest: state.stats.tossBest
  };

  return Object.entries(exam).map(([key, need]) => ({
    name: EXAM_NAMES[key],
    have: have[key],
    need,
    ok: have[key] >= need
  }));
}

function canTakeExam() {
  return isExamBlocked()
    && state.xp >= xpNeeded(state.level)
    && examRequirements().every(r => r.ok);
}

function takeExam() {
  if (!canTakeExam()) return;

  const nextRank = RANKS[RANKS.indexOf(getRank()) + 1].name;
  state.examsPassed++;
  addXp(0);              // 막혀 있던 레벨업 진행
  save();
  render();

  showModal(`
    <div class="big">${icon("clipboard", 64)}</div>
    <h2>진급 심사 합격!</h2>
    <p>심사관: "제식, 정신 자세 모두 훌륭하다. ${nextRank} 진급을 승인한다!"</p>
    <div class="modal-buttons"><button class="btn" data-close>감사합니다!</button></div>
  `, showPendingLevelUp);
  FX.play("success");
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

function fillStamina() {
  state.stamina = maxStamina();
  state.lastRegen = Date.now();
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

let pendingPromotion = null;
let pendingLevelUp = null;

function addXp(amount) {
  if (isMaxLevel()) return 0;

  const bonus = 1 + state.discharges * DISCHARGE_XP_BONUS;
  const gained = Math.round(amount * bonus);
  const oldLevel = state.level;
  const oldRank = getRank().name;
  const wasBlocked = isExamBlocked() && state.xp >= xpNeeded(state.level);

  state.xp += gained;

  while (!isMaxLevel() && !isExamBlocked() && state.xp >= xpNeeded(state.level)) {
    state.xp -= xpNeeded(state.level);
    state.level++;
  }

  if (isMaxLevel()) state.xp = 0;

  // 진급 심사 대기 중에는 경험치가 더 쌓이지 않아요
  if (isExamBlocked()) {
    state.xp = Math.min(state.xp, xpNeeded(state.level));
    if (!wasBlocked && state.xp >= xpNeeded(state.level)) {
      setTimeout(() => toast("경험치가 가득 찼어요! 훈련 탭에서 진급 심사를 받으세요"), 300);
    }
  }

  if (state.level > oldLevel) {
    fillStamina();     // 레벨이 오르면 체력을 꽉 채워 준다
    state.stats.bestLevel = Math.max(state.stats.bestLevel, state.level);

    const newRank = getRank().name;
    if (newRank !== oldRank) pendingPromotion = newRank;
    else pendingLevelUp = state.level;
  }

  return gained;
}

// 결과 팝업을 닫은 뒤에 진급/레벨업 알림을 보여 준다
function showPendingLevelUp() {
  if (pendingPromotion) {
    const rank = pendingPromotion;
    pendingPromotion = null;
    pendingLevelUp = null;
    showModal(`
      <div class="big">${insigniaHtml(getRank().bars, 72)}</div>
      <h2>${rank} 진급!</h2>
      <p>${escapeHtml(state.name)} ${rank}, 진급을 축하합니다!</p>
      <p>${rankLabel()} · 체력이 모두 회복됐어요</p>
      ${isMaxLevel() ? "<p class='reward'>최고 레벨 달성! 기록 탭에서 전역할 수 있어요</p>" : ""}
      <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
    `);
    FX.play("fanfare");
    FX.confetti();
    return true;
  }

  if (pendingLevelUp) {
    pendingLevelUp = null;
    FX.play("levelup");
    FX.float("호봉 UP!", "level", "#3fb950");
    toast(isMaxLevel()
      ? "병장 최고 호봉 달성! 기록 탭에서 전역할 수 있어요"
      : `${rankLabel()} 진급! 체력 회복`);
  }
  return false;
}


// ==================================================
// 일일 점호와 일일 임무
// ==================================================

// 날짜가 바뀌었으면 일일 임무 초기화
function checkDailyReset() {
  if (state.daily.date !== dateKey()) {
    state.daily = newDaily();
    return true;
  }
  return false;
}

// 오늘 이 소모품을 몇 번 샀는지
function boughtToday(id) {
  checkDailyReset();
  return (state.daily.bought && state.daily.bought[id]) || 0;
}

function trackDaily(kind) {
  checkDailyReset();
  state.daily.progress[kind]++;
}

function dailyReward(mission) {
  return Math.round(mission.points * (1 + state.level / 6));
}

function claimDaily(id) {
  checkDailyReset();
  const d = state.daily;

  if (id === "all") {
    const allDone = DAILY_MISSIONS.every(m => d.claimed[m.id]);
    if (!allDone || d.claimed.all) return;
    d.claimed.all = true;
    const pts = Math.round(DAILY_ALL_BONUS * (1 + state.level / 6));
    state.points += pts;
    state.stats.pointsEarned += pts;
    fillStamina();
    save();
    render();
    toast(`오늘 임무 완수! 포상 +${pts}점, 체력 모두 회복`);
    FX.play("great");
    FX.confetti(50);
    return;
  }

  const m = DAILY_MISSIONS.find(x => x.id === id);
  if (!m || d.claimed[id] || d.progress[id] < m.goal) return;

  d.claimed[id] = true;
  const pts = dailyReward(m);
  state.points += pts;
  state.stats.pointsEarned += pts;
  const xp = addXp(m.points);

  save();
  render();
  toast(`임무 완료! 포상 +${pts}점 · 경험치 +${xp}`);
  if (!showPendingLevelUp()) {
    FX.play("buy");
    FX.float(`+${pts}점`, "points", "#d4a017");
  }
}

// 하루 첫 접속 때 일일 점호 (연속 출석일수만큼 포상이 커져요)
function checkAttendance() {
  const today = dateKey();
  const a = state.attendance;
  if (a.last === today || !state.name) return false;

  a.streak = a.last === yesterdayKey() ? a.streak + 1 : 1;
  a.best = Math.max(a.best, a.streak);
  a.last = today;

  const pts = 20 + Math.min(a.streak, 7) * 10;
  state.points += pts;
  state.stats.pointsEarned += pts;
  fillStamina();
  checkDailyReset();
  save();
  render();

  showModal(`
    <div class="big">${icon("megaphone", 64)}</div>
    <h2>일일 점호</h2>
    <p>"${escapeHtml(state.name)} ${getRank().name}!" "네, ${getRank().name} ${escapeHtml(state.name)}!"</p>
    <p class="reward">${a.streak}일 연속 출석 · 포상 +${pts}점 · 체력 모두 회복</p>
    <p class="help">연속으로 출석할수록 포상이 커져요 (최대 7일째부터 90점)</p>
    <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
  `);
  return true;
}


// ==================================================
// 훈장
// ==================================================

function claimableMedals() {
  return MEDALS.filter(m => !state.medals[m.id] && m.check(state));
}

function claimMedal(id) {
  const m = MEDALS.find(x => x.id === id);
  if (!m || state.medals[id] || !m.check(state)) return;

  state.medals[id] = true;
  state.points += m.points;
  state.stats.pointsEarned += m.points;
  save();
  render();

  showModal(`
    <div class="big">${icon(m.icon, 72)}</div>
    <h2>${m.name} 훈장 수여</h2>
    <p>${m.desc}</p>
    <p class="reward">포상 +${fmt(m.points)}점</p>
    <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
  `);
  FX.play("fanfare");
  FX.confetti(50);
}


// ==================================================
// 행동: 훈련
// ==================================================

function doTraining(id) {
  const t = TRAININGS.find(x => x.id === id);
  if (!t) return;
  if (trainingMaxed(t)) {
    toast(`${t.name}은 ${t.limit}번까지만 할 수 있어요`);
    return;
  }
  if (!useStamina(t.cost)) return;

  Object.entries(t.gain).forEach(([key, value]) => {
    state[key] += value;
  });

  state.stats.trainings++;
  trackDaily("train");
  const xp = addXp(trainingXp());

  save();
  render();

  if (!showPendingLevelUp()) {
    toast(`${t.name} 완료! 경험치 +${xp}`);
    FX.float(`+${xp}`, "xp-bar", "#d4a017");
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
    emoji = "star";
    title = "대성공!";
    text = "한 치의 흐트러짐도 없는 완벽한 의장! 관람객들의 박수가 쏟아졌어요.";
  } else if (success) {
    xp = ev.xp;
    points = ev.points;
    emoji = "check";
    title = "성공";
    text = "실수 없이 행사를 마쳤어요. 수고했습니다!";
  } else {
    xp = Math.round(ev.xp * 0.3);
    points = 0;
    emoji = "fail";
    title = "실패…";
    text = "발이 엇갈렸어요. 훈련을 더 하고 다시 도전해 봐요.";
  }

  state.stats.events++;
  trackDaily("event");
  if (success) {
    state.stats.success++;
    trackDaily("success");
  }
  if (great) state.stats.great++;

  state.points += points;
  state.stats.pointsEarned += points;
  const gainedXp = addXp(xp);

  save();
  render();

  showModal(`
    <div class="big">${icon(emoji, 64)}</div>
    <h2>${ev.name} ${title}</h2>
    <p>${text}</p>
    <p class="reward">경험치 +${gainedXp}${points ? ` · 포상점수 +${points}` : ""}</p>
    <div class="modal-buttons"><button class="btn" data-close>확인</button></div>
  `, showPendingLevelUp);

  if (great) { FX.play("great"); FX.confetti(60); }
  else if (success) FX.play("success");
  else { FX.play("fail"); FX.shake(); }
}


// ==================================================
// 행동: 보급 (구매와 강화)
// ==================================================

function buyItem(id) {
  const item = ITEMS.find(x => x.id === id);
  if (!item || state.level < item.level) return;

  const lv = itemLevel(id);
  if (lv >= MAX_ITEM_LEVEL) return;

  const cost = upgradeCost(item, lv);
  if (state.points < cost) {
    toast("포상점수가 부족해요");
    return;
  }

  state.points -= cost;
  state.items[id] = lv + 1;

  save();
  render();
  toast(lv === 0
    ? `${item.name} 지급 완료!`
    : `${item.name} +${lv + 1} 강화 성공!`);
  FX.play("success");
}

function buyConsumable(id) {
  const c = CONSUMABLES.find(x => x.id === id);
  if (!c) return;

  regenStamina();

  if (boughtToday(id) >= c.dailyLimit) {
    toast(`${c.name}은(는) 하루 ${c.dailyLimit}번까지만 살 수 있어요`);
    return;
  }

  if (state.stamina >= maxStamina()) {
    toast("체력이 이미 가득 찼어요");
    return;
  }

  if (state.points < c.price) {
    toast("포상점수가 부족해요");
    return;
  }

  state.points -= c.price;
  if (!state.daily.bought) state.daily.bought = {};
  state.daily.bought[c.id] = boughtToday(c.id) + 1;
  state.stamina = Math.min(maxStamina(), state.stamina + c.stamina);
  if (state.stamina >= maxStamina()) state.lastRegen = Date.now();

  save();
  render();
  toast(`${c.name} 냠냠! 체력 +${c.stamina}`);
  FX.play("buy");
  FX.float(`+${c.stamina}`, "stamina-bar", "#3fb950");
}


// ==================================================
// 전역 (최고 레벨에서 처음부터 다시, 대신 경험치 보너스)
// ==================================================

function discharge() {
  if (!isMaxLevel()) return;

  confirmModal(
    "전역하시겠어요?",
    `이병부터 다시 시작해요. 장비와 포상점수는 반납하지만,<br>
     훈장과 복무 기록은 남고<br>
     <b class="reward">다음 복무부터 경험치 +${bonusPercent(state.discharges + 1)}%</b> 보너스를 받아요.`,
    "전역하기",
    () => {
      const old = state;
      state = newState(old.name, old.discharges + 1);
      // 전역해도 남는 것들
      state.stats = old.stats;
      state.medals = old.medals;
      state.attendance = old.attendance;
      state.daily = old.daily;
      state.createdAt = old.createdAt;
      save();
      render();
      showModal(`
        <div class="big">${icon("beret", 72)}</div>
        <h2>전역을 축하합니다!</h2>
        <p>${escapeHtml(state.name)} 님, 그동안 수고 많으셨습니다.</p>
        <p class="reward">${state.discharges}번째 전역 · 경험치 +${bonusPercent(state.discharges)}%</p>
        <p>다시 이병으로 재입대합니다!</p>
        <div class="modal-buttons"><button class="btn" data-close>충성!</button></div>
      `);
      FX.play("fanfare");
      FX.confetti(120);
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
    <h2>저장 코드</h2>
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
    <h2>저장 코드 불러오기</h2>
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
      toast(`${state.name || "용사"} ${rankLabel()} 불러오기 완료!`);
    } catch (err) {
      error.textContent = err.message;
    }
  });
}

function resetGame() {
  confirmModal(
    "처음부터 다시 할까요?",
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

function bonusText(bonus, level = 1) {
  return Object.entries(bonus).map(([k, v]) => `${BONUS_NAMES[k]} +${v * level}`).join(", ");
}

function render() {
  checkDailyReset();
  renderStatus();
  renderTrain();
  renderEvents();
  renderMissions();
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

  document.getElementById("rank").textContent = rankLabel();
  document.getElementById("name").textContent = state.name;
  document.getElementById("level").textContent = state.level;
  document.getElementById("points").textContent = fmt(state.points);

  const examWaiting = isExamBlocked() && state.xp >= need;
  const nextRank = RANKS[RANKS.indexOf(rank) + 1];

  // ① 호봉 진급 바
  let hobongLabel = `${rank.name} ${hobong() + 1}호봉까지`;
  let hobongText = `남은 경험치 ${fmt(need - state.xp)}`;
  if (isMaxLevel()) {
    hobongLabel = "최고 호봉";
    hobongText = "MAX";
  } else if (isExamBlocked()) {
    hobongLabel = `${nextRank.name} 진급 심사까지`;
    if (examWaiting) hobongText = "심사 대기 중";
  }

  document.getElementById("hobong-label").textContent = hobongLabel;
  document.getElementById("xp-text").textContent = hobongText;
  document.getElementById("xp-bar").style.width =
    isMaxLevel() ? "100%" : Math.min(100, state.xp / need * 100) + "%";

  // ② 계급 진급 바 (병장은 전역까지)
  const rp = rankProgress();
  let rankText = `남은 경험치 ${fmt(rp.total - rp.done)}`;
  if (isMaxLevel()) rankText = "전역 가능!";
  else if (examWaiting) rankText = "진급 심사 대기";

  document.getElementById("rank-label").textContent = nextRank ? `${nextRank.name} 진급까지` : "전역까지";
  document.getElementById("rank-text").textContent = rankText;
  document.getElementById("rank-bar").style.width = (rp.done / rp.total * 100) + "%";

  // 이번 계급의 호봉 칸 (지난 호봉은 채우고, 지금 호봉은 깜빡임)
  let steps = "";
  for (let lv = rank.from; lv <= rank.to; lv++) {
    const cls = lv < state.level ? "done" : lv === state.level ? "now" : "";
    steps += `<span class="${cls}" title="${rankLabel(lv)}">${hobong(lv)}</span>`;
  }
  document.getElementById("rank-steps").innerHTML = steps;

  document.getElementById("stamina-text").textContent = `${Math.floor(state.stamina)} / ${max}`;
  document.getElementById("stamina-bar").style.width = (state.stamina / max * 100) + "%";
  document.getElementById("regen-text").textContent = regenText();

  document.getElementById("stat-drill").textContent = fmt(totalDrill());
  document.getElementById("stat-spirit").textContent = fmt(totalSpirit());
  document.getElementById("stat-power").textContent = fmt(eventPower());

  // 받을 보상이 있으면 임무 탭에 빨간 점
  const missionTab = document.querySelector('[data-panel="mission"]');
  missionTab.classList.toggle("has-dot", hasClaimable());
}

function renderExamCard() {
  if (!isExamBlocked()) return "";

  const nextRank = RANKS[RANKS.indexOf(getRank()) + 1].name;
  const xpFull = state.xp >= xpNeeded(state.level);
  const reqs = examRequirements();

  const rows = [
    { name: "경험치", have: xpFull ? "가득" : `${percent(state.xp / xpNeeded(state.level))}`, need: "가득", ok: xpFull },
    ...reqs.map(r => ({ ...r, have: fmt(r.have), need: fmt(r.need) }))
  ];

  return `
    <div class="card exam">
      <div class="exam-title">${icon("clipboard", 22)} ${nextRank} 진급 심사</div>
      <div class="help">조건을 모두 채우고 심사를 받아야 ${nextRank}으로 진급해요.</div>
      <ul class="req-list">
        ${rows.map(r => `
          <li class="${r.ok ? "ok" : ""}">
            <span>${icon(r.ok ? "check" : "fail", 14)} ${r.name}</span>
            <span>${r.have} / ${r.need}</span>
          </li>
        `).join("")}
      </ul>
      <button class="btn wide" data-exam ${canTakeExam() ? "" : "disabled"}>심사 받기</button>
    </div>
  `;
}

function renderTrain() {
  let html = renderExamCard();

  html += `<div class="section-title">기본 훈련 · 체력 10 · 경험치 +${trainingXp()}</div>`;

  html += TRAININGS.map(t => {
    const maxed = trainingMaxed(t);
    const limitText = t.limit ? ` · ${fmt(Math.min(trainingCount(t), t.limit))}/${t.limit}회` : "";
    return `
    <div class="action">
      <div class="icon">${icon(t.icon, 30)}</div>
      <div class="info">
        <div class="title">${t.name}</div>
        <div class="desc">${t.desc}${limitText}</div>
      </div>
      <button class="btn" data-train="${t.id}" ${maxed || state.stamina < t.cost ? "disabled" : ""}>${maxed ? "완료" : "훈련"}</button>
    </div>
  `;
  }).join("");

  html += renderMinigames();     // minigames.js

  document.getElementById("panel-train").innerHTML = html;
}

function renderEvents() {
  let html = `<div class="section-title">내 행사력 ${fmt(eventPower())} (제식×2 + 정신력) · 대성공 확률 ${percent(greatChance())}</div>`;

  html += EVENTS.map(ev => {
    const locked = state.level < ev.level;
    return `
      <div class="action ${locked ? "locked" : ""}">
        <div class="icon">${icon(ev.icon, 30)}</div>
        <div class="info">
          <div class="title">${ev.name} ${locked ? icon("lock", 14) : ""}</div>
          <div class="desc">
            ${locked
              ? `${rankLabel(ev.level)}부터 출동 가능`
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

function hasClaimable() {
  const d = state.daily;
  const dailyReady = DAILY_MISSIONS.some(m => !d.claimed[m.id] && d.progress[m.id] >= m.goal);
  const allReady = !d.claimed.all && DAILY_MISSIONS.every(m => d.claimed[m.id]);
  return dailyReady || allReady || claimableMedals().length > 0;
}

function renderMissions() {
  const d = state.daily;
  const a = state.attendance;

  let html = `
    <div class="section-title">일일 점호</div>
    <div class="card attend">
      <div><b>${a.streak}일</b> 연속 출석 중 <span class="help">(최고 ${a.best}일)</span></div>
      <div class="help">매일 처음 들어오면 포상점수와 체력 회복을 받아요.</div>
    </div>

    <div class="section-title">오늘의 임무 · 자정에 초기화</div>
  `;

  html += DAILY_MISSIONS.map(m => {
    const prog = Math.min(d.progress[m.id], m.goal);
    const done = prog >= m.goal;
    const claimed = d.claimed[m.id];
    let button;

    if (claimed) button = `<button class="btn gray" disabled>완료</button>`;
    else button = `<button class="btn" data-daily="${m.id}" ${done ? "" : "disabled"}>받기</button>`;

    return `
      <div class="action ${claimed ? "done" : ""}">
        <div class="icon">${icon(m.icon, 30)}</div>
        <div class="info">
          <div class="title">${m.name}</div>
          <div class="mini-bar"><div style="width:${prog / m.goal * 100}%"></div></div>
          <div class="desc">${prog} / ${m.goal} · 포상 ${dailyReward(m)}점 · 경험치 ${m.points}</div>
        </div>
        ${button}
      </div>
    `;
  }).join("");

  const allClaimed = DAILY_MISSIONS.every(m => d.claimed[m.id]);
  html += `
    <div class="action ${d.claimed.all ? "done" : ""}">
      <div class="icon">${icon("gift", 30)}</div>
      <div class="info">
        <div class="title">오늘 임무 모두 완수</div>
        <div class="desc">추가 포상 ${Math.round(DAILY_ALL_BONUS * (1 + state.level / 6))}점 + 체력 모두 회복</div>
      </div>
      ${d.claimed.all
        ? `<button class="btn gray" disabled>완료</button>`
        : `<button class="btn" data-daily="all" ${allClaimed ? "" : "disabled"}>받기</button>`}
    </div>
  `;

  const owned = MEDALS.filter(m => state.medals[m.id]).length;
  html += `<div class="section-title">훈장 ${owned} / ${MEDALS.length} · 전역해도 유지</div>`;
  html += `<div class="medals">`;
  html += MEDALS.map(m => {
    const has = state.medals[m.id];
    const ready = !has && m.check(state);
    return `
      <div class="medal ${has ? "owned" : ready ? "ready" : ""}">
        <div class="medal-icon">${icon(has || ready ? m.icon : "lock", 34)}</div>
        <div class="medal-name">${m.name}</div>
        <div class="medal-desc">${m.desc}</div>
        ${ready
          ? `<button class="btn" data-medal="${m.id}">받기 +${fmt(m.points)}</button>`
          : `<div class="medal-desc">${has ? "수여 완료" : `포상 ${fmt(m.points)}점`}</div>`}
      </div>
    `;
  }).join("");
  html += `</div>`;

  document.getElementById("panel-mission").innerHTML = html;
}

function renderShop() {
  let html = `<div class="section-title">장비 · 사면 계속 적용, 최대 +${MAX_ITEM_LEVEL}까지 강화 · 보유 ${fmt(state.points)}점</div>`;

  html += ITEMS.map(item => {
    const lv = itemLevel(item.id);
    const locked = state.level < item.level && lv === 0;
    const cost = upgradeCost(item, lv);
    let button;

    if (lv >= MAX_ITEM_LEVEL) button = `<button class="btn gray" disabled>MAX</button>`;
    else if (locked) button = `<button class="btn" disabled>${getRank(item.level).name}<br><small>${hobong(item.level)}호봉</small></button>`;
    else button = `
      <button class="btn" data-buy="${item.id}" ${state.points < cost ? "disabled" : ""}>
        ${lv === 0 ? "구매" : "강화"}<br><small>${fmt(cost)}점</small>
      </button>`;

    const now = lv > 0 ? `<b class="chance">+${lv}</b> · ${bonusText(item.bonus, lv)}` : bonusText(item.bonus);
    const next = lv > 0 && lv < MAX_ITEM_LEVEL ? `<br>다음 +${lv + 1}: ${bonusText(item.bonus, lv + 1)}` : "";

    return `
      <div class="action ${locked ? "locked" : ""}">
        <div class="icon">${icon(item.icon, 30)}</div>
        <div class="info">
          <div class="title">${item.name}</div>
          <div class="desc">${now}${next}</div>
        </div>
        ${button}
      </div>
    `;
  }).join("");

  html += `<div class="section-title">PX (바로 체력 회복)</div>`;

  html += CONSUMABLES.map(c => {
    const left = Math.max(0, c.dailyLimit - boughtToday(c.id));
    return `
    <div class="action">
      <div class="icon">${icon(c.icon, 30)}</div>
      <div class="info">
        <div class="title">${c.name}</div>
        <div class="desc">체력 +${c.stamina} · 오늘 ${left} / ${c.dailyLimit}번 남음</div>
      </div>
      <button class="btn" data-consume="${c.id}" ${state.points < c.price || left <= 0 ? "disabled" : ""}>${left <= 0 ? "매진" : c.price + "점"}</button>
    </div>
  `;
  }).join("");

  document.getElementById("panel-shop").innerHTML = html;
}

function renderRecord() {
  const s = state.stats;
  const days = Math.floor((Date.now() - state.createdAt) / 86400000) + 1;
  const successRate = s.events ? percent(s.success / s.events) : "-";
  const bonus = bonusPercent(state.discharges);
  const medals = MEDALS.filter(m => state.medals[m.id]).length;

  const box = (ico, label, value) =>
    `<div><span class="stat-label">${icon(ico, 14)} ${label}</span><b>${value}</b></div>`;

  let html = `
    <div class="section-title">복무 기록</div>
    <div class="records">
      ${box("calendar", "복무일", days + "일째")}
      ${box("beret", "전역 횟수", state.discharges + "회" + (bonus ? ` (+${bonus}%)` : ""))}
      ${box("dumbbell", "훈련", fmt(s.trainings) + "회")}
      ${box("rifle", "총 돌리기 최고", s.spinBest + " / 10점")}
      ${box("toss", "던져잡기 최고", s.tossBest + " / 20점")}
      ${box("personal", "개인동작 최고", s.personalBest + " / 60점")}
      ${box("stretch", "몰래 스트레칭", fmt(s.stretchWins) + "회 성공")}
      ${box("fail", "떨어뜨린 총", fmt(s.tossDrops) + "번")}
      ${box("pennant", "행사 출동", fmt(s.events) + "회")}
      ${box("check", "행사 성공률", successRate)}
      ${box("star", "대성공", fmt(s.great) + "회")}
      ${box("medalGold", "훈장", `${medals} / ${MEDALS.length}`)}
      ${box("megaphone", "최고 연속 출석", state.attendance.best + "일")}
      ${box("medalSilver", "누적 포상점수", fmt(s.pointsEarned) + "점")}
    </div>
  `;

  if (isMaxLevel()) {
    html += `
      <div class="section-title">전역</div>
      <div class="card">
        <p class="help">최고 레벨을 달성했어요! 전역하면 이병부터 다시 시작하는 대신
          다음 복무 동안 경험치를 더 받아요. 훈장과 복무 기록은 그대로 남아요.</p>
        <button class="btn wide" data-discharge>전역하기</button>
      </div>
    `;
  }

  html += `
    <div class="section-title">저장</div>
    <div class="card">
      <p class="help">진행 상황은 <b>이 기기의 이 브라우저</b>에 자동으로 저장돼요.
        폰을 바꾸거나 다른 브라우저로 옮길 때는 저장 코드를 복사해서 옮기세요.</p>
      <button class="btn wide" data-export>저장 코드 복사</button>
      <button class="btn wide gray" data-import>저장 코드 불러오기</button>
      <button class="btn wide gray" data-rename>이름 바꾸기</button>
      <button class="btn wide red" data-reset>처음부터 다시 하기</button>
    </div>
  `;

  html += `<p class="updated-note">마지막 업데이트 ${LAST_UPDATED}</p>`;

  document.getElementById("panel-record").innerHTML = html;
}


// ==================================================
// 팝업과 알림
// ==================================================

const modalBg = document.getElementById("modal-bg");
const modalBox = document.getElementById("modal");
let onModalClose = null;
let modalCloseOnBg = true;

function isModalOpen() {
  return modalBg.classList.contains("show");
}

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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}


// ==================================================
// 이름 정하기 (처음 시작할 때)
// ==================================================

// 관리자(테스트) 계정: 이름을 이 이름으로 하면 모든 것이 만렙이 돼요
const ADMIN_NAME = "김병장";

function makeAdmin() {
  state.level = MAX_LEVEL;
  state.xp = 0;
  state.examsPassed = RANKS.filter(r => r.exam).length;
  ITEMS.forEach(item => { state.items[item.id] = MAX_ITEM_LEVEL; });
  state.points = 999999;
  state.drill = Math.max(state.drill, 999);
  state.spirit = Math.max(state.spirit, 999);
  const st = state.stats;
  st.bestLevel = MAX_LEVEL;
  st.spinBest = 10;
  st.tossBest = 20;
  st.personalBest = PERSONAL.beats * 2;
  st.success = Math.max(st.success, 150);
  st.events = Math.max(st.events, 150);
  st.trainings = Math.max(st.trainings, 300);
  st.stretchWins = Math.max(st.stretchWins, 20);
  st.stretchPerfect = Math.max(st.stretchPerfect, 10);
  fillStamina();
}

function askName(isRename = false) {
  showModal(`
    <div class="big">${icon("tiger", 80)}</div>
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
    const admin = name === ADMIN_NAME;
    if (admin) makeAdmin();
    save();
    render();
    closeModal();
    if (admin) {
      toast(`충성! ${name}님, 관리자 계정입니다 (모든 것이 만렙)`);
      FX.play("fanfare");
      FX.confetti();
      if (!isRename) checkAttendance();
    } else if (!isRename) {
      toast(`충성! ${name} 이병, 입대를 환영합니다`);
      checkAttendance();
    }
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
  else if (d.daily) claimDaily(d.daily);
  else if (d.medal) claimMedal(d.medal);
  else if ("exam" in d) takeExam();
  else if (d.game) startMinigame(d.game);
  else if ("discharge" in d) discharge();
  else if ("export" in d) showExportCode();
  else if ("import" in d) showImportCode();
  else if ("rename" in d) askName(true);
  else if ("reset" in d) resetGame();
});


// ==================================================
// 시작
// ==================================================

// ==================================================
// 게임 탭에 들어오면 띄우는 안내 창
// ==================================================

const NOTICE_KEY = "honorGuardGame.noticeHiddenDate";

function showSongNotice(next) {
  let hiddenToday = false;
  try {
    hiddenToday = localStorage.getItem(NOTICE_KEY) === dateKey();
  } catch (err) { /* 저장소를 못 쓰면 그냥 띄움 */ }

  if (hiddenToday) {
    next();
    return;
  }

  showModal(`
    <div class="big">${icon("music", 64)}</div>
    <h2>군가 다 외우고 오셨습니까?</h2>
    <p>의장대가 · 계룡산 호랑이 · 군조가<br>
      <b class="reward">군가를 다 외운 용사만 입장할 수 있습니다!</b></p>
    <label class="notice-check"><input type="checkbox" id="notice-hide"> 오늘 하루 그만 보기</label>
    <div class="modal-buttons">
      <a class="btn gray" href="index.html">외우러 가기</a>
      <button class="btn" id="notice-ok">다 외웠습니다!</button>
    </div>
  `, null, { closeOnBackground: false });

  document.getElementById("notice-ok").addEventListener("click", () => {
    if (document.getElementById("notice-hide").checked) {
      try {
        localStorage.setItem(NOTICE_KEY, dateKey());
      } catch (err) { /* 무시 */ }
    }
    closeModal();
    toast("충성! 입장을 허가합니다");
    next();
  });
}


// ==================================================
// 시작
// ==================================================

regenStamina();     // 꺼 둔 동안 회복된 체력 반영
save();
fillStaticIcons();
render();

// 연습 링크: game.html?practice=personal → 개인동작을 바로 연습 (기록·보상 없음)
const practiceGame = new URLSearchParams(location.search).get("practice");

if (practiceGame === "personal") {
  startPersonal(true);
} else {
  showSongNotice(() => {
    if (!state.name) askName();
    else checkAttendance();
  });
}

// 1초마다 체력 회복과 날짜 변경 확인
setInterval(() => {
  // 앱을 켜 둔 채로 자정이 지나면 일일 점호
  if (!isModalOpen() && state.attendance.last !== dateKey() && checkAttendance()) return;

  if (regenStamina() || checkDailyReset()) {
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
