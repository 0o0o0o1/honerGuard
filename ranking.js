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
const rankCache = { list: null, total: 0, myRank: 0, at: 0, error: "", loading: false };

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
    rankCache.at = 0;            // 목록 다시 받기
    if (!state.stats.rankFirst) setTimeout(rankFetch, 500);   // 1위 했는지 확인
  } catch (err) {
    // 거절되면 이번 접속 동안은 같은 기록을 다시 보내지 않아요 (다음 접속 때 다시 시도)
    rankFailKey = key;
  } finally {
    rankBusy = false;
    GameSave.save(state);
  }
}

// save() 때마다 불려요. 보낼 게 있을 때만 잠깐 뒤에 한 번 보내요
function rankSync() {
  const r = state.ranking;
  if (!r || !r.joined || !rankEligible()) return;
  const key = rankKey(state.level, rankElapsed());
  if (key <= r.sentKey || key === rankFailKey) return;
  clearTimeout(rankSyncTimer);
  rankSyncTimer = setTimeout(rankSubmit, 1500);
}

function rankField(f) {
  if (!f) return 0;
  return Number(f.integerValue || f.doubleValue || 0);
}

async function rankCount(where) {
  const q = { from: [{ collectionId: "ranking" }] };
  if (where) q.where = where;
  const data = await rankPost(`${RANK_DOCS}:runAggregationQuery`, {
    structuredAggregationQuery: { structuredQuery: q, aggregations: [{ alias: "n", count: {} }] }
  });
  const row = Array.isArray(data) ? data.find(x => x.result) : null;
  return row ? rankField(row.result.aggregateFields.n) : 0;
}

