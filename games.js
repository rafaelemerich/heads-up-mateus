/* Brincadeiras de mesa: hub + Salada de Nomes, Impostor, Quem Sou Eu?, Tabu, Sintonia e Contato.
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

  function vibrate(pattern) {
    if (!settings().vibrate) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignorado */ }
  }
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

  function topBar(title, onBack) {
    return h("div", { class: "party-top" },
      h("button", { type: "button", class: "party-back", onclick: onBack }, "← Voltar"),
      h("h1", { text: title }));
  }
  function exitBtn(label) {
    return h("button", { type: "button", class: "party-exit", onclick: showHub }, label || "Sair");
  }

  function render(nodes, kind) {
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

  /* ===================== Hub ===================== */
  const GAMES = [
    { id: "testa", emoji: "📱", title: "Adivinha na Testa", blurb: "O clássico: celular na testa e a galera dá dicas.", c1: "#7c4dff", c2: "#e040fb" },
    { id: "salad", emoji: "🥗", title: "Salada de Nomes", blurb: "3 rodadas: livre, uma palavra e mímica.", c1: "#43a047", c2: "#9ccc65" },
    { id: "impostor", emoji: "🕵️", title: "O Impostor", blurb: "Uma palavra secreta e uma pessoa no escuro.", c1: "#3949ab", c2: "#5c6bc0" },
    { id: "quem", emoji: "🙋", title: "Quem Sou Eu?", blurb: "Perguntas de sim ou não até descobrir o nome.", c1: "#fb8c00", c2: "#fdd835" },
    { id: "tabu", emoji: "🚫", title: "Tabu", blurb: "Explique a palavra sem falar as proibidas.", c1: "#e53935", c2: "#ff7043" },
    { id: "sintonia", emoji: "📡", title: "Sintonia", blurb: "Uma dica, um espectro e um chute de 1 a 10.", c1: "#00897b", c2: "#4fc3f7" },
    { id: "contato", emoji: "🔤", title: "Contato", blurb: "Associação de palavras, letra por letra.", c1: "#8e24aa", c2: "#29b6f6" },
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
  }

  const backHub = $("#btn-hub-from-home");
  if (backHub) backHub.addEventListener("click", showHub);

  window.PartyGames = { showHub, openGame };
  renderHub();
})();
