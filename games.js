/* Brincadeiras de mesa: hub + Salada de Nomes, Impostor, Quem Sou Eu?, Tabu, Sintonia, Contato,
 * Forca, Batata Quente, Telefone Desenhado, Detetive, Blefe e Defenda o Absurdo.
 * Independente do Adivinha na Testa, mas reaproveita som/vibração das configurações e as cartas.
 */
(function () {
  "use strict";

  const G = window.HeadsUpGame;
  const DATA = window.PARTY_DATA || {};
  const $ = (sel) => document.querySelector(sel);
  const partyEl = $("#screen-party");
  const hubEl = $("#screen-hub");
  if (!G || !partyEl || !hubEl) return;

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
  };
  const settings = () => Object.assign({ sound: true, vibrate: true }, store.get("hu-settings", {}));

  const vibrate = (pattern) => G.vibrate(pattern);
  let audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    } catch (e) { audioCtx = null; }
  }
  function tone(freq, dur, type) {
    if (!settings().sound || !audioCtx) return;
    try {
      const t0 = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    } catch (e) { /* ignorado */ }
  }
  const sfx = {
    ok() { tone(784, 0.12); tone(1175, 0.18); },
    pass() { tone(420, 0.2, "sawtooth"); },
    tick() { tone(1200, 0.05, "triangle"); },
    end() { tone(160, 0.5, "sawtooth"); },
    go() { tone(990, 0.25, "square"); },
  };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (typeof v === "boolean" && k in el) el[k] = v;
        else el.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (const kid of kids.flat(3)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }

  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const uniq = (arr) => {
    const seen = new Set();
    const out = [];
    for (const x of arr) {
      const k = String(x).trim().toLocaleLowerCase("pt-BR");
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(String(x).trim());
    }
    return out;
  };

  function allCardNames() {
    const names = [];
    try {
      const cats = window.HeadsUpStore ? window.HeadsUpStore.getAllCategories() : (window.HEADSUP_DATA || []);
      for (const cat of cats) for (const it of cat.items || []) names.push(it[0]);
    } catch (e) { /* ignorado */ }
    return uniq(names);
  }

  let playLock = false;
  let timers = [];
  function clearTimers() {
    timers.forEach((id) => { clearTimeout(id); clearInterval(id); });
    timers = [];
  }
  function later(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }
  function every(fn, ms) { const id = setInterval(fn, ms); timers.push(id); return id; }

  function setMode(kind) {
    playLock = kind === "play";
    document.body.classList.toggle("on-party", kind !== "play");
    document.body.classList.toggle("on-party-play", kind === "play");
  }

  function showHub() {
    clearTimers();
    G.show("hub");
    document.body.classList.remove("on-party", "on-party-play");
    document.body.classList.add("on-hub");
    window.scrollTo(0, 0);
  }

  function openParty(kind) {
    clearTimers();
    G.show("party");
    setMode(kind);
    window.scrollTo(0, 0);
  }

  /* Botão Voltar: configuração e fim de jogo ocupam 1 nível (volta ao hub); telas de jogo, 3:
   * o 1º Voltar só avisa, o 2º sai para a configuração. Assim um toque sem querer não perde a partida. */
  let currentGame = "";
  let barBack = null;    // ação do "← Voltar" da tela que está sendo montada
  let screenBack = null; // ação da tela atual (null = tela de jogo)
  let exitArmed = false;
  let exitTimer = 0;
  function armExit(on) {
    clearTimeout(exitTimer);
    exitArmed = on;
    if (on) exitTimer = setTimeout(() => { armExit(false); G.navSync(); }, 2800);
  }
  G.navLayer("party", {
    depth: () => (screenBack ? (screenBack === showHub ? 1 : 2) : (exitArmed ? 2 : 3)),
    back() {
      if (screenBack) screenBack();
      else if (exitArmed) openGame(currentGame);
      else { armExit(true); G.toast("Aperte voltar de novo para sair do jogo."); }
    },
  });

  function topBar(title, onBack) {
    barBack = onBack;
    return h("div", { class: "party-top" },
      h("button", { type: "button", class: "party-back", onclick: onBack }, "← Voltar"),
      h("h1", { text: title }));
  }
  function exitBtn(label) {
    return h("button", { type: "button", class: "party-exit", onclick: showHub }, label || "Sair");
  }

  function render(nodes, kind) {
    screenBack = kind === "play" ? null : (barBack || showHub);
    barBack = null;
    armExit(false);
    openParty(kind || "setup");
    partyEl.textContent = "";
    for (const n of nodes) if (n) partyEl.append(n);
  }

  /* ===================== SALADA DE NOMES ===================== */
  const Salad = {
    words: [],
    pot: [],
    round: 1,
    team: 0,
    scores: [0, 0],
    duration: 60,
    current: null,
    left: 0,
    running: false,
  };

  function saladSetup() {
    const saved = store.get("party-salad-words", "");
    render([
      topBar("🥗 Salada de Nomes", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Duas equipes, os mesmos papéis em 3 rodadas: livre, uma palavra e mímica. Cada turno tem 1 minuto." }),
        h("label", { class: "party-field" }, "Nomes (um por linha)",
          h("textarea", { id: "salad-words", placeholder: "Neymar\nPizza\nSua sogra\nWi-Fi" }, saved)),
        h("div", { class: "party-row" },
          h("button", { type: "button", class: "small-btn", onclick: fillSaladFromCards }, "Usar cartas do jogo"),
          h("button", { type: "button", class: "small-btn", onclick: () => { $("#salad-words").value = ""; } }, "Limpar")),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startSalad }, "COMEÇAR"))),
    ]);
  }
  function fillSaladFromCards() {
    const names = shuffle(allCardNames()).slice(0, 24);
    $("#salad-words").value = names.join("\n");
  }
  function startSalad() {
    const words = uniq(($("#salad-words").value || "").split(/\n+/).map((s) => s.trim()).filter(Boolean));
    if (words.length < 6) { G.toast("Escreva pelo menos 6 nomes."); return; }
    try { localStorage.setItem("party-salad-words", JSON.stringify(words.join("\n"))); } catch (e) { /* ignorado */ }
    Salad.words = words;
    Salad.pot = shuffle(words);
    Salad.round = 1;
    Salad.team = 0;
    Salad.scores = [0, 0];
    saladReady();
  }
  function saladRule() {
    return Salad.round === 1 ? "Pode falar o que quiser, menos o nome."
      : Salad.round === 2 ? "Só UMA palavra de dica."
      : "Mímica: zero som.";
  }
  function saladReady() {
    render([
      topBar("🥗 Salada de Nomes", saladSetup),
      h("div", { class: "party-panel" },
        h("h2", { text: `Rodada ${Salad.round} de 3` }),
        h("p", { text: saladRule() }),
        h("p", { class: "party-scoreline", text: `Time Sol ${Salad.scores[0]}  ·  Time Lua ${Salad.scores[1]}` }),
        h("p", { text: `Vez do Time ${Salad.team === 0 ? "Sol" : "Lua"}. Restam ${Salad.pot.length} nomes no copo.` }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: saladTurn }, "COMEÇAR TURNO"))),
    ]);
  }
  function saladTurn() {
    if (!Salad.pot.length) Salad.pot = shuffle(Salad.words);
    Salad.current = Salad.pot.pop();
    Salad.left = Salad.duration;
    Salad.running = true;
    unlockAudio();
    sfx.go();
    drawSaladPlay();
    every(() => {
      if (!Salad.running) return;
      Salad.left--;
      const t = $("#salad-timer");
      if (t) {
        t.textContent = String(Salad.left);
        t.classList.toggle("low", Salad.left <= 5);
      }
      if (Salad.left <= 5 && Salad.left > 0) sfx.tick();
      if (Salad.left <= 0) endSaladTurn();
    }, 1000);
  }
  function drawSaladPlay() {
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-scoreline", text: `Rodada ${Salad.round} · Time ${Salad.team === 0 ? "Sol" : "Lua"}` }),
        h("div", { class: "party-timer", id: "salad-timer", text: String(Salad.left) }),
        h("p", { class: "party-help", text: saladRule() }),
        h("div", { class: "secret-word", text: Salad.current || "" }),
        h("div", { class: "salad-actions" },
          h("button", { type: "button", class: "skip", onclick: () => saladAnswer(false) }, "Pular"),
          h("button", { type: "button", class: "ok", onclick: () => saladAnswer(true) }, "Acertou ✔")),
        exitBtn("Sair da salada")),
    ], "play");
  }
  function saladAnswer(ok) {
    if (!Salad.running || !Salad.current) return;
    if (ok) {
      Salad.scores[Salad.team]++;
      sfx.ok(); vibrate(60);
    } else {
      Salad.pot.unshift(Salad.current);
      sfx.pass(); vibrate([30, 40, 30]);
    }
    if (!Salad.pot.length) { endSaladTurn(); return; }
    Salad.current = Salad.pot.pop();
    const w = partyEl.querySelector(".secret-word");
    if (w) w.textContent = Salad.current;
  }
  function endSaladTurn() {
    if (!Salad.running) return;
    Salad.running = false;
    clearTimers();
    sfx.end(); vibrate([160, 60, 160]);
    if (Salad.current && Salad.pot.indexOf(Salad.current) < 0) Salad.pot.push(Salad.current);
    Salad.current = null;
    if (!Salad.pot.length) {
      if (Salad.round >= 3) { saladEnd(); return; }
      Salad.round++;
      Salad.pot = shuffle(Salad.words);
    }
    Salad.team = 1 - Salad.team;
    saladReady();
  }
  function saladEnd() {
    const [a, b] = Salad.scores;
    const msg = a === b ? "Empate! Que salada boa." : (a > b ? "Time Sol venceu!" : "Time Lua venceu!");
    render([
      topBar("🥗 Fim da salada", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: msg }),
        h("p", { class: "secret-word", text: `${a} × ${b}` }),
        h("p", { class: "party-scoreline", text: "Time Sol × Time Lua" }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: saladSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== IMPOSTOR ===================== */
  const Imp = { n: 5, names: [], word: "", impostor: 0, seen: 0, votes: [] };

  function impostorSetup() {
    render([
      topBar("🕵️ O Impostor", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Todo mundo vê a mesma palavra, menos uma pessoa. Cada um fala uma dica curta. Depois a mesa vota." }),
        h("label", { class: "party-field" }, "Quantas pessoas?",
          h("input", { id: "imp-n", type: "number", min: "3", max: "12", value: String(Imp.n) })),
        h("label", { class: "party-field" }, "Nomes (opcional, um por linha)",
          h("textarea", { id: "imp-names", placeholder: "Ana\nBruno\nCarla" }, Imp.names.join("\n"))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startImpostor }, "SORTEAR"))),
    ]);
  }
  function startImpostor() {
    const n = Math.max(3, Math.min(12, Number($("#imp-n").value) || 5));
    const typed = uniq(($("#imp-names").value || "").split(/\n+/));
    Imp.n = n;
    Imp.names = Array.from({ length: n }, (_, i) => typed[i] || `Jogador ${i + 1}`);
    Imp.word = pick(uniq(DATA.impostor || []).concat(allCardNames()));
    Imp.impostor = Math.floor(Math.random() * n);
    Imp.seen = 0;
    Imp.votes = [];
    impostorPass();
  }
  function impostorPass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Passe o celular sem mostrar a tela." }),
        h("h2", { text: Imp.names[Imp.seen] }),
        h("p", { text: "Toque só quando for a sua vez de olhar." }),
        h("button", { type: "button", class: "big-btn", onclick: impostorReveal }, "Ver minha carta"),
        exitBtn()),
    ], "play");
  }
  function impostorReveal() {
    const isImp = Imp.seen === Imp.impostor;
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "party-help", text: Imp.names[Imp.seen] }),
        h("div", { class: "secret-word" + (isImp ? " impostor-word" : ""), text: isImp ? "Você é o Impostor" : Imp.word }),
        h("p", { text: isImp ? "Descubra a palavra pelas dicas dos outros." : "Dê uma dica sem entregar demais." }),
        h("button", { type: "button", class: "big-btn", onclick: impostorNext }, "Esconder e passar"),
        exitBtn()),
    ], "play");
  }
  function impostorNext() {
    Imp.seen++;
    if (Imp.seen < Imp.n) impostorPass();
    else impostorTalk();
  }
  function impostorTalk() {
    render([
      topBar("🕵️ Hora das dicas", showHub),
      h("div", { class: "party-panel" },
        h("p", { text: "Cada pessoa fala UMA palavra ou frase curta ligada ao tema." }),
        h("p", { class: "party-help", text: "Não deixem óbvio demais: o impostor está ouvindo." }),
        h("ol", null, Imp.names.map((nm) => h("li", { text: nm }))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: () => { Imp.seen = 0; impostorVotePass(); } }, "IR PARA A VOTAÇÃO"))),
    ]);
  }
  function impostorVotePass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Voto secreto." }),
        h("h2", { text: Imp.names[Imp.seen] }),
        h("button", { type: "button", class: "big-btn", onclick: impostorVote }, "Votar"),
        exitBtn()),
    ], "play");
  }
  function impostorVote() {
    render([
      h("div", { class: "secret-box" },
        h("h2", { text: `${Imp.names[Imp.seen]}, quem é o impostor?` }),
        h("div", { class: "vote-list" },
          Imp.names.map((nm, i) => i === Imp.seen ? null : h("button", {
            type: "button", class: "mid-btn",
            onclick: () => {
              Imp.votes[Imp.seen] = i;
              Imp.seen++;
              if (Imp.seen < Imp.n) impostorVotePass();
              else impostorResult();
            },
          }, nm))),
        exitBtn()),
    ], "play");
  }
  function impostorResult() {
    const tally = Array(Imp.n).fill(0);
    Imp.votes.forEach((v) => { if (v != null) tally[v]++; });
    let best = 0;
    for (let i = 1; i < Imp.n; i++) if (tally[i] > tally[best]) best = i;
    const caught = best === Imp.impostor;
    if (caught) impostorLastChance(tally, best);
    else {
      render([
        topBar("🕵️ Resultado", showHub),
        h("div", { class: "party-panel" },
          h("h2", { text: "O impostor escapou!" }),
          h("p", { text: `A mesa votou em ${Imp.names[best]}. O impostor era ${Imp.names[Imp.impostor]}.` }),
          h("p", { class: "secret-word", text: Imp.word }),
          h("div", { class: "party-actions" },
            h("button", { type: "button", class: "big-btn", onclick: impostorSetup }, "Jogar de novo"),
            h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
      ]);
    }
  }
  function impostorLastChance(tally, best) {
    const options = shuffle(uniq([Imp.word].concat(shuffle(uniq(DATA.impostor || [])).slice(0, 8)))).slice(0, 4);
    if (!options.includes(Imp.word)) options[0] = Imp.word;
    render([
      h("div", { class: "secret-box" },
        h("h2", { text: "Pegaram o impostor!" }),
        h("p", { text: `${Imp.names[best]} era o impostor. Última chance: qual era a palavra?` }),
        h("div", { class: "vote-list" },
          shuffle(options).map((w) => h("button", {
            type: "button", class: "mid-btn",
            onclick: () => impostorGuess(w === Imp.word),
          }, w))),
        exitBtn()),
    ], "play");
  }
  function impostorGuess(ok) {
    render([
      topBar("🕵️ Resultado", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: ok ? "O impostor adivinhou e empatou a rodada!" : "A mesa venceu!" }),
        h("p", { class: "secret-word", text: Imp.word }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: impostorSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== QUEM SOU EU ===================== */
  const Quem = { names: [], i: 0, words: {}, questions: 0, done: [] };

  function quemSetup() {
    render([
      topBar("🙋 Quem Sou Eu?", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "O celular mostra o nome para a mesa. Quem está adivinhando faz perguntas de sim ou não. No “não”, passa a vez." }),
        h("label", { class: "party-field" }, "Jogadores (um por linha)",
          h("textarea", { id: "quem-names", placeholder: "Ana\nBruno\nCarla" }, (Quem.names.join("\n") || "Jogador 1\nJogador 2\nJogador 3"))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startQuem }, "COMEÇAR"))),
    ]);
  }
  function startQuem() {
    const names = uniq(($("#quem-names").value || "").split(/\n+/));
    if (names.length < 2) { G.toast("Coloque pelo menos 2 jogadores."); return; }
    Quem.names = names;
    Quem.i = 0;
    Quem.done = [];
    Quem.words = {};
    const pool = shuffle(quemPool());
    names.forEach((nm, idx) => { Quem.words[nm] = pool[idx % pool.length]; });
    Quem.questions = 0;
    quemTurn();
  }
  function quemPool() {
    return uniq((DATA.quem || []).concat(allCardNames()));
  }
  function quemTurn() {
    if (Quem.done.length >= Quem.names.length) { quemEnd(); return; }
    const name = Quem.names[Quem.i];
    if (Quem.done.includes(name)) {
      Quem.i = (Quem.i + 1) % Quem.names.length;
      quemTurn();
      return;
    }
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: `${name}, não olhe a tela. Os outros veem:` }),
        h("div", { class: "secret-word", text: Quem.words[name] || "" }),
        h("p", { class: "party-scoreline", text: `Perguntas nesta vez: ${Quem.questions}` }),
        Quem.done.length ? h("p", { class: "party-help", text: "Já descobriram: " + Quem.done.join(", ") }) : null,
        h("div", { class: "yesno" },
          h("button", { type: "button", class: "mid-btn ok", onclick: () => quemAnswer(true) }, "Sim"),
          h("button", { type: "button", class: "mid-btn no", onclick: () => quemAnswer(false) }, "Não")),
        h("button", { type: "button", class: "big-btn", onclick: quemGotIt }, "Acertou quem é!"),
        exitBtn()),
    ], "play");
  }
  function quemAnswer(yes) {
    Quem.questions++;
    if (yes) { sfx.ok(); quemTurn(); }
    else {
      sfx.pass();
      Quem.i = (Quem.i + 1) % Quem.names.length;
      Quem.questions = 0;
      quemTurn();
    }
  }
  function quemGotIt() {
    sfx.ok(); vibrate(80);
    Quem.done.push(Quem.names[Quem.i]);
    Quem.i = (Quem.i + 1) % Quem.names.length;
    Quem.questions = 0;
    quemTurn();
  }
  function quemEnd() {
    render([
      topBar("🙋 Todo mundo descobriu!", showHub),
      h("div", { class: "party-panel" },
        h("p", { text: "Ordem em que cada um acertou:" }),
        h("ol", null, Quem.done.map((nm) => h("li", { text: nm }))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: quemSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== TABU ===================== */
  const Tabu = { deck: [], card: null, score: 0, left: 45, running: false };

  function tabuDeck() {
    const seen = new Set();
    const out = [];
    for (const row of DATA.tabu || []) {
      if (!Array.isArray(row) || row.length < 4) continue;
      const k = String(row[0]).toLocaleLowerCase("pt-BR");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(row);
    }
    return shuffle(out);
  }
  function tabuSetup() {
    render([
      topBar("🚫 Tabu", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "45 segundos para fazer a dupla acertar a palavra sem falar as 3 proibidas. Um fiscal pode apertar “Proibida”." }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startTabu }, "COMEÇAR RODADA"))),
    ]);
  }
  function startTabu() {
    Tabu.deck = tabuDeck();
    Tabu.score = 0;
    Tabu.left = 45;
    Tabu.running = true;
    Tabu.card = Tabu.deck.pop();
    unlockAudio(); sfx.go();
    drawTabu();
    every(() => {
      if (!Tabu.running) return;
      Tabu.left--;
      const t = $("#tabu-timer");
      if (t) {
        t.textContent = String(Tabu.left);
        t.classList.toggle("low", Tabu.left <= 5);
      }
      if (Tabu.left <= 5 && Tabu.left > 0) sfx.tick();
      if (Tabu.left <= 0) endTabu();
    }, 1000);
  }
  function drawTabu() {
    const card = Tabu.card || ["?", "—", "—", "—"];
    render([
      h("div", { class: "play-box-party" },
        h("div", { class: "party-timer", id: "tabu-timer", text: String(Tabu.left) }),
        h("p", { class: "party-scoreline", text: `Acertos: ${Tabu.score}` }),
        h("div", { class: "tabu-word", text: card[0] }),
        h("p", { class: "party-help", text: "Não pode falar:" }),
        h("div", { class: "tabu-forbid" }, card.slice(1, 4).map((w) => h("span", { text: w }))),
        h("div", { class: "tabu-actions" },
          h("button", { type: "button", class: "foul", onclick: () => tabuMark("foul") }, "Proibida"),
          h("button", { type: "button", class: "skip", onclick: () => tabuMark("skip") }, "Pular"),
          h("button", { type: "button", class: "ok", onclick: () => tabuMark("ok") }, "Acertou")),
        exitBtn("Sair do Tabu")),
    ], "play");
  }
  function tabuMark(kind) {
    if (!Tabu.running) return;
    if (kind === "ok") { Tabu.score++; sfx.ok(); vibrate(50); }
    else { sfx.pass(); vibrate(30); }
    if (!Tabu.deck.length) Tabu.deck = tabuDeck();
    Tabu.card = Tabu.deck.pop();
    const box = partyEl.querySelector(".play-box-party");
    if (!box) { drawTabu(); return; }
    box.querySelector(".party-scoreline").textContent = `Acertos: ${Tabu.score}`;
    box.querySelector(".tabu-word").textContent = Tabu.card[0];
    const forbid = box.querySelector(".tabu-forbid");
    forbid.textContent = "";
    Tabu.card.slice(1, 4).forEach((w) => forbid.append(h("span", { text: w })));
  }
  function endTabu() {
    Tabu.running = false;
    clearTimers();
    sfx.end();
    render([
      topBar("🚫 Fim do Tabu", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: `${Tabu.score} ${Tabu.score === 1 ? "acerto" : "acertos"}` }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startTabu }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== SINTONIA ===================== */
  const Sin = { round: 1, total: 5, score: 0, pair: null, secret: 5, guess: null };

  function sintoniaSetup() {
    render([
      topBar("📡 Sintonia", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "O mestre vê um número secreto de 1 a 10 e dá UMA dica no espectro. A mesa chuta o número. Quanto mais perto, mais pontos." }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startSintonia }, "COMEÇAR"))),
    ]);
  }
  function startSintonia() {
    Sin.round = 1;
    Sin.score = 0;
    nextSintonia();
  }
  function nextSintonia() {
    if (Sin.round > Sin.total) { sintoniaEnd(); return; }
    Sin.pair = pick(DATA.sintonia || [["Pouco", "Muito"]]);
    Sin.secret = 1 + Math.floor(Math.random() * 10);
    Sin.guess = null;
    sintoniaMaster();
  }
  function sintoniaMaster() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: `Rodada ${Sin.round} de ${Sin.total} · só o mestre olha` }),
        h("h2", { text: "Mestre, veja o número secreto" }),
        h("button", { type: "button", class: "big-btn", onclick: sintoniaSecret }, "Sou o mestre"),
        exitBtn()),
    ], "play");
  }
  function sintoniaSecret() {
    render([
      h("div", { class: "secret-box" },
        h("div", { class: "spectrum" },
          h("span", { class: "lo", text: "1 · " + Sin.pair[0] }),
          h("span", { text: "↔" }),
          h("span", { class: "hi", text: Sin.pair[1] + " · 10" })),
        h("div", { class: "secret-word", text: String(Sin.secret) }),
        h("p", { text: "Dê uma dica em voz alta que combine com esse número. Depois esconda a tela." }),
        h("button", { type: "button", class: "big-btn", onclick: sintoniaGuess }, "Já dei a dica"),
        exitBtn()),
    ], "play");
  }
  function sintoniaGuess() {
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: `Rodada ${Sin.round} · pontos: ${Sin.score}` }),
        h("div", { class: "spectrum" },
          h("span", { class: "lo", text: "1 · " + Sin.pair[0] }),
          h("span", { text: "↔" }),
          h("span", { class: "hi", text: Sin.pair[1] + " · 10" })),
        h("h2", { text: "Qual número a mesa acha?" }),
        h("div", { class: "num-grid" },
          Array.from({ length: 10 }, (_, i) => h("button", {
            type: "button", class: "num-btn",
            onclick: () => sintoniaReveal(i + 1),
          }, String(i + 1)))),
        exitBtn()),
    ], "play");
  }
  function sintoniaReveal(guess) {
    const dist = Math.abs(guess - Sin.secret);
    const pts = dist === 0 ? 4 : dist === 1 ? 3 : dist === 2 ? 2 : 0;
    Sin.score += pts;
    sfx.ok();
    render([
      h("div", { class: "secret-box" },
        h("p", { text: `A mesa chutou ${guess}. O número era ${Sin.secret}.` }),
        h("div", { class: "secret-word", text: `+${pts}` }),
        h("p", { class: "party-scoreline", text: `Total: ${Sin.score}` }),
        h("button", { type: "button", class: "big-btn", onclick: () => { Sin.round++; nextSintonia(); } },
          Sin.round >= Sin.total ? "Ver resultado" : "Próxima rodada"),
        exitBtn()),
    ], "play");
  }
  function sintoniaEnd() {
    render([
      topBar("📡 Fim da Sintonia", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: `${Sin.score} pontos` }),
        h("p", { text: Sin.score >= 14 ? "A mesa está em sintonia!" : "Dá para calibrar melhor na próxima." }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startSintonia }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== CONTATO ===================== */
  const Cont = { word: "", shown: 1 };

  function contatoSetup() {
    render([
      topBar("🔤 Contato", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "O mestre pensa numa palavra e mostra só a primeira letra. A mesa dá dicas e grita Contato. Se duas pessoas falarem a mesma palavra juntas, o mestre libera mais uma letra." }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startContato }, "SORTEAR PALAVRA"))),
    ]);
  }
  function startContato() {
    const pool = uniq(DATA.contato || []);
    Cont.word = pick(pool);
    Cont.shown = 1;
    contatoMaster();
  }
  function contatoMaster() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Só o mestre olha a palavra secreta." }),
        h("button", { type: "button", class: "big-btn", onclick: contatoSecret }, "Sou o mestre"),
        exitBtn()),
    ], "play");
  }
  function contatoSecret() {
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "party-help", text: "Palavra secreta" }),
        h("div", { class: "secret-word", text: Cont.word }),
        h("p", { text: "Mostre só a primeira letra para a mesa e esconda o resto." }),
        h("button", { type: "button", class: "big-btn", onclick: contatoPlay }, "Começar"),
        exitBtn()),
    ], "play");
  }
  function contatoPlay() {
    const shown = Cont.word.slice(0, Cont.shown);
    const hidden = "·".repeat(Math.max(0, Cont.word.length - Cont.shown));
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: "Letras reveladas" }),
        h("div", { class: "letter-track", text: shown + hidden }),
        h("p", { text: "A mesa dá dicas. Se o contato valer, o mestre libera a próxima letra." }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: contatoReveal }, "Contato valeu: +1 letra"),
          h("button", { type: "button", class: "mid-btn", onclick: contatoWin }, "Alguém acertou a palavra"),
          h("button", { type: "button", class: "mid-btn", onclick: startContato }, "Outra palavra"),
          exitBtn())),
    ], "play");
  }
  function contatoReveal() {
    if (Cont.shown < Cont.word.length) Cont.shown++;
    sfx.ok();
    contatoPlay();
  }
  function contatoWin() {
    sfx.ok(); vibrate(80);
    render([
      topBar("🔤 Contato", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: "Acertaram!" }),
        h("p", { class: "secret-word", text: Cont.word }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startContato }, "Outra palavra"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== FORCA ===================== */
  const FORCA_MAX = 6;
  const FORCA_KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZÇ".split("");
  const Forca = {
    cat: "", word: "", guessed: {}, misses: [], errors: 0, over: false, won: false,
  };

  function letterKey(ch) {
    const u = String(ch).toLocaleUpperCase("pt-BR");
    if (u === "Ç") return "Ç";
    return u.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function foldGuess(s) {
    return String(s || "").trim().toLocaleLowerCase("pt-BR")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ç/g, "c");
  }
  function forcaPool(phraseMode) {
    const rows = (DATA.forca || []).filter((r) => r && r.word);
    if (!phraseMode) return rows.filter((r) => r.cat !== "Expressão");
    const phrases = rows.filter((r) => r.cat === "Expressão" || String(r.word).includes(" "));
    return phrases.length ? phrases : rows;
  }
  function hangmanSvg(errors) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 120 140");
    svg.setAttribute("class", "forca-svg");
    svg.setAttribute("aria-hidden", "true");
    const add = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
      svg.append(el);
    };
    const stroke = { stroke: "#4a148c", "stroke-width": "4", "stroke-linecap": "round", fill: "none" };
    add("line", Object.assign({ x1: "18", y1: "128", x2: "78", y2: "128" }, stroke));
    add("line", Object.assign({ x1: "36", y1: "128", x2: "36", y2: "16" }, stroke));
    add("line", Object.assign({ x1: "36", y1: "16", x2: "84", y2: "16" }, stroke));
    add("line", Object.assign({ x1: "84", y1: "16", x2: "84", y2: "30" }, stroke));
    if (errors > 0) add("circle", { cx: "84", cy: "42", r: "12", stroke: "#4a148c", "stroke-width": "4", fill: "none" });
    if (errors > 1) add("line", Object.assign({ x1: "84", y1: "54", x2: "84", y2: "88" }, stroke));
    if (errors > 2) add("line", Object.assign({ x1: "84", y1: "64", x2: "66", y2: "78" }, stroke));
    if (errors > 3) add("line", Object.assign({ x1: "84", y1: "64", x2: "102", y2: "78" }, stroke));
    if (errors > 4) add("line", Object.assign({ x1: "84", y1: "88", x2: "68", y2: "112" }, stroke));
    if (errors > 5) add("line", Object.assign({ x1: "84", y1: "88", x2: "100", y2: "112" }, stroke));
    return svg;
  }
  function forcaMask() {
    return Forca.word.split("").map((ch) => {
      if (ch === " ") return "  ";
      if (!/[A-Za-zÀ-ÿÇç]/.test(ch)) return ch;
      return Forca.guessed[letterKey(ch)] ? ch.toLocaleUpperCase("pt-BR") : "_";
    }).join(" ");
  }
  function forcaSolved() {
    return Forca.word.split("").every((ch) => !/[A-Za-zÀ-ÿÇç]/.test(ch) || Forca.guessed[letterKey(ch)]);
  }

  function forcaSetup() {
    render([
      topBar("🎯 Forca", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "A mesa vê a categoria e os tracinhos. Chutem letras. Seis erros e o boneco se completa." }),
        h("div", { class: "party-chips" },
          h("button", { type: "button", class: "party-chip", id: "forca-mode-word", "aria-pressed": "true", onclick: () => setForcaMode(false) }, "Palavra"),
          h("button", { type: "button", class: "party-chip", id: "forca-mode-phrase", "aria-pressed": "false", onclick: () => setForcaMode(true) }, "Frase ou expressão")),
        h("label", { class: "party-field" }, "Categoria (opcional, no sorteio)",
          h("input", { id: "forca-cat", type: "text", maxlength: "32", placeholder: "Deixe vazio para usar a do sorteio" })),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startForcaDraw }, "SORTEAR"),
          h("button", { type: "button", class: "mid-btn", onclick: forcaMasterPass }, "MESTRE ESCREVE"))),
    ]);
  }
  function setForcaMode(phrase) {
    const w = $("#forca-mode-word");
    const p = $("#forca-mode-phrase");
    if (w) w.setAttribute("aria-pressed", phrase ? "false" : "true");
    if (p) p.setAttribute("aria-pressed", phrase ? "true" : "false");
  }
  function resetForcaBoard() {
    Forca.guessed = {};
    Forca.misses = [];
    Forca.errors = 0;
    Forca.over = false;
    Forca.won = false;
  }
  function startForcaDraw() {
    const phrase = $("#forca-mode-phrase") && $("#forca-mode-phrase").getAttribute("aria-pressed") === "true";
    const catTyped = ($("#forca-cat") && $("#forca-cat").value || "").trim();
    const row = pick(forcaPool(phrase));
    Forca.word = row.word;
    Forca.cat = catTyped || row.cat;
    resetForcaBoard();
    drawForca();
  }
  function forcaMasterPass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Só o mestre olha. O resto da mesa vira de costas." }),
        h("button", { type: "button", class: "big-btn", onclick: forcaMasterWrite }, "Sou o mestre"),
        exitBtn()),
    ], "play");
  }
  function forcaMasterWrite() {
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "party-help", text: "Escreva a palavra ou frase e a categoria." }),
        h("label", { class: "party-field" }, "Palavra secreta",
          h("input", { id: "forca-custom", type: "text", maxlength: "48" })),
        h("label", { class: "party-field" }, "Categoria",
          h("input", { id: "forca-cat-secret", type: "text", maxlength: "32", placeholder: "Filme, alguém da mesa…" })),
        h("button", { type: "button", class: "big-btn", onclick: startForcaCustom }, "Esconder e começar"),
        exitBtn()),
    ], "play");
  }
  function startForcaCustom() {
    const custom = ($("#forca-custom") && $("#forca-custom").value || "").trim();
    const catTyped = ($("#forca-cat-secret") && $("#forca-cat-secret").value || "").trim();
    if (custom.length < 2) { G.toast("Escreva a palavra secreta."); return; }
    Forca.word = custom;
    Forca.cat = catTyped || "Palavra secreta";
    resetForcaBoard();
    drawForca();
  }
  function drawForca() {
    const done = Forca.over;
    render([
      h("div", { class: "play-box-party forca-box" },
        h("p", { class: "party-help", text: "Categoria: " + Forca.cat }),
        hangmanSvg(Forca.errors),
        h("div", { class: "forca-blanks", text: done ? Forca.word : forcaMask() }),
        h("p", { class: "party-scoreline", text: `Erros: ${Forca.errors} de ${FORCA_MAX}` }),
        h("p", { class: "forca-misses", text: Forca.misses.length ? "Letras erradas: " + Forca.misses.join(", ") : " " }),
        done ? h("h2", { text: Forca.won ? "A mesa acertou!" : "O boneco ficou completo." }) : h("div", { class: "letter-keys" },
          FORCA_KEYS.map((L) => {
            const used = Forca.guessed[L] || Forca.misses.includes(L);
            const hit = !!Forca.guessed[L];
            return h("button", {
              type: "button",
              disabled: used,
              class: used ? (hit ? "hit" : "miss") : "",
              onclick: () => forcaGuess(L),
            }, L);
          })),
        done ? null : h("div", { class: "forca-guess" },
          h("label", { class: "party-field" }, "Chutar a palavra inteira",
            h("input", { id: "forca-full", type: "text", maxlength: "48", placeholder: "Vale tudo ou um erro" })),
          h("button", { type: "button", class: "mid-btn", onclick: forcaGuessFull }, "Chutar")),
        done ? h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: forcaSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras")) : exitBtn("Sair da Forca")),
    ], "play");
  }
  function forcaGuess(L) {
    if (Forca.over || Forca.guessed[L] || Forca.misses.includes(L)) return;
    const hit = Forca.word.split("").some((ch) => letterKey(ch) === L);
    if (hit) {
      Forca.guessed[L] = true;
      sfx.ok(); vibrate(40);
      if (forcaSolved()) { Forca.over = true; Forca.won = true; sfx.ok(); }
    } else {
      Forca.misses.push(L);
      Forca.errors++;
      sfx.pass(); vibrate(30);
      if (Forca.errors >= FORCA_MAX) { Forca.over = true; Forca.won = false; sfx.end(); }
    }
    drawForca();
  }
  function forcaGuessFull() {
    if (Forca.over) return;
    const guess = ($("#forca-full") && $("#forca-full").value || "").trim();
    if (!guess) { G.toast("Escreva a palavra."); return; }
    if (foldGuess(guess) === foldGuess(Forca.word)) {
      Forca.word.split("").forEach((ch) => {
        if (/[A-Za-zÀ-ÿÇç]/.test(ch)) Forca.guessed[letterKey(ch)] = true;
      });
      Forca.over = true;
      Forca.won = true;
      sfx.ok(); vibrate(80);
    } else {
      Forca.errors = Math.min(FORCA_MAX, Forca.errors + 1);
      sfx.pass();
      if (Forca.errors >= FORCA_MAX) { Forca.over = true; Forca.won = false; sfx.end(); }
      else G.toast("Não é essa. Um erro a mais.");
    }
    drawForca();
  }

  /* ===================== BATATA QUENTE ===================== */
  const Batata = { cat: "", running: false };

  function batataSetup() {
    render([
      topBar("🥔 Batata Quente", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Escolham uma categoria. Um objeto passa de mão em mão. Quem estiver com ele quando o alarme tocar perde a rodada. O tempo fica escondido." }),
        h("div", { class: "party-chips" },
          (DATA.batata || []).map((c) => h("button", {
            type: "button", class: "party-chip",
            onclick: () => startBatata(c),
          }, c))),
        h("label", { class: "party-field" }, "Ou escreva outra categoria",
          h("input", { id: "batata-custom", type: "text", maxlength: "40", placeholder: "Desculpas para chegar atrasado" })),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: () => startBatata(($("#batata-custom").value || "").trim()) }, "COMEÇAR COM ESSA"))),
    ]);
  }
  function startBatata(cat) {
    if (!cat) { G.toast("Escolha uma categoria."); return; }
    Batata.cat = cat;
    Batata.running = true;
    const wait = 30000 + Math.floor(Math.random() * 30001);
    unlockAudio(); sfx.go();
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: "Categoria" }),
        h("div", { class: "secret-word", text: Batata.cat }),
        h("div", { class: "potato-hot", "aria-hidden": "true", text: "🥔" }),
        h("p", { text: "Falem um item válido, sem repetir, e passem a batata!" }),
        h("p", { class: "party-help", text: "O alarme pode tocar a qualquer momento." }),
        h("button", { type: "button", class: "mid-btn", onclick: batataSetup }, "Parar"),
        exitBtn()),
    ], "play");
    later(() => {
      if (!Batata.running) return;
      Batata.running = false;
      sfx.end(); vibrate([180, 80, 180, 80, 240]);
      render([
        h("div", { class: "play-box-party" },
          h("div", { class: "potato-hot", "aria-hidden": "true", text: "💥" }),
          h("h2", { text: "A batata queimou!" }),
          h("p", { class: "secret-word", text: "Quem está com ela?" }),
          h("p", { class: "party-help", text: "Categoria: " + Batata.cat }),
          h("div", { class: "party-actions" },
            h("button", { type: "button", class: "big-btn", onclick: () => startBatata(Batata.cat) }, "Mais uma rodada"),
            h("button", { type: "button", class: "mid-btn", onclick: batataSetup }, "Outra categoria"),
            h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
      ], "play");
    }, wait);
  }

  /* ===================== TELEFONE DESENHADO ===================== */
  const Tel = { names: [], chains: [], step: 0, i: 0 };

  function telSetup() {
    render([
      topBar("✏️ Telefone Desenhado", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Cada um escreve uma frase. O próximo desenha, o seguinte escreve o que entendeu, e assim por diante. No fim a mesa vê a história mudar." }),
        h("label", { class: "party-field" }, "Jogadores (um por linha, pelo menos 3)",
          h("textarea", { id: "tel-names", placeholder: "Ana\nBruno\nCarla" }, Tel.names.join("\n") || "Jogador 1\nJogador 2\nJogador 3")),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startTel }, "COMEÇAR"))),
    ]);
  }
  function startTel() {
    const names = uniq(($("#tel-names").value || "").split(/\n+/));
    if (names.length < 3) { G.toast("Precisa de pelo menos 3 jogadores."); return; }
    Tel.names = names;
    Tel.chains = names.map(() => []);
    Tel.step = 0;
    Tel.i = 0;
    telPass();
  }
  function telActor() {
    return Tel.names[(Tel.i + Tel.step) % Tel.names.length];
  }
  function telPass() {
    if (Tel.step >= Tel.names.length) { telReveal(0); return; }
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: `Passo ${Tel.step + 1} de ${Tel.names.length}` }),
        h("h2", { text: telActor() }),
        h("p", { text: "Toque só quando for a sua vez. Ninguém mais olha." }),
        h("button", { type: "button", class: "big-btn", onclick: telTurn }, "É a minha vez"),
        exitBtn()),
    ], "play");
  }
  function telTurn() {
    const chain = Tel.chains[Tel.i];
    if (Tel.step === 0) {
      const hint = pick(DATA.telefone || ["Uma frase bem maluca"]);
      render([
        h("div", { class: "secret-box" },
          h("p", { class: "party-help", text: telActor() + ", escreva uma frase curta" }),
          h("label", { class: "party-field" }, "Sua frase",
            h("input", { id: "tel-text", type: "text", maxlength: "80", placeholder: hint })),
          h("button", { type: "button", class: "big-btn", onclick: telSaveText }, "Guardar e passar"),
          exitBtn()),
      ], "play");
      return;
    }
    const prev = chain[chain.length - 1];
    if (prev.type === "text") {
      render([
        h("div", { class: "secret-box" },
          h("p", { class: "party-help", text: telActor() + ", desenhe esta frase" }),
          h("div", { class: "secret-word", text: prev.value }),
          makeDrawPad(),
          h("div", { class: "draw-tools" },
            h("button", { type: "button", class: "mid-btn", onclick: clearDrawPad }, "Limpar"),
            h("button", { type: "button", class: "big-btn", onclick: telSaveDraw }, "Pronto")),
          exitBtn()),
      ], "play");
      bindDrawPad();
      return;
    }
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "party-help", text: telActor() + ", o que este desenho quer dizer?" }),
        h("img", { src: prev.value, alt: "Desenho da rodada", class: "draw-pad" }),
        h("label", { class: "party-field" }, "Sua leitura",
          h("input", { id: "tel-text", type: "text", maxlength: "80", placeholder: "Escreva o que você acha" })),
        h("button", { type: "button", class: "big-btn", onclick: telSaveText }, "Guardar e passar"),
        exitBtn()),
    ], "play");
  }
  function makeDrawPad() {
    return h("canvas", { id: "tel-canvas", class: "draw-pad", width: "640", height: "400" });
  }
  function bindDrawPad() {
    const canvas = $("#tel-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#2b1240";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    let drawing = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
    };
    const start = (e) => { drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); };
    const move = (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      canvas._dirty = true;
      e.preventDefault();
    };
    const end = () => { drawing = false; };
    canvas.addEventListener("pointerdown", start);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointerleave", end);
    canvas._dirty = false;
  }
  function clearDrawPad() {
    const canvas = $("#tel-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    canvas._dirty = false;
  }
  function telAdvance() {
    Tel.i++;
    if (Tel.i >= Tel.names.length) {
      Tel.i = 0;
      Tel.step++;
    }
    telPass();
  }
  function telSaveText() {
    const text = ($("#tel-text") && $("#tel-text").value || "").trim();
    if (!text) { G.toast("Escreva alguma coisa."); return; }
    Tel.chains[Tel.i].push({ type: "text", value: text, by: telActor() });
    telAdvance();
  }
  function telSaveDraw() {
    const canvas = $("#tel-canvas");
    if (!canvas || !canvas._dirty) { G.toast("Faça um desenho antes."); return; }
    Tel.chains[Tel.i].push({ type: "draw", value: canvas.toDataURL("image/png"), by: telActor() });
    telAdvance();
  }
  function telReveal(idx) {
    const owner = Tel.names[idx];
    const chain = Tel.chains[idx] || [];
    render([
      topBar("✏️ A história mudou", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: "Folha de " + owner }),
        h("div", { class: "chain-list" },
          chain.map((step, n) => h("div", { class: "chain-step" },
            h("small", { text: `${n + 1}. ${step.by}` }),
            step.type === "draw"
              ? h("img", { src: step.value, alt: "Desenho de " + step.by })
              : h("p", { text: step.value })))),
        h("div", { class: "party-actions" },
          idx + 1 < Tel.names.length
            ? h("button", { type: "button", class: "big-btn", onclick: () => telReveal(idx + 1) }, "Próxima folha")
            : h("button", { type: "button", class: "big-btn", onclick: telSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== DETETIVE ===================== */
  const Det = { n: 5, names: [], roles: [], assassin: 0, detective: 0, seen: 0, deaths: 0, guesses: 3 };

  function detSetup() {
    render([
      topBar("😉 Detetive", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Um assassino, um detetive e o resto da mesa. O assassino pisca para eliminar. O detetive tem 3 palpites para descobrir quem é." }),
        h("label", { class: "party-field" }, "Quantas pessoas?",
          h("input", { id: "det-n", type: "number", min: "4", max: "12", value: String(Det.n) })),
        h("label", { class: "party-field" }, "Nomes (opcional, um por linha)",
          h("textarea", { id: "det-names", placeholder: "Ana\nBruno\nCarla\nDiego" }, Det.names.join("\n"))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startDet }, "SORTEAR PAPÉIS"))),
    ]);
  }
  function startDet() {
    const n = Math.max(4, Math.min(12, Number($("#det-n").value) || 5));
    const typed = uniq(($("#det-names").value || "").split(/\n+/));
    Det.n = n;
    Det.names = Array.from({ length: n }, (_, i) => typed[i] || `Jogador ${i + 1}`);
    const order = shuffle(Array.from({ length: n }, (_, i) => i));
    Det.assassin = order[0];
    Det.detective = order[1];
    Det.roles = Array.from({ length: n }, (_, i) => i === Det.assassin ? "assassin" : i === Det.detective ? "detective" : "victim");
    Det.seen = 0;
    Det.deaths = 0;
    Det.guesses = 3;
    detPass();
  }
  function detPass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Passe o celular sem mostrar a tela." }),
        h("h2", { text: Det.names[Det.seen] }),
        h("button", { type: "button", class: "big-btn", onclick: detReveal }, "Ver meu papel"),
        exitBtn()),
    ], "play");
  }
  function detReveal() {
    const role = Det.roles[Det.seen];
    const title = role === "assassin" ? "Você é o Assassino" : role === "detective" ? "Você é o Detetive" : "Você é da mesa";
    const help = role === "assassin"
      ? `O detetive é ${Det.names[Det.detective]}. Pisque discretamente para eliminar.`
      : role === "detective"
        ? "Observe as piscadas. Você tem 3 palpites."
        : "Se alguém piscar para você, espere um pouco e diga: Morri.";
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "party-help", text: Det.names[Det.seen] }),
        h("div", { class: "secret-word" + (role === "assassin" ? " role-assassin" : role === "detective" ? " role-detective" : ""), text: title }),
        h("p", { text: help }),
        h("button", { type: "button", class: "big-btn", onclick: detNext }, "Esconder e passar"),
        exitBtn()),
    ], "play");
  }
  function detNext() {
    Det.seen++;
    if (Det.seen < Det.n) detPass();
    else detPlay();
  }
  function victimsLeft() {
    return Math.max(0, Det.n - 2 - Det.deaths);
  }
  function detPlay() {
    if (!victimsLeft()) { detEnd(false); return; }
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: `Palpites do detetive: ${Det.guesses}` }),
        h("h2", { text: "A rodada está rolando" }),
        h("p", { class: "secret-word", text: String(victimsLeft()) }),
        h("p", { text: "pessoas ainda na mesa, sem contar detetive e assassino." }),
        h("p", { text: "Quando alguém disser Morri, toque no botão. Os papéis continuam secretos." }),
        h("button", { type: "button", class: "big-btn", onclick: detKill }, "Alguém disse Morri"),
        h("button", { type: "button", class: "mid-btn", onclick: detAccusePass }, "Detetive: acusar"),
        exitBtn()),
    ], "play");
  }
  function detKill() {
    if (!victimsLeft()) return;
    Det.deaths++;
    sfx.pass();
    detPlay();
  }
  function detAccusePass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Só o detetive olha esta tela." }),
        h("button", { type: "button", class: "big-btn", onclick: detAccusePick }, "Sou o detetive"),
        h("button", { type: "button", class: "mid-btn", onclick: detPlay }, "Voltar"),
        exitBtn()),
    ], "play");
  }
  function detAccusePick() {
    render([
      h("div", { class: "secret-box" },
        h("h2", { text: "Detetive, quem é o assassino?" }),
        h("div", { class: "vote-list" },
          Det.names.map((nm, i) => i === Det.detective ? null : h("button", {
            type: "button", class: "mid-btn",
            onclick: () => detAccuse(i),
          }, nm))),
        h("button", { type: "button", class: "mid-btn", onclick: detPlay }, "Voltar"),
        exitBtn()),
    ], "play");
  }
  function detAccuse(i) {
    if (i === Det.assassin) { detEnd(true); return; }
    Det.guesses--;
    sfx.pass();
    if (Det.guesses <= 0) { detEnd(false); return; }
    G.toast("Não é essa pessoa. Restam " + Det.guesses + " palpite(s).");
    detPlay();
  }
  function detEnd(caught) {
    render([
      topBar("😉 Fim do Detetive", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: caught ? "O detetive pegou o assassino!" : "O assassino escapou!" }),
        h("p", { text: `O assassino era ${Det.names[Det.assassin]}. O detetive era ${Det.names[Det.detective]}.` }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: detSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== BLEFE ===================== */
  const Blefe = { names: [], round: 1, total: 4, scores: {}, card: null, lies: {}, seen: 0, options: [], votes: {} };

  function blefeSetup() {
    render([
      topBar("🃏 Blefe", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Aparece uma pergunta de verdade. Cada um inventa uma resposta falsa. Depois a mesa tenta achar a verdadeira e ganha ponto quando alguém cai na mentira." }),
        h("label", { class: "party-field" }, "Jogadores (um por linha, pelo menos 3)",
          h("textarea", { id: "blefe-names", placeholder: "Ana\nBruno\nCarla" }, Blefe.names.join("\n") || "Jogador 1\nJogador 2\nJogador 3")),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startBlefe }, "COMEÇAR"))),
    ]);
  }
  function startBlefe() {
    const names = uniq(($("#blefe-names").value || "").split(/\n+/));
    if (names.length < 3) { G.toast("Precisa de pelo menos 3 jogadores."); return; }
    Blefe.names = names;
    Blefe.round = 1;
    Blefe.scores = {};
    names.forEach((nm) => { Blefe.scores[nm] = 0; });
    nextBlefe();
  }
  function nextBlefe() {
    if (Blefe.round > Blefe.total) { blefeEnd(); return; }
    Blefe.card = pick(DATA.blefe || [{ q: "O que é um arco-íris?", a: "Luz espalhada em gotas de água" }]);
    Blefe.lies = {};
    Blefe.votes = {};
    Blefe.seen = 0;
    blefeQuestion();
  }
  function blefeQuestion() {
    render([
      topBar("🃏 Rodada " + Blefe.round, showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Leiam a pergunta juntos. Ninguém sabe a resposta ainda." }),
        h("p", { class: "blefe-q", text: Blefe.card.q }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: blefeLiePass }, "Inventar respostas"))),
    ]);
  }
  function blefeLiePass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Resposta secreta" }),
        h("h2", { text: Blefe.names[Blefe.seen] }),
        h("button", { type: "button", class: "big-btn", onclick: blefeLieWrite }, "Escrever minha mentira"),
        exitBtn()),
    ], "play");
  }
  function blefeLieWrite() {
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "blefe-q", text: Blefe.card.q }),
        h("p", { class: "party-help", text: Blefe.names[Blefe.seen] + ", invente uma resposta que pareça verdadeira." }),
        h("label", { class: "party-field" }, "Sua resposta",
          h("input", { id: "blefe-lie", type: "text", maxlength: "80" })),
        h("button", { type: "button", class: "big-btn", onclick: blefeLieSave }, "Guardar e passar"),
        exitBtn()),
    ], "play");
  }
  function blefeLieSave() {
    const text = ($("#blefe-lie") && $("#blefe-lie").value || "").trim();
    if (!text) { G.toast("Escreva uma resposta."); return; }
    if (foldGuess(text) === foldGuess(Blefe.card.a)) { G.toast("Essa é a verdadeira. Invente outra."); return; }
    const taken = Object.keys(Blefe.lies).some((nm) => foldGuess(Blefe.lies[nm]) === foldGuess(text));
    if (taken) { G.toast("Alguém já escreveu isso. Mude um pouco."); return; }
    Blefe.lies[Blefe.names[Blefe.seen]] = text;
    Blefe.seen++;
    if (Blefe.seen < Blefe.names.length) blefeLiePass();
    else {
      Blefe.options = shuffle([{ text: Blefe.card.a, truth: true, by: null }].concat(
        Blefe.names.map((nm) => ({ text: Blefe.lies[nm], truth: false, by: nm }))
      ));
      Blefe.seen = 0;
      blefeVotePass();
    }
  }
  function blefeVotePass() {
    render([
      h("div", { class: "pass-box" },
        h("p", { class: "party-help", text: "Hora de votar" }),
        h("h2", { text: Blefe.names[Blefe.seen] }),
        h("button", { type: "button", class: "big-btn", onclick: blefeVote }, "Ver as respostas"),
        exitBtn()),
    ], "play");
  }
  function blefeVote() {
    const me = Blefe.names[Blefe.seen];
    render([
      h("div", { class: "secret-box" },
        h("p", { class: "blefe-q", text: Blefe.card.q }),
        h("p", { class: "party-help", text: me + ", qual é a verdadeira?" }),
        h("div", { class: "vote-list" },
          Blefe.options.map((opt, i) => opt.by === me ? null : h("button", {
            type: "button", class: "mid-btn",
            onclick: () => {
              Blefe.votes[me] = i;
              Blefe.seen++;
              if (Blefe.seen < Blefe.names.length) blefeVotePass();
              else blefeReveal();
            },
          }, opt.text))),
        exitBtn()),
    ], "play");
  }
  function blefeReveal() {
    Blefe.names.forEach((nm) => {
      const pickIdx = Blefe.votes[nm];
      const opt = Blefe.options[pickIdx];
      if (!opt) return;
      if (opt.truth) Blefe.scores[nm] += 2;
      else if (opt.by) Blefe.scores[opt.by] += 1;
    });
    render([
      topBar("🃏 Respostas", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "blefe-q", text: Blefe.card.q }),
        h("p", { class: "secret-word", text: Blefe.card.a }),
        h("p", { class: "party-help", text: "Verdadeira. Mentiras da mesa:" }),
        h("ul", null, Blefe.names.map((nm) => h("li", { text: `${nm}: ${Blefe.lies[nm]}` }))),
        h("p", { class: "party-scoreline", text: Blefe.names.map((nm) => `${nm}: ${Blefe.scores[nm]}`).join(" · ") }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: () => { Blefe.round++; nextBlefe(); } },
            Blefe.round >= Blefe.total ? "Ver placar" : "Próxima rodada"))),
    ]);
  }
  function blefeEnd() {
    const ranked = Blefe.names.slice().sort((a, b) => Blefe.scores[b] - Blefe.scores[a]);
    render([
      topBar("🃏 Fim do Blefe", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: ranked[0] + " venceu!" }),
        h("ol", null, ranked.map((nm) => h("li", { text: `${nm}: ${Blefe.scores[nm]}` }))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: blefeSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== DEFENDA O ABSURDO ===================== */
  const Abs = { names: [], i: 0, thesis: "", left: 60, running: false, scores: {} };

  function absSetup() {
    render([
      topBar("🎤 Defenda o Absurdo", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "A mesa dá uma tese sem sentido. A pessoa tem 1 minuto para defender com seriedade. No fim, todo mundo vota se convenceu." }),
        h("label", { class: "party-field" }, "Jogadores (um por linha)",
          h("textarea", { id: "abs-names", placeholder: "Ana\nBruno\nCarla" }, Abs.names.join("\n") || "Jogador 1\nJogador 2")),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: startAbs }, "COMEÇAR"))),
    ]);
  }
  function startAbs() {
    const names = uniq(($("#abs-names").value || "").split(/\n+/));
    if (names.length < 2) { G.toast("Coloque pelo menos 2 jogadores."); return; }
    Abs.names = names;
    Abs.i = 0;
    Abs.scores = {};
    names.forEach((nm) => { Abs.scores[nm] = 0; });
    absReady();
  }
  function absReady() {
    if (Abs.i >= Abs.names.length) { absEnd(); return; }
    Abs.thesis = pick(DATA.absurdo || ["Pizza com ketchup é alta gastronomia"]);
    render([
      topBar("🎤 Defenda o Absurdo", showHub),
      h("div", { class: "party-panel" },
        h("p", { class: "party-help", text: "Vez de " + Abs.names[Abs.i] }),
        h("p", { class: "absurdo-tese", text: Abs.thesis }),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: absTurn }, "COMEÇAR O MINUTO"),
          h("button", { type: "button", class: "mid-btn", onclick: absReady }, "Outra tese"))),
    ]);
  }
  function absTurn() {
    Abs.left = 60;
    Abs.running = true;
    unlockAudio(); sfx.go();
    drawAbsPlay();
    every(() => {
      if (!Abs.running) return;
      Abs.left--;
      const t = $("#abs-timer");
      if (t) {
        t.textContent = String(Abs.left);
        t.classList.toggle("low", Abs.left <= 5);
      }
      if (Abs.left <= 5 && Abs.left > 0) sfx.tick();
      if (Abs.left <= 0) absVote();
    }, 1000);
  }
  function drawAbsPlay() {
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: Abs.names[Abs.i] + " defende:" }),
        h("div", { class: "party-timer", id: "abs-timer", text: String(Abs.left) }),
        h("p", { class: "absurdo-tese", text: Abs.thesis }),
        h("button", { type: "button", class: "big-btn", onclick: absVote }, "Já acabou: votar"),
        exitBtn()),
    ], "play");
  }
  function absVote() {
    if (!Abs.running) return;
    Abs.running = false;
    clearTimers();
    sfx.end();
    render([
      h("div", { class: "play-box-party" },
        h("p", { class: "party-help", text: "A mesa vota: " + Abs.names[Abs.i] + " convenceu?" }),
        h("p", { class: "absurdo-tese", text: Abs.thesis }),
        h("div", { class: "yesno" },
          h("button", { type: "button", class: "mid-btn ok", onclick: () => absScore(true) }, "Convenceu"),
          h("button", { type: "button", class: "mid-btn no", onclick: () => absScore(false) }, "Não convenceu")),
        exitBtn()),
    ], "play");
  }
  function absScore(ok) {
    if (ok) { Abs.scores[Abs.names[Abs.i]]++; sfx.ok(); }
    else sfx.pass();
    Abs.i++;
    absReady();
  }
  function absEnd() {
    const ranked = Abs.names.slice().sort((a, b) => Abs.scores[b] - Abs.scores[a]);
    render([
      topBar("🎤 Fim do debate", showHub),
      h("div", { class: "party-panel" },
        h("h2", { text: ranked[0] + " foi o grande advogado!" }),
        h("ol", null, ranked.map((nm) => h("li", { text: `${nm}: ${Abs.scores[nm]}` }))),
        h("div", { class: "party-actions" },
          h("button", { type: "button", class: "big-btn", onclick: absSetup }, "Jogar de novo"),
          h("button", { type: "button", class: "mid-btn", onclick: showHub }, "Outras brincadeiras"))),
    ]);
  }

  /* ===================== Hub ===================== */
  const GAMES = [
    { id: "testa", emoji: "📱", title: "Adivinha na Testa", blurb: "O clássico: celular na testa e a galera dá dicas.", c1: "#7c4dff", c2: "#e040fb" },
    { id: "salad", emoji: "🥗", title: "Salada de Nomes", blurb: "3 rodadas: livre, uma palavra e mímica.", c1: "#43a047", c2: "#9ccc65" },
    { id: "impostor", emoji: "🕵️", title: "O Impostor", blurb: "Uma palavra secreta e uma pessoa no escuro.", c1: "#3949ab", c2: "#5c6bc0" },
    { id: "quem", emoji: "🙋", title: "Quem Sou Eu?", blurb: "Perguntas de sim ou não até descobrir o nome.", c1: "#fb8c00", c2: "#fdd835" },
    { id: "tabu", emoji: "🚫", title: "Tabu", blurb: "Explique a palavra sem falar as proibidas.", c1: "#e53935", c2: "#ff7043" },
    { id: "sintonia", emoji: "📡", title: "Sintonia", blurb: "Uma dica, um espectro e um chute de 1 a 10.", c1: "#00897b", c2: "#4fc3f7" },
    { id: "contato", emoji: "🔤", title: "Contato", blurb: "Associação de palavras, letra por letra.", c1: "#8e24aa", c2: "#29b6f6" },
    { id: "forca", emoji: "🎯", title: "Forca", blurb: "Categoria, tracinhos e letras até completar o boneco.", c1: "#5d4037", c2: "#ff8a65" },
    { id: "batata", emoji: "🥔", title: "Batata Quente", blurb: "Categoria, objeto passando e alarme escondido.", c1: "#ef6c00", c2: "#ffd54f" },
    { id: "telefone", emoji: "✏️", title: "Telefone Desenhado", blurb: "Frase, desenho e a história vai mudando.", c1: "#00838f", c2: "#80deea" },
    { id: "detetive", emoji: "😉", title: "Detetive", blurb: "Piscadas, um detetive e 3 palpites.", c1: "#283593", c2: "#7986cb" },
    { id: "blefe", emoji: "🃏", title: "Blefe", blurb: "Inventem respostas e descubram a verdadeira.", c1: "#6a1b9a", c2: "#f48fb1" },
    { id: "absurdo", emoji: "🎤", title: "Defenda o Absurdo", blurb: "1 minuto para defender uma tese sem sentido.", c1: "#c62828", c2: "#ffab91" },
  ];

  function renderHub() {
    const grid = $("#hub-grid");
    if (!grid) return;
    grid.textContent = "";
    for (const g of GAMES) {
      const b = h("button", {
        type: "button",
        class: "game-card",
        onclick: () => openGame(g.id),
      },
        h("span", { class: "game-card-emoji", "aria-hidden": "true", text: g.emoji }),
        h("span", { class: "game-card-text" },
          h("b", { text: g.title }),
          h("small", { text: g.blurb })));
      b.style.setProperty("--c1", g.c1);
      b.style.setProperty("--c2", g.c2);
      grid.append(b);
    }
  }

  function openGame(id) {
    currentGame = id;
    unlockAudio();
    if (id === "testa") {
      G.show("home");
      document.body.classList.remove("on-hub", "on-party", "on-party-play");
      window.scrollTo(0, 0);
      return;
    }
    if (id === "salad") saladSetup();
    else if (id === "impostor") impostorSetup();
    else if (id === "quem") quemSetup();
    else if (id === "tabu") tabuSetup();
    else if (id === "sintonia") sintoniaSetup();
    else if (id === "contato") contatoSetup();
    else if (id === "forca") forcaSetup();
    else if (id === "batata") batataSetup();
    else if (id === "telefone") telSetup();
    else if (id === "detetive") detSetup();
    else if (id === "blefe") blefeSetup();
    else if (id === "absurdo") absSetup();
  }

  const backHub = $("#btn-hub-from-home");
  if (backHub) backHub.addEventListener("click", showHub);

  window.PartyGames = { showHub, openGame };
  renderHub();
})();
