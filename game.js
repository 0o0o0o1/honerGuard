// ==================================================
// 의장대 키우기 - 게임 로직
// 숫자(난이도, 보상, 가격)를 바꾸고 싶으면 아래 "게임 데이터" 부분만 고치면 돼요.
// ==================================================


// ==================================================
// 게임 데이터
// ==================================================

const MAX_LEVEL = 36;              // 병사 18호봉(이병~병장) + 간부 18호봉(하사~원사)
const NCO_START = 19;              // 하사 1호봉 (전문하사편 시작)
const BASE_STAMINA = 100;
const REGEN_SECONDS = 20;          // 체력 1 회복에 걸리는 시간(초)
// 게임을 고칠 때마다 이 날짜를 바꿔 주세요 (기록 탭 맨 아래에 표시)
const LAST_UPDATED = "2026.12.17";

const MAX_ITEM_LEVEL = 10;         // 장비 최대 강화 단계

// 계급: 레벨 범위, 계급장, 다음 계급으로 가기 위한 진급 심사 조건
// 병사: 이병 1~3호봉, 일병 1~6호봉, 상병 1~6호봉, 병장 1~3호봉
// 간부(전문하사편): 하사 1~4호봉, 중사 1~5호봉, 상사 1~5호봉, 원사 1~4호봉
// 병장의 "심사"는 전역 신고… 인 줄 알았지만 전문하사 지원서에 사인하게 돼요 (sign)
const RANKS = [
  { name: "이병", from: 1,  to: 3,  bars: 1, exam: { drill: 15, spirit: 10, success: 3 } },
  { name: "일병", from: 4,  to: 9,  bars: 2, exam: { drill: 45, spirit: 30, success: 20, spinBest: 6 } },
  { name: "상병", from: 10, to: 15, bars: 3, exam: { drill: 100, spirit: 65, success: 50, tossBest: 18 } },
  { name: "병장", from: 16, to: 18, bars: 4, exam: {}, sign: true },
  { name: "하사", from: 19, to: 22, pay: 500, chevrons: 1, nco: true, examTitle: "장기복무 선발",
    exam: { drill: 200, spirit: 130, command: 20, success: 70 } },
  { name: "중사", from: 23, to: 27, pay: 800, chevrons: 2, nco: true,
    exam: { drill: 280, spirit: 185, command: 75, success: 85 } },
  { name: "상사", from: 28, to: 32, pay: 1200, chevrons: 3, nco: true,
    exam: { drill: 370, spirit: 270, command: 200, success: 110 } },
  { name: "원사", from: 33, to: 36, pay: 1700, chevrons: 3, star: true, nco: true, exam: null }
];

const EXAM_NAMES = {
  drill: "제식",
  spirit: "정신력",
  command: "지휘력",
  success: "행사 성공 (누적)",
  spinBest: "총 돌리기 최고점",
  tossBest: "던져잡기 최고점"
};

// 다음 호봉까지 필요한 경험치 (레벨 = 이병 1호봉부터 센 순서)
// 숫자를 바꾸면 그 호봉에 걸리는 시간이 바뀌어요.
const XP_TABLE = {
  // 이병  합계 1,100
  1: 150, 2: 400, 3: 550,
  // 일병  합계 20,100
  4: 1900, 5: 2300, 6: 2800, 7: 3500, 8: 4300, 9: 5300,
  // 상병  합계 86,500
  10: 9500, 11: 11000, 12: 13000, 13: 15000, 14: 18000, 15: 20000,
  // 병장  합계 166,000
  16: 41000, 17: 54000, 18: 71000,
  // 하사  합계 149,000
  19: 14000, 20: 30000, 21: 48000, 22: 57000,
  // 중사  합계 499,000
  23: 75000, 24: 86000, 25: 98000, 26: 110000, 27: 130000,
  // 상사  합계 1,070,000
  28: 160000, 29: 180000, 30: 210000, 31: 240000, 32: 280000,
  // 원사 (36 = 최고 호봉)  합계 1,300,000
  33: 390000, 34: 430000, 35: 480000
};

function xpNeeded(level) {
  return XP_TABLE[level] || XP_TABLE[MAX_LEVEL - 1];
}

// 훈련 1회 경험치
// 지금 갈 수 있는 가장 좋은 행사의 "체력 1당 경험치"를 기준으로 삼아요
function baseXpRate() {
  const evs = currentEvents().filter(e => state.level >= e.level);
  return evs.length ? Math.max(...evs.map(e => e.xp / e.cost)) : 2;
}

// 훈련 1회 경험치 = 같은 체력으로 행사 갔을 때의 절반쯤 (대신 능력치가 올라요)
function trainingXp() {
  return Math.round(baseXpRate() * 5);
}

// 제한이 있는 훈련을 이번 복무에서 몇 번 했는지 (늘어난 능력치로 계산)
function trainingCount(t) {
  const [key, value] = Object.entries(t.gain)[0];
  return Math.floor((state[key] || 0) / value);
}

function trainingMaxed(t) {
  return !!t.limit && trainingCount(t) >= t.limit;
}

// 기본 훈련 (병사)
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

// 간부 훈련 (하사부터). 체력 단련은 병사 때와 같은 횟수 제한을 이어 써요.
const NCO_TRAININGS = [
  {
    id: "teach", icon: "boot", name: "병사 교육",
    desc: "후임들에게 제식을 가르친다. 제식 +1 · 지휘력 +1",
    cost: 12, gain: { drill: 1, command: 1 }
  },
  TRAININGS[1],
  {
    id: "lead", icon: "megaphone", name: "지휘 연습",
    desc: "연병장에서 구령 연습. 정신력 +1 · 지휘력 +1",
    cost: 12, gain: { spirit: 1, command: 1 }
  }
];

function currentTrainings() {
  return isNco() ? NCO_TRAININGS : TRAININGS;
}

// 행사: diff(난이도)가 행사력보다 높을수록 실패하기 쉬워요
const EVENTS = [
  // level: 출동 가능한 호봉 (1=이병1, 2=이병2, 4=일병1, 7=일병4, 10=상병1, 13=상병4, 16=병장1)
  { id: "open",      icon: "flag", name: "부대 개방 행사",    level: 1,  diff: 12,  cost: 15, xp: 30,  points: 20 },
  { id: "farewell",  icon: "beret", name: "전역식 의장",       level: 2,  diff: 22,  cost: 20, xp: 60,  points: 35 },
  { id: "battalion", icon: "pennant", name: "대대 창설 기념식",   level: 4,  diff: 42,  cost: 25, xp: 120, points: 60 },
  { id: "memorial",  icon: "flower", name: "현충일 추념식",     level: 7,  diff: 78,  cost: 30, xp: 220, points: 110 },
  { id: "armedday",  icon: "firework", name: "국군의 날 시가행진", level: 10, diff: 125, cost: 35, xp: 380, points: 170 },
  { id: "state",     icon: "trumpet", name: "국빈 환영 행사",     level: 13, diff: 210, cost: 40, xp: 600, points: 260 },
  { id: "national",  icon: "star",    name: "대통령 주관 국가 기념식", level: 16, diff: 320, cost: 45, xp: 900, points: 380 }
];

