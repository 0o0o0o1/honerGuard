// ==================================================
// 의장대 키우기 - 익명 랭킹
// 서버(Firebase)에 저장하는 것은 딱 이것뿐이에요:
//   계급(tier), 호봉(level), 그 호봉을 다는 데 걸린 시간(elapsed), 정렬용 숫자(key), 게임 시작 시각, 갱신 시각
// 이름·기기 정보·위치는 보내지 않아요. 글을 쓰는 칸도 없어요.
// 기기마다 자동으로 만들어지는 무작위 번호(익명 로그인)로만 구분해요.
// ==================================================

const RANK_CFG = {
  apiKey: "AIzaSyCC0RjeSdWpiiYzTe1qicYBwXZfUCxYpa8",   // 공개용 연결 값 (비밀번호 아님)
  projectId: "honorguard-rank"
};

const RANK_DOCS = `https://firestore.googleapis.com/v1/projects/${RANK_CFG.projectId}/databases/(default)/documents`;
const RANK_TOP = 30;                 // 화면에 보여줄 순위 수
const RANK_REFRESH_MS = 60 * 1000;   // 목록은 1분에 한 번만 새로 받아요

// 말이 안 되게 빠른 기록은 서버도 거절해요 (계급별 최소 시간, 초). 보안 규칙과 같은 값
const RANK_FLOOR = [0, 0, 43200, 129600, 216000, 259200, 345600, 432000];

let rankIdToken = "";
let rankIdTokenExp = 0;
let rankBusy = false;
let rankSyncTimer = null;
let rankFailKey = 0;                 // 이번 접속에서 거절된 기록 (같은 걸 계속 보내지 않게)

// ---------- 참여 조건 ----------

function rankEligible() {
  if (!state.name) return false;
  if (state.admin || state.everAdmin) return false;
  if (typeof ADMIN_NAMES !== "undefined" && ADMIN_NAMES[state.name]) return false;
  return true;
}

function rankTierIndex() {
  return Math.max(0, RANKS.indexOf(getRank()));
}

// 지금 호봉을 다는 데 걸린 시간(초)
function rankElapsed() {
  const reached = state.levelAt || state.rankAt[rankTierIndex()] || Date.now();
  return Math.max(0, Math.round((reached - state.createdAt) / 1000));
}

// 정렬용 숫자: 호봉(레벨)이 높을수록, 같은 호봉이면 빠를수록 큼
function rankKey(level, elapsed) {
  return level * 10000000000 + (9999999999 - elapsed);
}

// "병장 2호봉"
function rankLevelName(level, tier) {
  const rank = level ? getRank(level) : RANKS[tier] || RANKS[0];
  return level ? `${rank.name} ${level - rank.from + 1}호봉` : rank.name;
}

