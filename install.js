// ==================================================
// "홈 화면에 추가" 버튼 (군가, 게임 화면 공통)
//
// - 갤럭시/안드로이드 Chrome·삼성 인터넷: 누르면 바로 "앱 설치" 창
// - 아이폰: 애플이 자동 추가를 막아 둬서, 공유 버튼으로 추가하는 방법을 안내
// - 카카오톡 등 앱 안 브라우저: 추가가 안 되니 다른 브라우저로 열도록 안내
// - 이미 홈 화면 앱으로 열었으면 버튼을 숨김
// ==================================================

(() => {
  const ua = navigator.userAgent;

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);   // 아이패드
  const isAndroid = /Android/i.test(ua);
  // 아이폰의 Chrome·Edge·Firefox: 공유 버튼이 주소창 오른쪽(위)에 있어요
  const isIOSOtherBrowser = isIOS && /CriOS|EdgiOS|FxiOS/i.test(ua);
  const iosBrowserName = /EdgiOS/i.test(ua) ? "Edge" : /FxiOS/i.test(ua) ? "Firefox" : "Chrome";
  const isSamsung = /SamsungBrowser/i.test(ua);
  const inAppName =
    /KAKAOTALK/i.test(ua) ? "카카오톡" :
    /NAVER\(inapp/i.test(ua) ? "네이버 앱" :
    /Instagram/i.test(ua) ? "인스타그램" :
    /FBAN|FBAV/i.test(ua) ? "페이스북" :
    /Line\//i.test(ua) ? "라인" :
    /everytimeApp/i.test(ua) ? "에브리타임" : "";

  // 앱처럼 설치되려면 서비스 워커가 필요해요
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // 안드로이드: 브라우저가 "설치할 수 있어요" 신호를 주면 잡아 둠
  let installEvent = null;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    installEvent = e;
  });

  window.addEventListener("appinstalled", () => {
    installEvent = null;
    hideButton();
    showGuide(`
      <h2>설치 완료!</h2>
      <p>홈 화면에서 <b>의장대</b> 아이콘을 눌러 바로 들어오세요.</p>
    `);
  });

  if (isStandalone) return;     // 이미 홈 화면 앱으로 열었으면 버튼 없음


  // ---------- 버튼 만들기 ----------

  const phoneIcon = `<svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="8" y="2" width="16" height="28" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <path d="M16 10v10M11 15h10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;

  const button = document.createElement("button");
  button.className = "install-btn";
  button.type = "button";
  button.innerHTML = `${phoneIcon}<span>홈 화면에 추가</span>`;

  function placeButton() {
    const nav = document.querySelector(".main-nav");
    if (nav) nav.insertAdjacentElement("afterend", button);
  }

  function hideButton() {
    button.remove();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", placeButton);
  } else {
    placeButton();
  }


  // ---------- 누르면 ----------

  button.addEventListener("click", async () => {
    // 안드로이드에서 바로 설치 가능하면 설치 창
    if (installEvent) {
      installEvent.prompt();
      const choice = await installEvent.userChoice;
      installEvent = null;
      if (choice.outcome === "accepted") hideButton();
      return;
    }

    showGuide(guideHtml());
  });

  // 공유 버튼 모양 (아이폰)
  const shareIcon = `<svg class="inline-ico" width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M16 3v17M10 9l6-6 6 6" stroke="#0a84ff" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10 14H7v15h18V14h-3" stroke="#0a84ff" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
  </svg>`;

  // 점 세 개 메뉴 모양 (안드로이드)
  const dotsIcon = `<svg class="inline-ico" width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="7" r="3" fill="#fff"/><circle cx="16" cy="16" r="3" fill="#fff"/><circle cx="16" cy="25" r="3" fill="#fff"/>
  </svg>`;

  const plusBox = `<svg class="inline-ico" width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="4" y="4" width="24" height="24" rx="5" fill="none" stroke="#fff" stroke-width="2.5"/>
    <path d="M16 10v12M10 16h12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;

  function guideHtml() {
    if (inAppName) {
      return `
        <h2>${inAppName}에서는 추가할 수 없어요</h2>
        <p>${inAppName} 안에서 연 화면은 홈 화면에 추가가 안 돼요.
          ${isIOS ? "<b>Safari</b>로" : "<b>Chrome</b>이나 <b>삼성 인터넷</b>으로"} 열어 주세요.</p>
        <ol>
          <li>화면 구석의 ${dotsIcon} 또는 ${shareIcon} 버튼 누르기</li>
          <li><b>다른 브라우저로 열기</b> (또는 <b>${isIOS ? "Safari로 열기" : "브라우저로 열기"}</b>) 누르기</li>
          <li>열린 화면에서 <b>홈 화면에 추가</b> 버튼을 다시 누르기</li>
        </ol>
        <button class="install-guide-copy" type="button">주소 복사하기</button>
      `;
    }

    if (isIOSOtherBrowser) {
      return `
        <h2>아이폰 홈 화면에 추가</h2>
        <p>아이폰은 버튼 한 번으로 추가가 안 돼서, 아래 순서대로 해 주세요.</p>
        <ol>
          <li>${iosBrowserName} 주소창 오른쪽의 ${shareIcon} <b>공유</b> 버튼 누르기</li>
          <li>목록을 내려서 ${plusBox} <b>홈 화면에 추가</b> 누르기</li>
          <li>오른쪽 위 <b>추가</b> 누르기</li>
        </ol>
        <p><small>홈 화면에 추가가 안 보이면 Safari로 열어서 아래쪽 공유 버튼을 눌러 주세요.</small></p>
        <div class="install-arrow up">위쪽 주소창의 공유 버튼 ↑</div>
      `;
    }

    if (isIOS) {
      return `
        <h2>아이폰 홈 화면에 추가</h2>
        <p>아이폰은 버튼 한 번으로 추가가 안 돼서, 아래 순서대로 해 주세요.</p>
        <ol>
          <li>Safari 화면 아래의 ${shareIcon} <b>공유</b> 버튼 누르기<br>
            <small>(아이패드는 주소창 오른쪽에 있어요)</small></li>
          <li>목록을 내려서 ${plusBox} <b>홈 화면에 추가</b> 누르기</li>
          <li>오른쪽 위 <b>추가</b> 누르기</li>
        </ol>
        <div class="install-arrow">아래쪽 공유 버튼 ↓</div>
      `;
    }

    if (isSamsung) {
      return `
        <h2>홈 화면에 추가</h2>
        <ol>
          <li>화면 아래 <b>≡ 메뉴</b> 누르기</li>
          <li><b>현재 페이지 추가</b> 누르기</li>
          <li><b>홈 화면</b> 누르기</li>
        </ol>
      `;
    }

    if (isAndroid) {
      return `
        <h2>홈 화면에 추가</h2>
        <ol>
          <li>Chrome 오른쪽 위 ${dotsIcon} 메뉴 누르기</li>
          <li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b> 누르기</li>
          <li><b>설치</b>(또는 <b>추가</b>) 누르기</li>
        </ol>
      `;
    }

    return `
      <h2>휴대폰에서 열어 주세요</h2>
      <p>휴대폰의 Safari(아이폰)나 Chrome·삼성 인터넷(갤럭시)으로 이 주소를 열고
        <b>홈 화면에 추가</b> 버튼을 누르면 돼요.</p>
      <button class="install-guide-copy" type="button">주소 복사하기</button>
    `;
  }


  // ---------- 안내 창 ----------

  function showGuide(html) {
    let bg = document.getElementById("install-guide");
    if (!bg) {
      bg = document.createElement("div");
      bg.id = "install-guide";
      bg.className = "install-guide-bg";
      document.body.appendChild(bg);
      bg.addEventListener("click", async e => {
        if (e.target === bg || e.target.closest(".install-guide-close")) {
          bg.classList.remove("show");
          return;
        }
        const copy = e.target.closest(".install-guide-copy");
        if (copy) {
          try {
            await navigator.clipboard.writeText(location.href);
            copy.textContent = "복사했어요!";
          } catch (err) {
            copy.textContent = location.href;
          }
        }
      });
    }

    bg.innerHTML = `
      <div class="install-guide">
        <img src="tiger-logo.png" alt="" class="install-logo">
        ${html}
        <p class="install-save-tip"><b>게임 기록 옮기기</b><br>
          홈 화면 앱과 브라우저는 저장 공간이 따로라서, 추가한 앱에서는 기록이 처음부터 시작될 수 있어요.
          게임 <b>기록</b> 탭의 <b>저장 코드 복사</b>로 코드를 복사한 뒤, 새 앱의 <b>기록</b> 탭에서 <b>저장 코드 불러오기</b>로 붙여 넣으면 그대로 이어서 할 수 있어요.</p>
        <button class="install-guide-close" type="button">확인</button>
      </div>
    `;
    // Safari는 공유 버튼이 아래에 있어서 안내 창을 위쪽에, Chrome 등은 반대로 아래쪽에
    bg.classList.toggle("ios", isIOS && !inAppName && !isIOSOtherBrowser);
    bg.classList.toggle("ios-top-share", isIOSOtherBrowser && !inAppName);
    bg.classList.add("show");
  }
})();
