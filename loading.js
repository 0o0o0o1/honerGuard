// ==================================================
// 로딩 화면
// 앱을 처음 열 때만 보여 주고, 게임에서 군가로 돌아올 때는 건너뛰어요.
// (앱이나 탭을 완전히 닫았다가 다시 열면 또 보여요)
// ==================================================

document.addEventListener("DOMContentLoaded", () => {
  const loading = document.getElementById("loading-screen");
  const main = document.querySelector(".container");

  if (!loading || !main) return;

  // 이미 로딩 화면을 본 적이 있으면 바로 본문 보여 주기
  // (index.html <head>의 짧은 스크립트가 no-loading 표시를 붙여 둬요)
  if (document.documentElement.classList.contains("no-loading")) {
    loading.remove();
    return;
  }

  try {
    sessionStorage.setItem("honorGuardLoadingShown", "1");
  } catch (err) { /* 저장소를 못 쓰면 매번 보여 줌 */ }

  main.style.display = "none";

  const LOADING_TIME = 2000;

  setTimeout(() => {
    loading.style.opacity = "0";
    loading.style.transition = "opacity 0.8s ease";

    setTimeout(() => {
      loading.remove();
      main.style.display = "block";
    }, 800);

  }, LOADING_TIME);
});