function rankDuration(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}일 ${h}시간`;
  if (h > 0) return `${h}시간 ${m}분`;
  return `${m}분`;
}

// ---------- 서버 통신 ----------

async function rankPost(url, body, auth, form) {
  const headers = {};
  if (form) headers["Content-Type"] = "application/x-www-form-urlencoded";
  else headers["Content-Type"] = "application/json";
  if (auth) headers.Authorization = "Bearer " + auth;
  const res = await fetch(url, { method: "POST", headers, body: form ? body : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data.error && (data.error.message || data.error.status)) || ("HTTP " + res.status));
    err.status = res.status;
    throw err;
  }
  return data;
}

// 익명 로그인 (처음 한 번 가입, 그 뒤로는 갱신)
async function rankToken() {
  if (rankIdToken && Date.now() < rankIdTokenExp - 60000) return rankIdToken;
  const r = state.ranking;
  if (r.refresh) {
    try {
      const data = await rankPost(`https://securetoken.googleapis.com/v1/token?key=${RANK_CFG.apiKey}`,
        "grant_type=refresh_token&refresh_token=" + encodeURIComponent(r.refresh), null, true);
      rankIdToken = data.id_token;
      rankIdTokenExp = Date.now() + Number(data.expires_in || 3600) * 1000;
      r.uid = data.user_id;
      r.refresh = data.refresh_token;
      return rankIdToken;
    } catch (err) {
      if (err.status !== 400) throw err;   // 400 = 번호가 만료/삭제됨 → 새로 가입
      r.refresh = ""; r.uid = ""; r.sentKey = 0;
    }
  }
  const data = await rankPost(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${RANK_CFG.apiKey}`,
    { returnSecureToken: true });
  rankIdToken = data.idToken;
  rankIdTokenExp = Date.now() + Number(data.expiresIn || 3600) * 1000;
  r.uid = data.localId;
  r.refresh = data.refreshToken;
  r.sentKey = 0;
  GameSave.save(state);
  return rankIdToken;
}

// 내 기록 올리기 (더 좋아졌을 때만)
async function rankSubmit() {
  const r = state.ranking;
  if (!r.joined || !rankEligible() || rankBusy) return;
  const tier = rankTierIndex();
  const elapsed = rankElapsed();
  const level = state.level;
  const key = rankKey(level, elapsed);
  if (key <= r.sentKey || key === rankFailKey) return;
  if (elapsed < RANK_FLOOR[tier]) return;

  rankBusy = true;
  try {
    const token = await rankToken();
    const name = `projects/${RANK_CFG.projectId}/databases/(default)/documents/ranking/${r.uid}`;
    await rankPost(`${RANK_DOCS}:commit`, {
      writes: [{
        update: {
          name,
          fields: {
            tier: { integerValue: String(tier) },
            level: { integerValue: String(level) },
            elapsed: { integerValue: String(elapsed) },
            key: { integerValue: String(key) },
            startedAt: { timestampValue: new Date(state.createdAt).toISOString() },
            v: { integerValue: "2" }
          }
        },
        updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }]
      }]
    }, token);
    r.sentKey = key;
    rankCaches.promo.at = 0;     // 목록 다시 받기
    if (!state.stats.rankFirst) setTimeout(() => rankFetch("promo"), 500);   // 1위 했는지 확인
  } catch (err) {
    // 거절되면 이번 접속 동안은 같은 기록을 다시 보내지 않아요 (다음 접속 때 다시 시도)
    rankFailKey = key;
  } finally {
    rankBusy = false;
    GameSave.save(state);
  }
}

// ---------- 미니게임 랭킹 (게임 × 난이도별) ----------
// 서버 칸 이름: sc_게임_난이도 (예: sc_spin_1 = 총 돌리기 일병 난이도)
// 저장하는 것: 점수, 기록한 시각, 정렬용 숫자뿐이에요.

const RANK_SCORE_MAX = { stretch: 1200, spin: 10, toss: 20, personal: 60, crackdown: 300, command: 32, inspect: 300, patrol: 300 };
const rankScoreFail = {};            // 이번 접속에서 거절된 기록 { 칸: key }

// 같은 점수면 먼저 기록한 사람이 위
function scoreKey(score, t) {
  return score * 10000000000 + (9999999999 - t);
}

async function rankSubmitScores() {
  const r = state.ranking;
  if (!rankEligible()) return;
  const todo = Object.keys(state.bests).filter(id => {
    const game = id.split("_")[0];
    const b = state.bests[id];
    if (!(game in RANK_SCORE_MAX) || b.s > RANK_SCORE_MAX[game]) return false;
    const key = scoreKey(b.s, b.t);
    return key > (r.sent[id] || 0) && key !== rankScoreFail[id];
  });
  for (const id of todo) {
    const b = state.bests[id];
    const key = scoreKey(b.s, b.t);
    try {
      const token = await rankToken();
      await rankPost(`${RANK_DOCS}:commit`, {
        writes: [{
          update: {
            name: `projects/${RANK_CFG.projectId}/databases/(default)/documents/sc_${id}/${r.uid}`,
            fields: {
              score: { integerValue: String(b.s) },
              t: { integerValue: String(b.t) },
              key: { integerValue: String(key) },
              v: { integerValue: "1" }
            }
          },
          updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }]
        }]
      }, token);
      r.sent[id] = key;
      if (rankCaches[id]) rankCaches[id].at = 0;
      // 1위인지 확인 (나보다 높은 기록이 없으면 1위) → 훈장
      if (!state.boardFirst[id]) {
        const better = await rankCount("sc_" + id, {
          fieldFilter: { field: { fieldPath: "key" }, op: "GREATER_THAN", value: { integerValue: String(key) } }
        }).catch(() => -1);
        if (better === 0) rankGotFirst(id);
      }
    } catch (err) {
      rankScoreFail[id] = key;
    }
  }
}

function rankGotFirst(id) {
  if (state.boardFirst[id]) return;
  state.boardFirst[id] = 1;
  GameSave.save(state);
  if (typeof render === "function") render();
  const m = MEDALS.find(x => x.id === "top_" + id);
  if (m && typeof toast === "function") toast(`랭킹 1위! '${m.name}' 훈장을 받을 수 있어요`);
}

// save() 때마다 불려요. 보낼 게 있을 때만 잠깐 뒤에 한 번에 보내요
function rankHasPending() {
  const r = state.ranking;
  const key = rankKey(state.level, rankElapsed());
  if (key > r.sentKey && key !== rankFailKey) return true;
  return Object.keys(state.bests).some(id => {
    const b = state.bests[id];
    const k = scoreKey(b.s, b.t);
    return k > (r.sent[id] || 0) && k !== rankScoreFail[id];
  });
}

function rankSync() {
  if (!state.ranking || !rankEligible() || !rankHasPending()) return;
  clearTimeout(rankSyncTimer);
  rankSyncTimer = setTimeout(async () => {
    if (rankBusy) return rankSync();
    await rankSubmit();
    rankBusy = true;
    try { await rankSubmitScores(); } finally { rankBusy = false; GameSave.save(state); }
    if (rankViewOpen()) renderRanking();
  }, 1500);
}

function rankField(f) {
  if (!f) return 0;
  return Number(f.integerValue || f.doubleValue || 0);
}

async function rankCount(collection, where) {
  const q = { from: [{ collectionId: collection }] };
  if (where) q.where = where;
  const data = await rankPost(`${RANK_DOCS}:runAggregationQuery`, {
    structuredAggregationQuery: { structuredQuery: q, aggregations: [{ alias: "n", count: {} }] }
  });
  const row = Array.isArray(data) ? data.find(x => x.result) : null;
  return row ? rankField(row.result.aggregateFields.n) : 0;
}

// ---------- 순위 받아오기 ----------

const rankCaches = {};               // { "promo" | "spin_1" ...: { list, total, myRank, at, error, loading } }
const rankCache = rankCaches.promo = { list: null, total: 0, myRank: 0, at: 0, error: "", loading: false };
const rankView = { game: "promo", tier: {} };   // 랭킹 탭에서 보고 있는 칸

function rankCacheOf(id) {
  return rankCaches[id] || (rankCaches[id] = { list: null, total: 0, myRank: 0, at: 0, error: "", loading: false });
}

function rankViewId() {
  if (rankView.game === "promo") return "promo";
  return boardId(rankView.game, rankViewTier(rankView.game));
}

function rankViewTier(game) {
  const [lo, hi] = GAME_TIERS[game];
  const t = rankView.tier[game];
  if (t >= lo && t <= hi) return t;
  return pickedTier(game);           // 처음엔 내가 고른 난이도
}

async function rankFetch(id = rankViewId()) {
  const c = rankCacheOf(id);
  if (c.loading) { c.again = true; return; }   // 끝나고 한 번 더
  c.loading = true;
  c.again = false;
  if (rankViewOpen()) renderRanking();
  try {
    const promo = id === "promo";
    const coll = promo ? "ranking" : "sc_" + id;
    const r = state.ranking;
    const mineKey = promo ? (r.sentKey > 0 ? r.sentKey : 0) : (r.sent[id] || 0);
    const [data, total, better] = await Promise.all([
      rankPost(`${RANK_DOCS}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: coll }],
          orderBy: [{ field: { fieldPath: "key" }, direction: "DESCENDING" }],
          limit: RANK_TOP
        }
      }),
      rankCount(coll, null),
      mineKey ? rankCount(coll, {
        fieldFilter: { field: { fieldPath: "key" }, op: "GREATER_THAN", value: { integerValue: String(mineKey) } }
      }) : Promise.resolve(-1)
    ]);
    c.list = (Array.isArray(data) ? data : []).filter(x => x.document).map(x => {
      const f = x.document.fields;
      return {
        id: x.document.name.split("/").pop(),
        tier: rankField(f.tier),
        level: rankField(f.level),
        elapsed: rankField(f.elapsed),
        score: rankField(f.score),
        t: rankField(f.t)
      };
    });
    c.total = total;
    c.myRank = better >= 0 ? better + 1 : 0;
    c.error = "";

    // 진급 랭킹 1위 달성 → 훈장 (한 번 받으면 순위가 내려가도 유지)
    if (promo && c.myRank === 1 && rankEligible() && !state.stats.rankFirst) {
      state.stats.rankFirst = 1;
      GameSave.save(state);
      if (typeof render === "function") render();
      if (typeof toast === "function") toast("진급 랭킹 1위! '전군 최강 의장대' 훈장을 받을 수 있어요");
    }
    if (!promo && c.myRank === 1 && r.sent[id] && rankEligible()) rankGotFirst(id);
  } catch (err) {
    c.error = "랭킹을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
  } finally {
    c.at = Date.now();
    c.loading = false;
    if (rankViewOpen()) renderRanking();
    if (c.again) setTimeout(() => rankFetch(id), 0);
  }
}

