/* Adivinha na Testa! — lógica do jogo (sem dependências). */
(function () {
  "use strict";

  const DEFAULT_DATA = window.HEADSUP_DATA || [];
  /** Todas as categorias = padrão do jogo + "Minhas cartas" (store.js). Se store.js falhar, só as padrão. */
  function allCats() {
    try {
      if (window.HeadsUpStore) {
        const all = window.HeadsUpStore.getAllCategories();
        if (Array.isArray(all) && all.length) return all;
      }
    } catch (e) { /* ignorado: volta para as categorias padrão */ }
    return DEFAULT_DATA;
  }
  const allCatIds = () => allCats().map((c) => c.id);
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const DEBUG = new URLSearchParams(location.search).get("debug") === "1";
  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COARSE_POINTER = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  /* ================== Armazenamento seguro ================== */
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignorado */ }
    },
  };
  const session = {
    get(key, fallback) {
      try {
        const v = sessionStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignorado */ }
    },
  };

  /* ================== Configurações ================== */
  const DUR_MIN = 15, DUR_MAX = 300, DUR_STEP = 15;
  const settings = Object.assign(
    { cats: allCatIds(), mode: "spin", duration: 60, sound: true, vibrate: true },
    store.get("hu-settings", {})
  );
  if (!Array.isArray(settings.cats)) settings.cats = [];
  pruneCats();
  if (!store.get("hu-cats-party-v1", false)) {
    ["comidas", "festas", "brasil", "lugares"].forEach((id) => {
      if (allCatIds().includes(id) && !settings.cats.includes(id)) settings.cats.push(id);
    });
    store.set("hu-cats-party-v1", true);
  }
  if (!settings.cats.length) settings.cats = allCatIds();
  if (settings.mode !== "spin" && settings.mode !== "round") settings.mode = "spin";
  settings.duration = clamp(Number(settings.duration) || 60, DUR_MIN, DUR_MAX);
  const saveSettings = () => store.set("hu-settings", settings);

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  /** Tira da seleção ids que não existem mais (ex.: categoria própria apagada). */
  function pruneCats() {
    const ids = new Set(allCatIds());
    settings.cats = settings.cats.filter((id, i, arr) => typeof id === "string" && ids.has(id) && arr.indexOf(id) === i);
  }

  /* ================== Baralho (sem repetição na sessão) ================== */
  const Deck = {
    used: new Set(session.get("hu-used", [])),
    allItems() {
      const out = [];
      for (const cat of allCats()) {
        if (!settings.cats.includes(cat.id)) continue;
        for (const [name, emoji] of cat.items) {
          out.push({ id: cat.id + ":" + name, name, emoji: emoji || cat.emoji, cat });
        }
      }
      return out;
    },
    /** Retorna o próximo item ainda não usado; reembaralha quando acabar. */
    next() {
      const all = this.allItems();
      if (!all.length) return null;
      let pool = all.filter((it) => !this.used.has(it.id));
      if (!pool.length) {
        all.forEach((it) => this.used.delete(it.id));
        pool = all;
        toast("🔀 Já saíram todas as palavras! Embaralhando de novo…");
      }
      const item = pool[Math.floor(Math.random() * pool.length)];
      this.used.add(item.id);
      session.set("hu-used", Array.from(this.used));
      return item;
    },
    randomAny() {
      const all = this.allItems();
      return all[Math.floor(Math.random() * all.length)];
    },
  };

  /* ================== Som (WebAudio) ================== */
  const Sound = {
    ctx: null,
    unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
        }
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      } catch (e) { this.ctx = null; }
    },
    tone(freq, dur, opts = {}) {
      if (!settings.sound || !this.ctx) return;
      try {
        const ctx = this.ctx;
        const t0 = ctx.currentTime + (opts.delay || 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = opts.type || "sine";
        osc.frequency.setValueAtTime(freq, t0);
        if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
        const vol = opts.vol == null ? 0.2 : opts.vol;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      } catch (e) { /* ignorado */ }
    },
    tick(pitch = 1) { this.tone(720 * pitch, 0.028, { type: "triangle", vol: 0.09, slideTo: 420 * pitch }); },
    clock() { this.tone(1200, 0.05, { type: "triangle", vol: 0.15 }); },
    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => this.tone(f, 0.18, { type: "triangle", vol: 0.22, delay: i * 0.11 }));
      this.tone(1046.5, 0.6, { type: "triangle", vol: 0.22, delay: 0.46 });
      this.tone(1318.5, 0.6, { type: "sine", vol: 0.12, delay: 0.46 });
    },
    correct() {
      this.tone(784, 0.12, { type: "triangle", vol: 0.25 });
      this.tone(1175, 0.22, { type: "triangle", vol: 0.25, delay: 0.1 });
    },
    pass() { this.tone(520, 0.3, { type: "sawtooth", vol: 0.1, slideTo: 180 }); },
    beep() { this.tone(660, 0.18, { type: "square", vol: 0.12 }); },
    go() { this.tone(990, 0.4, { type: "square", vol: 0.14 }); },
    buzzer() {
      this.tone(160, 0.7, { type: "sawtooth", vol: 0.2 });
      this.tone(165, 0.7, { type: "square", vol: 0.08 });
    },
  };

  /* ================== Vibração ==================
   * Android: navigator.vibrate.
   * iPhone: o Safari não tem navigator.vibrate. O único retorno tátil disponível é o do interruptor
   * nativo (<input type="checkbox" switch>, iOS 17.4+), usado de duas formas:
   *  - iosTick(): alterna um interruptor escondido por código. Funciona até o iOS 26.4; do 26.5 em
   *    diante a Apple só vibra quando o próprio dedo alterna o interruptor, e isto vira um "nada".
   *  - bindTapHaptic(): interruptor transparente em cima do botão, alternado pelo toque de verdade.
   */
  const CAN_VIBRATE = typeof navigator.vibrate === "function";
  const IOS_SWITCH = !CAN_VIBRATE && navigator.maxTouchPoints > 0 && "switch" in HTMLInputElement.prototype;

  function makeSwitch() {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.setAttribute("aria-hidden", "true");
    input.tabIndex = -1;
    return input;
  }
  let iosLabel = null;
  function iosTick() {
    if (!iosLabel) {
      iosLabel = document.createElement("label");
      iosLabel.setAttribute("aria-hidden", "true");
      iosLabel.style.display = "none";
      iosLabel.append(makeSwitch());
      document.body.append(iosLabel);
    }
    iosLabel.click();
  }
  function vibrate(pattern) {
    if (!settings.vibrate) return;
    try {
      if (CAN_VIBRATE) navigator.vibrate(pattern);
      else if (IOS_SWITCH) {
        // O iPhone só dá um toque curto: um por pulso do padrão (índices pares = vibra, ímpares = pausa).
        let at = 0;
        [].concat(pattern).forEach((ms, i) => {
          if (i % 2 === 0) { if (at) setTimeout(iosTick, at); else iosTick(); }
          at += ms;
        });
      }
    } catch (e) { /* ignorado */ }
  }
  /** iPhone: cobre o botão com um interruptor transparente para o toque vibrar. */
  function bindTapHaptic(btn) {
    if (!IOS_SWITCH) return;
    const wrap = document.createElement("span");
    wrap.className = "tap-haptic";
    btn.before(wrap);
    const input = makeSwitch();
    wrap.append(btn, input);
    let x = 0, y = 0, dragged = false;
    input.addEventListener("touchstart", (e) => {
      x = e.touches[0].clientX; y = e.touches[0].clientY; dragged = false;
    }, { passive: true });
    input.addEventListener("touchmove", (e) => {
      if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 12) dragged = true;
    }, { passive: true });
    input.addEventListener("click", () => {
      if (!dragged) btn.click(); // arrastar para rolar a página não conta como toque
      dragged = false;
    });
  }

  /* ================== Wake Lock ================== */
  const Wake = {
    lock: null,
    wanted: false,
    async request() {
      this.wanted = true;
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      if (this.lock && !this.lock.released) return;
      try {
        this.lock = await navigator.wakeLock.request("screen");
        this.lock.addEventListener("release", () => { this.lock = null; });
      } catch (e) { this.lock = null; }
    },
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Wake.wanted) Wake.request();
  });

  /* ================== Orientação / tela cheia ================== */
  const isPortrait = () => window.matchMedia("(orientation: portrait)").matches;
  function screenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    if (typeof window.orientation === "number") return (window.orientation + 360) % 360;
    return 0;
  }
  async function lockLandscape() {
    try {
      const el = document.documentElement;
      if (COARSE_POINTER && !document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: "hide" });
      }
    } catch (e) { /* ignorado */ }
    try {
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape");
    } catch (e) { /* não suportado (iOS, desktop) */ }
  }
  function unlockOrientation() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignorado */ }
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } catch (e) { /* ignorado */ }
  }

  /* ================== Sensores de inclinação ==================
   * Usamos a direção da normal da tela (eixo z do aparelho) no mundo:
   *   up = cos(beta) * cos(gamma)   (W3C: R = Rz(alpha)·Rx(beta)·Ry(gamma))
   * up ≈ 0  → tela na vertical (celular na testa, tela para os outros)
   * up < 0  → tela virando para o chão  → ACERTOU
   * up > 0  → tela virando para o teto  → PASSOU
   * Essa medida não depende de como o celular está girado no plano da tela (0/90/180/270°),
   * então funciona em landscape para qualquer lado sem as descontinuidades de beta/gamma perto de ±90°.
   * screen.orientation.angle é usado para saber se estamos em paisagem (aviso de girar) e no debug.
   * Há uma zona neutra com re-armamento: depois de disparar, só dispara de novo após voltar ao neutro.
   */
  const TRIGGER_DEG = 32;   // inclinação além do neutro para disparar
  const NEUTRAL_DEG = 16;   // faixa considerada "neutra" para re-armar
  const NEUTRAL_HOLD_MS = 150;
  const COOLDOWN_MS = 650;

  const Tilt = {
    listening: false,
    hasData: false,
    active: false,       // processando gestos (rodada em andamento)
    armed: false,
    baseline: 0,
    angle: null,
    lastFire: 0,
    neutralSince: 0,
    samples: [],
    simOverride: false,
    onTilt: null,
    handler: null,

    start() {
      if (this.listening) return;
      this.handler = (e) => {
        if (this.simOverride) return;
        if (e.beta == null || e.gamma == null) return;
        this.hasData = true;
        const b = (e.beta * Math.PI) / 180;
        const g = (e.gamma * Math.PI) / 180;
        const up = clamp(Math.cos(b) * Math.cos(g), -1, 1);
        this.feed((Math.asin(up) * 180) / Math.PI);
      };
      window.addEventListener("deviceorientation", this.handler);
      this.listening = true;
    },
    feed(theta) {
      this.angle = theta;
      const now = performance.now();
      if (this.samples.length > 40) this.samples.shift();
      this.samples.push(theta);
      if (DEBUG) updateDebug();
      if (!this.active) return;
      const d = theta - this.baseline;
      if (!this.armed) {
        if (Math.abs(d) < NEUTRAL_DEG && now - this.lastFire > COOLDOWN_MS) {
          if (!this.neutralSince) this.neutralSince = now;
          if (now - this.neutralSince >= NEUTRAL_HOLD_MS) this.armed = true;
        } else {
          this.neutralSince = 0;
        }
        return;
      }
      if (d <= -TRIGGER_DEG) this.fire("correct", now);
      else if (d >= TRIGGER_DEG) this.fire("pass", now);
    },
    fire(kind, now) {
      this.armed = false;
      this.neutralSince = 0;
      this.lastFire = now;
      if (this.onTilt) this.onTilt(kind);
    },
    /** Calibra o neutro com as últimas leituras (feitas durante a contagem). */
    calibrate() {
      const recent = this.samples.slice(-12).sort((a, b) => a - b);
      const med = recent.length ? recent[Math.floor(recent.length / 2)] : 0;
      this.baseline = Math.abs(med) <= 28 ? med : 0;
    },
    begin() {
      this.calibrate();
      this.armed = false;
      this.neutralSince = 0;
      this.lastFire = 0;
      this.active = true;
    },
    end() { this.active = false; this.armed = false; },
  };

  /** Pede permissão (iOS) e começa a ouvir. Deve ser chamado dentro de um toque. */
  function enableSensors() {
    return new Promise((resolve) => {
      const DOE = window.DeviceOrientationEvent;
      if (!DOE || !window.isSecureContext) return resolve("unavailable");
      const startAndCheck = () => {
        Tilt.start();
        if (Tilt.hasData) return resolve("ok");
        let waited = 0;
        const iv = setInterval(() => {
          waited += 100;
          if (Tilt.hasData) { clearInterval(iv); resolve("ok"); }
          else if (waited >= 1500) { clearInterval(iv); resolve("nodata"); }
        }, 100);
      };
      if (typeof DOE.requestPermission === "function") {
        let p;
        try { p = DOE.requestPermission(); } catch (e) { return resolve("denied"); }
        Promise.resolve(p)
          .then((state) => (state === "granted" ? startAndCheck() : resolve("denied")))
          .catch(() => resolve("denied"));
      } else {
        startAndCheck();
      }
    });
  }

  /* ================== Navegação entre telas ================== */
  let current = "home";
  function show(name) {
    $$(".screen").forEach((s) => s.classList.remove("active"));
    const el = $("#screen-" + name);
    el.classList.add("active");
    document.body.className = "on-" + name;
    current = name;
    if (name === "home" || name === "hub") window.scrollTo(0, 0);
    Nav.sync();
  }

  /* ================== Botão Voltar (Android) / gesto de voltar (iPhone) ==================
   * O histórico do navegador guarda uma entrada por "nível" aberto: hub = 0, telas = 1, 2, 3…
   * Navegar pelo jogo só muda o nível desejado; sync() empilha ou desempilha entradas até igualar.
   * Quando o usuário aperta Voltar, o navegador desempilha uma entrada e stepBack() fecha um nível.
   */
  const Nav = {
    depth: 0,        // entradas nossas no histórico agora
    leaving: false,  // esperando o popstate de um history.go() nosso
    queued: false,
    layers: {},      // telas de games.js / editor.js: { depth(), back() }

    wanted() {
      const dlg = this.layers.dialog;
      const extra = dlg ? dlg.depth() : 0;
      if (current === "hub") return extra;
      if (current === "home") return 1 + extra;
      if (current === "play") return $("#exit-overlay").hidden ? 3 : 2;
      const layer = this.layers[current];
      return (layer ? layer.depth() : 2) + extra;
    },
    stepBack() {
      const dlg = this.layers.dialog;
      if (dlg && dlg.depth()) dlg.back();
      else if (this.layers[current]) this.layers[current].back();
      else if (current === "home") { if (window.PartyGames) window.PartyGames.showHub(); else show("hub"); }
      else if (current === "play" && $("#exit-overlay").hidden) openExit();
      else if (current !== "hub") goHome();
    },
    /** Agrupa as mudanças do mesmo toque (ex.: show() + overlay) num ajuste só. */
    sync() {
      if (this.queued) return;
      this.queued = true;
      queueMicrotask(() => { this.queued = false; this.apply(); });
    },
    apply() {
      if (this.leaving) return;
      const want = this.wanted();
      try {
        while (this.depth < want) {
          history.pushState({ hu: this.depth + 1 }, "");
          this.depth++;
        }
        if (this.depth > want) {
          this.leaving = true;
          history.go(want - this.depth);
          return;
        }
      } catch (e) { this.leaving = false; /* histórico indisponível: segue sem ele */ }
      if (swReloadPending && (current === "home" || current === "hub")) reloadForUpdate();
    },
    onPop(e) {
      // Link #carta=… aberto com o jogo já aberto: é uma entrada nova, não um "voltar".
      if (/^#carta=/.test(location.hash) && !(e.state && e.state.hu)) {
        this.depth++;
        history.replaceState({ hu: this.depth }, "");
        return;
      }
      const to = (e.state && e.state.hu) || 0;
      if (!this.leaving) {
        for (let i = 0; i < 8 && this.wanted() > to; i++) this.stepBack();
      }
      this.leaving = false;
      this.depth = to;
      this.sync();
    },
    init() {
      try { history.scrollRestoration = "manual"; } catch (e) { /* ignorado */ }
      // Página recarregada no meio de um jogo: as entradas antigas continuam lá.
      this.depth = (history.state && history.state.hu) || 0;
      window.addEventListener("popstate", (e) => this.onPop(e));
    },
  };

  /* ================== Utilidades de UI ================== */
  let toastTimer = 0;
  function toast(msg, ms = 2800) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }

  /** Ajusta o tamanho da fonte para o texto caber inteiro na caixa (busca binária). */
  function fitText(textEl, box, maxPx) {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    let lo = 14, hi = Math.max(lo + 1, Math.min(maxPx || 600, H * 1.1));
    const fits = () => box.scrollWidth <= W + 1 && box.scrollHeight <= H + 1 && textEl.scrollWidth <= W + 1;
    textEl.style.fontSize = hi + "px";
    if (fits()) return;
    for (let i = 0; i < 14 && hi - lo > 1; i++) {
      const mid = (lo + hi) / 2;
      textEl.style.fontSize = mid + "px";
      if (fits()) lo = mid; else hi = mid;
    }
    textEl.style.fontSize = Math.floor(lo) + "px";
  }
  function refit() {
    if (current === "reveal") fitText($("#reveal-word"), $("#reveal-box"));
    if (current === "play") fitText($("#play-word"), $("#play-box"));
    if (current === "spin") refitSpin();
  }
  let refitRaf = 0;
  const scheduleRefit = () => {
    cancelAnimationFrame(refitRaf);
    refitRaf = requestAnimationFrame(() => { refit(); setTimeout(refit, 250); });
  };
  window.addEventListener("resize", scheduleRefit);
  window.addEventListener("orientationchange", scheduleRefit);

  function confetti() {
    if (REDUCED_MOTION) return;
    const box = $("#confetti");
    box.textContent = "";
    const bits = ["🎉", "⭐", "✨", "🎊", "💥", "🟡", "🟣", "🔵"];
    for (let i = 0; i < 36; i++) {
      const s = document.createElement("i");
      s.textContent = bits[i % bits.length];
      s.style.left = Math.random() * 100 + "%";
      s.style.fontSize = 16 + Math.random() * 22 + "px";
      s.style.setProperty("--dx", (Math.random() * 160 - 80).toFixed(0) + "px");
      s.style.setProperty("--rot", (Math.random() * 900 - 450).toFixed(0) + "deg");
      s.style.animationDuration = 1.6 + Math.random() * 1.4 + "s";
      s.style.animationDelay = Math.random() * 0.35 + "s";
      box.appendChild(s);
    }
    setTimeout(() => { box.textContent = ""; }, 3600);
  }

  /** Primeira interação: áudio + wake lock. */
  function userKick() {
    Sound.unlock();
    Wake.request();
  }

  /* ================== HOME ================== */
  const CAT_ICONS = new Set(["desenhos", "herois", "animais", "futebol", "filmes", "games", "profissoes", "objetos"]);

  function renderCats() {
    const box = $("#cats");
    box.textContent = "";
    for (const cat of allCats()) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.id = cat.id;
      b.style.setProperty("--c1", cat.colors[0]);
      b.style.setProperty("--c2", cat.colors[1]);
      const em = document.createElement("span");
      em.className = "chip-emoji";
      em.setAttribute("aria-hidden", "true");
      em.textContent = cat.emoji;
      // Ícone ilustrado da categoria (img/cat-<id>.webp); se falhar, volta para o emoji.
      let icon = em;
      if (!cat.custom && CAT_ICONS.has(cat.id)) {
        icon = document.createElement("img");
        icon.className = "chip-icon";
        icon.src = "img/cat-" + cat.id + ".webp";
        icon.alt = "";
        icon.width = 56;
        icon.height = 56;
        icon.decoding = "async";
        icon.draggable = false;
        icon.addEventListener("error", () => icon.replaceWith(em), { once: true });
      }
      const nm = document.createElement("span");
      nm.className = "chip-name";
      nm.textContent = cat.name;
      const ct = document.createElement("span");
      ct.className = "chip-count";
      ct.textContent = cat.items.length + " itens";
      const txt = document.createElement("span");
      txt.className = "chip-text";
      txt.append(nm, ct);
      if (cat.custom) {
        b.classList.add("chip-custom");
        const mine = document.createElement("span");
        mine.className = "chip-mine";
        mine.textContent = "⭐ minha";
        txt.append(mine);
      }
      b.append(icon, txt);
      b.setAttribute("aria-label", `${cat.name}, ${cat.items.length} itens${cat.custom ? ", categoria minha" : ""}`);
      b.addEventListener("click", () => {
        const i = settings.cats.indexOf(cat.id);
        if (i >= 0) settings.cats.splice(i, 1); else settings.cats.push(cat.id);
        saveSettings();
        syncHome();
      });
      box.appendChild(b);
    }
  }

  function syncHome() {
    $$(".chip").forEach((c) => c.setAttribute("aria-pressed", String(settings.cats.includes(c.dataset.id))));
    const cats = allCats();
    const allOn = cats.every((c) => settings.cats.includes(c.id));
    $("#btn-all").setAttribute("aria-pressed", String(allOn));
    $("#btn-all").textContent = allOn ? "✖ Limpar" : "✨ Todas";

    const total = cats.filter((c) => settings.cats.includes(c.id)).reduce((n, c) => n + c.items.length, 0);
    const info = $("#sel-info");
    if (!settings.cats.length) {
      info.textContent = "Escolha pelo menos uma categoria 👆";
      info.classList.add("warn");
    } else if (!total) {
      info.textContent = "Essas categorias ainda não têm cartas ✍️";
      info.classList.add("warn");
    } else {
      const n = settings.cats.length;
      info.textContent = `${n} ${n === 1 ? "categoria" : "categorias"} · ${total} palavras`;
      info.classList.remove("warn");
    }

    $$(".seg").forEach((s) => s.setAttribute("aria-checked", String(s.dataset.mode === settings.mode)));
    $("#duration-box").hidden = settings.mode !== "round";
    $("#dur-value").textContent = formatDur(settings.duration);
    $$(".preset").forEach((p) => p.setAttribute("aria-pressed", String(Number(p.dataset.dur) === settings.duration)));
    $("#dur-minus").disabled = settings.duration <= DUR_MIN;
    $("#dur-plus").disabled = settings.duration >= DUR_MAX;

    $("#tg-sound").setAttribute("aria-checked", String(settings.sound));
    $("#tg-vibrate").setAttribute("aria-checked", String(settings.vibrate));
    $("#tg-vibrate").hidden = !CAN_VIBRATE && !IOS_SWITCH;
    document.documentElement.classList.toggle("haptic-on", IOS_SWITCH && settings.vibrate);

    const main = $("#btn-main");
    main.textContent = settings.mode === "spin" ? "🎰 GIRAR!" : "⏱️ COMEÇAR RODADA";
    main.disabled = !settings.cats.length || !total;
  }

  function formatDur(s) {
    if (s < 60) return s + " s";
    const m = Math.floor(s / 60), r = s % 60;
    return r ? `${m}:${String(r).padStart(2, "0")}` : `${m} min`;
  }

  function bindHome() {
    $("#btn-all").addEventListener("click", () => {
      const ids = allCatIds();
      settings.cats = ids.every((id) => settings.cats.includes(id)) ? [] : ids;
      saveSettings();
      syncHome();
    });
    $$(".seg").forEach((s) => s.addEventListener("click", () => {
      settings.mode = s.dataset.mode;
      saveSettings();
      syncHome();
    }));
    const setDur = (v) => { settings.duration = clamp(v, DUR_MIN, DUR_MAX); saveSettings(); syncHome(); };
    $("#dur-minus").addEventListener("click", () => setDur(settings.duration - DUR_STEP));
    $("#dur-plus").addEventListener("click", () => setDur(settings.duration + DUR_STEP));
    $$(".preset").forEach((p) => p.addEventListener("click", () => setDur(Number(p.dataset.dur))));
    $("#tg-sound").addEventListener("click", () => {
      settings.sound = !settings.sound;
      saveSettings();
      syncHome();
      if (settings.sound) { Sound.unlock(); Sound.correct(); }
    });
    $("#tg-vibrate").addEventListener("click", () => {
      settings.vibrate = !settings.vibrate;
      saveSettings();
      syncHome();
      vibrate(60);
    });
    $("#btn-main").addEventListener("click", () => {
      if (!settings.cats.length || $("#btn-main").disabled) return;
      userKick();
      if (settings.mode === "spin") startSpin();
      else startRoundFlow(true);
    });
    bindTapHaptic($("#btn-main"));
  }

  function goHome() {
    stopSpin();
    stopRound(true);
    unlockOrientation();
    $("#rotate-overlay").hidden = true;
    $("#exit-overlay").hidden = true;
    $("#screen-reveal").style.background = "";
    show("home");
    syncHome();
  }

  /* ================== MODO GIRAR ================== */
  // Curva suave C¹: acelera do repouso (0 → SPIN_RAMP) e desacelera com atrito
  // físico constante (SPIN_RAMP → 1), mantendo a velocidade abaixo do limite de
  // serrilhamento visual (~15 itens/s) e sem arrastar no final.
  const SPIN_RAMP = 0.12;
  const SPIN_DECAY = 1.25;
  const SPIN_A1 = (2 / Math.PI) * SPIN_RAMP;
  const SPIN_A2 = (1 - SPIN_RAMP) / (SPIN_DECAY + 1);
  const SPIN_AREA = SPIN_A1 + SPIN_A2;

  function spinProgress(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (t <= SPIN_RAMP) return (SPIN_A1 * (1 - Math.cos((Math.PI / 2) * (t / SPIN_RAMP)))) / SPIN_AREA;
    const u = (t - SPIN_RAMP) / (1 - SPIN_RAMP);
    return (SPIN_A1 + SPIN_A2 * (1 - Math.pow(1 - u, SPIN_DECAY + 1))) / SPIN_AREA;
  }

  let spinRaf = 0;
  let spinTimer = 0;
  let spinActive = null;

  function stopSpin() {
    cancelAnimationFrame(spinRaf);
    clearTimeout(spinTimer);
    spinRaf = 0;
    spinTimer = 0;
    spinActive = null;
  }

  function placeStrip(strip, y) {
    strip.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
  }

  /** Mede as posições reais das linhas inicial e sorteada para centralizar sem deriva de subpixel. */
  function measureSpinTrack(state) {
    state.measuredH = state.reel.clientHeight;
    const reelMid = state.measuredH / 2;
    const startRow = state.strip.children[state.startIdx];
    const targetRow = state.strip.children[state.targetIdx];
    if (!startRow || !targetRow) return;
    state.startY = reelMid - (startRow.offsetTop + startRow.offsetHeight / 2);
    state.endY = reelMid - (targetRow.offsetTop + targetRow.offsetHeight / 2);
  }

  function refitSpin() {
    if (!spinActive) return;
    fitReelItems(spinActive.strip);
    measureSpinTrack(spinActive);
    if (spinActive.landed) placeStrip(spinActive.strip, spinActive.endY);
  }

  /** Monta a sequência da roleta evitando itens repetidos colados um no outro. */
  function buildSpinItems(target, count, targetIdx) {
    const pool = Deck.allItems();
    const pick = (avoidA, avoidB) => {
      if (pool.length <= 1) return target;
      for (let tries = 0; tries < 10; tries++) {
        const it = pool[Math.floor(Math.random() * pool.length)];
        if (it.id !== avoidA && it.id !== avoidB) return it;
      }
      return pool.find((it) => it.id !== avoidA && it.id !== avoidB) || pool[0];
    };
    const items = new Array(count);
    items[targetIdx] = target;
    for (let i = 0; i < count; i++) {
      if (i === targetIdx) continue;
      const prevId = i > 0 && items[i - 1] ? items[i - 1].id : null;
      const avoidTarget = (i === targetIdx - 1 || i === targetIdx + 1) ? target.id : null;
      items[i] = pick(prevId, avoidTarget);
    }
    return items;
  }

  function startSpin() {
    const target = Deck.next();
    if (!target) return;
    stopSpin();
    show("spin");

    const reel = $("#reel");
    const strip = $("#reel-strip");
    const labelEl = $("#spin-label");
    reel.classList.remove("landed");
    labelEl.classList.remove("landed");
    labelEl.textContent = "Sorteando…";
    $("#spin-status").textContent = "Sorteando um personagem";

    const COUNT = REDUCED_MOTION ? 7 : 26;
    const START_INDEX = 1;
    const TARGET_INDEX = COUNT - 2;
    const items = buildSpinItems(target, COUNT, TARGET_INDEX);

    const frag = document.createDocumentFragment();
    for (const it of items) {
      const row = document.createElement("div");
      row.className = "reel-item";
      const e = document.createElement("span");
      e.className = "e";
      e.textContent = it.emoji;
      const t = document.createElement("span");
      t.className = "t";
      t.textContent = it.name;
      row.append(e, t);
      frag.appendChild(row);
    }
    strip.textContent = "";
    strip.appendChild(frag);

    fitReelItems(strip);
    const state = { reel, strip, startIdx: START_INDEX, targetIdx: TARGET_INDEX, startY: 0, endY: 0, landed: false };
    measureSpinTrack(state);
    spinActive = state;
    placeStrip(strip, state.startY);

    const duration = REDUCED_MOTION ? 450 : 2900 + Math.random() * 400;
    const span = TARGET_INDEX - START_INDEX;
    let t0 = 0;
    let lastIdx = START_INDEX;
    let lastTickAt = 0;

    const frame = (now) => {
      if (spinActive !== state) return;
      if (!t0) t0 = now;
      const t = Math.min(1, (now - t0) / duration);
      const prog = spinProgress(t);
      const y = state.startY + (state.endY - state.startY) * prog;
      placeStrip(strip, y);

      const idx = START_INDEX + Math.round(span * prog);
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (now - lastTickAt >= 45 || idx === TARGET_INDEX) {
          lastTickAt = now;
          Sound.tick(0.95 + prog * 0.35);
          if (t > 0.55) vibrate(8);
        }
      }

      if (t < 1) {
        spinRaf = requestAnimationFrame(frame);
      } else {
        state.landed = true;
        placeStrip(strip, state.endY);
        reel.classList.add("landed");
        labelEl.classList.add("landed");
        labelEl.textContent = "✨ Saiu!";
        vibrate(25);
        spinTimer = setTimeout(() => {
          if (spinActive === state && current === "spin") reveal(target);
        }, REDUCED_MOTION ? 260 : 520);
      }
    };
    spinRaf = requestAnimationFrame(frame);
  }

  /**
   * Ajusta a fonte apenas das linhas que transbordam o espaço de 2 linhas da roleta.
   * Faz a leitura inicial em lote para evitar dezenas de reflows antes do giro.
   */
  function fitReelItems(strip) {
    const rows = Array.from(strip.children);
    if (!rows.length) return;
    const labels = rows.map((r) => r.querySelector(".t"));
    for (const label of labels) {
      if (!label) continue;
      label.style.fontSize = "";
      label.style.overflowWrap = "";
    }

    const firstRow = rows[0];
    const firstLabel = labels[0];
    if (!firstRow || !firstLabel) return;
    const rowCS = getComputedStyle(firstRow);
    const padV = (parseFloat(rowCS.paddingTop) || 0) + (parseFloat(rowCS.paddingBottom) || 0);
    const maxH = Math.max(24, firstRow.clientHeight - padV);
    const maxFont = parseFloat(getComputedStyle(firstLabel).fontSize) || 32;
    const minFont = 14;

    const fits = (row, label) =>
      label.scrollHeight <= maxH + 1 &&
      label.scrollWidth <= label.clientWidth + 1 &&
      row.scrollWidth <= row.clientWidth + 1;

    // 1ª passada só de leitura: identifica quais poucas linhas realmente precisam reduzir.
    const overflowing = [];
    for (let i = 0; i < rows.length; i++) {
      const label = labels[i];
      if (label && !fits(rows[i], label)) overflowing.push([rows[i], label]);
    }
    for (const [row, label] of overflowing) {
      let lo = minFont, hi = maxFont;
      for (let step = 0; step < 8 && hi - lo > 0.75; step++) {
        const mid = (lo + hi) / 2;
        label.style.fontSize = mid.toFixed(1) + "px";
        if (fits(row, label)) lo = mid; else hi = mid;
      }
      label.style.fontSize = Math.floor(lo) + "px";
      if (!fits(row, label)) {
        // Último recurso para uma palavra gigante sem espaços (cartas personalizadas).
        label.style.overflowWrap = "anywhere";
      }
    }
  }

  function reveal(item) {
    stopSpin();
    show("reveal");
    $("#reveal-emoji").textContent = item.emoji;
    $("#reveal-word").textContent = item.name;
    $("#reveal-cat").textContent = item.cat.emoji + " " + item.cat.name;
    $("#screen-reveal").style.background = `linear-gradient(135deg, ${item.cat.colors[0]}, ${item.cat.colors[1]})`;
    fitText($("#reveal-word"), $("#reveal-box"));
    scheduleRefit();
    Sound.fanfare();
    vibrate([40, 60, 120]);
    confetti();
  }

  function bindSpin() {
    $("#btn-spin-again").addEventListener("click", () => { userKick(); startSpin(); });
    bindTapHaptic($("#btn-spin-again"));
    $("#btn-home-from-reveal").addEventListener("click", goHome);
    // No iPhone a barra do Safari aparece/some depois do giro do celular: realinha quando a roleta muda de tamanho.
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        if (spinActive && spinActive.reel.clientHeight !== spinActive.measuredH) refitSpin();
      }).observe($("#reel"));
    }
  }

  /* ================== MODO RODADA ================== */
  // sensorMode: null = ainda não escolhido nesta sessão; "tilt"; "touch"
  let sensorMode = null;
  const R = {
    playing: false,
    paused: false,
    locked: false,
    endAt: 0,
    remainingMs: 0,
    timer: 0,
    lastShownSec: -1,
    item: null,
    correct: [],
    passed: [],
    cdTimer: 0,
  };

  /** fromHome: vindo da tela inicial, oferece de novo os sensores se antes jogou só com toques. */
  function startRoundFlow(fromHome) {
    lockLandscape();
    if (sensorMode === "tilt" || (sensorMode === "touch" && !fromHome)) startCountdown();
    else {
      $("#sensor-msg").textContent = "";
      show("sensors");
    }
  }

  function bindSensors() {
    $("#btn-sensors-on").addEventListener("click", async () => {
      userKick();
      const btn = $("#btn-sensors-on");
      btn.disabled = true;
      $("#sensor-msg").textContent = "Ativando…";
      const result = await enableSensors(); // requestPermission é chamado síncrono dentro do toque
      btn.disabled = false;
      if (current !== "sensors") return; // voltou enquanto esperava
      const go = () => { if (current === "sensors") startCountdown(); };
      if (result === "ok") {
        sensorMode = "tilt";
        $("#sensor-msg").textContent = "Sensores ligados! ✅";
        setTimeout(go, 500);
      } else {
        sensorMode = "touch";
        const msgs = {
          denied: "Permissão negada. Vamos jogar com toques! 👆",
          nodata: "Não encontrei os sensores. Vamos jogar com toques! 👆",
          unavailable: "Este aparelho/navegador não tem sensores (ou a página não está em HTTPS). Vamos com toques! 👆",
        };
        $("#sensor-msg").textContent = msgs[result] || msgs.unavailable;
        setTimeout(go, 1800);
      }
    });
    $("#btn-sensors-off").addEventListener("click", () => {
      userKick();
      sensorMode = "touch";
      startCountdown();
    });
    $("#btn-sensors-back").addEventListener("click", goHome);
  }

  function startCountdown() {
    show("countdown");
    const help = sensorMode === "tilt"
      ? "⬇ Incline para BAIXO = Acertou   ·   ⬆ para CIMA = Passou"
      : "👉 Toque à DIREITA = Acertou   ·   👈 à ESQUERDA = Passou";
    $("#cd-help").textContent = help;
    $("#cd-number").textContent = "3";
    if (isPortrait()) {
      $("#rotate-overlay").hidden = false;
      $("#btn-rotate-skip").focus();
      return; // espera girar ou "Continuar assim"
    }
    runCountdown();
  }

  function onOrientationMaybeChanged() {
    if (current === "countdown" && !$("#rotate-overlay").hidden && !isPortrait()) {
      $("#rotate-overlay").hidden = true;
      runCountdown();
    }
    scheduleRefit();
  }
  window.matchMedia("(orientation: portrait)").addEventListener?.("change", onOrientationMaybeChanged);
  window.addEventListener("orientationchange", () => setTimeout(onOrientationMaybeChanged, 200));

  function runCountdown() {
    clearTimeout(R.cdTimer);
    let n = 3;
    const num = $("#cd-number");
    const step = () => {
      if (current !== "countdown") return;
      if (n > 0) {
        num.textContent = String(n);
        num.classList.remove("tick");
        void num.offsetWidth;
        num.classList.add("tick");
        Sound.beep();
        vibrate(30);
        n--;
        R.cdTimer = setTimeout(step, 1000);
      } else {
        num.textContent = "JÁ!";
        num.classList.remove("tick");
        void num.offsetWidth;
        num.classList.add("tick");
        Sound.go();
        vibrate(120);
        R.cdTimer = setTimeout(beginRound, 550);
      }
    };
    step();
  }

  function beginRound() {
    if (current !== "countdown") return;
    R.correct = [];
    R.passed = [];
    R.playing = true;
    R.paused = false;
    R.locked = false;
    R.remainingMs = settings.duration * 1000;
    R.endAt = performance.now() + R.remainingMs;
    R.lastShownSec = -1;
    show("play");
    $("#play-area").classList.toggle("touch-only", sensorMode !== "tilt");
    updateScore();
    nextWord();
    if (sensorMode === "tilt") Tilt.begin();
    clearInterval(R.timer);
    R.timer = setInterval(tickTimer, 100);
    tickTimer();
  }

  function tickTimer() {
    if (!R.playing || R.paused) return;
    const left = Math.max(0, R.endAt - performance.now());
    const sec = Math.ceil(left / 1000);
    if (sec !== R.lastShownSec) {
      R.lastShownSec = sec;
      const el = $("#hud-timer");
      el.textContent = String(sec);
      el.classList.toggle("low", sec <= 5);
      el.setAttribute("aria-label", sec + " segundos restantes");
      if (sec <= 5 && sec > 0) Sound.clock();
    }
    if (left <= 0) timeUp();
  }

  function nextWord() {
    R.item = Deck.next();
    if (!R.item) return;
    $("#play-emoji").textContent = R.item.emoji;
    $("#play-word").textContent = R.item.name;
    const card = $(".play-card");
    card.classList.remove("new-word");
    void card.offsetWidth;
    card.classList.add("new-word");
    fitText($("#play-word"), $("#play-box"));
  }

  function updateScore() {
    $("#hud-score").textContent = "✔ " + R.correct.length;
    $("#hud-score").setAttribute("aria-label", R.correct.length + " acertos");
  }

  function answer(kind) {
    if (!R.playing || R.paused || R.locked || !R.item) return;
    R.locked = true;
    if (kind === "correct") {
      R.correct.push(R.item);
      Sound.correct();
      vibrate(80);
      flash("correct", "✔ Acertou!");
    } else {
      R.passed.push(R.item);
      Sound.pass();
      vibrate([30, 40, 30]);
      flash("pass", "↷ Passou");
    }
    updateScore();
    setTimeout(() => {
      if (!R.playing) return; // tempo acabou durante o flash: não apagar o "Tempo!"
      hideFlash();
      R.locked = false;
      nextWord();
    }, 800);
  }

  function flash(kind, text) {
    const f = $("#flash");
    f.className = "flash show " + kind;
    $("#flash-text").textContent = text;
  }
  function hideFlash() { $("#flash").className = "flash"; }

  function timeUp() {
    if (!R.playing) return;
    stopRound(false);
    Sound.buzzer();
    vibrate([200, 80, 200]);
    flash("timeup", "⏰ Tempo!");
    setTimeout(() => { hideFlash(); showResults(); }, 1300);
  }

  function stopRound(silent) {
    R.playing = false;
    R.paused = false;
    clearInterval(R.timer);
    clearTimeout(R.cdTimer);
    Tilt.end();
    if (silent) hideFlash();
  }

  function pauseRound() {
    if (!R.playing || R.paused) return;
    R.paused = true;
    R.remainingMs = Math.max(0, R.endAt - performance.now());
    Tilt.end();
  }
  function resumeRound() {
    if (!R.playing || !R.paused) return;
    R.paused = false;
    R.endAt = performance.now() + R.remainingMs;
    if (sensorMode === "tilt") { Tilt.active = true; Tilt.armed = false; Tilt.neutralSince = 0; }
    tickTimer();
  }

  function showResults() {
    unlockOrientation();
    show("results");
    const n = R.correct.length;
    $("#res-score").textContent = String(n);
    $("#res-score-label").textContent = n === 1 ? "acerto" : "acertos";
    const msg = n === 0 ? "Quase! Bora tentar de novo? 💪"
      : n < 4 ? "Muito bem! 👏"
      : n < 8 ? "Mandou bem demais! 🔥"
      : "Você é um CRAQUE! 🏆";
    $("#res-msg").textContent = msg;
    fillList($("#res-ok"), R.correct, "Nenhum ainda");
    fillList($("#res-skip"), R.passed, "Nenhum");
    $("#res-ok-count").textContent = String(R.correct.length);
    $("#res-skip-count").textContent = String(R.passed.length);
    if (n > 0) { Sound.fanfare(); confetti(); }
  }

  function fillList(ul, items, emptyText) {
    ul.textContent = "";
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = emptyText;
      ul.appendChild(li);
      return;
    }
    for (const it of items) {
      const li = document.createElement("li");
      li.textContent = it.emoji + " " + it.name;
      ul.appendChild(li);
    }
  }

  function bindPlay() {
    Tilt.onTilt = (kind) => answer(kind);

    $("#play-area").addEventListener("pointerdown", (e) => {
      const zone = e.target.closest(".tap-zone");
      if (!zone) return;
      e.preventDefault();
      answer(zone.dataset.zone);
    });
    $("#btn-sr-pass").addEventListener("click", () => answer("pass"));
    $("#btn-sr-correct").addEventListener("click", () => answer("correct"));

    document.addEventListener("keydown", (e) => {
      if (current !== "play") return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); answer("correct"); }
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); answer("pass"); }
      else if (e.key === "Escape") openExit();
    });

    $("#btn-exit").addEventListener("click", openExit);
    $("#btn-exit-continue").addEventListener("click", () => {
      $("#exit-overlay").hidden = true;
      resumeRound();
      Nav.sync();
    });
    $("#btn-exit-confirm").addEventListener("click", () => {
      $("#exit-overlay").hidden = true;
      stopRound(true);
      showResults();
    });

    $("#btn-rotate-skip").addEventListener("click", () => {
      $("#rotate-overlay").hidden = true;
      runCountdown();
    });

    $("#btn-res-home").addEventListener("click", goHome);
    $("#btn-res-again").addEventListener("click", () => { userKick(); startRoundFlow(false); });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && current === "play" && R.playing && !R.paused) {
        pauseRound();
        $("#exit-overlay").hidden = false;
        Nav.sync();
      }
    });
  }

  function openExit() {
    if (current !== "play" || !R.playing) return;
    pauseRound();
    $("#exit-overlay").hidden = false;
    $("#btn-exit-continue").focus();
    Nav.sync();
  }

  /* ================== DEBUG (?debug=1) ================== */
  let simAngle = 0;
  let simTimer = 0;
  function updateDebug() {
    const a = Tilt.angle == null ? "—" : Tilt.angle.toFixed(1) + "°";
    $("#debug-read").textContent =
      `θ ${a} | base ${Tilt.baseline.toFixed(1)}° | ${Tilt.active ? (Tilt.armed ? "ARMADO" : "aguardando neutro") : "inativo"}` +
      ` | sens ${sensorMode || "?"}${Tilt.simOverride ? " (sim)" : ""} | tela ${screenAngle()}° ${isPortrait() ? "retrato" : "paisagem"}`;
  }
  function setupDebug() {
    if (!DEBUG) return;
    const panel = $("#debug");
    panel.hidden = false;
    const startSim = () => {
      if (!Tilt.simOverride) {
        Tilt.simOverride = true;
        if (!sensorMode || sensorMode === "touch") sensorMode = "tilt";
        if (current === "play" && R.playing && !Tilt.active) { Tilt.active = true; Tilt.baseline = 0; }
      }
      if (!simTimer) simTimer = setInterval(() => Tilt.feed(simAngle), 50); // simula fluxo do sensor
    };
    const gesture = (deg) => {
      simAngle = Tilt.baseline + deg;
      setTimeout(() => { simAngle = Tilt.baseline; }, 350);
    };
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    panel.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-sim]");
      if (!b) return;
      e.stopPropagation();
      userKick();
      const s = b.dataset.sim;
      if (s === "end") {
        if (current === "play" && R.playing) { R.endAt = performance.now(); R.paused = false; tickTimer(); }
        return;
      }
      startSim();
      if (s === "down") simAngle = Tilt.baseline - 60;
      else if (s === "up") simAngle = Tilt.baseline + 60;
      else if (s === "neutral") simAngle = Tilt.baseline;
      else if (s === "gesture-down") gesture(-60);
      else if (s === "gesture-up") gesture(60);
    });
    setInterval(updateDebug, 250);
    updateDebug();
  }

  /* ================== Service worker ================== */
  // Quando uma versão nova do service worker assume, recarrega a página para usar os arquivos novos.
  // Só recarrega na tela inicial (nunca no meio de uma rodada ou do editor) e uma única vez.
  let swReloadPending = false;
  let swRefreshing = false;
  function reloadForUpdate() {
    if (swRefreshing) return;
    swRefreshing = true;
    swReloadPending = false;
    location.reload();
  }
  function registerSW() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    // Na primeira instalação não há o que atualizar: a página já veio da rede.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || swRefreshing) return;
      swReloadPending = true; // no meio de um jogo, recarrega só ao voltar para o início
      Nav.sync();
    });
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => { /* offline indisponível */ });
    });
  }

  /* ================== Minhas cartas (integração com store.js / editor.js) ================== */
  function bindCustomCats() {
    const S = window.HeadsUpStore;
    if (!S || typeof S.onChange !== "function") return;
    S.onChange((ev) => {
      // Categoria nova (criada/importada) já entra selecionada.
      if (ev && ev.type === "add" && ev.id && !settings.cats.includes(ev.id)) settings.cats.push(ev.id);
      pruneCats();
      saveSettings();
      renderCats();
      syncHome();
    });
  }
  // Pequena API para o editor (editor.js). O jogo funciona sem ela.
  window.HeadsUpGame = {
    show: (name) => show(name),
    goHome: () => goHome(),
    toast: (msg, ms) => toast(msg, ms),
    current: () => current,
    vibrate: (pattern) => vibrate(pattern),
    /** Botão Voltar: cada tela extra diz quantos níveis ocupa e como fechar um. */
    navLayer: (name, layer) => { Nav.layers[name] = layer; },
    navSync: () => Nav.sync(),
  };

  /* ================== Início ================== */
  function init() {
    Nav.init();
    bindCustomCats();
    renderCats();
    bindHome();
    bindSpin();
    bindSensors();
    bindPlay();
    setupDebug();
    syncHome();
    show("hub");
    registerSW();
    document.addEventListener("pointerdown", () => Sound.unlock(), { once: true, capture: true });
  }

  init();
})();