// 간부 행사: 이번엔 의장대를 "지휘"해요 (하사부터, 간부일 때만 보여요)
const NCO_EVENTS = [
  { id: "welcome",   icon: "flag",     name: "전입 장병 환영식 지휘",   level: 19, diff: 500,  cost: 30, xp: 900,  points: 350 },
  { id: "review",    icon: "pennant",  name: "사단 창설 기념 사열",     level: 21, diff: 560,  cost: 35, xp: 1300, points: 480 },
  { id: "guest",     icon: "beret",    name: "외국군 귀빈 의장 행사",   level: 24, diff: 760,  cost: 40, xp: 1900, points: 650 },
  { id: "nmemorial", icon: "flower",   name: "국가 추념식 의장 지휘",   level: 28, diff: 1100,  cost: 45, xp: 2700, points: 900 },
  { id: "summit",    icon: "trumpet",  name: "국빈 공식 환영식 지휘",   level: 33, diff: 2400, cost: 50, xp: 3800, points: 1300 }
];

function currentEvents() {
  return isNco() ? NCO_EVENTS : EVENTS;
}

// 보급: 장비는 사면(+1) 계속 효과가 있고, 강화할수록 효과가 커져요
const ITEMS = [
  { id: "boots",  icon: "boot", name: "광택 군화",        level: 1,  price: 80,   bonus: { drill: 2 } },
  { id: "gloves", icon: "glove", name: "흰 장갑",          level: 2,  price: 150,  bonus: { spirit: 2 } },
  { id: "cap",    icon: "shako", name: "행사모",           level: 4,  price: 300,  bonus: { drill: 3, spirit: 2 } },
  { id: "patch",  icon: "tiger", name: "호랑이 마크 휘장",  level: 6,  price: 450,  bonus: { staminaBonus: 8 } },
  { id: "helmet", icon: "helmet", name: "백철모",           level: 10, price: 700,  bonus: { drill: 6 } },
  { id: "sword",  icon: "sword", name: "예도",             level: 13, price: 1200, bonus: { drill: 6, spirit: 5 } },
  { id: "rifle",  icon: "rifle", name: "크롬 의장 소총",    level: 16, price: 2000, bonus: { drill: 12 } },
  // 간부 보급 (하사가 되어야 보여요)
  { id: "dress",    icon: "uniform",  name: "간부 정복",   level: 19, price: 3000, bonus: { spirit: 6, command: 1 }, nco: true },
  { id: "baton",    icon: "baton",    name: "지휘봉",      level: 21, price: 4500, bonus: { command: 3 }, nco: true },
  { id: "epaulet",  icon: "epaulet",  name: "금색 견장",   level: 25, price: 6500, bonus: { drill: 6, command: 3 }, nco: true },
  { id: "ncoSword", icon: "ncoSword", name: "간부 예도",   level: 29, price: 9000, bonus: { drill: 10, spirit: 6, command: 4 }, nco: true }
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
  { id: "train",   icon: "dumbbell", name: "훈련 5회",      goal: 5, points: 30, xpMul: 2 },
  { id: "event",   icon: "pennant", name: "행사 출동 3회",  goal: 3, points: 50, xpMul: 3 },
  { id: "success", icon: "check", name: "행사 성공 2회",  goal: 2, points: 60, xpMul: 3 }
];
const NCO_DAILY_MISSIONS = [
  { id: "train", icon: "dumbbell",  name: "교육·연습 5회",  goal: 5, points: 60,  xpMul: 2 },
  { id: "event", icon: "pennant",   name: "행사 지휘 3회",  goal: 3, points: 100, xpMul: 3 },
  { id: "paper", icon: "clipboard", name: "행정 업무 3건",  goal: 3, points: 80,  xpMul: 2 },
  { id: "duty",  icon: "duty",      name: "당직 근무",      goal: 1, points: 150, xpMul: 3 }
];
const ALL_MISSION_IDS = ["train", "event", "success", "paper", "duty"];

function currentMissions() {
  return isNco() ? NCO_DAILY_MISSIONS : DAILY_MISSIONS;
}

const DAILY_ALL_BONUS = 50;   // 3개 모두 끝내면 추가 포상 + 체력 회복

// 훈장 (한 번 받으면 전역해도 유지돼요)
const MEDALS = [
  { id: "first_event", icon: "medalBronze", name: "첫 행사",        desc: "행사 첫 성공",          points: 50,   check: s => s.stats.success >= 1 },
  { id: "train50",     icon: "medalBronze", name: "땀방울",          desc: "훈련 50회",            points: 100,  check: s => s.stats.trainings >= 50 },
  { id: "train300",    icon: "medalSilver", name: "연병장의 주인",    desc: "훈련 300회",           points: 500,  check: s => s.stats.trainings >= 300 },
  { id: "success30",   icon: "medalSilver", name: "행사 베테랑",      desc: "행사 성공 30회",        points: 300,  check: s => s.stats.success >= 30 },
  { id: "success150",  icon: "medalGold", name: "행사의 신",        desc: "행사 성공 150회",       points: 1000, check: s => s.stats.success >= 150 },
  { id: "great10",     icon: "medalSilver", name: "박수갈채",        desc: "대성공 10회",           points: 400,  check: s => s.stats.great >= 10 },
  { id: "spin10",      icon: "medalSilver", name: "칼각 총 돌리기",   desc: "총 돌리기 7점 이상",     points: 300,  check: s => s.stats.spinBest >= 7 },
  { id: "rank2",       icon: "medalBronze", name: "일병 진급",        desc: "일병 달성",            points: 100,  check: s => s.stats.bestLevel >= RANKS[1].from },
  { id: "rank3",       icon: "medalSilver", name: "상병 진급",        desc: "상병 달성",            points: 300,  check: s => s.stats.bestLevel >= RANKS[2].from },
  { id: "rank4",       icon: "medalGold", name: "병장 진급",        desc: "병장 달성",            points: 600,  check: s => s.stats.bestLevel >= RANKS[3].from },
  { id: "rank5",       icon: "medalBronze", name: "속았다…",          desc: "전문하사 임관",         points: 1000, secret: true, check: s => s.stats.bestLevel >= RANKS[4].from },
  { id: "rank6",       icon: "medalSilver", name: "장기복무",          desc: "중사 진급",            points: 1500, secret: true, check: s => s.stats.bestLevel >= RANKS[5].from },
  { id: "rank7",       icon: "medalSilver", name: "부대의 기둥",       desc: "상사 진급",            points: 2500, secret: true, check: s => s.stats.bestLevel >= RANKS[6].from },
  { id: "rank8",       icon: "medalGold",   name: "부대의 전설",       desc: "원사 진급",            points: 5000, secret: true, check: s => s.stats.bestLevel >= RANKS[7].from },
  { id: "stretch20",   icon: "medalSilver", name: "근무 요령",        desc: "몰래 스트레칭 20회 성공",  points: 400,  check: s => s.stats.stretchWins >= 20 },
  { id: "stretch_p10", icon: "medalGold",   name: "투명 인간",        desc: "한 번도 안 걸리고 10회",   points: 800,  check: s => s.stats.stretchPerfect >= 10 },
  { id: "personal50", icon: "medalGold",   name: "개인동작의 정석",   desc: "개인동작 50점 이상",       points: 1500, check: s => s.stats.personalBest >= 50 },
  { id: "personal56", icon: "medalGold",   name: "개인동작 센터",     desc: "개인동작 56점 이상",       points: 3000, check: s => s.stats.personalBest >= 56 },
  { id: "toss18",      icon: "medalGold",   name: "던져잡기 마스터",     desc: "던져잡기 20점 만점",       points: 1000, check: s => s.stats.tossBest >= 20 },
  { id: "upgrade5",    icon: "medalSilver", name: "장비 관리병",      desc: "장비 하나를 +5 강화",    points: 400,  check: s => Object.values(s.items).some(lv => lv >= 5) },
  { id: "upgrade10",   icon: "medalGold", name: "광택의 달인",      desc: "장비 하나를 +10 강화",   points: 1500, check: s => Object.values(s.items).some(lv => lv >= 10) },
  { id: "honor",       icon: "medalGold",   name: "명예 전역",         desc: "원사 명예 전역 (엔딩)",   points: 10000, secret: true, check: s => s.retired },
  { id: "duty10",      icon: "medalSilver", name: "당직 사관",        desc: "당직 근무 10회",         points: 1500, check: s => s.stats.duties >= 10, secret: true },
  { id: "rankFirst",   board: true, icon: "medalGold",   name: "전군 최강 의장대",   desc: "진급 랭킹 1위 달성",      points: 5000, check: s => s.stats.rankFirst >= 1 },
  { id: "dutyPerfect", icon: "medalGold", name: "이상 무!",          desc: "당직 근무 5/5 완벽 대처", points: 2000, check: s => s.stats.dutyPerfect >= 1, secret: true },
  { id: "attend7",     icon: "medalBronze", name: "개근",            desc: "일일 점호 7일 연속",     points: 300,  check: s => s.attendance.best >= 7 },
  { id: "attend30",    icon: "medalGold", name: "한 달 개근",       desc: "일일 점호 30일 연속",    points: 1500, check: s => s.attendance.best >= 30 }
];

