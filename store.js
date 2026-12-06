/* Adivinha na Testa! — "Minhas cartas": categorias criadas pelo usuário.
 * Guarda as categorias próprias no localStorage e devolve "todas as categorias"
 * (padrão do jogo + próprias) para o resto do app. Nunca altera window.HEADSUP_DATA.
 * Tudo é tolerante a localStorage indisponível, cheio ou corrompido.
 */
(function () {
  "use strict";

  const KEY = "adivinha-testa-custom-v1";
  const LIMITS = { cats: 60, items: 500, name: 40, word: 60 };
  const DEFAULTS = Array.isArray(window.HEADSUP_DATA) ? window.HEADSUP_DATA : [];
  const SOURCES = ["manual", "wikidata", "import"];

  /* ---------- Sanitização (texto puro, nada de HTML) ---------- */
  function cleanText(value, max) {
    if (typeof value !== "string" && typeof value !== "number") return "";
    let s = String(value);
    if (s.length > 4000) s = s.slice(0, 4000);
    // S\u00f3 tira o que parece tag HTML de verdade (<b>, </b>, <img ...>, <!-- -->).
    // "<" e ">" soltos ficam ("Eu <3 vov\u00f3"): tudo \u00e9 mostrado com textContent, ent\u00e3o n\u00e3o executa.
    s = s
      .replace(/<\/?[A-Za-z][^<>]*>/g, " ")           // <tag ...> e </tag>
      .replace(/<![^<>]*>/g, " ")                     // <!-- coment\u00e1rio --> / <!doctype>
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ") // controles
      .replace(/\s+/g, " ")
      .trim();
    try { s = s.normalize("NFC"); } catch (e) { /* ignorado */ }
    if (max && s.length > max) s = cutAt(s, max).trim();
    return s;
  }

  /** Corta sem quebrar um par surrogate (emoji no fim). */
  function cutAt(s, max) {
    let out = s.slice(0, max);
    const last = out.charCodeAt(out.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);
    return out;
  }

  /** Um único emoji (primeiro "grafema"); vazio se não houver. */
  function cleanEmoji(value) {
    let s = cleanText(value, 40).replace(/\s+/g, "");
    if (!s) return "";
    try {
      if (window.Intl && Intl.Segmenter) {
        const seg = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });
        const first = seg.segment(s)[Symbol.iterator]().next().value;
        s = first ? first.segment : "";
      }
    } catch (e) { /* ignorado */ }
    return cutAt(s, 16);
  }

  const wordKey = (s) => {
    let k = String(s || "").trim().replace(/\s+/g, " ");
    try { k = k.toLocaleLowerCase("pt-BR"); } catch (e) { k = k.toLowerCase(); }
    return k;
  };

  /** Limpa uma lista de itens: [[nome, emoji?]] ou ["nome"]. Remove vazios/duplicados. */
  function cleanItems(raw, max) {
    const out = [];
    const seen = new Set();
    let dupes = 0, invalid = 0, over = 0;
    if (!Array.isArray(raw)) return { items: out, dupes, invalid, over };
    for (const it of raw) {
      let name = "", emoji = "";
      if (Array.isArray(it)) { name = it[0]; emoji = it[1]; }
      else if (typeof it === "string") name = it;
      else if (it && typeof it === "object") { name = it.name || it.n; emoji = it.emoji || it.e; }
      name = cleanText(name, LIMITS.word);
      emoji = cleanEmoji(emoji);
      if (!name) { invalid++; continue; }
      const k = wordKey(name);
      if (seen.has(k)) { dupes++; continue; }
      if (out.length >= (max || LIMITS.items)) { over++; continue; }
      seen.add(k);
      out.push(emoji ? [name, emoji] : [name]);
    }
    return { items: out, dupes, invalid, over };
  }

  /** Valida/normaliza uma categoria vinda do armazenamento, de um arquivo ou de um link. */
  function sanitizeCategory(raw, opts) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const name = cleanText(raw.name != null ? raw.name : (raw.nome != null ? raw.nome : raw.n), LIMITS.name);
    if (!name) return null;
    const emoji = cleanEmoji(raw.emoji != null ? raw.emoji : raw.e) || "⭐";
    const items = cleanItems(raw.items || raw.itens || raw.i || [], LIMITS.items).items;
    const cat = {
      id: opts && opts.keepId && typeof raw.id === "string" && /^c_[a-z0-9_]{3,40}$/i.test(raw.id) ? raw.id : newId(),
      name,
      emoji,
      items,
      source: SOURCES.includes(raw.source) ? raw.source : (opts && opts.source) || "manual",
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    };
    if (raw.meta && typeof raw.meta === "object") {
      const preset = cleanText(raw.meta.preset, 20);
      const year = Number(raw.meta.year);
      if (preset) cat.meta = { preset };
      if (preset && Number.isInteger(year) && year > 1800 && year < 3000) cat.meta.year = year;
    }
    return cat;
  }

  let idSeq = 0;
  function newId() {
    idSeq = (idSeq + 1) % 1296;
    return "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + idSeq.toString(36);
  }

  /* ---------- Cores derivadas do id ---------- */
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function colorsFor(id) {
    const h = hashStr(String(id)) % 360;
    return [`hsl(${h}, 78%, 56%)`, `hsl(${(h + 45) % 360}, 82%, 46%)`];
  }

  /* ---------- Armazenamento ---------- */
  let persistent = true;     // localStorage funciona?
  let loadProblem = "";      // aviso para mostrar no editor
  let cats = [];

  function probeStorage() {
    try {
      const k = KEY + "-teste";
      localStorage.setItem(k, "1");
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  function load() {
    persistent = probeStorage();
    if (!persistent) {
      loadProblem = "Não consigo guardar no aparelho agora (modo privado?). Suas cartas valem só até fechar o jogo.";
      // Mesmo assim tenta ler o que houver.
    }
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw == null) { cats = []; return; }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = undefined; }
    if (!Array.isArray(parsed)) {
      cats = [];
      loadProblem = "As cartas salvas estavam com defeito e não puderam ser lidas. Guardei uma cópia e comecei do zero.";
      try { localStorage.setItem(KEY + "-corrompido", raw.slice(0, 2000000)); } catch (e) { /* ignorado */ }
      return;
    }
    const ids = new Set();
    cats = [];
    for (const c of parsed.slice(0, LIMITS.cats)) {
      const s = sanitizeCategory(c, { keepId: true });
      if (!s) continue;
      if (ids.has(s.id)) s.id = newId();
      ids.add(s.id);
      cats.push(s);
    }
  }

  /** Tenta gravar. Se falhar por falta de espaço, desfaz a mudança. */
  function commit(next, detail) {
    if (persistent) {
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch (e) {
        if (probeStorage()) {
          return { ok: false, error: "Sem espaço para guardar mais cartas neste aparelho. Apague alguma categoria e tente de novo." };
        }
        persistent = false;
        loadProblem = "Não consigo guardar no aparelho agora. Suas cartas valem só até fechar o jogo.";
      }
    }
    cats = next;
    allCache = null;
    emit(detail || {});
    return { ok: true, warn: persistent ? "" : loadProblem };
  }

  const clone = (v) => JSON.parse(JSON.stringify(v));

  /* ---------- Eventos ---------- */
  const listeners = [];
  function onChange(fn) { if (typeof fn === "function") listeners.push(fn); }
  function emit(detail) {
    for (const fn of listeners) {
      try { fn(detail); } catch (e) { /* um ouvinte com erro não pode quebrar os outros */ }
    }
  }

  /* ---------- Consultas ---------- */
  let allCache = null;
  function getAllCategories() {
    if (allCache) return allCache;
    const mine = cats.map((c) => ({
      id: c.id,
      name: c.name,
      emoji: c.emoji,
      colors: colorsFor(c.id),
      items: c.items.map((it) => [it[0], it[1] || ""]),
      custom: true,
    }));
    allCache = DEFAULTS.concat(mine);
    return allCache;
  }
  const getCustom = () => clone(cats);
  const getCategory = (id) => { const c = cats.find((x) => x.id === id); return c ? clone(c) : null; };

  function nameTaken(name, exceptId) {
    const k = wordKey(name);
    return cats.some((c) => c.id !== exceptId && wordKey(c.name) === k) ||
      DEFAULTS.some((c) => wordKey(c.name) === k);
  }
  /** "Filmes" → "Filmes (2)" se já existir. */
  function uniqueName(name, exceptId) {
    const base = cleanText(name, LIMITS.name) || "Minha categoria";
    if (!nameTaken(base, exceptId)) return base;
    for (let n = 2; n < 1000; n++) {
      const suf = ` (${n})`;
      const cand = cutAt(base, LIMITS.name - suf.length).trim() + suf;
      if (!nameTaken(cand, exceptId)) return cand;
    }
    return base;
  }

  /* ---------- Alterações ---------- */
  function createCategory(data) {
    if (cats.length >= LIMITS.cats) {
      return { ok: false, error: `Você já tem ${LIMITS.cats} categorias (o máximo). Apague alguma para criar outra.` };
    }
    const name = cleanText(data && data.name, LIMITS.name);
    if (!name) return { ok: false, error: "Escreva um nome para a categoria." };
    const cat = sanitizeCategory({
      name: uniqueName(name),
      emoji: data.emoji,
      items: data.items || [],
      source: data.source,
      meta: data.meta,
    });
    if (!cat) return { ok: false, error: "Não deu para criar essa categoria." };
    const res = commit(cats.concat([cat]), { type: "add", id: cat.id });
    if (res.ok) res.id = cat.id;
    res.name = cat.name;
    return res;
  }

  function updateCategory(id, patch) {
    const i = cats.findIndex((c) => c.id === id);
    if (i < 0) return { ok: false, error: "Categoria não encontrada." };
    const next = cats.slice();
    const c = Object.assign({}, next[i]);
    if (patch.name != null) {
      const name = cleanText(patch.name, LIMITS.name);
      if (!name) return { ok: false, error: "Escreva um nome para a categoria." };
      c.name = uniqueName(name, id);
    }
    if (patch.emoji != null) c.emoji = cleanEmoji(patch.emoji) || c.emoji;
    next[i] = c;
    const res = commit(next, { type: "update", id });
    res.name = c.name;
    return res;
  }

  function deleteCategory(id) {
    if (!cats.some((c) => c.id === id)) return { ok: false, error: "Categoria não encontrada." };
    return commit(cats.filter((c) => c.id !== id), { type: "remove", id });
  }

  /** Adiciona palavras; devolve quantas entraram, repetidas e as que não couberam. */
  function addItems(id, list) {
    const i = cats.findIndex((c) => c.id === id);
    if (i < 0) return { ok: false, error: "Categoria não encontrada." };
    const c = Object.assign({}, cats[i]);
    const seen = new Set(c.items.map((it) => wordKey(it[0])));
    const cleaned = cleanItems(list, 100000);
    let added = 0, dupes = cleaned.dupes, over = 0;
    const items = c.items.slice();
    for (const it of cleaned.items) {
      const k = wordKey(it[0]);
      if (seen.has(k)) { dupes++; continue; }
      if (items.length >= LIMITS.items) { over++; continue; }
      seen.add(k);
      items.push(it);
      added++;
    }
    if (!added) return { ok: true, added, dupes, over, invalid: cleaned.invalid };
    c.items = items;
    const next = cats.slice();
    next[i] = c;
    const res = commit(next, { type: "update", id });
    return Object.assign(res, { added: res.ok ? added : 0, dupes, over, invalid: cleaned.invalid });
  }

  function setItem(id, index, name, emoji) {
    const i = cats.findIndex((c) => c.id === id);
    if (i < 0) return { ok: false, error: "Categoria não encontrada." };
    const c = Object.assign({}, cats[i]);
    if (!c.items[index]) return { ok: false, error: "Carta não encontrada." };
    const nm = cleanText(name, LIMITS.word);
    if (!nm) return { ok: false, error: "Escreva a palavra." };
    const k = wordKey(nm);
    if (c.items.some((it, j) => j !== index && wordKey(it[0]) === k)) {
      return { ok: false, error: "Essa palavra já está na lista." };
    }
    const em = cleanEmoji(emoji);
    c.items = c.items.slice();
    c.items[index] = em ? [nm, em] : [nm];
    const next = cats.slice();
    next[i] = c;
    return commit(next, { type: "update", id });
  }

  function removeItem(id, index) {
    const i = cats.findIndex((c) => c.id === id);
    if (i < 0) return { ok: false, error: "Categoria não encontrada." };
    const c = Object.assign({}, cats[i]);
    c.items = c.items.filter((_, j) => j !== index);
    const next = cats.slice();
    next[i] = c;
    return commit(next, { type: "update", id });
  }

  load();

  window.HeadsUpStore = {
    KEY,
    LIMITS,
    getAllCategories,
    getCustom,
    getCategory,
    createCategory,
    updateCategory,
    deleteCategory,
    addItems,
    setItem,
    removeItem,
    uniqueName,
    sanitizeCategory,
    cleanText,
    cleanEmoji,
    cleanItems,
    colorsFor,
    onChange,
    isPersistent: () => persistent,
    problem: () => loadProblem,
    count: () => cats.length,
  };
})();
