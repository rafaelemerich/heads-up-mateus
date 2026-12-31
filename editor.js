/* Adivinha na Testa! — "Minhas cartas": editor manual, criação automática (Wikidata),
 * compartilhar e importar. Depende de store.js (window.HeadsUpStore) e app.js (window.HeadsUpGame).
 * Se este arquivo falhar, o jogo continua funcionando (o botão "Minhas cartas" fica escondido).
 * Regra de segurança: dado do usuário/da rede vai sempre por textContent (nunca innerHTML).
 */
(function () {
  "use strict";

  const S = window.HeadsUpStore;
  const G = window.HeadsUpGame;
  if (!S || !G || !document.getElementById("screen-editor")) return;

  const L = S.LIMITS;
  const $ = (sel) => document.querySelector(sel);
  const toast = (msg, ms) => { try { G.toast(msg, ms); } catch (e) { /* ignorado */ } };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  let uidSeq = 0;
  const uid = (p) => `${p}-${++uidSeq}`;

  /** Cria elementos com segurança: textos sempre como nós de texto. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (k === "style") el.style.cssText = v;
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

  /* =================================================================
   * Diálogo próprio (sem alert/confirm/prompt nativos)
   * ================================================================= */
  const dlgEl = $("#ed-dialog");
  const dlgBox = $("#ed-dialog-box");
  let dlgPrevFocus = null;
  let dlgCancel = null;
  let dlgToken = 0;

  function openDialog({ title, body, actions, onCancel }) {
    if (dlgEl.hidden) dlgPrevFocus = document.activeElement;
    dlgToken++;
    dlgBox.textContent = "";
    const acts = h("div", { class: "overlay-actions" },
      (actions || []).map((a) => h("button", {
        type: "button",
        class: a.cls || "mid-btn",
        disabled: !!a.disabled,
        id: a.id,
        onclick: () => (a.onClick ? a.onClick() : closeDialog()),
      }, a.label)));
    dlgBox.append(h("h2", { id: "ed-dialog-title", text: title }), ...(body || []), acts);
    dlgCancel = onCancel || closeDialog;
    dlgEl.hidden = false;
    G.navSync();
    dlgBox.scrollTop = 0;
    const first = dlgBox.querySelector("input:not([type=checkbox]):not([type=file]), textarea:not([readonly])") ||
      dlgBox.querySelector(".overlay-actions button:not([disabled])");
    if (first) setTimeout(() => { try { first.focus(); } catch (e) { /* ignorado */ } }, 30);
    return dlgToken;
  }

  function closeDialog() {
    dlgToken++;
    dlgEl.hidden = true;
    dlgBox.textContent = "";
    dlgCancel = null;
    G.navSync();
    const prev = dlgPrevFocus;
    dlgPrevFocus = null;
    if (prev && document.contains(prev) && typeof prev.focus === "function") {
      try { prev.focus({ preventScroll: true }); } catch (e) { /* ignorado */ }
    } else if (G.current() === "editor") {
      focusTitle();
    }
  }

  function infoDialog(title, text) {
    openDialog({ title, body: [h("p", { text })], actions: [{ label: "OK", cls: "big-btn" }] });
  }

  dlgEl.addEventListener("click", (e) => { if (e.target === dlgEl && dlgCancel) dlgCancel(); });
  document.addEventListener("keydown", (e) => {
    if (dlgEl.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); if (dlgCancel) dlgCancel(); return; }
    if (e.key === "Tab") {
      const f = Array.from(dlgBox.querySelectorAll("button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex='-1'])"))
        .filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /** Mensagem dentro de um diálogo/cartão. */
  const msgLine = () => h("p", { class: "ed-msg", role: "status", "aria-live": "polite" });
  function setMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text || "";
    el.className = "ed-msg" + (kind ? " " + kind : "");
  }

  /* =================================================================
   * Campo de emoji (texto + grade de sugestões)
   * ================================================================= */
  const SUGGESTED = [
    "⭐", "🎬", "🍿", "🎞️", "📺", "🎤", "🎸", "🎵", "⚽", "🏆",
    "🦸", "🤖", "👻", "🐉", "🦖", "🐶", "🐱", "🦁", "🐾", "🐟",
    "🍕", "🍔", "🍦", "🍎", "🚗", "✈️", "🚀", "🌎", "🏖️", "🏰",
    "👑", "🎮", "🧸", "📚", "🎨", "🧪", "❤️", "😂", "👨‍👩‍👧‍👦", "🏠",
  ];

  function emojiField({ value, label, allowEmpty, placeholder, onChange }) {
    const id = uid("emoji");
    const input = h("input", {
      id, type: "text", class: "ed-input ed-emoji-input", value: value || "",
      maxlength: "16", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      placeholder: placeholder || "", enterkeyhint: "done",
    });
    const grid = h("div", { class: "emoji-grid", role: "group", "aria-label": "Emojis sugeridos" });
    const sync = () => {
      const cur = S.cleanEmoji(input.value);
      grid.querySelectorAll(".emoji-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.e === cur)));
      if (onChange) onChange(cur);
    };
    if (allowEmpty) {
      grid.append(h("button", {
        type: "button", class: "emoji-btn emoji-none", dataset: { e: "" }, "aria-pressed": "false",
        "aria-label": "Sem emoji próprio", onclick: () => { input.value = ""; sync(); },
      }, "∅"));
    }
    for (const e of SUGGESTED) {
      grid.append(h("button", {
        type: "button", class: "emoji-btn", dataset: { e }, "aria-pressed": "false", "aria-label": "Emoji " + e,
        onclick: () => { input.value = e; sync(); },
      }, e));
    }
    input.addEventListener("input", sync);
    sync();
    const el = h("div", { class: "emoji-field" },
      h("label", { for: id, class: "ed-label", text: label || "Emoji" }),
      h("div", { class: "emoji-row" }, input, h("span", { class: "ed-hint", text: "Digite um emoji ou toque em um abaixo" })),
      grid);
    return { el, input, get value() { return S.cleanEmoji(input.value); } };
  }

  function textField({ label, value, max, placeholder, onEnter }) {
    const id = uid("txt");
    const input = h("input", {
      id, type: "text", class: "ed-input", value: value || "", maxlength: String(max || 60),
      autocomplete: "off", placeholder: placeholder || "", enterkeyhint: "done",
    });
    if (onEnter) input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); onEnter(); } });
    return { el: h("div", { class: "ed-field" }, h("label", { for: id, class: "ed-label", text: label }), input), input };
  }

  /* =================================================================
   * Navegação dentro do editor
   * ================================================================= */
  const body = $("#ed-body");
  let view = { name: "list" };

  G.navLayer("dialog", { depth: () => (dlgEl.hidden ? 0 : 1), back: () => { if (dlgCancel) dlgCancel(); } });
  G.navLayer("editor", { depth: () => (view.name === "list" ? 2 : 3), back: () => back() });

  function focusTitle() {
    const t = $("#ed-title");
    if (t) try { t.focus({ preventScroll: true }); } catch (e) { /* ignorado */ }
  }

  function openEditor() {
    view = { name: "list" };
    G.show("editor");
    render();
    window.scrollTo(0, 0);
    focusTitle();
  }

  function go(v) {
    if (view.name === "auto" && v.name !== "auto") abortSearch();
    view = v;
    render();
    G.navSync();
    window.scrollTo(0, 0);
    focusTitle();
  }

  function back() {
    if (view.name !== "list") { go({ name: "list" }); return; }
    abortSearch();
    G.goHome();
    const btn = $("#btn-editor");
    if (btn) try { btn.focus({ preventScroll: true }); } catch (e) { /* ignorado */ }
  }

  function render() {
    body.textContent = "";
    const title = $("#ed-title");
    if (view.name === "cat") {
      const c = S.getCategory(view.id);
      if (!c) { view = { name: "list" }; return render(); }
      title.textContent = "✏️ Editar categoria";
      renderCat(c);
    } else if (view.name === "auto") {
      title.textContent = "✨ Criar automaticamente";
      renderAuto();
    } else {
      title.textContent = "✏️ Minhas cartas";
      renderList();
    }
  }

  S.onChange(() => { if (G.current() === "editor") render(); });

  const SOURCE_LABEL = { manual: "✍️ feita à mão", wikidata: "✨ automática", import: "📥 recebida" };

  /* =================================================================
   * Tela principal: lista + criar automaticamente + trocar com a família
   * ================================================================= */
  function renderList() {
    const mine = S.getCustom();
    const problem = S.problem();
    if (problem) body.append(h("p", { class: "ed-banner", role: "status", text: "⚠️ " + problem }));

    const list = mine.length
      ? h("ul", { class: "ed-list" }, mine.map((c) => h("li", null,
        h("button", {
          type: "button", class: "ed-row",
          "aria-label": `${c.name}, ${plural(c.items.length, "carta", "cartas")}. Abrir`,
          onclick: () => go({ name: "cat", id: c.id }),
        },
        h("span", { class: "ed-row-emoji", "aria-hidden": "true", text: c.emoji }),
        h("span", { class: "ed-row-text" },
          h("span", { class: "ed-row-name", text: c.name }),
          h("small", { text: `${plural(c.items.length, "carta", "cartas")} · ${SOURCE_LABEL[c.source] || ""}` })),
        h("span", { class: "ed-row-go", "aria-hidden": "true", text: "›" })))))
      : h("p", { class: "ed-empty", text: "Você ainda não tem categorias. Crie a primeira! 👇" });

    body.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-mine-title" },
      h("div", { class: "card-head" },
        h("h2", { id: "ed-mine-title", text: "Minhas categorias" }),
        h("span", { class: "ed-badge", text: `${mine.length}/${L.cats}` })),
      list,
      h("button", { type: "button", class: "ed-big ed-primary", onclick: newCategoryDialog }, "➕ Nova categoria")));

    body.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-auto-title" },
      h("h2", { id: "ed-auto-title", text: "✨ Criar automaticamente" }),
      h("p", { class: "ed-note", text: "Busca listas prontas na internet (Wikidata). Você confere antes de salvar." }),
      h("div", { class: "ed-presets" }, PRESETS.map((p) => h("button", {
        type: "button", class: "ed-preset", style: `--c1:${p.colors[0]};--c2:${p.colors[1]}`,
        onclick: () => openAuto(p.key),
      },
      h("span", { class: "ed-preset-emoji", "aria-hidden": "true", text: p.emoji }),
      h("span", { class: "ed-preset-title", text: p.title }),
      h("small", { text: p.desc }))))));

    const fileInput = h("input", {
      type: "file", accept: ".json,application/json,text/plain", class: "visually-hidden",
      tabindex: "-1", "aria-hidden": "true", onchange: (e) => importFile(e.target),
    });
    body.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-fam-title" },
      h("h2", { id: "ed-fam-title", text: "👨‍👩‍👧 Trocar com a família" }),
      h("p", { class: "ed-note", text: "Recebeu um arquivo ou link de alguém? Coloque aqui. Para mandar uma categoria, abra ela e toque em “Compartilhar”." }),
      h("div", { class: "ed-btn-grid" },
        h("button", { type: "button", class: "ed-big ed-secondary", onclick: () => fileInput.click() }, "📥 Importar arquivo"),
        h("button", { type: "button", class: "ed-big ed-secondary", onclick: pasteCodeDialog }, "📋 Colar código ou link"),
        h("button", {
          type: "button", class: "ed-big ed-secondary", disabled: !mine.length,
          onclick: () => downloadJSON("minhas-cartas.json", exportObject(S.getCustom())),
        }, "💾 Baixar todas (arquivo)")),
      fileInput));
  }

  /* =================================================================
   * Categoria: renomear, emoji, excluir, palavras
   * ================================================================= */
  function categoryDialog(existing) {
    const msg = msgLine();
    const name = textField({
      label: "Nome da categoria", value: existing ? existing.name : "", max: L.name,
      placeholder: "Ex.: Família, Viagem, Escola…", onEnter: () => save(),
    });
    const emoji = emojiField({ value: existing ? existing.emoji : "⭐", label: "Emoji da categoria" });
    function save() {
      const nm = S.cleanText(name.input.value, L.name);
      if (!nm) { setMsg(msg, "Escreva um nome para a categoria 🙂", "warn"); name.input.focus(); return; }
      if (existing) {
        const r = S.updateCategory(existing.id, { name: nm, emoji: emoji.value || existing.emoji });
        if (!r.ok) { setMsg(msg, r.error, "warn"); return; }
        closeDialog();
        toast(r.name !== nm ? `Já existia esse nome; ficou “${r.name}”.` : "✅ Salvo!");
        if (r.warn) toast("⚠️ " + r.warn, 4500);
      } else {
        const r = S.createCategory({ name: nm, emoji: emoji.value || "⭐", source: "manual" });
        if (!r.ok) { setMsg(msg, r.error, "warn"); return; }
        closeDialog();
        go({ name: "cat", id: r.id });
        toast(r.name !== nm ? `Já existia esse nome; ficou “${r.name}”.` : "✅ Categoria criada! Agora coloque as cartas.");
        if (r.warn) toast("⚠️ " + r.warn, 4500);
        const w = $("#ed-word");
        if (w) try { w.focus(); } catch (e) { /* ignorado */ }
      }
    }
    openDialog({
      title: existing ? "✏️ Nome e emoji" : "➕ Nova categoria",
      body: [name.el, emoji.el, msg],
      actions: [
        { label: existing ? "💾 Salvar" : "✅ Criar", cls: "big-btn", onClick: save },
        { label: "Cancelar", cls: "mid-btn" },
      ],
    });
  }
  const newCategoryDialog = () => {
    if (S.count() >= L.cats) { infoDialog("Limite de categorias", `Você já tem ${L.cats} categorias (o máximo). Apague alguma para criar outra.`); return; }
    categoryDialog(null);
  };

  function deleteDialog(c) {
    openDialog({
      title: "🗑️ Excluir categoria?",
      body: [h("p", null, "Vai apagar ", h("b", { text: `${c.emoji} ${c.name}` }), ` e ${plural(c.items.length, "carta", "cartas")}. Não dá para desfazer.`)],
      actions: [
        { label: "🗑️ Sim, excluir", cls: "mid-btn ed-danger-btn", onClick: () => {
          const r = S.deleteCategory(c.id);
          closeDialog();
          if (!r.ok) { toast(r.error); return; }
          go({ name: "list" });
          toast("Categoria excluída.");
        } },
        { label: "Cancelar", cls: "big-btn" },
      ],
    });
  }

  function wordDialog(c, index) {
    const it = c.items[index];
    if (!it) return;
    const msg = msgLine();
    const name = textField({ label: "Palavra", value: it[0], max: L.word, onEnter: () => save() });
    const emoji = emojiField({
      value: it[1] || "", label: "Emoji da carta (opcional)", allowEmpty: true,
      placeholder: c.emoji,
    });
    function save() {
      const r = S.setItem(c.id, index, name.input.value, emoji.value);
      if (!r.ok) { setMsg(msg, r.error, "warn"); name.input.focus(); return; }
      closeDialog();
      toast("✅ Carta salva!");
    }
    openDialog({
      title: "✏️ Editar carta",
      body: [name.el, emoji.el, h("p", { class: "ed-hint", text: `Sem emoji próprio, a carta usa ${c.emoji}.` }), msg],
      actions: [
        { label: "💾 Salvar", cls: "big-btn", onClick: save },
        { label: "Cancelar", cls: "mid-btn" },
      ],
    });
  }

  function pasteListDialog(c) {
    const msg = msgLine();
    const id = uid("paste");
    const ta = h("textarea", {
      id, class: "ed-input ed-textarea", rows: "8", maxlength: "20000",
      placeholder: "Vovó Maria\nTio João\nPraia\nBolo de cenoura",
      autocomplete: "off",
    });
    function add() {
      const lines = String(ta.value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 2000);
      if (!lines.length) { setMsg(msg, "Cole ou escreva pelo menos uma palavra (uma por linha).", "warn"); ta.focus(); return; }
      const r = S.addItems(c.id, lines);
      if (!r.ok) { setMsg(msg, r.error, "warn"); return; }
      closeDialog();
      let text = `${plural(r.added, "adicionada", "adicionadas")}, ${plural(r.dupes, "repetida ignorada", "repetidas ignoradas")}`;
      if (r.over) text += ` · ${plural(r.over, "não coube", "não couberam")} (máximo ${L.items})`;
      toast((r.added ? "✅ " : "") + text, 4200);
      if (r.warn) toast("⚠️ " + r.warn, 4500);
    }
    openDialog({
      title: "📋 Colar lista",
      body: [
        h("label", { for: id, class: "ed-label", text: "Uma palavra por linha" }),
        ta,
        h("p", { class: "ed-hint", text: `Linhas vazias e repetidas são ignoradas. Até ${L.word} letras por carta e ${L.items} cartas por categoria.` }),
        msg,
      ],
      actions: [
        { label: "✅ Adicionar", cls: "big-btn", onClick: add },
        { label: "Cancelar", cls: "mid-btn" },
      ],
    });
  }

  function renderCat(c) {
    const colors = S.colorsFor(c.id);
    const n = c.items.length;
    let origin = "";
    if (c.source === "wikidata") {
      const p = c.meta && PRESETS.find((x) => x.key === c.meta.preset);
      origin = "Criada automaticamente" + (p ? `: ${p.name(c.meta.year)}` : "") + " (Wikidata)";
    } else if (c.source === "import") origin = "Recebida de alguém da família";

    body.append(h("section", {
      class: "card ed-card ed-cat-head", style: `--c1:${colors[0]};--c2:${colors[1]}`, "aria-labelledby": "ed-cat-name",
    },
    h("div", { class: "ed-cat-top" },
      h("span", { class: "ed-cat-emoji", "aria-hidden": "true", text: c.emoji }),
      h("div", { class: "ed-cat-info" },
        h("h2", { id: "ed-cat-name", text: c.name }),
        h("p", { text: plural(n, "carta", "cartas") + " · ⭐ minha" }),
        origin ? h("p", { class: "ed-cat-origin", text: origin }) : null)),
    h("div", { class: "ed-cat-actions" },
      h("button", { type: "button", class: "ed-chip-btn", onclick: () => categoryDialog(S.getCategory(c.id)) }, "✏️ Nome e emoji"),
      h("button", { type: "button", class: "ed-chip-btn", onclick: () => shareDialog(S.getCategory(c.id)) }, "📤 Compartilhar"),
      h("button", { type: "button", class: "ed-chip-btn ed-danger", onclick: () => deleteDialog(S.getCategory(c.id)) }, "🗑️ Excluir"))));

    // Adicionar palavra
    const word = h("input", {
      id: "ed-word", type: "text", class: "ed-input", maxlength: String(L.word), autocomplete: "off",
      placeholder: "Ex.: Vovó Maria", enterkeyhint: "enter",
    });
    const wEmoji = h("input", {
      id: "ed-word-emoji", type: "text", class: "ed-input ed-emoji-small", maxlength: "16", autocomplete: "off",
      autocapitalize: "off", spellcheck: "false", placeholder: c.emoji, "aria-label": "Emoji da carta (opcional)",
      enterkeyhint: "enter",
    });
    const addMsg = () => document.getElementById("ed-add-msg");
    function doAdd() {
      const nm = S.cleanText(word.value, L.word);
      if (!nm) { setMsg(addMsg(), "Escreva uma palavra 🙂", "warn"); word.focus(); return; }
      if (n >= L.items) { setMsg(addMsg(), `Essa categoria já tem ${L.items} cartas (o máximo).`, "warn"); return; }
      const em = wEmoji.value;
      const r = S.addItems(c.id, [[nm, em]]);
      if (!r.ok) { setMsg(addMsg(), r.error, "warn"); return; }
      if (!r.added) {
        setMsg(addMsg(), r.dupes ? "Essa palavra já está na lista 😉" : `Essa categoria já tem ${L.items} cartas (o máximo).`, "warn");
        word.select();
        return;
      }
      // A tela foi redesenhada (onChange): pega os elementos novos.
      setMsg(addMsg(), `✅ “${nm}” adicionada!`, "ok");
      const w2 = document.getElementById("ed-word");
      if (w2) try { w2.focus({ preventScroll: true }); } catch (e) { /* ignorado */ }
      if (r.warn) toast("⚠️ " + r.warn, 4500);
    }
    const onEnter = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); doAdd(); } };
    word.addEventListener("keydown", onEnter);
    wEmoji.addEventListener("keydown", onEnter);

    body.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-add-title" },
      h("h2", { id: "ed-add-title" }, h("label", { for: "ed-word", text: "➕ Nova carta" })),
      h("div", { class: "ed-add-row" },
        word, wEmoji,
        h("button", { type: "button", class: "ed-add-btn", "aria-label": "Adicionar carta", onclick: doAdd }, "➕")),
      h("p", { class: "ed-hint", text: `O emoji é opcional (sem ele, a carta usa ${c.emoji}).` }),
      h("p", { id: "ed-add-msg", class: "ed-msg", role: "status", "aria-live": "polite" }),
      h("button", { type: "button", class: "ed-big ed-secondary", onclick: () => pasteListDialog(S.getCategory(c.id)) }, "📋 Colar lista")));

    // Lista de cartas
    const list = n
      ? h("ul", { class: "ed-words" }, c.items.map((it, i) => h("li", null,
        h("span", { class: "ed-word-emoji", "aria-hidden": "true", text: it[1] || c.emoji }),
        h("span", { class: "ed-word-name", text: it[0] }),
        h("button", {
          type: "button", class: "ed-icon-btn", "aria-label": `Editar ${it[0]}`,
          onclick: () => wordDialog(S.getCategory(c.id), i),
        }, "✏️"),
        h("button", {
          type: "button", class: "ed-icon-btn ed-danger", "aria-label": `Remover ${it[0]}`,
          onclick: () => {
            const r = S.removeItem(c.id, i);
            if (!r.ok) { toast(r.error); return; }
            toast(`🗑️ “${it[0]}” removida`);
            // Mantém o foco perto de onde estava (sem abrir o teclado).
            const t = document.getElementById("ed-words-title");
            if (t) { t.tabIndex = -1; try { t.focus({ preventScroll: true }); } catch (e) { /* ignorado */ } }
          },
        }, "🗑️"))))
      : h("p", { class: "ed-empty", text: "Nenhuma carta ainda. Escreva uma palavra acima! ✍️" });

    body.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-words-title" },
      h("div", { class: "card-head" },
        h("h2", { id: "ed-words-title", text: "Cartas" }),
        h("span", { class: "ed-badge", text: `${n}/${L.items}` })),
      list));
  }

  /* =================================================================
   * Criar automaticamente (Wikidata)
   * ================================================================= */
  const ENDPOINT = "https://query.wikidata.org/sparql";
  const TIMEOUT_MS = 30000;      // por tentativa
  const RETRY_DELAY_MS = 1500;   // espera antes da única nova tentativa automática
  const MAX_RESULTS = 80;
  const FETCH_LIMIT = 120;       // busca um pouco mais: os itens adultos são tirados no aparelho
  const NOW_Y = new Date().getFullYear();
  const YEARS = [];
  for (let y = NOW_Y + 1; y >= 1950; y--) YEARS.push(y);
  const WC_YEARS = [1930, 1934, 1938, 1950, 1954, 1958, 1962, 1966, 1970, 1974, 1978, 1982, 1986, 1990,
    1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026].reverse();
  const OFFLINE_MSG = "Sem internet agora. Você ainda pode criar cartas manualmente.";

  const yearFilter = (v, y) =>
    `FILTER(${v} >= "${y}-01-01T00:00:00Z"^^xsd:dateTime && ${v} < "${y + 1}-01-01T00:00:00Z"^^xsd:dateTime)`;

  /* Filmes/animações: o item precisa ter alguma data (P577) no ano escolhido, mas o ano que vale é o da
   * PRIMEIRA estreia (MIN de todas as datas), para relançamentos (ex.: Os Goonies em 2015) não entrarem. */
  const releasedIn = (cls) => (y) =>
    `?x wdt:P31 ${cls} ; wdt:P577 ?d0 ; wikibase:sitelinks ?s . ${yearFilter("?d0", y)} ?x wdt:P577 ?d .`;
  const firstInYear = (y) =>
    `HAVING(?first >= "${y}-01-01T00:00:00Z"^^xsd:dateTime && ?first < "${y + 1}-01-01T00:00:00Z"^^xsd:dateTime)`;

  /* ---------- Filtro infantil ----------
   * ADULT: classificações/gêneros adultos → o item nunca aparece.
   * MAYBE: "talvez" → não aparece em "Só os mais famosos" e vem desmarcado em "Mais títulos".
   * QIDs conferidos na Wikidata (dez/2026). */
  const ADULT_RATINGS = [
    // MPA (P1657): R, NC-17, X
    ["P1657", "Q18665344"], ["P1657", "Q18665349"], ["P1657", "Q47274658"],
    // ClassInd (P3216): 16 e 18 anos
    ["P3216", "Q26678735"], ["P3216", "Q26678736"],
    // FSK (P1981): 16 e 18
    ["P1981", "Q20644797"], ["P1981", "Q20644798"],
    // BBFC (P2629): 18, R18, X
    ["P2629", "Q4557532"], ["P2629", "Q7274429"], ["P2629", "Q47542339"],
    // Austrália (P3156): R 18+, X 18+, RC (recusado)
    ["P3156", "Q26708079"], ["P3156", "Q26708080"], ["P3156", "Q26708081"],
    // Gênero (P136): pornográfico, erótico, thriller erótico, pink film, hentai, sexploitation, softcore,
    // série animada adulta, animação adulta, comédia "picante"
    ["P136", "Q185529"], ["P136", "Q599558"], ["P136", "Q2439025"], ["P136", "Q1194365"],
    ["P136", "Q172067"], ["P136", "Q2292320"], ["P136", "Q2000136"], ["P136", "Q138600175"],
    ["P136", "Q3249257"], ["P136", "Q135309453"],
  ];
  const MAYBE_RATINGS = [
    ["P2629", "Q4550895"],                          // BBFC 15
    ["P3156", "Q26708078"], ["P3156", "Q98555619"], // Austrália MA 15+, M15+
    ["P1657", "Q29841070"],                         // MPA "M" (antigo, para adultos)
    ["P136", "Q909586"],                            // gênero splatter
  ];
  const valuesPairs = (list) => list.map(([p, q]) => `(wdt:${p} wd:${q})`).join(" ");
  /* Calculado só para os itens já escolhidos (rápido). Filtrar dentro da subconsulta deixava a busca lenta demais. */
  const RATING_FLAGS =
    `  BIND(EXISTS { VALUES (?ap ?av) { ${valuesPairs(ADULT_RATINGS)} } ?x ?ap ?av . } AS ?ad)\n` +
    `  BIND(EXISTS { VALUES (?mp ?mv) { ${valuesPairs(MAYBE_RATINGS)} } ?x ?mp ?mv . } AS ?mb)\n`;

  /* Lista de bloqueio (nome sem acento/minúsculas; vale título em português ou original).
   * "=nome" = título exatamente igual; sem "=" = o título contém essas palavras. */
  const BLOCK_NAMES = [
    // Filmes
    "fifty shades", "cinquenta tons", "50 tons", "wolf of wall street", "lobo de wall street",
    "fight club", "clube da luta", "american history x", "a outra historia americana",
    "eyes wide shut", "olhos bem fechados", "american pie", "nymphomaniac", "ninfomaniaca",
    "la vie d adele", "vida de adele", "blue is the warmest", "azul e a cor mais quente",
    "spring breakers", "cruel intentions", "segundas intencoes", "=8mm", "8 milimetros",
    "kick ass", "the purge", "uma noite de crime", "=ted", "=ted 2", "deadpool",
    "basic instinct", "instinto selvagem", "showgirls", "emmanuelle", "caligula",
    "sausage party", "festa da salsicha", "the human centipede", "a centopeia humana",
    "a serbian film", "=irreversible", "=9 songs", "deuce bigalow", "gigolo por acidente", "=don jon",
    "under the skin", "sob a pele", "the hangover", "se beber nao case", "magic mike",
    // Desenhos
    "south park", "family guy", "uma familia da pesada", "rick and morty", "rick e morty",
    "happy tree friends", "bojack", "beavis", "american dad", "ren stimpy", "ren e stimpy",
    "ren and stimpy", "big mouth", "the cleveland show", "o show de cleveland", "robot chicken",
    "drawn together", "brickleberry", "paradise pd", "f is for family", "hazbin hotel",
    "helluva boss", "superjail", "aqua teen", "squidbillies", "mr pickles", "ugly americans",
    "moral orel", "metalocalypse", "the boondocks", "=archer", "duckman", "celebrity deathmatch",
    "love death robots", "amor morte e robos", "allen gregory", "kid notorious",
  ];
  /* "Talvez": sem classificação na Wikidata, mas pensados para adolescentes/adultos. Vêm desmarcados. */
  const MAYBE_NAMES = [
    "arcane", "father of the pride", "king of the hill", "o rei do pedaco", "=daria", "disenchantment",
    "desencanto", "invincible", "invencivel", "harley quinn", "castlevania", "the critic", "mission hill",
    "only lovers left alive", "amantes eternos", "todo mundo em panico", "scary movie",
  ];
  /* Pessoas que a Wikidata põe por engano como "cantor brasileiro". */
  const BLOCK_QIDS = new Set([
    "Q560955",   // Ronald Biggs (ladrão inglês)
    "Q16211162", // Melanie Martinez (cantora americana)
  ]);
  const BLOCK_NAMES_PEOPLE = ["=ronald biggs", "=ronnie biggs", "=melanie martinez"];

  function normKey(s) {
    let t = String(s || "");
    try { t = t.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) { /* ignorado */ }
    return t.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function nameMatcher(list) {
    const exact = new Set();
    const parts = [];
    for (const b of list) {
      if (b[0] === "=") exact.add(normKey(b.slice(1)));
      else parts.push(" " + normKey(b) + " ");
    }
    /** Algum dos nomes (PT, original…) bate com a lista? */
    return (names) => {
      for (const n of names) {
        const k = normKey(n);
        if (!k) continue;
        if (exact.has(k)) return true;
        const padded = " " + k + " ";
        if (parts.some((p) => padded.includes(p))) return true;
      }
      return false;
    };
  }
  const blockedName = nameMatcher(BLOCK_NAMES.concat(BLOCK_NAMES_PEOPLE));
  const maybeName = nameMatcher(MAYBE_NAMES);

  /* loose = corte de sitelinks da consulta ("Mais títulos"); famous = corte para "Só os mais famosos".
   * rated = o preset é de obras (filme/desenho): calcula as classificações indicativas. */
  const PRESETS = [
    {
      key: "filmes", emoji: "🎬", title: "Filmes de um ano", desc: "Os filmes mais conhecidos do ano",
      colors: ["#8e24aa", "#29b6f6"], years: YEARS, def: 2015, catEmoji: "🎬", loose: 25, famous: 55,
      rated: true, firstRelease: true,
      name: (y) => `Filmes de ${y}`,
      where: releasedIn("wd:Q11424"),
    },
    {
      key: "animacoes", emoji: "🎞️", title: "Animações de um ano", desc: "Filmes de animação do ano",
      colors: ["#ff6b9d", "#ff9a5a"], years: YEARS, def: 2015, catEmoji: "🎞️", loose: 10, famous: 35,
      rated: true, firstRelease: true,
      name: (y) => `Animações de ${y}`,
      where: releasedIn("wd:Q202866"),
    },
    {
      key: "copa", emoji: "⚽", title: "Jogadores da Copa", desc: "Craques de uma Copa do Mundo",
      colors: ["#00a651", "#ffd600"], years: WC_YEARS, def: 2022, catEmoji: "⚽", loose: 12, famous: 45,
      name: (y) => `Jogadores da Copa ${y}`,
      where: (y) => `?wc wdt:P31 wd:Q27020041 ; wdt:P3450 wd:Q19317 ; wdt:P580 ?st . ${yearFilter("?st", y)} ` +
        "?x wdt:P1344 ?wc ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?s .",
    },
    {
      key: "cantores", emoji: "🎤", title: "Cantores brasileiros", desc: "Cantoras e cantores do Brasil",
      colors: ["#fb8c00", "#fdd835"], years: null, catEmoji: "🎤", loose: 15, famous: 40,
      name: () => "Cantores brasileiros",
      // Pessoa + cidadania brasileira + ocupação cantor(a) ou músico(a). Tira jogadores de futebol
      // (Pelé, Ronaldinho gravaram discos) e quem nasceu fora do Brasil (exceto Portugal: Carmen Miranda).
      where: () => "?x wdt:P31 wd:Q5 ; wdt:P27 wd:Q155 ; wdt:P106 ?oc ; wikibase:sitelinks ?s . " +
        "VALUES ?oc { wd:Q177220 wd:Q639669 } " +
        "FILTER NOT EXISTS { ?x wdt:P106 wd:Q937857 . } " +
        "FILTER NOT EXISTS { ?x wdt:P19/wdt:P17 ?bc . FILTER(?bc != wd:Q155 && ?bc != wd:Q45) }",
    },
    {
      key: "desenhos", emoji: "📺", title: "Desenhos animados", desc: "Séries de desenho da TV",
      colors: ["#5e35b1", "#00e5ff"], years: null, catEmoji: "📺", loose: 30, famous: 70,
      rated: true,
      name: () => "Desenhos animados",
      where: () => "?x wdt:P31 wd:Q117467246 ; wikibase:sitelinks ?s .",
    },
  ];
  const presetBy = (key) => PRESETS.find((p) => p.key === key) || PRESETS[0];

  function buildQuery(p, y) {
    const first = p.firstRelease ? " (MIN(?d) AS ?first)" : "";
    const having = p.firstRelease ? " " + firstInYear(y) : "";
    return "SELECT ?x ?xLabel ?ptbr ?pt ?en ?sl ?ad ?mb WHERE {\n" +
      `  { SELECT ?x (MAX(?s) AS ?sl)${first} WHERE { ${p.where(y)} FILTER(?s >= ${p.loose}) }\n` +
      `    GROUP BY ?x${having} ORDER BY DESC(?sl) LIMIT ${FETCH_LIMIT} }\n` +
      (p.rated ? RATING_FLAGS : "") +
      '  OPTIONAL { ?x rdfs:label ?ptbr . FILTER(LANG(?ptbr) = "pt-br") }\n' +
      '  OPTIONAL { ?x rdfs:label ?pt . FILTER(LANG(?pt) = "pt") }\n' +
      '  OPTIONAL { ?x rdfs:label ?en . FILTER(LANG(?en) = "en") }\n' +
      '  SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en,mul". }\n' +
      "} ORDER BY DESC(?sl)";
  }

  const DISAMBIG = /\s*\((?:filme|film|série|serie|série de televisão|série animada|desenho animado|animated series|tv series|cantor|cantora|singer|futebolista|footballer|soccer player|banda|álbum)[^)]*\)\s*$/i;
  function tidyTitle(s) {
    return S.cleanText(s, 300).replace(DISAMBIG, "").trim();
  }
  const lowerKey = (s) => { try { return s.toLocaleLowerCase("pt-BR"); } catch (e) { return s.toLowerCase(); } };

  const strVal = (b) => (b && typeof b.value === "string" ? b.value : "");
  const boolVal = (b) => !!b && (b.value === "true" || b.value === "1");

  /** Converte a resposta SPARQL em [{qid, name, sl, risk}], sem duplicatas, sem títulos ilegíveis
   * e sem itens adultos. risk: "" (ok) ou "maybe" (vem desmarcado e fica fora de "Só os mais famosos"). */
  function parseResults(json) {
    const rows = json && json.results && Array.isArray(json.results.bindings) ? json.results.bindings : [];
    const byId = new Map();
    for (const r of rows) {
      const m = /(Q\d+)$/.exec(strVal(r && r.x));
      if (!m) continue;
      const qid = m[1];
      const cur = {
        sl: parseInt(strVal(r.sl), 10) || 0,
        ptbr: strVal(r.ptbr), pt: strVal(r.pt), en: strVal(r.en), lab: strVal(r.xLabel),
        ad: boolVal(r.ad), mb: boolVal(r.mb),
      };
      const prev = byId.get(qid);
      if (!prev) { byId.set(qid, Object.assign({ qid }, cur)); continue; }
      // Linha repetida do mesmo item: junta (o primeiro rótulo de cada idioma vale; risco soma).
      prev.sl = Math.max(prev.sl, cur.sl);
      for (const f of ["ptbr", "pt", "en", "lab"]) if (!prev[f] && cur[f]) prev[f] = cur[f];
      prev.ad = prev.ad || cur.ad;
      prev.mb = prev.mb || cur.mb;
    }
    const legible = (s) => (s && !/^Q\d+$/i.test(s) ? s : "");
    const out = [];
    const seen = new Set();
    const sorted = Array.from(byId.values()).sort((a, b) => b.sl - a.sl);
    for (const it of sorted) {
      // Nome da carta: português do Brasil > português > o que o serviço de rótulos achar.
      const name = legible(tidyTitle(it.ptbr)) || legible(tidyTitle(it.pt)) || legible(tidyTitle(it.lab));
      if (!name) continue;                           // sem rótulo legível
      // Filtro infantil: classificação/gênero adulto ou lista de bloqueio (qualquer um dos nomes).
      const names = [name, it.ptbr, it.pt, it.en, it.lab];
      if (it.ad || BLOCK_QIDS.has(it.qid) || blockedName(names)) continue;
      if (name.length > L.word) continue;            // título comprido demais para uma carta
      const k = lowerKey(name);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ qid: it.qid, name, sl: it.sl, risk: it.mb || maybeName(names) ? "maybe" : "" });
      if (out.length >= MAX_RESULTS) break;
    }
    return out;
  }

  // Estado da tela automática
  const auto = {
    preset: null, year: 0, popular: "famous", status: "idle", error: "",
    items: [], name: "", nameTouched: false, emoji: "", ctrl: null,
  };
  let reqSeq = 0;
  const memCache = new Map();
  /* Cache da sessão. O prefixo muda quando o formato/filtro dos itens muda (v2: filtro infantil + risco),
   * e as listas antigas (sem filtro) são apagadas para não reaparecerem. */
  const CACHE_PREFIX = "hu-wd2-";
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("hu-wd") && !k.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(k);
    }
  } catch (e) { /* ignorado */ }
  const cacheKey = () => `${auto.preset}:${presetBy(auto.preset).years ? auto.year : 0}`;
  function cacheGet(key) {
    if (memCache.has(key)) return memCache.get(key);
    try {
      const v = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + key) || "null");
      if (Array.isArray(v)) {
        // Revalida (dado vindo do armazenamento): só texto limpo e nada da lista de bloqueio.
        const items = v.filter((x) => x && typeof x.name === "string" && /^Q\d+$/.test(String(x.qid)))
          .map((x) => ({ qid: x.qid, name: S.cleanText(x.name, L.word), sl: Number(x.sl) || 0, risk: x.risk === "maybe" || maybeName([x.name]) ? "maybe" : "" }))
          .filter((x) => x.name && !BLOCK_QIDS.has(x.qid) && !blockedName([x.name]))
          .slice(0, MAX_RESULTS);
        memCache.set(key, items);
        return items;
      }
    } catch (e) { /* ignorado */ }
    return null;
  }
  function cacheSet(key, items) {
    memCache.set(key, items);
    try { sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(items)); } catch (e) { /* ignorado */ }
  }

  function openAuto(key) {
    const p = presetBy(key);
    if (auto.preset !== key) {
      abortSearch();
      Object.assign(auto, {
        preset: key, year: p.years ? p.def : 0, popular: "famous", status: "idle", error: "",
        items: [], name: "", nameTouched: false, emoji: p.catEmoji,
      });
    }
    go({ name: "auto" });
  }

  function abortSearch() {
    reqSeq++;
    if (auto.ctrl) { try { auto.ctrl.abort(); } catch (e) { /* ignorado */ } auto.ctrl = null; }
    if (auto.status === "loading") auto.status = "idle";
  }

  function resetResults() {
    abortSearch();
    auto.status = "idle";
    auto.items = [];
    auto.error = "";
    if (!auto.nameTouched) auto.name = presetBy(auto.preset).name(auto.year);
  }

  function setResults(items) {
    const p = presetBy(auto.preset);
    // Itens "talvez" nunca vêm marcados.
    auto.items = items.map((x) => ({ qid: x.qid, name: x.name, sl: x.sl, risk: x.risk || "", checked: x.risk !== "maybe" }));
    auto.status = auto.items.length ? "done" : "empty";
    auto.error = "";
    if (!auto.nameTouched) auto.name = p.name(auto.year);
    renderAutoResults();
  }

  async function runSearch() {
    const p = presetBy(auto.preset);
    const key = cacheKey();
    abortSearch();
    const cached = cacheGet(key);
    if (cached) { setResults(cached); return; }
    if (navigator.onLine === false) {
      auto.status = "error"; auto.error = OFFLINE_MSG; auto.offline = true;
      renderAutoResults();
      return;
    }
    auto.status = "loading";
    auto.offline = false;
    auto.retrying = false;
    renderAutoResults();
    const myReq = ++reqSeq;
    const url = `${ENDPOINT}?format=json&query=${encodeURIComponent(buildQuery(p, auto.year))}`;
    for (let attempt = 1; ; attempt++) {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      auto.ctrl = ctrl;
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; if (ctrl) ctrl.abort(); }, TIMEOUT_MS);
      try {
        const res = await fetch(url, {
          headers: { Accept: "application/sparql-results+json" },
          signal: ctrl ? ctrl.signal : undefined,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (!res.ok) { const err = new Error("http"); err.status = res.status; throw err; }
        const text = await res.text();
        if (text.length > 5000000) throw new Error("grande");
        const items = parseResults(JSON.parse(text));
        if (myReq !== reqSeq) return;
        if (timedOut) throw new Error("timeout");
        cacheSet(key, items);
        setResults(items);
        return;
      } catch (e) {
        if (myReq !== reqSeq) return; // busca cancelada ou substituída
        // Uma única nova tentativa para falhas passageiras (502/503/504 ou timeout); nunca para 429 nem offline.
        const transient = timedOut || (e && (e.status === 502 || e.status === 503 || e.status === 504));
        if (!(attempt === 1 && transient && navigator.onLine !== false)) {
          auto.status = "error";
          auto.offline = false;
          if (timedOut) auto.error = "A Wikidata demorou demais para responder. Tente de novo daqui a pouco.";
          else if (e && e.status === 429) auto.error = "Foram muitas buscas seguidas! Espere um minutinho e tente de novo.";
          else if (e && e.status >= 500) auto.error = "A Wikidata está ocupada agora. Tente de novo daqui a pouco.";
          else if (e && e.status) auto.error = `A Wikidata não respondeu direito (erro ${e.status}). Tente de novo.`;
          else if (e instanceof SyntaxError || (e && e.message === "grande")) auto.error = "A resposta veio estranha. Tente de novo daqui a pouco.";
          else { auto.error = OFFLINE_MSG; auto.offline = true; }
          renderAutoResults();
          return;
        }
      } finally {
        clearTimeout(timer);
        if (auto.ctrl === ctrl) auto.ctrl = null;
      }
      // Mantém a tela de carregamento, avisa e espera um pouco antes da segunda (e última) tentativa.
      auto.retrying = true;
      renderAutoResults();
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      if (myReq !== reqSeq) return; // cancelada durante a espera
    }
  }

  /** Itens visíveis conforme a popularidade escolhida (lista já ordenada por sitelinks). */
  function visibleItems() {
    if (auto.popular === "more") return auto.items;
    // "Só os mais famosos" não mostra itens de risco (nem desmarcados).
    const all = auto.items.filter((x) => !x.risk);
    const p = presetBy(auto.preset);
    const n = all.length;
    const above = all.filter((x) => x.sl >= p.famous).length;
    const k = Math.max(Math.min(12, n), Math.min(above, Math.ceil(n * 0.5)));
    return all.slice(0, k);
  }

  function renderAuto() {
    const p = presetBy(auto.preset);
    if (!auto.name) auto.name = p.name(auto.year);
    const card = h("section", { class: "card ed-card", "aria-labelledby": "ed-auto-h" },
      h("div", { class: "ed-auto-head" },
        h("span", { class: "ed-cat-emoji", "aria-hidden": "true", text: p.emoji }),
        h("div", null, h("h2", { id: "ed-auto-h", text: p.title }), h("p", { class: "ed-note", text: p.desc }))));

    if (p.years) {
      const sel = h("select", {
        id: "ed-year", class: "ed-input ed-select",
        onchange: (e) => { auto.year = Number(e.target.value) || p.def; resetResults(); renderAutoResults(); },
      }, p.years.map((y) => h("option", { value: String(y), text: String(y) })));
      sel.value = String(auto.year);
      card.append(h("div", { class: "ed-field" },
        h("label", { for: "ed-year", class: "ed-label", text: p.key === "copa" ? "Qual Copa?" : "Qual ano?" }), sel));
    }

    const seg = h("div", { class: "segmented ed-pop", role: "radiogroup", "aria-label": "Quantos títulos" },
      [["famous", "⭐", "Só os mais famosos"], ["more", "📚", "Mais títulos"]].map(([val, em, label]) => h("button", {
        type: "button", class: "seg", role: "radio", dataset: { pop: val },
        "aria-checked": String(auto.popular === val),
        onclick: () => {
          auto.popular = val;
          seg.querySelectorAll(".seg").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.pop === val)));
          renderAutoResults();
        },
      }, h("span", { class: "seg-emoji", "aria-hidden": "true", text: em }), label)));
    card.append(seg);
    card.append(h("button", { type: "button", id: "ed-search", class: "ed-big ed-primary", onclick: runSearch }, "🔎 Buscar"));
    body.append(card);
    body.append(h("div", { id: "ed-auto-results", class: "ed-auto-results" }));
    renderAutoResults();
  }

  function renderAutoResults() {
    const wrap = document.getElementById("ed-auto-results");
    if (!wrap) return;
    wrap.textContent = "";
    const p = presetBy(auto.preset);
    const btn = document.getElementById("ed-search");
    if (btn) btn.disabled = auto.status === "loading";

    if (auto.status === "loading") {
      wrap.append(h("div", { class: "card ed-card ed-loading", role: "status", "aria-live": "polite" },
        h("span", { class: "ed-spinner", "aria-hidden": "true" }),
        h("span", { text: auto.retrying ? "Tentando de novo…" : "Buscando…" })));
      return;
    }
    if (auto.status === "error") {
      wrap.append(h("div", { class: "card ed-card ed-error", role: "alert" },
        h("p", { text: (auto.offline ? "📡 " : "😕 ") + auto.error }),
        h("button", { type: "button", class: "ed-big ed-primary", onclick: runSearch }, "🔁 Tentar de novo"),
        auto.offline ? h("button", { type: "button", class: "ed-big ed-secondary", onclick: newCategoryDialog }, "✍️ Criar à mão") : null));
      return;
    }
    if (auto.status === "empty") {
      wrap.append(h("div", { class: "card ed-card ed-error", role: "status" },
        h("p", { text: p.years ? "🤔 Não achei nada com esse filtro, tente outro ano." : "🤔 Não achei nada agora. Tente de novo mais tarde." })));
      return;
    }
    if (auto.status !== "done") return;

    const vis = visibleItems();
    if (!vis.length) {
      wrap.append(h("div", { class: "card ed-card ed-error", role: "status" },
        h("p", { text: "🤔 Nenhum título famoso passou pelo filtro infantil. Toque em “📚 Mais títulos” para ver o resto." })));
      return;
    }
    const count = h("p", { class: "ed-count", "aria-live": "polite" });
    const updateCount = () => {
      const sel = vis.filter((x) => x.checked).length;
      count.textContent = `${sel} de ${vis.length} ${vis.length === 1 ? "selecionado" : "selecionados"}`;
    };
    const list = h("ul", { class: "ed-picks" }, vis.map((it) => {
      const cb = h("input", {
        type: "checkbox", checked: !!it.checked,
        onchange: (e) => { it.checked = e.target.checked; updateCount(); },
      });
      return h("li", it.risk ? { class: "ed-pick-risk" } : null, h("label", { class: "ed-pick" }, cb,
        h("span", { text: it.name }),
        it.risk ? h("small", { class: "ed-risk", text: "⚠️ confira" }) : null));
    }));
    const hasRisk = vis.some((x) => x.risk);
    const setAll = (v) => {
      vis.forEach((x) => { x.checked = v; });
      list.querySelectorAll("input[type=checkbox]").forEach((cb) => { cb.checked = v; });
      updateCount();
    };
    updateCount();

    const msg = msgLine();
    const name = textField({ label: "Nome da categoria", value: auto.name, max: L.name });
    name.input.addEventListener("input", () => { auto.name = name.input.value; auto.nameTouched = true; });
    const emoji = emojiField({ value: auto.emoji || p.catEmoji, label: "Emoji da categoria", onChange: (v) => { auto.emoji = v; } });

    function save() {
      const chosen = vis.filter((x) => x.checked);
      if (!chosen.length) { setMsg(msg, "Marque pelo menos uma carta.", "warn"); return; }
      const nm = S.cleanText(name.input.value, L.name) || p.name(auto.year);
      const r = S.createCategory({
        name: nm,
        emoji: emoji.value || p.catEmoji,
        items: chosen.map((x) => [x.name]),
        source: "wikidata",
        meta: { preset: p.key, year: p.years ? auto.year : undefined },
      });
      if (!r.ok) { setMsg(msg, r.error, "warn"); return; }
      // Próxima busca do mesmo preset começa de novo com nome sugerido.
      auto.nameTouched = false;
      go({ name: "cat", id: r.id });
      toast(`✅ “${r.name}” criada com ${plural(chosen.length, "carta", "cartas")}!`, 3500);
      if (r.warn) toast("⚠️ " + r.warn, 4500);
    }

    wrap.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-prev-title" },
      h("h2", { id: "ed-prev-title", text: "👀 Prévia" }),
      h("p", { class: "ed-warn", text: "🧒 Títulos para adultos já ficam de fora. Mesmo assim, confira a lista e desmarque o que não quiser." +
        (hasRisk ? " Os marcados com ⚠️ podem não ser para crianças e vêm desmarcados." : "") }),
      h("div", { class: "ed-toolbar" },
        h("button", { type: "button", class: "ed-chip-btn light", onclick: () => setAll(true) }, "☑️ Marcar todos"),
        h("button", { type: "button", class: "ed-chip-btn light", onclick: () => setAll(false) }, "⬜ Desmarcar todos")),
      count,
      list,
      h("p", { class: "ed-hint", text: "Fonte: Wikidata (dados abertos). Os nomes vêm em português quando existem." })));
    wrap.append(h("section", { class: "card ed-card", "aria-labelledby": "ed-save-title" },
      h("h2", { id: "ed-save-title", text: "💾 Salvar" }),
      name.el, emoji.el, msg,
      h("button", { type: "button", class: "ed-big ed-primary", onclick: save }, "💾 Salvar como categoria")));
  }

  /* =================================================================
   * Compartilhar (link #carta=... e arquivo .json) e importar
   * ================================================================= */
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const MAX_CODE = 400000;          // caracteres do código
  const MAX_JSON_BYTES = 1000000;   // 1 MB descompactado / arquivo

  function friendly(msg) { const e = new Error(msg); e.friendly = true; return e; }
  const errText = (e, fallback) => (e && e.friendly ? e.message : fallback);

  function b64urlFromBytes(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function bytesFromB64url(s) {
    let b = s.replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    const bin = atob(b);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function pipeBytes(bytes, transform, maxOut) {
    const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (maxOut && total > maxOut) { reader.cancel().catch(() => {}); throw friendly("Essas cartas são grandes demais."); }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out;
  }

  /** Código do link: "z" + deflate-raw + base64url, ou "j" + JSON em base64url (sem compressão). */
  async function encodeCategory(c) {
    const payload = { v: 1, n: c.name, e: c.emoji, i: c.items.map((it) => (it[1] ? [it[0], it[1]] : [it[0]])) };
    const raw = enc.encode(JSON.stringify(payload));
    let code = "j" + b64urlFromBytes(raw);
    if (typeof CompressionStream === "function") {
      try {
        const z = "z" + b64urlFromBytes(await pipeBytes(raw, new CompressionStream("deflate-raw")));
        if (z.length < code.length) code = z;
      } catch (e) { /* sem compressão */ }
    }
    return code;
  }

  async function decodeCode(code) {
    code = String(code || "").trim();
    if (!code) throw friendly("Não encontrei o código.");
    if (code.length > MAX_CODE) throw friendly("Esse código é grande demais. Peça o arquivo (.json).");
    const kind = code[0];
    const data = code.slice(1);
    if (!/^[A-Za-z0-9_-]+$/.test(data)) throw friendly("Esse código não parece certo. Confira se copiou o link inteiro.");
    let bytes;
    try { bytes = bytesFromB64url(data); } catch (e) { throw friendly("Esse código não parece certo. Confira se copiou o link inteiro."); }
    if (kind === "z") {
      if (typeof DecompressionStream !== "function") {
        throw friendly("Este navegador é antigo e não consegue abrir esse link. Peça para mandarem o arquivo (.json).");
      }
      try { bytes = await pipeBytes(bytes, new DecompressionStream("deflate-raw"), MAX_JSON_BYTES); }
      catch (e) { throw e && e.friendly ? e : friendly("O link veio cortado ou com defeito. Peça para mandarem de novo (ou o arquivo)."); }
    } else if (kind !== "j") {
      throw friendly("Esse código não é do Adivinha na Testa.");
    }
    if (bytes.length > MAX_JSON_BYTES) throw friendly("Essas cartas são grandes demais.");
    try { return JSON.parse(dec.decode(bytes)); }
    catch (e) { throw friendly("O link veio cortado ou com defeito. Peça para mandarem de novo (ou o arquivo)."); }
  }

  /** Aceita: arquivo {app,v,categorias}, lista de categorias, payload do link {v,n,e,i} ou categoria solta. */
  function categoriesFromAny(obj) {
    let raw = [];
    if (Array.isArray(obj)) raw = obj;
    else if (obj && typeof obj === "object") {
      if (Array.isArray(obj.categorias)) raw = obj.categorias;
      else if (Array.isArray(obj.categories)) raw = obj.categories;
      else if (obj.n != null && Array.isArray(obj.i)) raw = [{ name: obj.n, emoji: obj.e, items: obj.i }];
      else raw = [obj];
    }
    const out = [];
    for (const r of raw.slice(0, L.cats)) {
      const c = S.sanitizeCategory(r, { source: "import" });
      if (c && c.items.length) out.push(c);
    }
    return out;
  }

  /** Texto colado: link com #carta=, código puro, ou JSON do arquivo. */
  async function parsePasted(text) {
    const t = String(text || "").trim();
    if (!t) throw friendly("Cole o link ou o código primeiro.");
    if (t.length > MAX_JSON_BYTES) throw friendly("Esse texto é grande demais.");
    const m = /#carta=([A-Za-z0-9_%-]+)/.exec(t);
    if (m) {
      let code = m[1];
      try { code = decodeURIComponent(code); } catch (e) { /* mantém */ }
      return decodeCode(code);
    }
    if (t[0] === "{" || t[0] === "[") {
      try { return JSON.parse(t); } catch (e) { throw friendly("Esse texto não é um arquivo de cartas válido."); }
    }
    return decodeCode(t.replace(/\s+/g, ""));
  }

  function confirmImport(list) {
    if (!list.length) { infoDialog("Nada para adicionar", "Não encontrei cartas aí. Confira se é um link ou arquivo do Adivinha na Testa."); return; }
    const one = list.length === 1;
    const bodyEls = [];
    if (one) {
      const c = list[0];
      bodyEls.push(h("p", null, "Recebeu uma categoria: ", h("b", { text: `${c.emoji} ${c.name}` }),
        ` (${plural(c.items.length, "carta", "cartas")})`));
      const sample = c.items.slice(0, 6).map((it) => it[0]).join(", ");
      if (sample) bodyEls.push(h("p", { class: "ed-hint", text: "Exemplos: " + sample + (c.items.length > 6 ? "…" : "") }));
    } else {
      bodyEls.push(h("p", { text: `Recebeu ${list.length} categorias:` }));
      bodyEls.push(h("ul", { class: "ed-import-list" },
        list.slice(0, 12).map((c) => h("li", { text: `${c.emoji} ${c.name} (${plural(c.items.length, "carta", "cartas")})` })),
        list.length > 12 ? h("li", { text: `… e mais ${list.length - 12}` }) : null));
    }
    bodyEls.push(h("p", { text: "Adicionar às minhas cartas?" }));
    openDialog({
      title: "📬 Cartas recebidas",
      body: bodyEls,
      actions: [
        { label: one ? "✅ Adicionar" : "✅ Adicionar todas", cls: "big-btn", onClick: () => doImport(list) },
        { label: "Agora não", cls: "mid-btn" },
      ],
    });
  }

  function doImport(list) {
    let added = 0, lastId = null, error = "", warn = "";
    for (const c of list) {
      const r = S.createCategory({ name: c.name, emoji: c.emoji, items: c.items, source: "import" });
      if (r.ok) { added++; lastId = r.id; if (r.warn) warn = r.warn; } else { error = r.error; break; }
    }
    closeDialog();
    if (!added) { infoDialog("Não deu para adicionar", error || "Tente de novo."); return; }
    const skipped = list.length - added;
    toast(`✅ ${plural(added, "categoria adicionada", "categorias adicionadas")}!` +
      (skipped ? ` (${skipped} não ${skipped === 1 ? "coube" : "couberam"}: ${error})` : " Já está escolhida no jogo ⭐"), 4500);
    if (warn) setTimeout(() => toast("⚠️ " + warn, 4500), 4600);
    if (G.current() === "editor") {
      if (added === 1 && lastId) go({ name: "cat", id: lastId }); else go({ name: "list" });
    }
  }

  function importFile(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_JSON_BYTES) { infoDialog("Arquivo grande demais", "Esse arquivo é grande demais para ser de cartas."); return; }
    const reader = new FileReader();
    reader.onerror = () => infoDialog("Não deu para ler", "Não consegui abrir esse arquivo. Tente de novo.");
    reader.onload = () => {
      let obj;
      try { obj = JSON.parse(String(reader.result || "")); }
      catch (e) { infoDialog("Arquivo inválido", "Esse arquivo não é de cartas do Adivinha na Testa (precisa ser .json)."); return; }
      confirmImport(categoriesFromAny(obj));
    };
    reader.readAsText(file);
  }

  function pasteCodeDialog() {
    const msg = msgLine();
    const id = uid("code");
    const ta = h("textarea", {
      id, class: "ed-input ed-textarea", rows: "5", maxlength: String(MAX_JSON_BYTES),
      placeholder: "Cole aqui o link (…#carta=…) ou o código", autocomplete: "off", spellcheck: "false",
    });
    const go2 = async () => {
      setMsg(msg, "Abrindo…");
      try {
        const obj = await parsePasted(ta.value);
        const list = categoriesFromAny(obj);
        if (!list.length) { setMsg(msg, "Não encontrei cartas nesse código.", "warn"); return; }
        confirmImport(list);
      } catch (e) {
        setMsg(msg, errText(e, "Não consegui abrir esse código. Confira se copiou tudo."), "warn");
      }
    };
    openDialog({
      title: "📋 Colar código ou link",
      body: [h("label", { for: id, class: "ed-label", text: "Link ou código que recebeu" }), ta, msg],
      actions: [
        { label: "📬 Abrir", cls: "big-btn", onClick: go2 },
        { label: "Cancelar", cls: "mid-btn" },
      ],
    });
  }

  function slug(s) {
    let t = String(s || "");
    try { t = t.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) { /* ignorado */ }
    return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "categoria";
  }

  function exportObject(cats) {
    return {
      app: "adivinha-na-testa",
      v: 1,
      categorias: cats.map((c) => ({ name: c.name, emoji: c.emoji, items: c.items.map((it) => (it[1] ? [it[0], it[1]] : [it[0]])) })),
    };
  }

  function downloadJSON(filename, obj) {
    try {
      const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = h("a", { href: url, download: filename, style: "display:none" });
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 5000);
      toast("💾 Arquivo pronto: " + filename, 3500);
    } catch (e) {
      infoDialog("Não deu para baixar", "Este aparelho não deixou salvar o arquivo. Tente “Copiar link”.");
    }
  }

  async function copyText(text, box) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* tenta o jeito antigo */ }
    try {
      box.hidden = false;
      box.focus();
      box.select();
      box.setSelectionRange(0, text.length);
      if (document.execCommand && document.execCommand("copy")) return true;
    } catch (e) { /* ignorado */ }
    return false;
  }

  function shareDialog(c) {
    if (!c) return;
    if (!c.items.length) { toast("Coloque cartas antes de compartilhar ✍️"); return; }
    const status = h("p", { class: "ed-msg", role: "status", "aria-live": "polite", text: "Preparando o link…" });
    const box = h("textarea", {
      class: "ed-input ed-linkbox", readonly: true, rows: "3", hidden: true, "aria-label": "Link da categoria",
      spellcheck: "false",
    });
    box.addEventListener("focus", () => { try { box.select(); } catch (e) { /* ignorado */ } });
    let url = "";
    const canShare = typeof navigator.share === "function";
    const btnShare = canShare ? h("button", {
      type: "button", class: "ed-big ed-primary", disabled: true,
      onclick: async () => {
        try {
          await navigator.share({ title: "Adivinha na Testa!", text: `Cartas “${c.name}” para o Adivinha na Testa!`, url });
        } catch (e) {
          if (e && e.name === "AbortError") return;
          const ok = await copyText(url, box);
          setMsg(status, ok ? "🔗 Link copiado! Cole na conversa da família." : "Não consegui copiar sozinho: toque e segure no link abaixo para copiar.", ok ? "ok" : "warn");
          box.hidden = false;
        }
      },
    }, "📲 Enviar link") : null;
    const btnCopy = h("button", {
      type: "button", class: "ed-big " + (canShare ? "ed-secondary" : "ed-primary"), disabled: true,
      onclick: async () => {
        const ok = await copyText(url, box);
        if (ok) setMsg(status, "🔗 Link copiado! Cole na conversa da família.", "ok");
        else { box.hidden = false; setMsg(status, "Não consegui copiar sozinho: toque e segure no link abaixo para copiar.", "warn"); }
      },
    }, "🔗 Copiar link");
    const btnFile = h("button", {
      type: "button", class: "ed-big ed-secondary",
      onclick: () => downloadJSON(`cartas-${slug(c.name)}.json`, exportObject([c])),
    }, "💾 Baixar arquivo");

    const token = openDialog({
      title: "📤 Compartilhar",
      body: [
        h("p", null, h("b", { text: `${c.emoji} ${c.name}` }), ` (${plural(c.items.length, "carta", "cartas")})`),
        h("div", { class: "ed-share-btns" }, btnShare, btnCopy, btnFile),
        status, box,
      ],
      actions: [{ label: "Fechar", cls: "mid-btn" }],
    });

    encodeCategory(c).then((code) => {
      if (token !== dlgToken) return; // diálogo fechado/trocado
      const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : location.href.split("#")[0];
      url = base + "#carta=" + code;
      box.value = url;
      if (btnShare) btnShare.disabled = false;
      btnCopy.disabled = false;
      if (url.length > 2000) {
        setMsg(status, `⚠️ O link ficou grande (${url.length} caracteres) e alguns aplicativos podem cortar. Se não abrir do outro lado, use “Baixar arquivo”.`, "warn");
      } else {
        setMsg(status, "Pronto! Quem abrir o link pode adicionar esta categoria no jogo.", "ok");
      }
    }).catch(() => {
      if (token !== dlgToken) return;
      setMsg(status, "Não consegui criar o link. Use “Baixar arquivo”.", "warn");
    });
  }

  /* ---------- Link recebido: #carta=... ---------- */
  function checkHash() {
    const m = /^#carta=([^&]*)/.exec(location.hash || "");
    if (!m) return;
    let code = m[1];
    try { code = decodeURIComponent(code); } catch (e) { /* mantém */ }
    try { history.replaceState(history.state, "", location.pathname + location.search); }
    catch (e) { try { location.hash = ""; } catch (e2) { /* ignorado */ } }
    decodeCode(code)
      .then((obj) => confirmImport(categoriesFromAny(obj)))
      .catch((e) => infoDialog("Não deu para abrir o link", errText(e, "O link veio com defeito. Peça para mandarem de novo (ou o arquivo).")));
  }

  /* =================================================================
   * Início
   * ================================================================= */
  $("#ed-back").addEventListener("click", back);
  const entry = $("#btn-editor");
  if (entry) {
    entry.addEventListener("click", openEditor);
    entry.hidden = false;
  }
  window.addEventListener("hashchange", checkHash);
  checkHash();
})();
