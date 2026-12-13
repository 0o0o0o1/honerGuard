// ==================================================
// 효과(이펙트)와 소리
//  - 꽃가루, 화면 흔들림, 숫자 떠오르기
//  - 소리는 파일 없이 브라우저가 직접 만들어요 (Web Audio)
//  - 오른쪽 위 버튼으로 소리 켜기/끄기 (기기에 기억)
// ==================================================

const FX = (() => {
  const SOUND_KEY = "honorGuardSound";
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "off"; } catch (err) {}

  // ---------- 소리 ----------
  let ctx = null;

  function audio() {
    if (!soundOn) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      // 아이폰(iOS 17+): 무음 스위치가 켜져 있어도 게임 소리가 나게
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (err) {}
      ctx = new AC();
    }
    // suspended(아직 안 깨어남), interrupted(아이폰에서 전화·앱 전환 뒤) 모두 다시 깨우기
    if (ctx.state !== "running") { try { ctx.resume(); } catch (err) {} }
    return ctx;
  }

  // 휴대폰은 사용자가 화면을 눌러야 소리를 낼 수 있어요.
  // 누를 때마다 깨우고, 처음 한 번은 들리지 않는 소리를 틀어서 확실히 열어 둬요(예전 아이폰용).
  let primed = false;
  function unlock() {
    if (!soundOn) return;
    const a = audio();
    if (!a) return;
    if (!primed) {
      try {
        const buf = a.createBuffer(1, 1, 22050);
        const src = a.createBufferSource();
        src.buffer = buf;
        src.connect(a.destination);
        src.start(0);
        primed = true;
      } catch (err) {}
    }
  }
  ["pointerdown", "touchstart", "touchend", "click", "keydown"].forEach(type =>
    window.addEventListener(type, unlock, { passive: true, capture: true })
  );
  // 다른 앱 갔다가 돌아오면 다시 깨울 준비
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && ctx && ctx.state !== "running") primed = false;
  });

  // 음 하나: 주파수, 시작 시점(초), 길이(초), 파형, 크기, 끝 주파수(미끄러지게)
  function tone(freq, at, dur, type = "sine", vol = 0.2, endFreq = null) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + at;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    return osc;
  }

  // 짧은 잡음 (총 잡는 "착", 떨어지는 "툭")
  function noise(at, dur, vol = 0.3, filterType = "highpass", filterFreq = 1500) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + at;
    const len = Math.max(1, Math.floor(a.sampleRate * dur));
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource();
    src.buffer = buf;
    const filter = a.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = a.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(a.destination);
    src.start(t);
  }

  const SOUNDS = {
    // 총을 잡았다: 착!
    catch() {
      noise(0, 0.06, 0.35, "highpass", 1800);
      tone(220, 0, 0.07, "square", 0.08, 120);
    },
    // 완벽: 착! + 맑은 띵
    perfect() {
      SOUNDS.catch();
      tone(1320, 0.04, 0.25, "sine", 0.14);
      tone(1980, 0.08, 0.25, "sine", 0.07);
    },
    // 총을 떨어뜨렸다: 툭
    drop() {
      tone(140, 0, 0.22, "sine", 0.35, 55);
      noise(0, 0.12, 0.25, "lowpass", 500);
    },
    // 간부에게 걸렸다: 삑-삑!
    whistle() {
      [0, 0.22].forEach(at => {
        const osc = tone(2300, at, 0.18, "sine", 0.12);
        const a = audio();
        if (!osc || !a) return;
        const lfo = a.createOscillator();
        const depth = a.createGain();
        lfo.frequency.value = 28;
        depth.gain.value = 90;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(a.currentTime + at);
        lfo.stop(a.currentTime + at + 0.2);
      });
    },
    // 진급, 전역: 나팔 팡파르
    fanfare() {
      const notes = [[523, 0, 0.14], [523, 0.15, 0.1], [659, 0.27, 0.14], [784, 0.43, 0.5]];
      notes.forEach(([f, at, d]) => {
        tone(f, at, d, "sawtooth", 0.07);
        tone(f, at, d, "triangle", 0.12);
      });
      tone(1047, 0.43, 0.5, "triangle", 0.06);
    },
    // 행사 대성공
    great() {
      [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.08, 0.25, "triangle", 0.13));
    },
    // 성공, 합격
    success() {
      tone(659, 0, 0.12, "triangle", 0.14);
      tone(988, 0.1, 0.22, "triangle", 0.14);
    },
    // 실패
    fail() {
      tone(392, 0, 0.18, "triangle", 0.14);
      tone(277, 0.16, 0.32, "triangle", 0.14);
    },
    // 보급 구매, 포상 받기
    buy() {
      tone(988, 0, 0.08, "square", 0.06);
      tone(1319, 0.07, 0.2, "square", 0.06);
    },
    // 호봉 오름
    levelup() {
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.16, "triangle", 0.12));
    }
  };

  function play(name) {
    if (!soundOn || !SOUNDS[name]) return;
    try { SOUNDS[name](); } catch (err) {}
  }

  // ---------- 소리 켜기/끄기 버튼 ----------
  function soundIcon() {
    return soundOn
      ? `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>`
      : `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
  }

  function addSoundButton() {
    const btn = document.createElement("button");
    btn.className = "sound-toggle";
    btn.type = "button";
    const update = () => {
      btn.innerHTML = `${soundIcon()}<span>${soundOn ? "ON" : "OFF"}</span>`;
      btn.setAttribute("aria-label", soundOn ? "소리 끄기" : "소리 켜기");
      btn.classList.toggle("off", !soundOn);
    };
    btn.addEventListener("click", () => {
      soundOn = !soundOn;
      try { localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off"); } catch (err) {}
      update();
      if (typeof toast === "function") toast(soundOn ? "소리 켜짐" : "소리 꺼짐");
      if (soundOn) play("buy");
    });
    update();
    const top = document.querySelector(".status-top");
    if (top) {
      top.appendChild(btn);
    } else {
      document.body.appendChild(btn);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addSoundButton);
  else addSoundButton();

  // ---------- 화면 흔들림 ----------
  function shake() {
    if (reduceMotion) return;
    if (navigator.vibrate) { try { navigator.vibrate(80); } catch (err) {} }
    const bg = document.getElementById("modal-bg");
    const target = bg && bg.classList.contains("show")
      ? document.getElementById("modal")
      : document.querySelector(".container");
    if (!target) return;
    target.classList.remove("fx-shake");
    void target.offsetWidth;
    target.classList.add("fx-shake");
    setTimeout(() => target.classList.remove("fx-shake"), 450);
  }

  // ---------- 꽃가루 ----------
  const CONFETTI_COLORS = ["#d4a017", "#f5d76e", "#e9e4d0", "#c0392b", "#3fb950", "#2c5aa0"];

  function confetti(count = 80) {
    if (reduceMotion) return;
    const canvas = document.createElement("canvas");
    canvas.className = "fx-confetti";
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    document.body.appendChild(canvas);
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);

    const pieces = Array.from({ length: count }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? -10 : W + 10,
        y: H * (0.55 + Math.random() * 0.25),
        vx: (fromLeft ? 1 : -1) * (180 + Math.random() * 320),
        vy: -(520 + Math.random() * 420),
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 14,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]
      };
    });

    let last = performance.now();
    const start = last;
    function frame(now) {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, W, H);
      pieces.forEach(p => {
        p.vy += 900 * dt;
        p.vx *= 0.99;
        p.vy = Math.min(p.vy, 260);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = p.color;
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot)));
        c.restore();
      });
      if (now - start < 3200) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  // ---------- 숫자 떠오르기 ----------
  // target: 요소 id 또는 요소. 그 위에서 "+15" 같은 글자가 떠올라요.
  function float(text, target, color = "#d4a017") {
    const el = typeof target === "string" ? document.getElementById(target) : target;
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width || r.height) {
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
    }
    y = Math.min(Math.max(y, 40), window.innerHeight - 40);
    const tag = document.createElement("div");
    tag.className = "fx-float";
    tag.textContent = text;
    tag.style.left = x + "px";
    tag.style.top = y + "px";
    tag.style.color = color;
    document.body.appendChild(tag);
    setTimeout(() => tag.remove(), 1300);
  }

  return { play, shake, confetti, float };
})();