// ---------- 랭킹 탭 화면 ----------

function rankViewOpen() {
  const p = document.getElementById("panel-ranking");
  return !!(p && p.classList.contains("active"));
}

function rankScoreText(game, s) {
  if (game === "stretch") return `${s >= 1000 ? "완벽" : "성공"} · ${((s % 1000) / 10).toFixed(1)}초 남김`;
  if (["crackdown", "inspect", "patrol"].includes(game)) return `${s}명`;
  return `${s} / ${RANK_SCORE_MAX[game]}점`;
}

function rankDate(t) {
  const d = new Date(t * 1000);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

function rankGames() {
  // 간부 게임은 간부가 된 뒤에만 보여요 (반전이 들키지 않게)
  return MINIGAMES.filter(g => !g.nco || isNco());
}

function renderRanking() {
  const panel = document.getElementById("panel-ranking");
  if (!panel) return;
  const r = state.ranking;
  const id = rankViewId();
  const c = rankCacheOf(id);
  const promo = id === "promo";
  const game = rankView.game;

  let html = `<p class="help rank-notice">모든 플레이어가 <b>자동으로</b> 랭킹에 올라가요.
    서버에는 이름 없이 기록과 무작위 번호만 저장되고, 순위만 보여요.</p>`;

  // 게임 고르기
  html += `<div class="rank-tabs">
    <button class="rank-chip ${promo ? "on" : ""}" data-rank-game="promo">진급</button>
    ${rankGames().map(g => `<button class="rank-chip ${game === g.id ? "on" : ""}" data-rank-game="${g.id}">${g.name}</button>`).join("")}
  </div>`;

  // 난이도 고르기
  if (!promo) {
    const [lo, hi] = GAME_TIERS[game];
    const now = rankViewTier(game);
    if (hi > lo) {
      html += `<div class="diff-chips rank-diff">난이도 `;
      for (let t = lo; t <= hi; t++) {
        if (t >= 4 && !isNco()) break;
        html += `<button class="diff-chip ${t === now ? "on" : ""}" data-rank-tier="${t}">${RANKS[t].name}</button>`;
      }
      html += `</div>`;
    }
  }

  html += `<div class="card rank-box">`;
  html += promo
    ? `<p class="help">높은 계급·호봉이 먼저, 같은 호봉이면 그 호봉을 더 빨리 단 사람이 위예요.</p>`
    : `<p class="help">${rankGames().find(g => g.id === game)?.name || ""} ${RANKS[rankViewTier(game)].name} 난이도 · 높은 점수가 먼저, 같은 점수면 먼저 기록한 사람이 위예요.</p>`;

  if (c.error) html += `<p class="spin-msg miss">${c.error}</p>`;

  const isMe = e => !!r.uid && e.id === r.uid;
  if (c.list && c.list.length) {
    html += `<ol class="rank-list">` + c.list.map((e, i) => `
      <li class="${isMe(e) ? "me" : ""}">
        <span class="rank-no">${i + 1}위</span>
        ${promo
          ? `<span class="rank-tier">${rankLevelName(e.level, e.tier)}</span><span class="rank-time">${rankDuration(e.elapsed)}</span>`
          : `<span class="rank-score">${rankScoreText(game, e.score)}</span><span class="rank-time">${e.t ? rankDate(e.t) : ""}</span>`}
        ${isMe(e) ? `<span class="rank-me">나</span>` : ""}
      </li>`).join("") + `</ol>`;
    html += `<p class="help rank-total">참여 ${fmt(c.total)}명</p>`;
  } else if (c.list) {
    html += `<p class="help">아직 기록이 없어요. 첫 번째로 올라가 보세요!</p>`;
  } else {
    html += `<p class="help">불러오는 중…</p>`;
  }

  // 내 기록
  if (!rankEligible()) {
    html += `<p class="help">관리자 계정은 랭킹에 올라가지 않아요.</p>`;
  } else if (promo) {
    const mine = `${rankLevelName(state.level)} · ${rankDuration(rankElapsed())}`;
    html += `<div class="rank-mine">${c.myRank ? `내 순위 <b>${c.myRank}위</b>` : "내 기록 올리는 중…"} <small>(${mine})</small></div>`;
  } else {
    const b = state.bests[id];
    html += `<div class="rank-mine">${!b ? "아직 이 난이도 기록이 없어요"
      : c.myRank && r.sent[id] ? `내 순위 <b>${c.myRank}위</b> <small>(${rankScoreText(game, b.s)})</small>`
      : `내 기록 올리는 중… <small>(${rankScoreText(game, b.s)})</small>`}</div>`;
  }
  html += `<button class="btn gray wide" data-rank-refresh ${c.loading ? "disabled" : ""}>새로고침</button>`;
  html += `</div>`;

  panel.innerHTML = html;
}

// 랭킹 탭을 열거나 칸을 바꿀 때: 오래된 목록이면 새로 받아요
function rankOpenTab() {
  const c = rankCacheOf(rankViewId());
  renderRanking();
  if (Date.now() - c.at > RANK_REFRESH_MS && !c.loading) rankFetch();
}

document.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn || btn.disabled) return;
  const d = btn.dataset;
  if (d.rankGame) {
    rankView.game = d.rankGame;
    rankOpenTab();
  } else if (d.rankTier) {
    rankView.tier[rankView.game] = Number(d.rankTier);
    rankOpenTab();
  } else if ("rankRefresh" in d) {
    rankFetch();
  }
});

// 처음 열 때 못 보낸 기록이 있으면 보내기 (모두 자동 참여)
setTimeout(rankSync, 3000);