async function rankFetch() {
  if (rankCache.loading) { rankCache.again = true; return; }   // 끝나고 한 번 더
  rankCache.loading = true;
  rankCache.again = false;
  rankRefreshBox();
  try {
    const r = state.ranking;
    const mineKey = r.joined && r.sentKey > 0 ? r.sentKey : 0;
    // 목록, 전체 인원, 내 순위를 한꺼번에 받아요
    const [data, total, better] = await Promise.all([
      rankPost(`${RANK_DOCS}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: "ranking" }],
          orderBy: [{ field: { fieldPath: "key" }, direction: "DESCENDING" }],
          limit: RANK_TOP
        }
      }),
      rankCount(null),
      mineKey ? rankCount({
        fieldFilter: { field: { fieldPath: "key" }, op: "GREATER_THAN", value: { integerValue: String(mineKey) } }
      }) : Promise.resolve(-1)
    ]);
    rankCache.list = (Array.isArray(data) ? data : []).filter(x => x.document).map(x => ({
      id: x.document.name.split("/").pop(),
      tier: rankField(x.document.fields.tier),
      level: rankField(x.document.fields.level),
      elapsed: rankField(x.document.fields.elapsed)
    }));
    rankCache.total = total;
    rankCache.myRank = better >= 0 ? better + 1 : 0;
    rankCache.error = "";
    // 랭킹 1위 달성 → 훈장 (한 번 받으면 순위가 내려가도 유지)
    if (rankCache.myRank === 1 && rankEligible() && !state.stats.rankFirst) {
      state.stats.rankFirst = 1;
      GameSave.save(state);
      if (typeof render === "function") render();
      if (typeof toast === "function") toast("랭킹 1위! 훈장 '전군 최강 의장대'를 받을 수 있어요");
    }
  } catch (err) {
    rankCache.error = "랭킹을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
  } finally {
    rankCache.at = Date.now();
    rankCache.loading = false;
    rankRefreshBox();
    if (rankCache.again) setTimeout(rankFetch, 0);
  }
}

// ---------- 화면 ----------

function rankBoxInner() {
  const r = state.ranking;
  let html = `<p class="help">높은 계급·호봉이 먼저, 같은 호봉이면 그 호봉을 더 빨리 단 사람이 위예요.
    이름 없이 순위만 보여요.</p>`;

  if (rankCache.error) html += `<p class="spin-msg miss">${rankCache.error}</p>`;

  if (rankCache.list && rankCache.list.length) {
    html += `<ol class="rank-list">` + rankCache.list.map((e, i) => `
      <li class="${e.id === r.uid && r.joined ? "me" : ""}">
        <span class="rank-no">${i + 1}위</span>
        <span class="rank-tier">${rankLevelName(e.level, e.tier)}</span>
        <span class="rank-time">${rankDuration(e.elapsed)}</span>
        ${e.id === r.uid && r.joined ? `<span class="rank-me">나</span>` : ""}
      </li>`).join("") + `</ol>`;
    html += `<p class="help rank-total">참여 ${fmt(rankCache.total)}명</p>`;
  } else if (rankCache.list) {
    html += `<p class="help">아직 참여한 사람이 없어요. 첫 번째로 올라가 보세요!</p>`;
  } else if (rankCache.loading) {
    html += `<p class="help">불러오는 중…</p>`;
  }

  if (!rankEligible()) {
    html += `<p class="help">관리자 계정은 랭킹에 참여할 수 없어요.</p>`;
  } else if (r.joined) {
    const mine = `${rankLevelName(state.level)} · ${rankDuration(rankElapsed())}`;
    html += `<div class="rank-mine">${rankCache.myRank ? `내 순위 <b>${rankCache.myRank}위</b>` : "내 기록 올리는 중…"} <small>(${mine})</small></div>`;
    html += `<div class="rank-buttons">
      <button class="btn gray" data-rank-refresh ${rankCache.loading ? "disabled" : ""}>새로고침</button>
      <button class="btn gray" data-rank-leave>랭킹에서 빠지기</button>
    </div>`;
  } else {
    html += `<button class="btn wide" data-rank-join>랭킹 참여하기</button>`;
  }
  return html;
}

function rankBoxHtml() {
  if (Date.now() - rankCache.at > RANK_REFRESH_MS && !rankCache.loading) setTimeout(rankFetch, 0);
  return `<div class="section-title">랭킹</div><div class="card rank-box" id="rank-box">${rankBoxInner()}</div>`;
}

function rankRefreshBox() {
  const box = document.getElementById("rank-box");
  if (box) box.innerHTML = rankBoxInner();
}

function rankJoin() {
  confirmModal(
    "랭킹에 참여할까요?",
    `서버에는 <b>계급</b>과 <b>그 계급을 다는 데 걸린 시간</b>, 기기마다 자동으로 만들어지는 <b>무작위 번호</b>만 저장돼요.<br>
     게임 속 이름이나 기기 정보는 보내지 않고, 다른 사람에게는 순위만 보여요.<br>
     언제든 <b>랭킹에서 빠지기</b>로 기록을 지울 수 있어요.`,
    "참여하기",
    async () => {
      state.ranking.joined = true;
      save();
      rankRefreshBox();
      await rankSubmit();
      await rankFetch();
      toast("랭킹에 참여했어요!");
    }
  );
}

function rankLeave() {
  confirmModal(
    "랭킹에서 빠질까요?",
    "서버에 있는 내 기록이 지워져요. 나중에 다시 참여할 수 있어요.",
    "빠지기",
    async () => {
      const r = state.ranking;
      try {
        if (r.uid) {
          const token = await rankToken();
          const res = await fetch(`${RANK_DOCS}/ranking/${r.uid}`, { method: "DELETE", headers: { Authorization: "Bearer " + token } });
          if (!res.ok && res.status !== 404) throw new Error("HTTP " + res.status);
        }
        r.joined = false;
        r.sentKey = 0;
        save();
        rankCache.at = 0;
        await rankFetch();
        toast("랭킹에서 빠졌어요");
      } catch (err) {
        toast("지금은 빠질 수 없어요. 인터넷 연결을 확인해 주세요.");
      }
    },
    true
  );
}

document.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn || btn.disabled) return;
  if ("rankJoin" in btn.dataset) rankJoin();
  else if ("rankLeave" in btn.dataset) rankLeave();
  else if ("rankRefresh" in btn.dataset) rankFetch();
});

// 처음 열 때 못 보낸 기록이 있으면 보내기
setTimeout(rankSync, 3000);
