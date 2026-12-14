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
  const h = STRETCH.heal[getRank().name] || STRETCH.heal[isNco() ? "병장" : "이병"];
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

// 만점일 때 보상 (점수 비율만큼 받아요). null = 아직 못 하는 계급
const MINI_REWARDS = {
  //          이병                          일병                                        상병                                         병장
  stretch:  [{ xp: 30,  points: 10 },       { xp: 70,  points: 20 },                     { xp: 140, points: 35 },                     { xp: 220, points: 50 }],
  spin:     [null,                          { xp: 180, points: 40,  drill: 4, spirit: 1 }, { xp: 360, points: 90,  drill: 7,  spirit: 2 }, { xp: 600,  points: 150, drill: 10, spirit: 3 }],
  toss:     [null,                          null,                                        { xp: 520, points: 130, drill: 8,  spirit: 2 }, { xp: 850,  points: 210, drill: 12, spirit: 3 }],
  personal: [null,                          null,                                        null,                                        { xp: 1200, points: 320, drill: 14, spirit: 4 }]
};

// ratio: 0~1 (점수 / 만점)
// 경험치·제식은 점수 비율만큼, 포상점수는 절반 이상부터(만점이면 1.5배), 정신력은 80% 이상일 때
function miniReward(game, ratio) {
  const table = MINI_REWARDS[game];
  const tier = rankTier();
  const base = table[Math.min(3, tier)] || table.filter(Boolean).pop();
  const mult = tier > 3 ? 1 + (tier - 3) * 0.5 : 1;    // 간부 보상 배수
  ratio = Math.max(0, Math.min(1, ratio));
  return {
    xp: Math.round(base.xp * mult * ratio),
    points: ratio >= 0.5 ? Math.round(base.points * mult * ratio * (ratio >= 1 ? 1.5 : 1)) : 0,
    drill: Math.floor((base.drill || 0) * ratio),
    spirit: ratio >= 0.8 ? (base.spirit || 0) : 0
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

  const gains = [];
  if (extra.heal) gains.push(`체력 +${extra.heal}`);
  gains.push(`경험치 +${xp}`);
  if (rw.points) gains.push(`포상 +${rw.points}점`);
  if (rw.drill) gains.push(`제식 +${rw.drill}`);
  if (spirit) gains.push(`정신력 +${spirit}`);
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
    fill:      [15,   13,    12,    11],     // 1초에 차는 게이지(%)
    cue:       [1,    0.85,  0.7,   0.55],   // "흠흠" 신호 길이 배수 (작을수록 짧음)
    fake:      [0.3,  0.35,  0.4,   0.45],   // 헛기침 속임수 확률
    decay:     [0,    0,     3,     5],      // 쉬는 동안 게이지가 줄어드는 양(%/초)
    lookLong:  [2.2,  2.5,   2.8,   3.2]     // 간부가 쳐다보는 최대 시간(초)
  },
  spin: {
    widthStart:[0,    16,    13,    11],     // 첫 회차 초록 칸 너비(%)
    widthMin:  [0,    6,     5,     4],
    perfect:   [0,    0.24,  0.2,   0.16],   // 초록 칸 중 금색(완벽) 비율
    speedBase: [0,    110,   130,   150],
    speedStep: [0,    28,    33,    38],
    zoneFrom:  [0,    3,     2,     1],      // 이 회차부터 칸이 움직임
    wobble:    [0,    0,     0.3,   0.45]    // 막대 속도가 출렁이는 정도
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
  return MINI_DIFF[game][key][Math.min(3, rankTier())];   // 간부는 병장 난이도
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
    desc: () => `움직이는 칸에 맞춰 탭! 체력 ${SPIN.cost} · 최고 ${state.stats.spinBest}/10점<br>${maxRewardText("spin")}`,
    canPlay: () => state.stamina >= SPIN.cost,
    start: () => startSpin()
  },
  {
    id: "toss", icon: "toss", name: "던져잡기", unlockLevel: TOSS.unlockLevel,
    desc: () => `목표 높이로 던지고 받기! 체력 ${TOSS.cost} · 최고 ${state.stats.tossBest}/20점<br>${maxRewardText("toss")}`,
    canPlay: () => state.stamina >= TOSS.cost,
    start: () => startToss()
  },
  {
    id: "personal", icon: "personal", name: "개인동작", unlockLevel: PERSONAL.unlockLevel,
    desc: () => `빨라지는 박자에 맞춰 총 돌리기! "동작 그만"엔 참기 · 체력 ${PERSONAL.cost} · 최고 ${state.stats.personalBest}/${PERSONAL.beats * 2}점<br>${maxRewardText("personal")}`,
    canPlay: () => state.stamina >= PERSONAL.cost,
    start: () => startPersonal()
  }
];

function stretchPlaysToday() {
  checkDailyReset();
  return state.daily.progress.stretch || 0;
}

function renderMinigames() {
  let html = `<div class="section-title">특별 훈련 (미니게임)</div>`;

  html += MINIGAMES.map(g => {
    const locked = state.level < g.unlockLevel;
    return `
      <div class="action ${locked ? "locked" : ""}">
        <div class="icon">${icon(g.icon, 30)}</div>
        <div class="info">
          <div class="title">${g.name} ${locked ? icon("lock", 14) : ""}</div>
          <div class="desc">${locked ? `${rankLabel(g.unlockLevel)}부터 해금` : g.desc()}</div>
        </div>
        <button class="btn" data-game="${g.id}" ${locked || !g.canPlay() ? "disabled" : ""}>시작</button>
      </div>
    `;
  }).join("");

  return html;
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
      phaseLeft = Math.max(0.25, (0.65 - (STRETCH.timeLimit - timeLeft) * 0.015) * diff("stretch", "cue"));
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

  $("spin-btn").addEventListener("click", press);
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
