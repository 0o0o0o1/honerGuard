// ==================================================
// 의장대 키우기 - 저장 담당
//
// ① localStorage: 이 기기, 이 브라우저 안에 자동 저장
// ② 저장 코드: 진행 상황을 글자로 바꿔서 다른 기기로 옮기기
//
// 저장 방식을 나중에 바꾸고 싶으면(예: Firebase) 이 파일만 고치면 돼요.
// ==================================================

const GameSave = (() => {

  const STORAGE_KEY = "honorGuardGame.v1";
  const CODE_PREFIX = "HG1";


  // 이 브라우저에 저장된 진행 상황 불러오기 (없으면 null)
  function load() {
    try {
      const text = localStorage.getItem(STORAGE_KEY);
      return text ? JSON.parse(text) : null;
    } catch (err) {
      console.warn("저장된 게임을 읽지 못했어요", err);
      return null;
    }
  }


  // 이 브라우저에 진행 상황 저장하기
  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      // 시크릿 모드나 저장 공간이 꽉 찬 경우
      console.warn("게임을 저장하지 못했어요", err);
      return false;
    }
  }


  // 이 브라우저의 저장 기록 지우기
  function clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      console.warn(err);
    }
  }


  // ---------- 저장 코드 ----------

  // 한글이 들어가도 깨지지 않게 글자 ↔ base64 변환
  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    bytes.forEach(b => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64(code) {
    let b64 = code.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  // 코드를 복사하다 한 글자라도 빠졌는지 확인하는 용도
  function checksum(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    return hash.toString(36);
  }


  // 진행 상황 → 저장 코드
  function exportCode(state) {
    const body = toBase64(JSON.stringify(state));
    return `${CODE_PREFIX}.${body}.${checksum(body)}`;
  }


  // 저장 코드 → 진행 상황 (잘못된 코드면 오류)
  function importCode(code) {
    const parts = String(code).replace(/\s+/g, "").split(".");

    if (parts.length !== 3 || parts[0] !== CODE_PREFIX) {
      throw new Error("저장 코드 형식이 아니에요.");
    }

    const [, body, sum] = parts;

    if (checksum(body) !== sum) {
      throw new Error("코드가 잘렸거나 바뀌었어요. 처음부터 끝까지 다시 복사해 주세요.");
    }

    try {
      return JSON.parse(fromBase64(body));
    } catch (err) {
      throw new Error("저장 코드를 읽지 못했어요.");
    }
  }


  return { load, save, clear, exportCode, importCode };

})();