// 게임·난이도별 랭킹 1위 훈장 (예: 총 돌리기 일병 난이도 1위)
// 난이도가 높을수록 포상이 커요. 한 번 받으면 순위가 내려가도 유지돼요.
if (typeof MINIGAMES !== "undefined" && typeof GAME_TIERS !== "undefined") {
  MINIGAMES.forEach(g => {
    const [lo, hi] = GAME_TIERS[g.id];
    for (let t = lo; t <= hi; t++) {
      const id = `${g.id}_${t}`;
      MEDALS.push({
        id: "top_" + id,
        board: true,
        nco: t >= 4,
        icon: t === hi ? "medalGold" : t === hi - 1 ? "medalSilver" : "medalBronze",
        name: `${g.name} ${RANKS[t].name}`,
        desc: `${RANKS[t].name} 난이도 랭킹 1위`,
        points: 1000 + t * 500,
        check: st => !!(st.boardFirst && st.boardFirst[id])
      });
    }
  });
}

const BONUS_NAMES = { drill: "제식", spirit: "정신력", command: "지휘력", staminaBonus: "최대 체력" };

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


// 계급장: 병사는 막대, 간부는 V 모양 갈매기 (원사는 위에 별)
function insigniaInner(rank, size = 52) {
  if (!rank.nco) {
    const h = Math.max(4, Math.round(size / 10));
    return `<span style="height:${h}px"></span>`.repeat(rank.bars);
  }
  const n = rank.chevrons;
  const w = Math.round(size * 0.8);
  const gap = rank.star ? 8 : 10;
  const height = 11 + (n - 1) * gap;            // 갈매기 묶음 높이
  const top = (48 - height) / 2 + (rank.star ? 6 : 0);
  let paths = "";
  for (let i = 0; i < n; i++) {
    const y = top + i * gap;
    paths += `<path d="M7 ${y} L24 ${y + 11} L41 ${y}" stroke="#e9e4d0" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  const star = rank.star
    ? `<polygon points="24,1 26.2,6.2 31.8,6.6 27.5,10.1 28.9,15.6 24,12.7 19.1,15.6 20.5,10.1 16.2,6.6 21.8,6.2" fill="#d4a017"/>`
    : "";
  return `<svg width="${w}" height="${w}" viewBox="0 0 48 48">${star}${paths}</svg>`;
}

function rankInsigniaHtml(rank, size = 52) {
  return `<div class="insignia ${rank.nco ? "nco" : ""}" style="width:${size}px;height:${size}px">${insigniaInner(rank, size)}</div>`;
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
  return { date: dateKey(), progress: { train: 0, event: 0, success: 0, stretch: 0, paper: 0, duty: 0 }, claimed: {}, bought: {} };
}


// ==================================================
// 게임 상태 (이게 통째로 저장돼요)
// ==================================================

function newState(name = "") {
  const now = Date.now();
  return {
    version: 4,
    name,
    level: 1,
    xp: 0,
    points: 0,
    stamina: BASE_STAMINA,
    staminaBonus: 0,
    drill: 5,
    spirit: 5,
    command: 0,            // 지휘력 (간부가 되면 올라가요)
    items: {},             // { 장비id: 강화 단계(1~10) }
    examsPassed: 0,        // 이번 복무에서 통과한 진급 심사 수
    retired: false,        // 원사 명예 전역(엔딩)을 봤는지
    retiredAt: 0,
    everAdmin: false,      // 관리자 이름을 한 번이라도 썼으면 랭킹 제외
    rankAt: { 0: now },    // { 계급 번호: 그 계급을 단 시각 } (랭킹용)
    levelAt: now,          // 지금 호봉을 단 시각 (랭킹용)
    ranking: { joined: true, uid: "", refresh: "", sentKey: 0, sent: {} },
    miniPick: {},          // { 게임id: 고른 난이도(계급 단계) }
    bests: {},             // { "게임_난이도": { s: 최고 점수, t: 기록한 시각(초) } } (랭킹용)
    boardFirst: {},        // { "게임_난이도": 1 } 그 랭킹에서 1위를 한 적 있음 (훈장용)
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
      crackdownBest: 0,
      commandBest: 0,
      inspectBest: 0,
      patrolBest: 0,
      papers: 0,
      duties: 0,
      dutyPerfect: 0,
      rankFirst: 0,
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
    command: num(raw.command, 0),
    admin: raw.admin === true,
    retired: raw.retired === true,
    retiredAt: num(raw.retiredAt, 0),
    everAdmin: raw.everAdmin === true || raw.admin === true,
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

  // 버전 3 이하: 그때는 병장 3호봉(18)이 최고였어요 → 경험치를 채워서 바로 "전역 신고"를 할 수 있게
  if ((Number(raw.version) || 1) < 4 && s.level === 18) s.xp = xpNeeded(18);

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
      [...ALL_MISSION_IDS, "all"].forEach(id => {
        if (d.claimed[id]) s.daily.claimed[id] = true;
      });
    }
    CONSUMABLES.forEach(c => {
      s.daily.bought[c.id] = int(d.bought && d.bought[c.id], 0);
    });
  }

  // 랭킹: 계급을 단 시각 (예전 저장은 모르니까 지금 계급은 "지금" 단 것으로)
  s.rankAt = {};
  if (raw.rankAt && typeof raw.rankAt === "object") {
    Object.keys(raw.rankAt).forEach(k => {
      const t = Number(raw.rankAt[k]);
      if (Number.isInteger(+k) && t > 0) s.rankAt[k] = t;
    });
  }
  const tierNow = RANKS.indexOf(getRank(s.level));
  if (!s.rankAt[0]) s.rankAt[0] = s.createdAt;
  if (!s.rankAt[tierNow]) s.rankAt[tierNow] = tierNow === 0 ? s.createdAt : Date.now();
  // 지금 호봉을 단 시각 (예전 저장: 계급 첫 호봉이면 진급 시각, 아니면 "지금")
  const lvAt = Number(raw.levelAt);
  s.levelAt = lvAt > 0 ? lvAt : s.level === getRank(s.level).from ? s.rankAt[tierNow] : Date.now();

  const rk = raw.ranking && typeof raw.ranking === "object" ? raw.ranking : {};
  const sent = {};
  if (rk.sent && typeof rk.sent === "object") {
    Object.keys(rk.sent).forEach(k => { if (/^[a-z]+_\d$/.test(k)) sent[k] = num(rk.sent[k], 0); });
  }
  s.ranking = {
    joined: true,            // 랭킹은 모두 자동 참여 (이름 없이 순위만)
    uid: typeof rk.uid === "string" ? rk.uid : "",
    refresh: typeof rk.refresh === "string" ? rk.refresh : "",
    sentKey: num(rk.sentKey, 0),
    sent
  };

  // 미니게임 난이도 선택 / 난이도별 최고 기록
  s.miniPick = {};
  if (raw.miniPick && typeof raw.miniPick === "object") {
    Object.keys(raw.miniPick).forEach(k => {
      const t = Number(raw.miniPick[k]);
      if (typeof GAME_TIERS !== "undefined" && GAME_TIERS[k] && Number.isInteger(t)) s.miniPick[k] = t;
    });
  }
  s.boardFirst = {};
  if (raw.boardFirst && typeof raw.boardFirst === "object") {
    Object.keys(raw.boardFirst).forEach(k => { if (/^[a-z]+_\d$/.test(k) && raw.boardFirst[k]) s.boardFirst[k] = 1; });
  }
  s.bests = {};
  if (raw.bests && typeof raw.bests === "object") {
    Object.keys(raw.bests).forEach(k => {
      const b = raw.bests[k];
      if (/^[a-z]+_\d$/.test(k) && b && Number(b.s) >= 0 && Number(b.t) > 0) {
        s.bests[k] = { s: Math.round(Number(b.s)), t: Math.floor(Number(b.t)) };
      }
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
  if (state.admin) return ADMIN_STAMINA[state.name] || 1000;     // 관리자 계정
  return BASE_STAMINA + state.staminaBonus + itemBonus("staminaBonus");
}

function totalDrill() {
  return state.drill + itemBonus("drill");
}

function totalSpirit() {
  return state.spirit + itemBonus("spirit");
}

function totalCommand() {
  return state.command + itemBonus("command");
}

// 간부(하사 이상)인지
function isNco(level = state.level) {
  return !!getRank(level).nco;
}

// 행사력 = 제식×2 + 정신력 + 지휘력×3
function eventPower() {
  return totalDrill() * 2 + totalSpirit() + totalCommand() * 3;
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
    command: totalCommand(),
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
  if (getRank().sign) {
    startSignCeremony();    // 전역… 인 줄 알았지만
    return;
  }

  const nextRank = RANKS[RANKS.indexOf(getRank()) + 1].name;
  state.examsPassed++;
  addXp(0);              // 막혀 있던 레벨업 진행
  save();
  render();

  showModal(`
    <div class="big">${icon("clipboard", 64)}</div>
    <h2>${getRank(state.level - 1).examTitle ? "장기복무 선발!" : "진급 심사 합격!"}</h2>
    <p>심사관: "${isNco() ? "지휘력, 정신 자세 모두 훌륭하다." : "제식, 정신 자세 모두 훌륭하다."} ${nextRank} 진급을 승인한다!"</p>
    <div class="modal-buttons"><button class="btn" data-close>감사합니다!</button></div>
  `, showPendingLevelUp);
  FX.play("success");
}


// ==================================================
// 전역… 인 줄 알았지만 (병장 → 하사)
// ① 전역식 → ② "서류 하나만 사인하고 가라" → 손가락으로 사인
// → ③ 서류 제목 공개: 전문하사 임용 지원서 → 하사 임관
// ==================================================

function startSignCeremony() {
  const name = escapeHtml(state.name);

  // ① 전역식
  showModal(`
    <div class="big">${icon("beret", 72)}</div>
    <h2>전역을 축하합니다!</h2>
    <p>${name} 병장, 그동안 정말 수고 많았다.</p>
    <p class="help">이제 사회로 나갈 시간이에요.</p>
    <div class="modal-buttons"><button class="btn" id="sg-next">충성! 전역을 신고합니다</button></div>
  `, null, { closeOnBackground: false });
  FX.play("fanfare");
  FX.confetti(120);
  document.getElementById("sg-next").addEventListener("click", signStep);

  // ② 사인
  function signStep() {
    showModal(`
      <h2>잠깐!</h2>
      <p>행정보급관: "아 맞다, 가기 전에 서류 하나만 사인하고 가라.<br>전역 관련 서류야~ 별거 아니야."</p>
      <div class="paper">
        <div class="paper-title hidden-title">□□□□ 지원서</div>
        <div class="paper-lines"><i></i><i></i><i></i></div>
        <div class="paper-row"><span>성명</span><b>${name}</b></div>
        <div class="paper-row"><span>서명</span><small>아래 칸에 손가락으로 사인하세요</small></div>
        <canvas class="sign-pad" id="sign-pad"></canvas>
      </div>
      <div class="modal-buttons">
        <button class="btn gray" id="sg-clear">다시 쓰기</button>
        <button class="btn" id="sg-done" disabled>사인 완료</button>
      </div>
    `, null, { closeOnBackground: false });

    const canvas = document.getElementById("sign-pad");
    const done = document.getElementById("sg-done");
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1a2b6b";

    let drawing = false;
    let last = null;
    let inked = 0;

    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener("pointerdown", e => {
      e.preventDefault();
      drawing = true;
      last = pos(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener("pointermove", e => {
      if (!drawing) return;
      e.preventDefault();
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      inked += Math.hypot(p.x - last.x, p.y - last.y);
      last = p;
      if (inked > 120) done.disabled = false;
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);

    document.getElementById("sg-clear").addEventListener("click", () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      inked = 0;
      done.disabled = true;
    });
    done.addEventListener("click", () => revealStep(canvas.toDataURL("image/png")));
  }

  // ③ 공개
  function revealStep(signature) {
    showModal(`
      <div class="paper reveal">
        <div class="paper-title">전문하사 임용 지원서</div>
        <div class="paper-lines"><i></i><i></i><i></i></div>
        <div class="paper-row"><span>성명</span><b>${name}</b></div>
        <div class="paper-row"><span>서명</span></div>
        <img class="sign-img" src="${signature}" alt="">
        <div class="stamp">접수 완료</div>
      </div>
      <h2 class="gasp">…예?</h2>
      <p>행정보급관: "축하한다! 내일부터 <b>하사</b>다.<br>짐은 간부 숙소로 옮겨 놔라~"</p>
      <div class="modal-buttons"><button class="btn" id="sg-ok">…충성.</button></div>
    `, null, { closeOnBackground: false });
    FX.play("fail");
    setTimeout(() => { FX.shake(); FX.play("whistle"); }, 450);

    document.getElementById("sg-ok").addEventListener("click", () => {
      closeModal();
      endAdminAtSign();
      state.examsPassed++;
      addXp(0);              // 막혀 있던 레벨업 진행 → 하사 1호봉
      save();
      render();
      showPendingLevelUp();  // 하사 임관 축하
    });
  }
}



// ==================================================
// 엔딩: 원사 명예 전역
// ==================================================

function endingCard() {
  if (state.retired) {
    return `
    <div class="card exam">
      <div class="exam-title">${icon("medalGold", 22)} 명예 전역 완료</div>
      <div class="help">부대의 전설, ${escapeHtml(state.name)} 원사. 계속 복무하며 기록을 쌓을 수 있어요.</div>
      <button class="btn wide" data-diary>복무 일지 보기</button>
    </div>`;
  }
  return `
    <div class="card exam">
      <div class="exam-title">${icon("beret", 22)} 명예 전역</div>
      <div class="help">원사 최고 호봉에 올랐어요. 이제 정말로, 진짜로 전역할 시간이에요.</div>
      <button class="btn wide" data-ending>명예 전역식 하기</button>
    </div>`;
}

function serviceDays(until = Date.now()) {
  return Math.floor((until - state.createdAt) / 86400000) + 1;
}

function startEnding() {
  if (!isMaxLevel()) return;
  const name = escapeHtml(state.name);

  // ① 명예 전역식
  showModal(`
    <div class="big">${icon("medalGold", 72)}</div>
    <h2>명예 전역식</h2>
    <p>이병으로 들어와 원사까지.<br><b>${name} 원사</b>의 긴 복무가 오늘 끝납니다.</p>
    <p class="help">연병장에 후배 의장대원들이 도열해 있어요.</p>
    <div class="modal-buttons"><button class="btn" id="ed-next">연병장으로</button></div>
  `, null, { closeOnBackground: false });
  FX.play("fanfare");
  document.getElementById("ed-next").addEventListener("click", salute);

  // ② 후배들의 마지막 받들어총
  function salute() {
    showModal(`
      <div class="ending-salute">${[0, 1, 2, 3, 4].map(i => `<span style="animation-delay:${i * 0.12}s">${rifleSvg(34)}</span>`).join("")}</div>
      <h2>"받들어—총!"</h2>
      <p>후배들이 일제히 총을 받들어요.<br>총 돌리던 이병 시절이 떠오릅니다.</p>
      <div class="modal-buttons"><button class="btn" id="ed-next">경례를 받는다</button></div>
    `, null, { closeOnBackground: false });
    FX.play("great");
    document.getElementById("ed-next").addEventListener("click", paper);
  }

  // ③ 그 서류… 또?
  function paper() {
    showModal(`
      <h2>잠깐!</h2>
      <p>행정보급관: "원사님, 가시기 전에 서류 하나만 사인 부탁드립니다~"</p>
      <div class="paper">
        <div class="paper-title hidden-title">□□□□ 신청서</div>
        <div class="paper-lines"><i></i><i></i><i></i></div>
        <div class="paper-row"><span>성명</span><b>${name}</b></div>
      </div>
      <p class="help">…어디서 많이 본 장면인데?</p>
      <div class="modal-buttons">
        <button class="btn" id="ed-read">이번엔 꼼꼼히 읽는다</button>
      </div>
    `, null, { closeOnBackground: false });
    FX.play("whistle");
    document.getElementById("ed-read").addEventListener("click", reveal);
  }

  function reveal() {
    showModal(`
      <div class="paper reveal">
        <div class="paper-title">명예 전역 신청서</div>
        <div class="paper-lines"><i></i><i></i><i></i></div>
        <div class="paper-row"><span>성명</span><b>${name}</b></div>
        <div class="paper-row"><span>계급</span><b>원사</b></div>
        <div class="stamp">승인</div>
      </div>
      <h2>진짜였다.</h2>
      <p>행정보급관: "하하, 이번엔 진짜 전역 서류입니다.<br>그동안 정말 고생 많으셨습니다, 원사님."</p>
      <div class="modal-buttons"><button class="btn" id="ed-next">사인한다</button></div>
    `, null, { closeOnBackground: false });
    FX.play("success");
    document.getElementById("ed-next").addEventListener("click", () => {
      if (!state.retired) {
        state.retired = true;
        state.retiredAt = Date.now();
        save();
        render();
      }
      showServiceDiary(true);
    });
  }
}

// 복무 일지 (엔딩 마지막 화면, 기록 탭에서 다시 보기)
function showServiceDiary(isEnding) {
  const s = state.stats;
  const until = state.retiredAt || Date.now();
  const medals = MEDALS.filter(m => state.medals[m.id] || (m.id === "honor" && state.retired)).length;
  const date = t => new Date(t).toLocaleDateString("ko-KR");
  const row = (label, value) => `<div class="diary-row"><span>${label}</span><b>${value}</b></div>`;

  showModal(`
    <div class="diary">
      <div class="diary-title">복무 일지</div>
      <div class="diary-name">원사 ${escapeHtml(state.name)}</div>
      ${row("복무 기간", `${date(state.createdAt)} ~ ${date(until)}`)}
      ${row("총 복무일", `${fmt(serviceDays(until))}일`)}
      ${row("훈련", `${fmt(s.trainings)}회`)}
      ${row("행사", `${fmt(s.events)}회 출동 · ${fmt(s.success)}회 성공`)}
      ${row("대성공", `${fmt(s.great)}회`)}
      ${row("총 돌리기 / 던져잡기", `${s.spinBest}점 / ${s.tossBest}점`)}
      ${row("개인동작", `${s.personalBest}점`)}
      ${row("당직 근무", `${fmt(s.duties)}회`)}
      ${row("모은 포상점수", `${fmt(s.pointsEarned)}점`)}
      ${row("훈장", `${medals} / ${MEDALS.length}개`)}
    </div>
    ${isEnding ? `
      <h2>충성!</h2>
      <p>의장대 키우기를 끝까지 플레이해 주셔서 감사합니다.</p>
      <p class="help">이 게임을 만든 의장대원도 전역했습니다.<br>훈장 「명예 전역」을 받으러 임무 탭으로 가세요.</p>
    ` : ""}
    <div class="modal-buttons"><button class="btn" data-close>${isEnding ? "충성!" : "닫기"}</button></div>
  `);
  if (isEnding) {
    FX.play("fanfare");
    FX.confetti(160);
  }
}

// ==================================================
// 저장
// ==================================================

function save() {
  GameSave.save(state);
  if (typeof rankSync === "function") rankSync();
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

  const gained = Math.round(amount);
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
      setTimeout(() => toast(getRank().sign
        ? "경험치가 가득 찼어요! 훈련 탭에서 전역 신고를 하세요"
        : "경험치가 가득 찼어요! 훈련 탭에서 진급 심사를 받으세요"), 300);
    }
  }

  if (state.level > oldLevel) {
    fillStamina();     // 레벨이 오르면 체력을 꽉 채워 준다
    state.stats.bestLevel = Math.max(state.stats.bestLevel, state.level);
    state.levelAt = Date.now();     // 랭킹용 호봉 단 시각

    const newRank = getRank().name;
    if (newRank !== oldRank) {
      pendingPromotion = newRank;
      state.rankAt[RANKS.indexOf(getRank())] = Date.now();   // 랭킹용 진급 시각
    }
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
    const firstNco = getRank().nco && getRank().from === NCO_START;
    showModal(`
      <div class="big">${rankInsigniaHtml(getRank(), 72)}</div>
      <h2>${firstNco ? "하사 임관!" : `${rank} 진급!`}</h2>
      <p>${firstNco
        ? `${escapeHtml(state.name)} 하사, 임관을 축하합니다.<br>이제 당신은 <b>간부</b>입니다.`
        : `${escapeHtml(state.name)} ${rank}, 진급을 축하합니다!`}</p>
      <p>${rankLabel()} · 체력이 모두 회복됐어요</p>
      ${firstNco ? "<p class='reward'>간부 훈련 · 행사 지휘 · 지휘력 해금</p>" : ""}
      ${isMaxLevel() ? "<p class='reward'>원사 최고 호봉 달성! 부대의 전설이 되었습니다</p><p class='help'>훈련 탭에서 명예 전역식을 할 수 있어요</p>" : ""}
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
      ? "원사 최고 호봉 달성! 부대의 전설이 되었습니다"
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

// 일일 임무 경험치: 지금 계급의 훈련 경험치 × 배수
function dailyXp(mission) {
  return trainingXp() * mission.xpMul;
}

function dailyReward(mission) {
  return Math.round(mission.points * (1 + state.level / 6));
}

function claimDaily(id) {
  checkDailyReset();
  const d = state.daily;

  if (id === "all") {
    const allDone = currentMissions().every(m => d.claimed[m.id]);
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

  const m = currentMissions().find(x => x.id === id);
  if (!m || d.claimed[id] || d.progress[id] < m.goal) return;

  d.claimed[id] = true;
  const pts = dailyReward(m);
  state.points += pts;
  state.stats.pointsEarned += pts;
  const xp = addXp(dailyXp(m));

  save();
  render();
  toast(`임무 완료! 포상 +${pts}점 · 경험치 +${xp}`);
  if (!showPendingLevelUp()) {
    FX.play("buy");
    FX.float(`+${pts}점`, "points", "#d4a017");
  }
}

// 간부 봉급: 계급 기본급 + 호봉 + 연속 출근 수당
function salary(streak = state.attendance.streak) {
  const base = getRank().pay || 0;
  return base + hobong() * 60 + Math.min(streak, 7) * 40;
}

// 하루 첫 접속 때 일일 점호 (연속 출석일수만큼 포상이 커져요)
function checkAttendance() {
  const today = dateKey();
  const a = state.attendance;
  if (a.last === today || !state.name) return false;

  a.streak = a.last === yesterdayKey() ? a.streak + 1 : 1;
  a.best = Math.max(a.best, a.streak);
  a.last = today;

  const nco = isNco();
  const pts = nco ? salary() : 20 + Math.min(a.streak, 7) * 10;
  state.points += pts;
  state.stats.pointsEarned += pts;
  fillStamina();
  checkDailyReset();
  save();
  render();

  if (nco) {
    showModal(`
      <div class="big">${icon("wallet", 64)}</div>
      <h2>봉급 지급</h2>
      <p>"${getRank().name} ${escapeHtml(state.name)}, 오늘도 수고 많다."</p>
      <p class="reward">${a.streak}일 연속 출근 · 봉급 +${fmt(pts)}점 · 체력 모두 회복</p>
      <p class="help">계급·호봉이 오를수록, 연속으로 출근할수록 봉급이 많아져요</p>
      <div class="modal-buttons"><button class="btn" data-close>감사합니다!</button></div>
    `);
    FX.play("buy");
    return true;
  }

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
// 간부 업무: 행정 업무, 당직 근무
// ==================================================

const PAPER_COST = 15;
const DUTY_COST = 40;

const PAPERS = [
  "휴가 신청서 결재", "탄약 불출 대장 확인", "행사 계획서 작성", "병사 상담 일지 작성",
  "보급품 수불 대장 정리", "근무표 작성", "의장 장비 점검표 작성", "외출 명단 보고",
  "행사 결과 보고서 작성", "교육 훈련 일지 정리"
];

// 당직 상황: [상황, 잘한 대처, 잘못한 대처]
const DUTY_EVENTS = [
  ["00:40 대대 당직사령 확인 전화가 울린다.", "바로 받아서 \"이상 무\" 보고", "자는 척하고 안 받는다"],
  ["01:20 생활관에서 휴대폰 불빛이 보인다.", "조용히 다가가 확인한다", "나도 폰을 꺼낸다"],
  ["02:10 불침번이 꾸벅꾸벅 졸고 있다.", "깨워서 근무 교대 시간 확인", "옆에서 같이 존다"],
  ["02:50 행정반에 PX 냉동치킨 냄새가 퍼진다.", "냄새의 출처를 추적한다", "한 조각 얻어먹는다"],
  ["03:30 탄약고 경계 근무자 교대 시간이다.", "교대 인원과 장비를 직접 확인", "알아서 했겠지 하고 넘긴다"],
  ["04:10 상황실로 긴급 전파 메시지가 왔다.", "지침대로 즉시 전파", "아침에 한꺼번에 보고"],
  ["04:40 의장대대 창고 문이 살짝 열려 있다.", "안을 확인하고 잠근다", "바람 때문이겠지"],
  ["05:20 기상 40분 전, 오늘은 큰 행사 날이다.", "행사 준비물을 미리 점검", "기상 나팔을 일찍 튼다"],
  ["03:00 신병이 잠이 안 온다며 찾아왔다.", "잠깐 이야기를 들어준다", "\"군대가 원래 그래\"로 끝"],
  ["01:50 화장실에서 이상한 소리가 난다.", "손전등을 들고 확인한다", "못 들은 걸로 한다"]
];

function ncoWorkMult() {
  return 1 + 0.5 * Math.max(0, RANKS.indexOf(getRank()) - 4);
}

function ncoWorkHtml() {
  const d = state.daily;
  const dutyDone = d.progress.duty >= 1;
  return `
    <div class="section-title">간부 업무</div>
    <div class="action">
      <div class="icon">${icon("stamp", 30)}</div>
      <div class="info">
        <div class="title">행정 업무</div>
        <div class="desc">서류 한 건 처리 · 체력 ${PAPER_COST} · 경험치 ${fmt(paperXp())} · 포상 ${fmt(paperPoints())}점 · 정신력 +1</div>
      </div>
      <button class="btn" data-paper ${state.stamina < PAPER_COST ? "disabled" : ""}>처리</button>
    </div>
    <div class="action ${dutyDone ? "done" : ""}">
      <div class="icon">${icon("duty", 30)}</div>
      <div class="info">
        <div class="title">당직 근무</div>
        <div class="desc">하루 한 번 · 체력 ${DUTY_COST} · 밤사이 상황 5개에 대처해요 (지휘력 보상)</div>
      </div>
      ${dutyDone
        ? `<button class="btn gray" disabled>근무 끝</button>`
        : `<button class="btn" data-duty ${state.stamina < DUTY_COST ? "disabled" : ""}>근무 서기</button>`}
    </div>
  `;
}

function paperXp() { return Math.round(trainingXp() * 2.4); }
function paperPoints() { return Math.round(40 * ncoWorkMult()); }

function doPaperwork() {
  if (!isNco()) return;
  if (!useStamina(PAPER_COST)) return;
  const doc = PAPERS[Math.floor(Math.random() * PAPERS.length)];
  const pts = paperPoints();
  state.points += pts;
  state.stats.pointsEarned += pts;
  state.spirit += 1;
  state.stats.papers++;
  trackDaily("paper");
  const xp = addXp(paperXp());
  save();
  render();
  if (!showPendingLevelUp()) {
    toast(`${doc} 완료! 경험치 +${xp} · 포상 +${pts}점`);
    FX.play("buy");
    FX.float(`+${xp}`, "xp-bar", "#d4a017");
  }
}

function startDuty() {
  if (!isNco()) return;
  checkDailyReset();
  if (state.daily.progress.duty >= 1) return;
  if (!useStamina(DUTY_COST)) return;
  // 체력만 쓰고 창을 닫아도 오늘 근무는 시작된 것으로 처리
  state.daily.progress.duty = 1;
  save();
  render();

  const picks = [...DUTY_EVENTS].sort(() => Math.random() - 0.5).slice(0, 5)
    .sort((a, b) => a[0].localeCompare(b[0]));
  let i = 0, score = 0;
  const log = [];

  function step() {
    if (i >= picks.length) return finish();
    const [what, good, bad] = picks[i];
    const opts = Math.random() < 0.5 ? [[good, 1], [bad, 0]] : [[bad, 0], [good, 1]];
    showModal(`
      <div class="big">${icon("duty", 56)}</div>
      <h2>당직 근무 ${i + 1} / ${picks.length}</h2>
      <p class="duty-what">${what}</p>
      <div class="duty-opts">
        ${opts.map(([t, ok]) => `<button class="btn duty-opt" data-ok="${ok}">${t}</button>`).join("")}
      </div>
    `, null, { closeOnBackground: false });
    modalBox.querySelectorAll(".duty-opt").forEach(b => b.addEventListener("click", () => {
      const ok = b.dataset.ok === "1";
      if (ok) { score++; FX.play("success"); } else { FX.play("fail"); FX.shake(); }
      log.push(ok);
      i++;
      step();
    }));
  }

  function finish() {
    const m = ncoWorkMult() * (0.4 + 0.12 * score);
    const xpBase = Math.round(1200 * m);
    const pts = Math.round(400 * m);
    const cmd = score + Math.max(0, RANKS.indexOf(getRank()) - 4);
    state.points += pts;
    state.stats.pointsEarned += pts;
    state.command += cmd;
    state.stats.duties++;
    if (score === picks.length) state.stats.dutyPerfect++;
    const xp = addXp(xpBase);
    save();
    render();
    const verdict = score === 5 ? "이상 무! 완벽한 당직이었어요."
      : score >= 3 ? "무난하게 밤을 넘겼어요."
      : "다음 날 아침, 대대장님이 찾으신다…";
    showModal(`
      <div class="big">${icon(score >= 3 ? "check" : "fail", 56)}</div>
      <h2>당직 근무 끝</h2>
      <p class="duty-log">${log.map(ok => icon(ok ? "check" : "fail", 22)).join("")}</p>
      <p>${verdict}</p>
      <p class="reward">대처 ${score} / ${picks.length} · 경험치 +${fmt(xp)} · 포상 +${fmt(pts)}점 · 지휘력 +${cmd}</p>
      <div class="modal-buttons"><button class="btn" data-close>퇴근!</button></div>
    `, () => showPendingLevelUp());
    if (score >= 3) { FX.play("great"); if (score === 5) FX.confetti(50); }
  }

  step();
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
  const t = currentTrainings().find(x => x.id === id);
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
  const ev = currentEvents().find(x => x.id === id);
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
      const keepRanking = state.ranking;
      state = cleanState(GameSave.importCode(code));
      if (!state.ranking.uid && keepRanking.uid) state.ranking = keepRanking;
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
      const keepRanking = state.ranking;   // 랭킹 번호는 남겨요 (서버엔 최고 기록만 남아요)
      state = newState();
      state.ranking = keepRanking;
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
  if (typeof renderRanking === "function") renderRanking();
}

function renderStatus() {
  const rank = getRank();
  const max = maxStamina();
  const need = xpNeeded(state.level);

  const insignia = document.getElementById("insignia");
  insignia.className = "insignia" + (rank.nco ? " nco" : "");
  insignia.innerHTML = rank.nco ? insigniaInner(rank, 52) : "<span></span>".repeat(rank.bars);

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
    hobongLabel = rank.sign ? "전역 신고까지" : `${nextRank.name} ${rank.examTitle || "진급 심사"}까지`;
    if (examWaiting) hobongText = rank.sign ? "전역 신고 대기" : "심사 대기 중";
  }

  document.getElementById("hobong-label").textContent = hobongLabel;
  document.getElementById("xp-text").textContent = hobongText;
  document.getElementById("xp-bar").style.width =
    isMaxLevel() ? "100%" : Math.min(100, state.xp / need * 100) + "%";

  // ② 계급 진급 바 (병장은 전역까지)
  const rp = rankProgress();
  let rankText = `남은 경험치 ${fmt(rp.total - rp.done)}`;
  if (isMaxLevel()) rankText = "MAX";
  else if (examWaiting) rankText = rank.sign ? "전역 신고 대기" : "진급 심사 대기";

  // 병장일 땐 "하사 진급까지"라고 쓰면 반전이 들키니까 "전역까지"
  document.getElementById("rank-label").textContent =
    rank.sign ? "전역까지" : nextRank ? `${nextRank.name} 진급까지` : "최고 호봉까지";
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
  document.getElementById("stat-command").textContent = fmt(totalCommand());
  document.querySelector(".stats").classList.toggle("nco", isNco());
  document.body.classList.toggle("nco-mode", isNco());

  // 받을 보상이 있으면 임무 탭에 빨간 점
  const missionTab = document.querySelector('[data-panel="mission"]');
  missionTab.classList.toggle("has-dot", hasClaimable());
}

function renderExamCard() {
  if (isMaxLevel()) return endingCard();
  if (!isExamBlocked()) return "";

  const rank = getRank();
  if (rank.sign) {
    const ready = state.xp >= xpNeeded(state.level);
    return `
    <div class="card exam">
      <div class="exam-title">${icon("beret", 22)} 전역 신고</div>
      <div class="help">${ready
        ? "드디어 전역입니다! 그동안 고생 많았어요."
        : "경험치를 가득 채우면 전역 신고를 할 수 있어요."}</div>
      <ul class="req-list">
        <li class="${ready ? "ok" : ""}">
          <span>${icon(ready ? "check" : "fail", 14)} 경험치</span>
          <span>${ready ? "가득" : percent(state.xp / xpNeeded(state.level))} / 가득</span>
        </li>
      </ul>
      <button class="btn wide" data-exam ${ready ? "" : "disabled"}>전역하기</button>
    </div>
  `;
  }

  const nextRank = RANKS[RANKS.indexOf(rank) + 1].name;
  const examTitle = rank.examTitle || `${nextRank} 진급 심사`;
  const xpFull = state.xp >= xpNeeded(state.level);
  const reqs = examRequirements();

  const rows = [
    { name: "경험치", have: xpFull ? "가득" : `${percent(state.xp / xpNeeded(state.level))}`, need: "가득", ok: xpFull },
    ...reqs.map(r => ({ ...r, have: fmt(r.have), need: fmt(r.need) }))
  ];

  return `
    <div class="card exam">
      <div class="exam-title">${icon("clipboard", 22)} ${examTitle}</div>
      <div class="help">조건을 모두 채우고 심사를 받아야 ${nextRank}${rank.examTitle ? "(장기복무)" : ""}로 진급해요.</div>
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

  html += `<div class="section-title">${isNco() ? "간부 훈련" : "기본 훈련"} · 경험치 +${trainingXp()}</div>`;

  html += currentTrainings().map(t => {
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
  const formula = isNco() ? "제식×2 + 정신력 + 지휘력×3" : "제식×2 + 정신력";
  let html = `<div class="section-title">내 행사력 ${fmt(eventPower())} (${formula}) · 대성공 확률 ${percent(greatChance())}</div>`;

  html += currentEvents().map(ev => {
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
        <button class="btn" data-event="${ev.id}" ${locked || state.stamina < ev.cost ? "disabled" : ""}>${isNco() ? "지휘" : "출동"}</button>
      </div>
    `;
  }).join("");

  document.getElementById("panel-event").innerHTML = html;
}

function hasClaimable() {
  const d = state.daily;
  const missions = currentMissions();
  const dailyReady = missions.some(m => !d.claimed[m.id] && d.progress[m.id] >= m.goal);
  const allReady = !d.claimed.all && missions.every(m => d.claimed[m.id]);
  return dailyReady || allReady || claimableMedals().length > 0;
}

function renderMissions() {
  const d = state.daily;
  const a = state.attendance;

  let html = `
    <div class="section-title">일일 점호</div>
    <div class="card attend">
      <div><b>${a.streak}일</b> 연속 출석 중 <span class="help">(최고 ${a.best}일)</span></div>
      <div class="help">${isNco() ? "매일 처음 들어오면 봉급(포상점수)과 체력 회복을 받아요." : "매일 처음 들어오면 포상점수와 체력 회복을 받아요."}</div>
    </div>

    <div class="section-title">오늘의 임무 · 자정에 초기화</div>
  `;

  if (isNco()) html = html.replace('<div class="section-title">오늘의 임무', ncoWorkHtml() + '<div class="section-title">오늘의 임무');

  html += currentMissions().map(m => {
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
          <div class="desc">${prog} / ${m.goal} · 포상 ${dailyReward(m)}점 · 경험치 ${fmt(dailyXp(m))}</div>
        </div>
        ${button}
      </div>
    `;
  }).join("");

  const allClaimed = currentMissions().every(m => d.claimed[m.id]);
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
  html += `<div class="section-title">훈장 ${owned} / ${MEDALS.length}</div>`;
  html += `<div class="medals">`;
  html += MEDALS.filter(m => !m.board).map(medalCell).join("");
  html += `</div>`;

  // 랭킹 1위 훈장 (간부 게임 것은 간부가 된 뒤에만 보여요)
  html += `<div class="section-title">랭킹 1위 훈장</div>`;
  html += `<p class="help">게임마다, 난이도마다 랭킹 1위를 하면 받아요. 높은 난이도일수록 포상이 커요.</p>`;
  html += `<div class="medals">`;
  html += MEDALS.filter(m => m.board && (!m.nco || isNco() || state.medals[m.id])).map(medalCell).join("");
  html += `</div>`;

  document.getElementById("panel-mission").innerHTML = html;
}

function medalCell(m) {
  const has = state.medals[m.id];
  const ready = !has && m.check(state);
  // 간부편 훈장은 병장 때까지 비밀 (반전이 들키지 않게)
  const hidden = m.secret && !has && !ready && !isNco();
  return `
    <div class="medal ${has ? "owned" : ready ? "ready" : ""}">
      <div class="medal-icon">${icon(has || ready ? m.icon : "lock", 34)}</div>
      <div class="medal-name">${hidden ? "???" : m.name}</div>
      <div class="medal-desc">${hidden ? "비밀 훈장" : m.desc}</div>
      ${ready
        ? `<button class="btn" data-medal="${m.id}">받기 +${fmt(m.points)}</button>`
        : `<div class="medal-desc">${has ? "수여 완료" : `포상 ${fmt(m.points)}점`}</div>`}
    </div>
  `;
}

function renderShop() {
  let html = `<div class="section-title">장비 · 사면 계속 적용, 최대 +${MAX_ITEM_LEVEL}까지 강화 · 보유 ${fmt(state.points)}점</div>`;

  html += ITEMS.filter(item => !item.nco || isNco()).map((item, i, list) => {
    const header = item.nco && !(list[i - 1] || {}).nco ? `<div class="section-title">간부 보급</div>` : "";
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

    return header + `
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
  const medals = MEDALS.filter(m => state.medals[m.id]).length;

  const box = (ico, label, value) =>
    `<div><span class="stat-label">${icon(ico, 14)} ${label}</span><b>${value}</b></div>`;

  let html = `
    ${state.retired ? `
    <div class="card exam">
      <div class="exam-title">${icon("medalGold", 22)} 명예 전역 완료</div>
      <div class="help">${new Date(state.retiredAt || Date.now()).toLocaleDateString("ko-KR")} 원사로 명예 전역했어요.</div>
      <button class="btn wide" data-ending>엔딩 다시 보기</button>
    </div>` : ""}
    <div class="section-title">복무 기록</div>
    <div class="records">
      ${box("calendar", "복무일", days + "일째")}
      ${isNco() ? box("megaphone", "지휘력", fmt(totalCommand())) : ""}
      ${box("dumbbell", "훈련", fmt(s.trainings) + "회")}
      ${box("rifle", "총 돌리기 최고", s.spinBest + " / 10점")}
      ${box("toss", "던져잡기 최고", s.tossBest + " / 20점")}
      ${box("personal", "개인동작 최고", s.personalBest + " / 60점")}
      ${isNco() ? box("stretch", "스트레칭 단속 최고", s.crackdownBest + "명") : ""}
      ${isNco() ? box("megaphone", "구령 지휘 최고", s.commandBest + " / 32점") : ""}
      ${isNco() ? box("clipboard", "복장 검열 최고", s.inspectBest + "명") : ""}
      ${isNco() ? box("lock", "당직 순찰 최고", s.patrolBest + "명") : ""}
      ${isNco() ? box("stamp", "행정 업무", fmt(s.papers) + "건") : ""}
      ${isNco() ? box("duty", "당직 근무", fmt(s.duties) + "회") : ""}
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

// 관리자(테스트) 계정: 이름을 이렇게 하면 만렙이 돼요
//  김병장 → 병장 만렙 (바로 전역 신고 → 전문하사 사인 장면을 볼 수 있어요)
//  김원사 → 원사 만렙 (모든 것이 최고)
const ADMIN_NAMES = { "김병장": 18, "김원사": MAX_LEVEL };
const ADMIN_STAMINA = { "김병장": 1000, "김원사": 5000 };

// 김병장이 사인하면 관리자 혜택이 끝나고, 평범하게 하사 1호봉이 된 계정과 똑같아져요
function endAdminAtSign() {
  if (!state.admin) return;
  // 숫자는 하루 3번 접속하는 보통 플레이어가 하사가 될 때쯤의 평균값 (밸런스 시뮬레이션 기준)
  state.admin = false;
  state.drill = 70;
  state.spirit = 65;
  state.command = 0;
  state.staminaBonus = 72;      // 체력 단련 24회
  state.points = 9000;
  state.items = { boots: 10, gloves: 9, cap: 7, patch: 6, helmet: 5, sword: 4, rifle: 2 };
  state.stamina = Math.min(state.stamina, maxStamina());
}

function makeAdmin(level) {
  state.admin = true;          // 최대 체력 1000
  state.everAdmin = true;      // 관리자 계정은 랭킹 제외 (사인 후에도)
  state.level = level;
  state.xp = level >= MAX_LEVEL ? 0 : xpNeeded(level);
  state.examsPassed = RANKS.indexOf(getRank(level));
  state.items = {};
  ITEMS.forEach(item => { if (item.level <= level) state.items[item.id] = MAX_ITEM_LEVEL; });
  state.points = 10000;
  state.drill = Math.max(state.drill, 999);
  state.spirit = Math.max(state.spirit, 999);
  if (level >= NCO_START) state.command = Math.max(state.command, 999);
  const st = state.stats;
  st.bestLevel = Math.max(st.bestLevel, level);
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
    const adminLevel = ADMIN_NAMES[name];
    const admin = !!adminLevel;
    if (admin) makeAdmin(adminLevel);
    else state.admin = false;    // 관리자 이름에서 바꾸면 관리자 해제
    save();
    render();
    closeModal();
    if (admin) {
      toast(`충성! ${name}님, 관리자 계정입니다 (${getRank().name} 만렙)`);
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
    if (tab.dataset.panel === "ranking" && typeof rankOpenTab === "function") rankOpenTab();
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
  else if ("paper" in d) doPaperwork();
  else if ("duty" in d) startDuty();
  else if ("ending" in d) startEnding();
  else if ("diary" in d) showServiceDiary(false);
  else if ("exam" in d) takeExam();
  else if (d.mdiff) pickMiniTier(d.mdiff);
  else if (d.game) startMinigame(d.game);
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
