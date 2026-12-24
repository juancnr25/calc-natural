/* Cuadernillo de apuntes v5 · vanilla JS, offline-first, Supabase por usuario */
(() => {
"use strict";
const VERSION = "5.0.0";
const CFG = window.CUAD_CONFIG || {};
const LS = { state:"cuad_state_v4", session:"cuad_session_v4", prefs:"cuad_prefs_v4",
             legacy:"libreta_auditoria_v1", legacyCfg:"cuadernillo_sync_cfg", legacyHap:"cuadernillo_hap" };

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const safeId = v => String(v ?? "").replace(/[^\w.:-]/g, "").slice(0, 80); // ids que llegan de archivos importados
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const narrow = () => matchMedia("(max-width:699px)").matches;
const NATIVE = window.AndroidCuad || null; // puente del APK Android

/* ---------- fechas (siempre locales, YYYY-MM-DD) ---------- */
const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const DOWS = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const tsToYmd = ts => ts ? ymd(new Date(ts)) : "";
const ymdToTs = s => s ? parseYmd(s).getTime() : null;
const pretty = s => { if (!s) return "—"; const [y, m, d] = s.split("-"); return `${d}/${m}/${y}`; };
const short = s => { const d = parseYmd(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}`; };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 86400000);
const monday = s => { const d = parseYmd(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return ymd(d); };
const timeStr = ts => new Date(ts).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
const REC = { d: "Diaria", l: "Días laborables", w: "Semanal", m: "Mensual" };

/* ---------- íconos ---------- */
const I = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  sol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12"/><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  kpi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  subs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4h16v12l-4 4H4z"/><path d="M8 9h8M8 13h5"/></svg>'
};

/* ---------- preferencias ---------- */
const prefs = Object.assign({ hap: true, smart: true, view: "hoy", filter: "all", calMode: "month", kpiScope: "nb",
  push: false, pushHour: 7, url: "", key: "", lastPrio: "media" }, lsGet(LS.prefs, {}));
(() => { // herencia de versiones anteriores
  const lh = lsGet(LS.legacyHap, null); if (lh === false && !localStorage.getItem(LS.prefs)) prefs.hap = false;
  const lc = lsGet(LS.legacyCfg, null);
  if (lc && !CFG.supabaseUrl && !prefs.url) { prefs.url = lc.url || ""; prefs.key = lc.key || ""; }
})();
const savePrefs = () => lsSet(LS.prefs, prefs);

/* ---------- estado ---------- */
function emptyState() {
  const id = uid();
  return { v: 4, nbs: { [id]: { id, name: "Cuadernillo de apuntes", created: now(), updated: now(), deleted: false, auto: true } },
           items: {}, active: id, dirty: {}, cursor: null, lastSnapDay: null, owner: null, photoDel: [] };
}
function normItem(it) {
  return {
    id: it.id, nb: it.nb, text: String(it.text || "").trim(),
    prio: ["alta", "media", "baja"].includes(it.prio) ? it.prio : "media",
    due: it.due || null, done: !!it.done, doneAt: it.done ? (it.doneAt || null) : null,
    created: it.created || now(), updated: it.updated || now(), deleted: !!it.deleted,
    resp: String(it.resp || ""), area: String(it.area || ""), obs: String(it.obs || ""),
    time: it.due && /^([01]\d|2[0-3]):[0-5]\d$/.test(it.time || "") ? it.time : null, recDay: it.recDay >= 1 && it.recDay <= 31 ? +it.recDay : null,
    subs: Array.isArray(it.subs) ? it.subs.map(x => ({ id: safeId(x.id) || uid(), t: String(x.t || ""), d: !!x.d })) : [],
    rec: REC[it.rec] ? it.rec : null, recNext: it.recNext || null,
    photo: it.photo && (it.photo.path || it.photo.pending) ? { path: it.photo.path || null, v: it.photo.v || 0, pending: !!it.photo.pending } : null
  };
}
function fromLegacy(old) {
  const s = { v: 4, nbs: {}, items: {}, active: null, dirty: {}, cursor: null, lastSnapDay: null, owner: null, photoDel: [] };
  const base = old.updated || now();
  old.lists.forEach(l => {
    const nid = l.id || uid();
    s.nbs[nid] = { id: nid, name: l.name || "Cuaderno", created: l.created || base, updated: base, deleted: false };
    s.dirty[nid] = "nb";
    (l.items || []).forEach(it => {
      const id = it.id || uid();
      s.items[id] = normItem({ ...it, id, nb: nid, updated: base });
      s.dirty[id] = "item";
    });
  });
  s.active = old.active && s.nbs[old.active] ? old.active : Object.keys(s.nbs)[0];
  return s;
}
function loadState() {
  const s = lsGet(LS.state, null);
  if (s && s.v === 4) { s.photoDel = s.photoDel || []; s.dirty = s.dirty || {}; return s; }
  const old = lsGet(LS.legacy, null);
  if (old && Array.isArray(old.lists) && old.lists.length) {
    const m = fromLegacy(old);
    setTimeout(() => toast(`Migré ${Object.keys(m.items).length} actividades de la versión anterior`), 900);
    return m;
  }
  return emptyState();
}
const HUERFANO = !localStorage.getItem(LS.state) && !localStorage.getItem(LS.legacy);
let S = loadState();

const nbList = () => Object.values(S.nbs).filter(n => !n.deleted).sort((a, b) => a.created - b.created);
function curNb() {
  let n = S.nbs[S.active];
  if (!n || n.deleted) {
    n = nbList()[0];
    if (!n) { const e = emptyState(); n = Object.values(e.nbs)[0]; S.nbs[n.id] = n; }
    S.active = n.id;
  }
  return n;
}
const itemsOf = nbId => Object.values(S.items).filter(i => !i.deleted && i.nb === nbId);
const esRegistro = i => i.id.startsWith("turno-") && !i.id.startsWith("turno-m-"); // prácticas, lecciones, bloques: salen siempre "a tiempo" e inflarían los indicadores
const workItems = () => allItems().filter(i => !esRegistro(i));
const allItems = () => { const live = new Set(nbList().map(n => n.id)); return Object.values(S.items).filter(i => !i.deleted && live.has(i.nb)); };

/* Cada escritura deja una marca. Si otra pestaña escribió después, se combinan sus cambios antes de guardar. */
const REV = "cuad_rev";
let rev = (() => { try { return localStorage.getItem(REV); } catch (e) { return null; } })(), espejoT = null;
function mezclaLocal(o) {
  if (!o || o.v !== 4) return false;
  let ch = false;
  for (const k of ["nbs", "items"]) for (const id in o[k] || {}) {
    const a = S[k][id], b = o[k][id];
    if (!a || (b.updated || 0) > (a.updated || 0)) { S[k][id] = b; if (o.dirty?.[id]) S.dirty[id] = o.dirty[id]; ch = true; }
  }
  if (o.photoDel?.length) S.photoDel = [...new Set([...S.photoDel, ...o.photoDel])];
  if (o.owner && !S.owner) S.owner = o.owner;
  return ch;
}
function persist() {
  let otra = null; try { otra = localStorage.getItem(REV); } catch (e) {}
  if (otra !== rev && otra) mezclaLocal(lsGet(LS.state, null));
  if (lsSet(LS.state, S)) { rev = uid(); try { localStorage.setItem(REV, rev); } catch (e) {} }
  else toast("Memoria del equipo llena: exporta un respaldo");
  clearTimeout(espejoT); espejoT = setTimeout(() => idbPut("__estado", { s: JSON.stringify(S), at: now() }).catch(() => {}), 1500);
}
window.addEventListener("storage", e => {
  if (e.key === LS.state && e.newValue) { let o = null; try { o = JSON.parse(e.newValue); } catch (x) {} try { rev = localStorage.getItem(REV); } catch (x) {} if (mezclaLocal(o)) renderAll(); }
  else if (e.key === LS.session) { session = lsGet(LS.session, null); if (sheetKind === "settings") renderSettings(); sync(); }
});
async function rescate() { // el navegador borró el almacén principal, pero la copia interna sigue
  if (allItems().length || !HUERFANO) return;
  const c = await idbGet("__estado").catch(() => null); if (!c?.s) return;
  let o; try { o = JSON.parse(c.s); } catch (e) { return; }
  if (o.v !== 4 || !Object.values(o.items).some(i => !i.deleted)) return;
  const auto = S.active; o.photoDel = o.photoDel || []; S = o; if (S.nbs[auto]?.auto) delete S.nbs[auto];
  persist(); renderAll(); toast("Recuperé tus actividades de la copia interna");
}
function touch(rec, kind) { rec.updated = Math.max(now(), (rec.updated || 0) + 1); S.dirty[rec.id] = kind; }
function pruneAutoNbs() {
  let n = 0;
  for (const nb of Object.values(S.nbs)) {
    if (nb.auto && !itemsOf(nb.id).length && nbList().some(x => x.id !== nb.id)) { delete S.nbs[nb.id]; delete S.dirty[nb.id]; n++; }
  }
  return n > 0;
}
function markNbUsed(nbId) { const nb = S.nbs[nbId]; if (nb && nb.auto) { nb.auto = false; touch(nb, "nb"); } }
function commit() { persist(); renderAll(); schedulePush(); }

/* ---------- reglas de negocio ---------- */
const stOf = (it, t = today()) => it.done ? "done" : (it.due && it.due < t) ? "over" : it.due === t ? "today" : "pend";
const onTime = it => (!it.done || !it.due || !it.doneAt) ? null : tsToYmd(it.doneAt) <= it.due;
const lateDays = it => (!it.done || !it.due || !it.doneAt) ? 0 : Math.max(0, diffDays(tsToYmd(it.doneAt), it.due));
/* Siguiente fecha posterior a la tentativa y al día en que se cerró: una tarea atrasada no renace vencida. */
function nextDue(due, rec, day, cerrada) {
  const base = due || today(), piso = cerrada && cerrada > base ? cerrada : base;
  let d = pasoRec(base, rec, day); while (d && d <= piso) d = pasoRec(d, rec, day);
  return d;
}
function pasoRec(base, rec, dia) {
  if (rec === "d") return addDays(base, 1);
  if (rec === "w") return addDays(base, 7);
  if (rec === "l") { let d = addDays(base, 1); while ([0, 6].includes(parseYmd(d).getDay())) d = addDays(d, 1); return d; }
  if (rec === "m") { const d = parseYmd(base), day = dia || d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ymd(d); }
  return null;
}
function setDone(it, done, dateStr) {
  it.done = done; it.doneAt = done ? (dateStr ? ymdToTs(dateStr) : now()) : null; touch(it, "item");
  if (done && it.rec) {
    const nx = it.recNext && S.items[it.recNext];
    if (!nx || nx.deleted) {
      const n = normItem({ ...it, id: uid(), done: false, doneAt: null, due: nextDue(it.due, it.rec, it.recDay, tsToYmd(it.doneAt)), created: now(),
        recDay: it.rec === "m" ? it.recDay || parseYmd(it.due || today()).getDate() : null,
        photo: null, recNext: null, obs: "", subs: it.subs.map(s => ({ id: uid(), t: s.t, d: false })) });
      S.items[n.id] = n; touch(n, "item"); it.recNext = n.id;
      toast(`Siguiente repetición creada: ${pretty(n.due)}`);
    }
  } else if (!done && it.recNext) { // se marcó por error: quita la repetición si nadie la tocó
    const nx = S.items[it.recNext];
    if (nx && !nx.deleted && !nx.done && nx.updated - nx.created < 60) { nx.deleted = true; touch(nx, "item"); }
    if (!nx || nx.deleted) it.recNext = null;
  }
}
function toggle(id) {
  const it = S.items[id]; if (!it) return;
  setDone(it, !it.done);
  buzz(it.done ? "ok" : "tap");
  commit();
}
function delItem(id) {
  const it = S.items[id]; if (!it) return;
  it.deleted = true; touch(it, "item"); buzz("warn"); commit();
  toast("Actividad eliminada", { label: "Deshacer", fn: () => { const x = S.items[id]; if (!x) return; x.deleted = false; touch(x, "item"); commit(); } });
}
function addItem(fields) {
  const nb = fields.nb || curNb().id;
  const it = normItem({ id: uid(), nb, created: now(), ...fields });
  S.items[it.id] = it; touch(it, "item"); markNbUsed(nb);
  return it;
}

/* ---------- hápticos (Android: vibrate · iPhone iOS 18+: switch nativo) ---------- */
function iosTick() {
  try {
    const lb = document.createElement("label"); lb.ariaHidden = "true"; lb.style.display = "none";
    const inp = document.createElement("input"); inp.type = "checkbox"; inp.setAttribute("switch", "");
    lb.appendChild(inp); document.head.appendChild(lb); lb.click(); document.head.removeChild(lb);
  } catch (e) {}
}
function buzz(kind = "tap") {
  if (!prefs.hap) return;
  const pat = { tap: 10, type: 4, ok: [12, 50, 22], warn: [28, 40, 28] }[kind] || 10;
  if ("vibrate" in navigator) { try { navigator.vibrate(pat); } catch (e) {} }
  else if (isIOS && kind !== "type") iosTick();
}
document.addEventListener("pointerdown", e => {
  if (e.target.closest("button,.sw,[data-a],select,.chip,.nb")) buzz("tap");
}, { capture: true, passive: true });
document.addEventListener("input", e => { if (e.target.matches("input,textarea")) buzz("type"); }, true);

/* ---------- toast y diálogos ---------- */
let toastT;
function toast(msg, action, ms) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button>${esc(action.label)}</button>` : "");
  if (action) t.querySelector("button").onclick = () => { action.fn(); t.classList.remove("show"); };
  t.classList.add("show"); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), ms || (action ? 5200 : 2600));
}
let dlgResolve = null;
function dialog({ title, msg = "", input = null, buttons, col = false }) {
  return new Promise(res => {
    if (dlgResolve) dlgResolve(null);
    dlgResolve = res;
    const d = $("#dlg");
    d.innerHTML = `<h3>${esc(title)}</h3>${msg ? `<p>${esc(msg)}</p>` : ""}` +
      (input ? `<input class="fi" id="dlgIn" type="${input.type || "text"}" value="${esc(input.value || "")}" placeholder="${esc(input.placeholder || "")}" enterkeyhint="done">` : "") +
      `<div class="btns ${col ? "col" : ""}">${buttons.map((b, i) => `<button class="btn ${b.kind || "gh"}" data-i="${i}">${esc(b.label)}</button>`).join("")}</div>`;
    const finish = v => { $("#dlgBg").classList.remove("open"); const r = dlgResolve; dlgResolve = null; if (r) r(v); };
    d.querySelectorAll("[data-i]").forEach(b => b.onclick = () => {
      const v = buttons[+b.dataset.i].value;
      finish(v === "__input" ? $("#dlgIn").value.trim() : v);
    });
    const inp = $("#dlgIn");
    if (inp) inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); finish(inp.value.trim()); } };
    $("#dlgBg").onclick = e => { if (e.target.id === "dlgBg") finish(null); };
    $("#dlgBg").classList.add("open");
    setTimeout(() => inp ? inp.focus() : d.querySelector(".btn:last-child")?.focus(), 40);
  });
}
const confirmDlg = (title, msg, ok = "Aceptar", danger = false) =>
  dialog({ title, msg, buttons: [{ label: "Cancelar", value: false }, { label: ok, value: true, kind: danger ? "dg" : "am" }] });
const promptDlg = (title, msg, value = "", placeholder = "") =>
  dialog({ title, msg, input: { value, placeholder }, buttons: [{ label: "Cancelar", value: null }, { label: "Aceptar", value: "__input", kind: "am" }] });

/* ---------- hoja inferior / modal ---------- */
let sheetKind = null, sheetRender = null, sheetOpen = false;
function openSheet(kind, fn) {
  if (!sheetOpen) foco = document.activeElement;
  sheetKind = kind; sheetRender = fn; fn();
  if (!sheetOpen) { history.pushState({ cuadSheet: 1 }, ""); sheetOpen = true; }
  $("#sheetBg").classList.add("open"); document.body.classList.add("modal");
  const sh = $("#sheet"); sh.scrollTop = 0; sh.setAttribute("aria-label", sh.querySelector("h3")?.textContent || "Ventana"); sh.focus({ preventScroll: true });
  formIni = JSON.stringify(formVals());
}
function hideSheet() {
  guardaDescarte();
  gPara(); lec = null; if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (tr) { tStopRec(); if (tr.url) URL.revokeObjectURL(tr.url); tr = null; }
  sheetOpen = false; sheetKind = null; sheetRender = null; draft = null;
  $("#sheetBg").classList.remove("open"); $("#sheet").innerHTML = ""; document.body.classList.remove("modal");
  if (foco && document.contains(foco)) foco.focus({ preventScroll: true }); foco = null;
}
/* El gesto de atrás cierra la hoja: lo que escribiste se puede recuperar. */
const FORMS = { tmetas: 1, tcierre: 1, tprac: 1 };
let foco = null, formIni = "";
const formVals = () => [...$("#sheet").querySelectorAll("input[id],textarea[id],select[id]")].map(e => [e.id, e.value]);
const borradorDe = d => JSON.stringify([d.it, d.real, d.photoChanged]);
function guardaDescarte() {
  if (sheetKind === "item" && draft && !draft.guardado && $("#eText")) {
    readDraft(); const d = draft; if (borradorDe(d) === d.ini || !d.it.text.trim()) return;
    setTimeout(() => toast("Cerraste sin guardar", { label: "Recuperar", fn: () => { draft = d; openSheet("item", renderEditor); } }, 9000), 30);
  } else if (FORMS[sheetKind] && !guardaDescarte.ok && JSON.stringify(formVals()) !== formIni) {
    const v = formVals(), k = sheetKind, re = reabre;
    if (re) setTimeout(() => toast("Cerraste sin guardar", { label: "Recuperar", fn: () => { re(); v.forEach(([id, x]) => { const e = document.getElementById(id); if (e) e.value = x; }); } }, 9000), 30);
  }
  guardaDescarte.ok = false;
}
let reabre = null;
function closeSheet() { if (!sheetOpen) return; if (history.state && history.state.cuadSheet) history.back(); else hideSheet(); }
window.addEventListener("popstate", () => { if (sheetOpen) hideSheet(); });
$("#sheetBg").addEventListener("click", e => { if (e.target.id === "sheetBg" && !["item", "tlec", "tejer", "tprac", "tcierre", "tmetas"].includes(sheetKind)) closeSheet(); });
document.addEventListener("keydown", e => {
  if (e.key === "Tab" && (sheetOpen || $("#dlgBg").classList.contains("open"))) { // el foco no sale de la ventana abierta
    const c = $("#dlgBg").classList.contains("open") ? $("#dlg") : $("#sheet"), l = [...c.querySelectorAll("button,input,select,textarea,a[href],summary")].filter(x => !x.disabled && x.offsetParent);
    if (l.length) { const p = l[0], u = l[l.length - 1], f = document.activeElement; if (e.shiftKey && (f === p || !c.contains(f) || f === c)) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && (f === u || !c.contains(f))) { e.preventDefault(); p.focus(); } }
    return;
  }
  if (e.key !== "Escape") return;
  if ($("#dlgBg").classList.contains("open")) { $("#dlgBg").click(); return; }
  if ($("#lightbox").classList.contains("open")) { $("#lightbox").classList.remove("open"); return; }
  if (sheetOpen) closeSheet();
});

/* ---------- IndexedDB para fotos ---------- */
let idbP = null;
function idb() {
  if (!idbP) idbP = new Promise((res, rej) => {
    const r = indexedDB.open("cuadernillo", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return idbP;
}
async function idbOp(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction("photos", mode); const rq = fn(tx.objectStore("photos"));
    tx.oncomplete = () => res(rq ? rq.result : undefined); tx.onerror = () => rej(tx.error);
  });
}
const idbGet = id => idbOp("readonly", s => s.get(id));
const idbPut = (id, v) => idbOp("readwrite", s => s.put(v, id));
const idbDel = id => idbOp("readwrite", s => s.delete(id));
const photoCache = new Map();
async function photoURL(it) {
  if (!it || !it.photo) return null;
  const c = photoCache.get(it.id); if (c && c.v === it.photo.v) return c.url;
  let rec = await idbGet(it.id).catch(() => null);
  if (!rec || rec.v !== it.photo.v) {
    if (!it.photo.path || !signedIn() || it.photo.pending) { if (!rec) return null; }
    else {
      const r = await api(`/storage/v1/object/authenticated/evidencias/${it.photo.path}`, { raw: true });
      rec = { blob: await r.blob(), v: it.photo.v }; await idbPut(it.id, rec).catch(() => {});
    }
  }
  const url = URL.createObjectURL(rec.blob); photoCache.set(it.id, { v: rec.v, url }); return url;
}
async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(b => res(b), "image/jpeg", 0.74));
  } finally { URL.revokeObjectURL(url); }
}

/* =====================================================================
   SUPABASE: autenticación por código, sync por registro, fotos, historial
   ===================================================================== */
const sbUrl = () => (prefs.url || CFG.supabaseUrl || "").replace(/\/+$/, "");
const sbKey = () => prefs.key || CFG.publishableKey || "";
const cloudReady = () => !!(sbUrl() && sbKey());
let session = lsGet(LS.session, null);
const signedIn = () => !!(session && session.access_token && session.user);

/* Con señal débil una petición puede quedar colgada para siempre: se corta y se reintenta después. */
function pide(url, opt = {}, ms = 25000) { const c = new AbortController(); setTimeout(() => c.abort(), ms); return fetch(url, { ...opt, signal: c.signal }); }
const msgErr = e => e?.name === "AbortError" ? "la conexión tardó demasiado" : e instanceof TypeError ? "no hay respuesta del servidor" : e?.message || "falla desconocida";
async function authReq(path, body, bearer) {
  const h = { apikey: sbKey(), "Content-Type": "application/json" };
  if (bearer) h.Authorization = "Bearer " + bearer;
  const r = await pide(sbUrl() + "/auth/v1/" + path, { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j.msg || j.error_description || j.message || ("HTTP " + r.status)); e.status = r.status; throw e; }
  return j;
}
function saveSession(j, user) {
  const u = user || j.user;
  session = { access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(now() / 1000) + (+j.expires_in || 3600), user: { id: u.id, email: u.email } };
  lsSet(LS.session, session);
}
let refreshing = null;
function refreshSession() {
  if (!session?.refresh_token) return Promise.reject(new Error("sin sesión"));
  if (!refreshing) refreshing = authReq("token?grant_type=refresh_token", { refresh_token: session.refresh_token })
    .then(j => saveSession(j))
    .catch(e => { if (e.status === 400 || e.status === 401) authLost(); throw e; })
    .finally(() => { refreshing = null; });
  return refreshing;
}
async function token() {
  if (!signedIn()) throw new Error("Sin sesión");
  if (session.expires_at - 90 < now() / 1000) await refreshSession();
  return session.access_token;
}
async function api(path, { method = "GET", body, headers = {}, raw = false } = {}, retry = true) {
  const t = await token();
  const isBlob = body instanceof Blob;
  const r = await pide(sbUrl() + path, { method,
    headers: { apikey: sbKey(), Authorization: "Bearer " + t, ...(body != null && !isBlob ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body == null ? undefined : isBlob ? body : JSON.stringify(body) }, isBlob || raw ? 90000 : 25000);
  if (r.status === 401 && retry) { await refreshSession(); return api(path, { method, body, headers, raw }, false); }
  if (!r.ok) { let m = "HTTP " + r.status; try { const j = await r.json(); m = j.message || j.msg || j.error || m; } catch (e) {} throw new Error(m); }
  if (raw) return r;
  const tx = await r.text(); return tx ? JSON.parse(tx) : null;
}
function authLost() {
  session = null; localStorage.removeItem(LS.session);
  setSync("local", "La sesión venció: entra de nuevo en Ajustes");
}

const auth = { email: "", sent: false, busy: false, key: (lsGet(LS.legacyCfg, null) || {}).code || "" };
const KEY_DOMAIN = "@sync.cuadernillo.app";
const keyMode = () => !!(session && session.user && String(session.user.email || "").endsWith(KEY_DOMAIN));
async function sha256hex(t) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function keyCreds(k) { return { email: (await sha256hex("cuad-email:" + k)).slice(0, 32) + KEY_DOMAIN, password: await sha256hex("cuad-pass:" + k) }; }
async function loginWithKey() {
  const k = ($("#auKey")?.value || auth.key).trim();
  if (k.length < 6) { toast("La clave necesita al menos 6 caracteres"); return; }
  auth.key = k; auth.busy = true; renderSettings();
  try {
    const c = await keyCreds(k);
    let j;
    try { j = await authReq("token?grant_type=password", c); }
    catch (e) {
      if (e.status !== 400) throw e;
      if (!await confirmDlg("No encuentro esa clave", "Ninguna cuenta usa la clave que escribiste. Si ya sincronizas otro equipo, revisa mayúsculas, espacios y números.\n\nCrea una cuenta nueva solo si este es tu primer equipo.", "Crear cuenta nueva")) return;
      if (k.length < 10) { toast("Para una cuenta nueva usa 10 caracteres o más"); return; }
      const r = await pide(sbUrl() + "/functions/v1/cuad-cuenta", { method: "POST", headers: { apikey: sbKey(), "Content-Type": "application/json" }, body: JSON.stringify(c) });
      if (!r.ok) { let m = "HTTP " + r.status; try { m = (await r.json()).error || m; } catch (x) {} throw new Error(m); }
      j = await authReq("token?grant_type=password", c);
    }
    saveSession(j); buzz("ok");
    await afterLogin();
  } catch (e) { toast("No se pudo conectar: " + msgErr(e)); }
  finally { auth.busy = false; if (sheetKind === "settings") renderSettings(); }
}
async function sendCode() {
  const email = ($("#auEmail")?.value || auth.email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("Escribe un correo válido"); return; }
  auth.email = email; auth.busy = true; renderSettings();
  try {
    const redirect = encodeURIComponent(location.origin + location.pathname);
    await authReq(`otp?redirect_to=${redirect}`, { email, create_user: true });
    auth.sent = true; toast("Código enviado a " + email);
  } catch (e) {
    toast(/rate|seconds|limit/i.test(e.message) ? "Espera un momento antes de pedir otro código" : "No se pudo enviar: " + msgErr(e));
  } finally { auth.busy = false; renderSettings(); }
}
function parseMagicLink(raw) { // acepta el enlace "Sign in" del correo pegado tal cual
  try {
    let u = new URL(raw.trim());
    if (/google\./.test(u.hostname) && u.searchParams.get("q")) u = new URL(u.searchParams.get("q"));
    const tk = u.searchParams.get("token");
    if (!tk) return null;
    return { token_hash: tk, type: u.searchParams.get("type") || "magiclink" };
  } catch (e) { return null; }
}
async function verifyCode() {
  const raw = ($("#auCode")?.value || "").trim();
  const link = /^https?:\/\//i.test(raw) ? parseMagicLink(raw) : null;
  const code = raw.replace(/\D/g, "");
  if (!link && code.length < 6) { toast("Escribe el código o pega el enlace del correo"); return; }
  auth.busy = true; renderSettings();
  try {
    const j = link ? await authReq("verify", { type: link.type, token_hash: link.token_hash }).catch(() => authReq("verify", { type: "email", token_hash: link.token_hash }))
                   : await authReq("verify", { type: "email", email: auth.email, token: code });
    saveSession(j); auth.sent = false; buzz("ok");
    await afterLogin();
  } catch (e) { toast(link ? "Ese enlace ya se usó o venció. Pide uno nuevo." : "Código no válido o vencido"); }
  finally { auth.busy = false; if (sheetKind === "settings") renderSettings(); }
}
async function loginFromHash() { // por si tocas el enlace del correo en lugar de escribir el código
  if (!location.hash.includes("access_token")) return;
  const p = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname + location.search);
  try {
    const user = await authReq("user", null, p.get("access_token"));
    saveSession({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"),
      expires_at: +p.get("expires_at") || 0, expires_in: +p.get("expires_in") || 3600 }, user);
    await afterLogin();
  } catch (e) { toast("El enlace de acceso venció. Pide un código nuevo."); }
}
async function afterLogin() {
  const u = session.user.id;
  if (S.owner && S.owner !== u) {
    const keep = await confirmDlg("Datos de otra cuenta", "Este equipo tiene actividades de otra cuenta. ¿Las subo a la cuenta con la que entraste?", "Subir", false);
    if (!keep) S = emptyState();
  }
  if (S.owner !== u) {
    for (const n of Object.values(S.nbs)) S.dirty[n.id] = "nb";
    for (const i of Object.values(S.items)) S.dirty[i.id] = "item";
    S.cursor = null; S.owner = u; persist();
  }
  toast(keyMode() ? "Conectado con tu clave de sincronización" : "Sesión iniciada: " + session.user.email);
  await sync({ quiet: false });
  if (sheetKind === "settings") renderSettings();
}
async function signOut() {
  if (!await confirmDlg("Cerrar sesión", "Tus actividades quedan guardadas en este equipo y en la nube.", "Cerrar sesión", true)) return;
  try { await pide(sbUrl() + "/auth/v1/logout", { method: "POST", headers: { apikey: sbKey(), Authorization: "Bearer " + session.access_token } }, 6000); } catch (e) {}
  if (prefs.push) await disablePush(true).catch(() => {});
  session = null; localStorage.removeItem(LS.session);
  setSync("local", "Inicia sesión para sincronizar"); renderSettings();
}

/* ---- motor de sincronización ---- */
const sync$ = { st: "local", msg: "Solo en este equipo", last: null };
let syncing = false, again = false, pushT = null;
function setSync(st, msg) { sync$.st = st; if (msg) sync$.msg = msg; renderPills(); }
function schedulePush() { if (!signedIn()) return; clearTimeout(pushT); pushT = setTimeout(() => sync(), 1400); }
function itemData(it) {
  return { nb: it.nb, text: it.text, prio: it.prio, due: it.due, done: it.done, doneAt: it.doneAt, created: it.created,
    resp: it.resp, area: it.area, obs: it.obs, subs: it.subs, rec: it.rec, recNext: it.recNext, time: it.time, recDay: it.recDay,
    photo: it.photo && it.photo.path && !it.photo.pending ? { path: it.photo.path, v: it.photo.v } : null };
}
async function sync({ quiet = true } = {}) {
  if (!cloudReady()) { setSync("local", "Solo en este equipo"); return; }
  if (!signedIn()) { setSync("local", "Inicia sesión para sincronizar"); return; }
  if (!navigator.onLine) { setSync("off", "Sin conexión: se sincroniza al volver la señal"); return; }
  if (syncing) { again = true; return; }
  syncing = true; setSync("busy", "Sincronizando…");
  try {
    await pull();
    const fotos = await uploadPhotos(); // una foto que falla no detiene el resto
    await pushDirty();
    await deletePhotos();
    await autoSnapshot().catch(() => {});
    sync$.last = now(); setSync("ok", "Sincronizado a las " + timeStr(now()) + (fotos.n ? `. ${fotos.n} foto${fotos.n > 1 ? "s" : ""} sin subir: ${fotos.m}` : ""));
    if (fotos.n && !quiet) toast(`${fotos.n} foto${fotos.n > 1 ? "s" : ""} sin subir: ${fotos.m}`);
  } catch (e) {
    setSync("err", "No se pudo sincronizar: " + msgErr(e) + ". Reintento en unos segundos.");
    if (!quiet) toast("No se pudo sincronizar: " + msgErr(e));
  } finally {
    syncing = false;
    if (again) { again = false; setTimeout(() => sync(), 300); }
  }
}
async function pull() {
  let since = S.cursor ? new Date(Date.parse(S.cursor) - 10000).toISOString() : "1970-01-01T00:00:00Z";
  let maxTs = S.cursor, changed = false, remoteNb = false;
  for (let page = 0; page < 30; page++) {
    const rows = await api(`/rest/v1/cuad_records?select=id,kind,data,updated_ms,deleted,server_ts&server_ts=gt.${encodeURIComponent(since)}&order=server_ts.asc,id.asc&limit=1000`);
    for (const r of rows) {
      if (r.kind === "nb" && !r.deleted) remoteNb = true;
      if (mergeRemote(r)) changed = true;
      if (!maxTs || Date.parse(r.server_ts) >= Date.parse(maxTs)) maxTs = r.server_ts;
    }
    if (rows.length < 1000) break;
    since = rows[rows.length - 1].server_ts;
  }
  if (remoteNb && pruneAutoNbs()) changed = true; // el cuaderno vacío por defecto sobra si ya hay cuadernos en la nube
  S.cursor = maxTs; persist();
  if (changed) renderAll();
}
function mergeRemote(r) {
  const coll = r.kind === "nb" ? S.nbs : S.items;
  const loc = coll[r.id];
  if (loc && (loc.updated || 0) >= r.updated_ms) return false;
  if (r.kind === "nb") coll[r.id] = { id: r.id, name: r.data.name || "Cuaderno", created: r.data.created || r.updated_ms, updated: r.updated_ms, deleted: r.deleted };
  else {
    const it = normItem({ ...r.data, id: r.id, updated: r.updated_ms, deleted: r.deleted });
    if (loc && loc.photo && loc.photo.pending) it.photo = loc.photo; // foto local aún subiendo
    coll[r.id] = it;
  }
  delete S.dirty[r.id];
  return true;
}
async function uploadPhotos() {
  const pend = Object.values(S.items).filter(i => !i.deleted && i.photo && i.photo.pending).map(i => i.id), mal = { n: 0, m: "" };
  for (const id of pend) {
    const rec = await idbGet(id).catch(() => null);
    let it = S.items[id]; if (!it?.photo?.pending) continue;
    if (!rec || !rec.blob) { it.photo = null; touch(it, "item"); continue; }
    const path = `${session.user.id}/${safeId(id)}-${rec.v}.jpg`; // cada foto tiene su archivo: reemplazar nunca pisa ni borra la nueva
    try {
      await api(`/storage/v1/object/evidencias/${path}`, { method: "POST", body: rec.blob,
        headers: { "Content-Type": "image/jpeg", "x-upsert": "true", "cache-control": "max-age=31536000" } });
    } catch (e) { mal.n++; mal.m = msgErr(e); continue; }
    it = S.items[id];
    if (!it?.photo || it.photo.v !== rec.v) { S.photoDel.push(path); continue; } // la cambiaste mientras subía
    if (it.photo.path && it.photo.path !== path) S.photoDel.push(it.photo.path);
    it.photo = { path, v: rec.v, pending: false }; touch(it, "item");
  }
  if (pend.length) persist();
  return mal;
}
async function pushDirty() {
  const ids = Object.keys(S.dirty); if (!ids.length) return;
  const rows = [], snap = {};
  for (const id of ids) {
    const kind = S.dirty[id], rec = (kind === "nb" ? S.nbs : S.items)[id];
    if (!rec) { delete S.dirty[id]; continue; }
    if (kind === "nb" && rec.auto && !itemsOf(id).length) continue; // aún no se usa
    rows.push({ user_id: session.user.id, id, kind, updated_ms: rec.updated, deleted: !!rec.deleted,
      data: kind === "nb" ? { name: rec.name, created: rec.created } : itemData(rec) });
    snap[id] = rec.updated;
  }
  for (let i = 0; i < rows.length; i += 400)
    await api("/rest/v1/cuad_records?on_conflict=user_id,id", { method: "POST", body: rows.slice(i, i + 400),
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" } });
  for (const id in snap) { const k = S.dirty[id], rec = k && (k === "nb" ? S.nbs : S.items)[id]; if (rec && rec.updated === snap[id]) delete S.dirty[id]; }
  persist();
}
async function deletePhotos() {
  if (!S.photoDel || !S.photoDel.length) return;
  const uso = new Set(Object.values(S.items).filter(i => !i.deleted && i.photo?.path).map(i => i.photo.path));
  const list = S.photoDel.filter(p => !uso.has(p));
  if (list.length) try { await api("/storage/v1/object/evidencias", { method: "DELETE", body: { prefixes: list } }); } catch (e) { return; }
  S.photoDel = S.photoDel.filter(p => !list.includes(p) && !uso.has(p)); persist();
}

/* ---- historial de versiones ---- */
function exportState() {
  return { v: 4, app: "cuadernillo", exported: new Date().toISOString(), active: S.active,
    nbs: nbList().map(n => ({ id: n.id, name: n.name, created: n.created })),
    items: allItems().map(it => ({ id: it.id, ...itemData(it) })) };
}
async function saveSnapshot(label) {
  const data = exportState();
  await api("/rest/v1/cuad_snapshots", { method: "POST", headers: { Prefer: "return=minimal" },
    body: { user_id: session.user.id, label, items_count: data.items.length, data } });
}
async function autoSnapshot() {
  const t = today(); if (S.lastSnapDay === t || !allItems().length) return;
  await saveSnapshot("Automática del día"); S.lastSnapDay = t; persist();
}
async function restoreSnapshot(id) {
  const rows = await api(`/rest/v1/cuad_snapshots?select=data,created_at&id=eq.${id}`);
  if (!rows || !rows[0]) { toast("Esa versión ya no existe"); return; }
  const when = new Date(rows[0].created_at).toLocaleString("es-PE");
  if (!await confirmDlg("Restaurar versión", `Tu cuadernillo volverá a como estaba el ${when}. Antes guardo la versión actual por si quieres regresar.`, "Restaurar", true)) return;
  await saveSnapshot("Antes de restaurar").catch(() => {});
  applyImport(rows[0].data, "replace");
  closeSheet(); toast("Versión restaurada"); buzz("ok");
}

/* ---- notificaciones push ---- */
function b64ToU8(b) { const s = (b + "=".repeat((4 - b.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
const deviceName = () => /iPad/.test(navigator.userAgent) || (isIOS && !/iPhone/.test(navigator.userAgent)) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "PC";
async function enablePush() {
  if (NATIVE) { NATIVE.enableReminders(+prefs.pushHour); prefs.push = true; savePrefs(); renderBadge(); toast(`Recordatorio diario activado a las ${pad(prefs.pushHour)}:00`); buzz("ok"); renderSettings(); return; }
  if (!signedIn()) { toast("Primero inicia sesión"); return; }
  if (!CFG.vapidPublicKey) { toast("Falta la clave VAPID en config.js"); return; }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    await dialog({ title: "Instala la app primero", msg: isIOS
      ? "En iPhone y iPad las notificaciones solo funcionan con la app instalada.\n\nAbre esta página en Safari, toca Compartir y luego \"Añadir a pantalla de inicio\". Abre el Cuadernillo desde ese ícono y activa los recordatorios ahí."
      : "Este navegador no permite notificaciones push.", buttons: [{ label: "Entendido", value: true, kind: "am" }] });
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { toast("Permiso de notificaciones denegado"); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(CFG.vapidPublicKey) });
    await saveSub(sub);
    prefs.push = true; savePrefs(); toast(`Recordatorio diario activado a las ${pad(prefs.pushHour)}:00`); buzz("ok");
  } catch (e) { toast("No se pudo activar: " + e.message); }
  renderSettings();
}
async function saveSub(sub) {
  await api("/rest/v1/cuad_push_subs?on_conflict=endpoint", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: { endpoint: sub.endpoint, user_id: session.user.id, sub: sub.toJSON(),
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Lima", hour: +prefs.pushHour, device: deviceName() } });
}
async function disablePush(silent) {
  if (NATIVE) { NATIVE.disableReminders(); prefs.push = false; savePrefs(); if (!silent) { toast("Recordatorios desactivados"); renderSettings(); } return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { if (signedIn()) await api(`/rest/v1/cuad_push_subs?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: "DELETE" }).catch(() => {}); await sub.unsubscribe(); }
  } catch (e) {}
  prefs.push = false; savePrefs(); if (!silent) { toast("Recordatorios desactivados"); renderSettings(); }
}
async function changePushHour(h) {
  prefs.pushHour = +h; savePrefs();
  if (NATIVE) { if (prefs.push) { NATIVE.enableReminders(+h); toast(`Hora del recordatorio: ${pad(h)}:00`); } return; }
  if (!prefs.push) return;
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await saveSub(sub); toast(`Hora del recordatorio: ${pad(h)}:00`); }
  catch (e) { toast("No se pudo guardar la hora"); }
}
async function testPush() {
  if (NATIVE) { NATIVE.testReminder(); return; }
  try { await api("/functions/v1/recordatorios", { method: "POST", body: { test: true } }); toast("Prueba enviada: debería llegar en segundos"); }
  catch (e) { toast("La prueba falló: " + e.message); }
}
function renderBadge() {
  if (NATIVE) { // el APK calcula el aviso diario con estas fechas, sin internet
    try { NATIVE.updateItems(JSON.stringify(allItems().filter(i => !i.done && i.due).map(i => ({ t: i.text, d: i.due, h: i.time || "", id: i.id, s: [i.area, i.resp].filter(Boolean).join(" · ") })))); } catch (e) {}
    return;
  }
  if (!("setAppBadge" in navigator)) return;
  const t = today(); const n = allItems().filter(i => !i.done && i.due && i.due <= t).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* =====================================================================
   RENDER
   ===================================================================== */
const VIEWS = [["hoy", "Hoy", I.sol], ["list", "Lista", I.list], ["cal", "Calendario", I.cal], ["turno", "Turno", I.rep], ["kpi", "Indicadores", I.kpi]];
function renderNav() {
  const b = tag => VIEWS.map(([v, l, ic]) => `<button data-a="view" data-v="${v}" ${prefs.view === v ? 'class="on" aria-current="page"' : ""}>${ic}${tag ? `<span>${l}</span>` : l}</button>`).join("");
  $("#snav").innerHTML = b(false); $("#tabbar").innerHTML = b(true);
  $("#gearSide").innerHTML = $("#gearTop").innerHTML = I.gear;
  VIEWS.forEach(([v]) => { $("#v" + v[0].toUpperCase() + v.slice(1)).hidden = prefs.view !== v; });
  document.body.classList.toggle("no-fab", prefs.view === "kpi" || prefs.view === "turno");
  document.body.classList.toggle("v-global", prefs.view === "hoy" || prefs.view === "turno"); // ahí no aplica elegir cuaderno
}
function setView(v) { if (sel) { sel = null; renderSel(); } prefs.view = v; savePrefs(); renderNav(); renderView(); window.scrollTo({ top: 0 }); }
function renderView() { if (prefs.view === "cal") renderCal(); else if (prefs.view === "kpi") renderKpi(); else if (prefs.view === "hoy") renderHoy(); else if (prefs.view === "turno") { if (document.activeElement?.id !== "tIng" || sheetOpen) renderTurno(); } else renderList(); }
function renderAll() {
  renderNbs(); renderPills(); renderView(); renderBadge();
  if (sheetKind === "day" && sheetRender) sheetRender();
}
function renderPills() {
  const lab = { ok: "Sincronizado", busy: "Sincronizando", err: "Error de sincronización", off: "Sin conexión", local: signedIn() ? "Conectando" : "Solo en este equipo" }[sync$.st];
  const h = `<span class="dot ${sync$.st}"></span><span class="tx">${lab}</span>`;
  $("#pillSide").innerHTML = h; $("#pillTop").innerHTML = h;
  $("#pillSide").title = sync$.msg;
  const m = $("#setSyncMsg"); if (m) m.textContent = sync$.msg;
}
function renderNbs() {
  const cur = curNb().id, list = nbList();
  const cnt = n => { const it = itemsOf(n.id); return `${it.filter(i => !i.done).length}/${it.length}`; };
  $("#nbsSide").innerHTML = list.map(n => `<div class="nb ${n.id === cur ? "on" : ""}" data-a="nb" data-id="${esc(n.id)}" role="button" tabindex="0">
      <span class="nm">${esc(n.name)}</span><span class="ct">${cnt(n)}</span>
      <button class="mo" data-a="nbmenu" data-id="${esc(n.id)}" aria-label="Opciones">⋯</button></div>`).join("");
  $("#nbsTop").innerHTML = list.map(n => `<div class="chip ${n.id === cur ? "on" : ""}" data-a="nb" data-id="${esc(n.id)}" role="button" tabindex="0">
      ${esc(n.name)} <span class="ct">${cnt(n)}</span>${n.id === cur ? `<button class="mo" data-a="nbmenu" data-id="${esc(n.id)}" aria-label="Opciones">⋯</button>` : ""}</div>`).join("")
    + `<button class="chip add" data-a="newnb">+ Cuaderno</button>`;
}

function ringSVG(pct, size, stroke, color, label) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, off = C - C * (pct ?? 0) / 100;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke="${color}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
    <div class="lb"><div class="pc" style="font-size:${size < 90 ? 17 : 22}px">${pct == null ? "—" : pct}<small>${pct == null ? "" : "%"}</small></div><div class="cp">${label}</div></div></div>`;
}
function stats(items) {
  const t = today(), in7 = addDays(t, 7);
  const total = items.length, done = items.filter(i => i.done).length;
  const over = items.filter(i => !i.done && i.due && i.due < t).length;
  const hoy = items.filter(i => !i.done && i.due === t).length;
  const prox = items.filter(i => !i.done && i.due && i.due > t && i.due <= in7).length;
  const meas = items.filter(i => i.done && i.due && i.doneAt);
  const onT = meas.filter(i => onTime(i)).length, late = meas.length - onT;
  const lateSum = meas.reduce((s, i) => s + lateDays(i), 0);
  return { total, done, pend: total - done, over, hoy, prox, meas: meas.length, onT, late,
    avgLate: late ? lateSum / late : 0, pct: total ? Math.round(done / total * 100) : 0,
    plazo: meas.length ? Math.round(onT / meas.length * 100) : null };
}

/* ---- lista ---- */
const FILTERS = [["all", "Todas"], ["pend", "Pendientes"], ["over", "Vencidas"], ["done", "Hechas"]];
let query = "";
function passFilter(it, f, t) {
  if (f === "pend") return !it.done;
  if (f === "over") return !it.done && it.due && it.due < t;
  if (f === "done") return it.done;
  return true;
}
function rowHTML(it, o = {}) {
  const t = today(), st = stOf(it, t), ch = [];
  ch.push(`<span class="tag ${it.prio}">${it.prio}</span>`);
  if (it.due) {
    const h = it.time ? " " + it.time : "", x = st === "over" ? ["over", `Venció ${short(it.due)} · ${diffDays(t, it.due)}d`] : st === "today" ? ["today", "Hoy" + h] : ["", `Tent. ${short(it.due)}${h}`];
    ch.push(it.done ? `<span class="ch">${x[1]}</span>` : `<button class="ch ${x[0]}" data-a="pos" data-id="${esc(it.id)}" aria-label="${x[1]}. Reprogramar">${x[1]}</button>`);
  } else if (!it.done && o.nb) ch.push(`<button class="ch" data-a="pos" data-id="${esc(it.id)}">Poner fecha</button>`);
  if (o.nb && S.nbs[it.nb]) ch.push(`<span class="ch nbc"><span class="t">${esc(S.nbs[it.nb].name)}</span></span>`);
  if (it.done && it.doneAt) {
    const late = lateDays(it);
    ch.push(`<span class="ch real">Real ${short(tsToYmd(it.doneAt))}${late ? `<span class="late"> · +${late}d</span>` : it.due ? " · en plazo" : ""}</span>`);
  }
  if (it.resp) ch.push(`<span class="ch">${I.user}<span class="t">${esc(it.resp)}</span></span>`);
  if (it.area) ch.push(`<span class="ch">${I.pin}<span class="t">${esc(it.area)}</span></span>`);
  if (it.subs.length) ch.push(`<span class="ch">${I.subs}${it.subs.filter(s => s.d).length}/${it.subs.length}</span>`);
  if (it.photo) ch.push(`<span class="ch">${I.cam}</span>`);
  if (it.obs) ch.push(`<span class="ch">${I.note}</span>`);
  if (it.rec) ch.push(`<span class="ch">${I.rep}${REC[it.rec]}</span>`);
  return `<div class="act p-${it.prio} ${it.done ? "done" : ""} ${sel?.has(it.id) ? "sel" : ""}" data-a="open" data-id="${esc(it.id)}" role="button" tabindex="0">
    <button class="chk" data-a="toggle" data-id="${esc(it.id)}" aria-label="${it.done ? "Marcar pendiente" : "Marcar desarrollada"}">${I.check}</button>
    <div class="ab"><div class="at">${esc(it.text)}</div><div class="am-row">${ch.join("")}</div></div>
    <button class="del" data-a="del" data-id="${esc(it.id)}" aria-label="Eliminar">${I.trash}</button></div>`;
}
function sortItems(a, b) {
  const rank = { alta: 0, media: 1, baja: 2 };
  if (a.done !== b.done) return a.done - b.done;
  if (a.done) return (b.doneAt || 0) - (a.doneAt || 0);
  const ad = a.due || "9999", bd = b.due || "9999";
  const ah = a.time || "99", bh = b.time || "99";
  return ad < bd ? -1 : ad > bd ? 1 : (rank[a.prio] - rank[b.prio] && a.time === b.time) ? rank[a.prio] - rank[b.prio] : ah < bh ? -1 : ah > bh ? 1 : (rank[a.prio] - rank[b.prio]) || (a.created - b.created);
}
function renderList() {
  const nb = curNb(), items = itemsOf(nb.id), s = stats(items), t = today();
  $("#nbTitle").textContent = nb.name;
  $("#nbMenuBtn").dataset.id = nb.id;
  $("#nbSub").textContent = `Creado el ${new Date(nb.created).toLocaleDateString("es-PE", { day: "2-digit", month: "long", year: "numeric" })} · ${s.total} actividad${s.total === 1 ? "" : "es"}`;
  $("#heroStats").innerHTML = ringSVG(s.pct, narrow() ? 78 : 100, narrow() ? 8 : 9, s.pct === 100 && s.total ? "var(--ok)" : "var(--am)", "Avance") +
    `<div class="minis"><div class="mini"><div class="n">${s.total}</div><div class="l">Total</div></div>
     <div class="mini ok"><div class="n">${s.done}</div><div class="l">Hechas</div></div>
     <div class="mini am"><div class="n">${s.pend}</div><div class="l">Pendientes</div></div>
     <div class="mini bad"><div class="n">${s.over}</div><div class="l">Vencidas</div></div></div>`;
  const rm = $("#reminder");
  if (s.over || s.hoy) {
    rm.hidden = false;
    rm.innerHTML = `🔔 ${s.over ? `<span class="o"><b>${s.over}</b> vencida${s.over > 1 ? "s" : ""}</span>` : ""}${s.over && s.hoy ? " · " : ""}${s.hoy ? `<span class="h"><b>${s.hoy}</b> para hoy</span>` : ""}<span class="go">Ver ›</span>`;
  } else rm.hidden = true;
  const counts = { all: s.total, pend: s.pend, over: s.over, done: s.done };
  $("#filters").innerHTML = FILTERS.map(([f, l]) => `<button data-a="filter" data-f="${f}" aria-pressed="${prefs.filter === f}" class="${prefs.filter === f ? "on" : ""}">${l}<span class="c">${counts[f]}</span></button>`).join("");
  $("#cPrio").innerHTML = ["alta", "media", "baja"].map(p => `<button type="button" data-a="cprio" data-p="${p}" class="${prefs.lastPrio === p ? "on" : ""}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("");

  const q = norm(query);
  const busca = i => norm([i.text, i.resp, i.area, i.obs, ...i.subs.map(x => x.t)].join(" ")).includes(q);
  let list = items.filter(i => passFilter(i, prefs.filter, t) && pasaFlt(i));
  if (q) list = list.filter(busca);
  list.sort(ordena);
  const nf = nFlt(); $("#fltBtn").classList.toggle("on", !!nf || (prefs.sort || "fecha") !== "fecha"); $("#fltBtn").setAttribute("aria-label", nf ? `Orden y filtros, ${nf} activos` : "Orden y filtros");
  $("#fltAct").innerHTML = Object.entries(flt).filter(([, v]) => v).map(([k, v]) => `<button class="hit" data-a="flt-x" data-k="${k}" aria-label="Quitar filtro ${esc(v)}">${esc(v)}<span>×</span></button>`).join("");
  const otras = q ? workItems().filter(i => i.nb !== nb.id && busca(i)).sort(sortItems) : []; // la búsqueda también mira los otros cuadernos
  const hOtras = otras.length ? `<div class="group-h">En otros cuadernos · ${otras.length}</div>` + otras.slice(0, 50).map(i => rowHTML(i, { nb: true })).join("") : "";
  if (!list.length && !hOtras) {
    $("#acts").innerHTML = `<div class="empty"><h3>${items.length ? (q ? "Sin resultados" : "Nada con estos filtros") : "Este cuaderno está vacío"}</h3>
      <p>${items.length ? (q ? "Prueba con otra palabra o cambia el filtro." : "Cambia el filtro para ver el resto.") : narrow() ? "Toca + para agregar tu primera actividad." : "Escribe arriba tu primera actividad y presiona Enter."}</p></div>`;
    return;
  }
  const pend = list.filter(i => !i.done), done = list.filter(i => i.done);
  let h = pend.map(i => rowHTML(i)).join("");
  if (done.length && pend.length) h += `<div class="group-h">Desarrolladas · ${done.length}</div>`;
  h += done.map(i => rowHTML(i)).join("");
  $("#acts").innerHTML = h + hOtras;
}

/* ---- calendario ---- */
let calRef = today();
const calBase = () => prefs.calAll ? workItems() : itemsOf(curNb().id);
function calItems() { const t = today(); return calBase().filter(i => i.due && passFilter(i, prefs.filter, t)); }
function byDate(items) { const m = {}; items.forEach(i => (m[i.due] = m[i.due] || []).push(i)); Object.values(m).forEach(a => a.sort(sortItems)); return m; }
function renderCal() {
  const t = today(), mode = prefs.calMode, items = calItems(), map = byDate(items);
  const noDate = calBase().filter(i => !i.due && !i.done).length;
  let title;
  if (mode === "month") { const d = parseYmd(calRef); title = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
  else { const m = monday(calRef), e = addDays(m, 6); title = `Semana ${short(m)} al ${short(e)}`; }
  let h = `<div class="cal-h"><h3>${title}</h3>
    <div class="cal-nav"><button class="ibtn" data-a="cal-nav" data-d="-1" aria-label="Anterior">‹</button><button class="ibtn" data-a="cal-nav" data-d="1" aria-label="Siguiente">›</button></div>
    <button class="btn gh sm" data-a="cal-today">Hoy</button>
    <div class="seg"><button data-a="cal-mode" data-m="month" class="${mode === "month" ? "on" : ""}">Mes</button><button data-a="cal-mode" data-m="week" class="${mode === "week" ? "on" : ""}">Semana</button></div>
    <div class="seg"><button data-a="${prefs.calAll ? "cal-all" : ""}" class="${prefs.calAll ? "" : "on"}" aria-pressed="${!prefs.calAll}">Este cuaderno</button><button data-a="${prefs.calAll ? "" : "cal-all"}" class="${prefs.calAll ? "on" : ""}" aria-pressed="${!!prefs.calAll}">Todos</button></div>
    <div class="seg">${FILTERS.map(([f, l]) => `<button data-a="filter" data-f="${f}" class="${prefs.filter === f ? "on" : ""}">${l}</button>`).join("")}</div></div>`;
  if (mode === "month") {
    const first = parseYmd(calRef); first.setDate(1);
    const m = first.getMonth(); const start = monday(ymd(first));
    h += `<div class="cgrid" id="calBody">${DOWS.map(d => `<div class="dow">${d}</div>`).join("")}`;
    for (let n = 0; n < 42; n++) {
      const ds = addDays(start, n), d = parseYmd(ds), its = map[ds] || [];
      if (n === 35 && d.getMonth() !== m) break;
      h += `<button class="cell ${d.getMonth() !== m ? "out" : ""} ${ds === t ? "td" : ""}" data-a="day" data-ds="${ds}" aria-label="${ds}: ${its.length} actividades">
        <span class="dn">${d.getDate()}</span>
        ${its.slice(0, 3).map(i => `<span class="cc ${i.prio} ${i.done ? "done" : ""}">${i.time ? i.time + " " : ""}${esc(i.text)}</span>`).join("")}
        ${its.length > 3 ? `<span class="more">+${its.length - 3} más</span>` : ""}
        ${its.length ? `<span class="dots">${its.slice(0, 4).map(i => `<i class="${i.done ? "done" : i.prio}"></i>`).join("")}${its.length > 4 ? `<b>+${its.length - 4}</b>` : ""}</span>` : ""}</button>`;
    }
    h += `</div>`;
  } else {
    const m = monday(calRef);
    h += `<div class="week" id="calBody">`;
    for (let n = 0; n < 7; n++) {
      const ds = addDays(m, n), its = map[ds] || [];
      h += `<div class="wd ${ds === t ? "td" : ""}"><div class="wd-h"><b>${DOWS[n]}</b><span>${parseYmd(ds).getDate()}</span></div>
        ${its.map(i => `<button class="wi ${i.prio} ${i.done ? "done" : ""}" data-a="open" data-id="${esc(i.id)}"><span class="t">${i.time ? `<b>${i.time}</b> ` : ""}${esc(i.text)}</span></button>`).join("")}
        <button class="wadd" data-a="add-day" data-ds="${ds}">+ Agregar</button></div>`;
    }
    h += `</div>`;
  }
  if (noDate) h += `<div class="cal-foot">${noDate} actividad${noDate > 1 ? "es" : ""} sin fecha tentativa no aparece${noDate > 1 ? "n" : ""} en el calendario.</div>`;
  $("#vCal").innerHTML = h;
  const body = $("#calBody"); let sx = 0, sy = 0;
  body.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  body.addEventListener("touchend", e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) calNav(dx < 0 ? 1 : -1);
  }, { passive: true });
}
function calNav(d) {
  if (prefs.calMode === "month") { const x = parseYmd(calRef); x.setDate(1); x.setMonth(x.getMonth() + d); calRef = ymd(x); }
  else calRef = addDays(calRef, 7 * d);
  buzz("tap"); renderCal();
}
function openDay(ds) {
  openSheet("day", () => {
    const its = (byDate(calBase().filter(i => i.due)))[ds] || [];
    const d = parseYmd(ds);
    $("#sheet").innerHTML = `<div class="sh-h"><h3>${DOWS[(d.getDay() + 6) % 7]} ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <div class="acts">${its.length ? its.map(i => rowHTML(i, { nb: prefs.calAll })).join("") : `<div class="empty" style="padding:30px 10px"><p>Sin actividades este día.</p></div>`}</div>
      <div class="sh-act"><button class="btn am" data-a="add-day" data-ds="${ds}" style="flex:1">+ Agregar para este día</button></div>`;
  });
}

/* ---- indicadores ---- */
function groupStats(items, key, empty) {
  const m = new Map(), t = today();
  items.forEach(i => { const k = (key(i) || "").trim() || empty; const g = m.get(k) || { name: k, total: 0, done: 0, over: 0 };
    g.total++; if (i.done) g.done++; else if (i.due && i.due < t) g.over++; m.set(k, g); });
  return [...m.values()].sort((a, b) => b.total - a.total);
}
function barsHTML(groups, max = 8) {
  if (!groups.length) return `<p class="kpi-note">Sin datos todavía.</p>`;
  const shown = groups.slice(0, max);
  return `<div class="bars">${shown.map(g => { const p = Math.round(g.done / g.total * 100);
    return `<div class="bar-r" title="${esc(g.name)}: ${g.done} de ${g.total} hechas (${p}%)${g.over ? `, ${g.over} vencidas` : ""}">
      <div class="top"><span class="nm">${esc(g.name)}</span><span class="v">${g.done}/${g.total} · ${p}%${g.over ? ` · <span class="o">${g.over} venc.</span>` : ""}</span></div>
      <div class="track"><div class="fill ${p === 100 ? "ok" : ""}" style="width:${p}%"></div></div></div>`; }).join("")}</div>`
    + (groups.length > max ? `<p class="kpi-note">Y ${groups.length - max} más en el Excel exportado.</p>` : "");
}
function renderKpi() {
  const scopeAll = prefs.kpiScope === "all";
  const items = scopeAll ? workItems() : itemsOf(curNb().id), s = stats(items);
  const weeks = []; const m0 = monday(today());
  for (let k = 7; k >= 0; k--) { const ws = addDays(m0, -7 * k), we = addDays(ws, 6);
    weeks.push({ ws, n: items.filter(i => i.done && i.doneAt && tsToYmd(i.doneAt) >= ws && tsToYmd(i.doneAt) <= we).length }); }
  const wmax = Math.max(1, ...weeks.map(w => w.n));
  let h = `<div class="kpi-h"><h2>Indicadores</h2><div class="seg">
      <button data-a="kpi-scope" data-s="nb" class="${!scopeAll ? "on" : ""}">${esc(curNb().name)}</button>
      <button data-a="kpi-scope" data-s="all" class="${scopeAll ? "on" : ""}">Todos los cuadernos</button></div></div>
    <div class="kgrid">
      <div class="card c-rings">${ringSVG(s.pct, 120, 10, "var(--am)", "Avance")}${ringSVG(s.plazo, 120, 10, "var(--ok)", "En plazo")}</div>
      <div class="card c-tiles">
        <div class="tile bad"><div class="n">${s.over}</div><div class="l">Vencidas abiertas</div></div>
        <div class="tile am"><div class="n">${s.hoy}</div><div class="l">Vencen hoy</div></div>
        <div class="tile"><div class="n">${s.prox}</div><div class="l">Próximos 7 días</div></div>
        <div class="tile ok"><div class="n">${s.onT}</div><div class="l">Cerradas a tiempo</div></div>
        <div class="tile bad"><div class="n">${s.late}</div><div class="l">Cerradas tarde</div></div>
        <div class="tile"><div class="n">${s.late ? s.avgLate.toFixed(1) : "0"}<small style="font-size:12px;color:var(--mu)"> d</small></div><div class="l">Atraso promedio</div></div>
      </div>
      <div class="card c-half"><h4>Cumplimiento por responsable</h4>${barsHTML(groupStats(items, i => i.resp, "Sin responsable"))}</div>
      <div class="card c-half"><h4>Cumplimiento por área</h4>${barsHTML(groupStats(items, i => i.area, "Sin área"))}</div>
      <div class="card c-full"><h4>Actividades cerradas por semana</h4>
        <div class="vbars">${weeks.map(w => `<div class="vb" title="Semana del ${pretty(w.ws)}: ${w.n} cerradas"><span class="val">${w.n}</span><div class="col" style="height:${Math.round(w.n / wmax * 100)}%"></div><span class="lab">${short(w.ws)}</span></div>`).join("")}</div>
        <p class="kpi-note">"En plazo" compara la fecha real con la tentativa en ${s.meas} actividad${s.meas === 1 ? "" : "es"} cerrada${s.meas === 1 ? "" : "s"} que tienen ambas fechas.</p></div>`;
  if (scopeAll) {
    h += `<div class="card c-full"><h4>Por cuaderno</h4><table class="ktable"><thead><tr><th>Cuaderno</th><th style="text-align:right">Total</th><th style="text-align:right">Hechas</th><th style="text-align:right">Vencidas</th><th style="text-align:right">Avance</th><th style="text-align:right">En plazo</th></tr></thead><tbody>
      ${nbList().map(n => [n, itemsOf(n.id).filter(i => !esRegistro(i))]).filter(([n, l]) => n.id !== TNB || l.length).map(([n, l]) => { const x = stats(l); return `<tr><td>${esc(n.name)}</td><td class="n">${x.total}</td><td class="n">${x.done}</td><td class="n">${x.over}</td><td class="n">${x.pct}%</td><td class="n">${x.plazo == null ? "—" : x.plazo + "%"}</td></tr>`; }).join("")}
      </tbody></table></div>`;
  }
  $("#vKpi").innerHTML = h + `</div>`;
}

/* ---- turno 21x21 ----
   Todo se guarda como actividades normales en el cuaderno "Turno 21x21" con ids fijos por fecha:
   así se sincroniza con el mismo motor y dos equipos nunca duplican el registro de un día. */
// En el APK se abre la app instalada; en iPhone y PC, la página.
const EMPLEOS = { pkg: "com.juancnr25.empleos", url: "https://juancnr25.github.io/Mirador-Satelital/empleos/" };
const TNB = "turno21", TCFG = "turno-cfg", FASE = 21, REC_MAX = 180;
const BLOQUES = [["est", "Estudiar", "una lección de tu programa", 4], ["pos", "Postular", "30 min: revisar ofertas y cerrar una brecha", 2],
  ["eje", "Ejercicio", "la rutina que te toca hoy", 4], ["fam", "Tiempo con los míos", "sin pantallas", 5]];
const PASOS = [["gancho", "Abrí con un gancho o una pregunta"], ["riesgo", "Nombré los riesgos de la tarea"], ["control", "Dije los controles concretos"],
  ["compromiso", "Cerré con un compromiso del grupo"], ["hilo", "No perdí el hilo"]];
const TEMAS = [["Línea de fuego en izajes", "Si la eslinga falla ahora, ¿hacia dónde se va la carga?"], ["Suspensión de tareas", "¿Quién paró un trabajo y qué pasó después?"],
  ["Inspección de eslingas y grilletes", "¿Usarías esta eslinga para izar algo sobre tu familia?"], ["Manos y puntos de atrapamiento", "¿Qué no podrías hacer mañana sin tu mano derecha?"],
  ["Trabajo en altura", "¿Dónde está anclada tu línea de vida en este momento?"], ["Comunicación con el operador de grúa", "¿Quién da la señal y qué haces si no lo ves?"],
  ["Carga suspendida", "¿Cuántas veces cruzaste hoy cerca de una carga?"], ["Embarque y desembarque en muelle", "¿Qué cambia en el muelle cuando sube el río?"],
  ["Chaleco salvavidas", "¿Cuánto aguantas a flote con botas y ropa mojada?"], ["Orden y limpieza", "¿Qué hay en el piso que te haría caer?"],
  ["Fatiga en el turno", "¿Cómo dormiste anoche, del 1 al 10?"], ["Golpe de calor e hidratación", "¿Cuánta agua llevas tomada desde que empezaste?"],
  ["ATS hecho en el lugar", "¿Qué peligro de hoy no está en el papel?"], ["Atmósferas peligrosas", "¿Cómo te avisa tu cuerpo que falta oxígeno?"],
  ["Tormentas eléctricas", "¿Cuál es tu refugio más cercano desde aquí?"], ["Cilindros y cargas inestables", "¿Qué sostiene esta carga además de la costumbre?"],
  ["Herramientas y color del mes", "¿De qué color es la cinta de tu herramienta?"], ["Ofidios e insectos", "¿Dónde metes la mano sin mirar?"],
  ["Conducción en vías internas", "¿Qué ve el conductor cuando tú pasas por detrás?"], ["Reporte de incidentes", "¿Qué casi pasa esta semana y nadie contó?"],
  ["Regresar a casa", "¿Quién te espera al terminar el turno?"]];
const tItem = id => { const i = S.items[id]; return i && !i.deleted ? i : null; };
function tPut(id, f) {
  let nb = S.nbs[TNB];
  if (!nb || nb.deleted) { nb = S.nbs[TNB] = { id: TNB, name: "Turno 21x21", created: nb?.created || now(), updated: nb?.updated || 0, deleted: false }; touch(nb, "nb"); }
  const old = S.items[id];
  const it = S.items[id] = normItem({ ...(old || {}), created: old?.created || now(), ...f, id, nb: TNB, deleted: false, updated: old?.updated || 0 });
  touch(it, "item"); return it;
}
function tInfo(d = today()) {
  const c = tItem(TCFG); if (!c || !c.due) return null;
  const k = ((diffDays(d, c.due) % (FASE * 2)) + FASE * 2) % (FASE * 2), dia = k % FASE + 1, ini = addDays(d, 1 - dia);
  return { fase: k < FASE ? "campo" : "descanso", dia, ini, fin: addDays(ini, FASE - 1), ingreso: k < FASE ? ini : addDays(ini, FASE) };
}
const tMetas = ini => [1, 2, 3].map(n => tItem(`turno-m-${ini}-${n}`)).filter(Boolean);
const tPrac = d => tItem("turno-p-" + d);
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
function tDias(ini, fn) { return Array.from({ length: FASE }, (_, n) => { const d = addDays(ini, n); return { d, n: n + 1, ok: fn(d) }; }); }
function renderTurno() {
  const box = $("#vTurno"), t = today(), f = tInfo(t);
  if (!f) {
    box.innerHTML = `<div class="kpi-h"><h2>Turno 21x21</h2></div><div class="card"><h4>Configura tu ciclo</h4>
      <p class="hint">Escribe la fecha de un ingreso a campo, pasado o próximo. Con eso la app sabe qué día de campo o de descanso es hoy.</p>
      <label class="fl" for="tIng">Fecha de ingreso a campo</label><input type="date" class="fi" id="tIng">
      <div class="btns"><button class="btn am" data-a="t-cfg">Empezar</button></div></div>`;
    return;
  }
  const campo = f.fase === "campo", metas = tMetas(f.ini), cierre = tItem("turno-c-" + f.ini);
  const ant = addDays(f.ini, -FASE), debe = tMetas(ant).length && !tItem("turno-c-" + ant);
  let h = `<div class="kpi-h"><h2>${campo ? "En campo" : "En descanso"} · día ${f.dia}<small class="t-de"> de ${FASE}</small></h2><button class="btn gh sm" data-a="t-edit">Fecha</button></div>
    <div class="track t-tr"><div class="fill ${campo ? "" : "ok"}" style="width:${Math.round(f.dia / FASE * 100)}%"></div></div>
    <p class="hint t-sub">${campo ? `Sales el ${pretty(addDays(f.fin, 1))}.` : `Ingresas a campo el ${pretty(f.ingreso)}, en ${diffDays(f.ingreso, t)} día${diffDays(f.ingreso, t) === 1 ? "" : "s"}.`}</p>`;
  if (debe) h += `<button class="reminder" data-a="t-cierre" data-ini="${ant}">Te falta cerrar el periodo anterior<span class="go">Cerrar ›</span></button>`;
  h += `<div class="kgrid">`;
  const p = tPrac(t);
  if (campo) {
    const dias = tDias(f.ini, d => !!tPrac(d)?.done), hechas = dias.filter(x => x.ok).length;
    const [tema, preg] = TEMAS[f.dia - 1];
    h += `<div class="card c-half"><h4>Hoy: charla de 3 minutos</h4><div class="t-tema">${esc(p ? p.text.replace(/^Práctica: /, "") : tema)}</div>
      ${p ? `<p class="hint">Hecha. ${esc(p.obs)}</p>` : `<p class="hint">Gancho sugerido: ${esc(preg)}</p>`}
      <div class="btns"><button class="btn ${p ? "gh" : "am"}" data-a="t-prac" data-ds="${t}">${p ? "Revisar práctica" : "Practicar ahora"}</button></div></div>
      <div class="card c-half"><h4>Prácticas del turno · ${hechas} de ${f.dia}</h4><div class="t-dias">${dias.map(x => `<button data-a="t-prac" data-ds="${x.d}" ${x.d > t ? "disabled" : ""} class="${x.ok ? "ok" : ""} ${x.d === t ? "hoy" : ""}" aria-label="${pretty(x.d)}${x.ok ? ", hecha" : ""}">${x.n}</button>`).join("")}</div>${tPasos(dias.filter(x => x.ok).map(x => tPrac(x.d)))}</div>` + gEstudioCard() + gEjercicioCard(true);
  } else {
    const lun = monday(t);
    h += gEstudioCard() + gEjercicioCard(false) + `<div class="card c-half"><h4>Bloques de hoy</h4><div class="subs">${BLOQUES.map(([k, n, s]) => { const on = !!tItem(`turno-b-${t}-${k}`)?.done;
      return `<div class="sub ${on ? "d" : ""}"><button class="chk" data-a="t-bloque" data-k="${k}" aria-label="${n}" aria-pressed="${on}">${I.check}</button><span class="st">${n}<small class="t-sm">${s}</small></span></div>`; }).join("")}</div><div class="btns">${NATIVE?.openApp ? `<button class="btn gh sm" data-a="t-empleos">Abrir Empleos JC</button>` : `<a class="btn gh sm" href="${EMPLEOS.url}" target="_blank" rel="noopener">Abrir Empleos JC ↗</a>`}</div></div>
      <div class="card c-half"><h4>Esta semana</h4><div class="bars">${BLOQUES.map(([k, n, , meta]) => { let c = 0; for (let i = 0; i < 7; i++) if (tItem(`turno-b-${addDays(lun, i)}-${k}`)?.done) c++;
        return `<div class="bar-r"><div class="top"><span class="nm">${n}</span><span class="v">${c} de ${meta} días</span></div><div class="track"><div class="fill ${c >= meta ? "ok" : ""}" style="width:${Math.min(100, c / meta * 100)}%"></div></div></div>`; }).join("")}</div></div>`;
  }
  h += `<div class="card c-full"><h4>Tres metas de este periodo</h4>
    ${metas.length ? `<div class="acts">${metas.map(i => rowHTML(i)).join("")}</div>` : `<p class="hint">Escribe tres resultados que puedas demostrar al ${pretty(f.fin)}. Ejemplo: "Subir 5 constancias al expediente".</p>`}
    <div class="btns"><button class="btn ${metas.length ? "gh" : "am"}" data-a="t-metas">${metas.length ? "Editar metas" : "Definir metas"}</button>
    ${metas.length ? `<button class="btn ${f.dia >= FASE - 2 && !cierre ? "am" : "gh"}" data-a="t-cierre" data-ini="${f.ini}">${cierre ? "Ver cierre" : "Cerrar periodo"}</button>` : ""}</div></div>`;
  const cs = Object.values(S.items).filter(i => !i.deleted && i.id.startsWith("turno-c-")).sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 6);
  if (cs.length) h += `<div class="card c-full"><h4>Cierres anteriores</h4>${cs.map(c => `<div class="snap"><div class="w">${esc(c.text)}<small>${c.subs.filter(s => s.d).length} de ${c.subs.length} metas logradas</small></div><button class="btn gh sm" data-a="t-cierre" data-ini="${c.id.slice(8)}">Ver</button></div>`).join("")}</div>`;
  box.innerHTML = h + `</div>`;
}
function tPasos(ps) {
  if (ps.length < 3) return `<p class="kpi-note">Desde la tercera práctica verás aquí qué paso te cuesta más.</p>`;
  const r = PASOS.map(([k, n]) => ({ n, c: ps.filter(p => p.subs.find(s => s.id === k)?.d).length })).sort((a, b) => a.c - b.c)[0];
  return `<p class="kpi-note">${r.c === ps.length ? `Cumpliste los cinco pasos en tus ${ps.length} prácticas.` : `Lo que más te cuesta: "${esc(r.n)}" (${r.c} de ${ps.length}).`}</p>`;
}
function tSaveCfg(v) {
  if (!v) { toast("Elige la fecha de ingreso"); return false; }
  tPut(TCFG, { text: "Ingreso a campo (ciclo 21x21)", due: v, done: true, doneAt: ymdToTs(v), prio: "baja", area: "Ciclo" });
  commit(); buzz("ok"); return true;
}
function tEditCfg() {
  openSheet("tcfg", () => { $("#sheet").innerHTML = `<div class="sh-h"><h3>Fecha de ingreso</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
    <label class="fl" for="tIng">Ingreso a campo</label><input type="date" class="fi" id="tIng" value="${tItem(TCFG)?.due || ""}">
    <p class="hint">Si te extienden o adelantan el turno, cambia la fecha: el ciclo se recalcula y tus registros se conservan.</p>
    <div class="sh-act"><button class="btn am" data-a="t-cfg" style="flex:1">Guardar</button></div>`; });
}
/* práctica con grabación local: el audio no sale del equipo */
let tr = null;
function tStopRec() { if (!tr) return; clearInterval(tr.iv); if (tr.mr && tr.mr.state !== "inactive") tr.mr.stop(); tr.st?.getTracks().forEach(x => x.stop()); tr.on = false; }
function tPractica(ds) {
  reabre = () => tPractica(ds);
  if (ds > today()) return;
  const p = tPrac(ds), f = tInfo(ds), [tema, preg] = TEMAS[f.dia - 1];
  tStopRec(); tr = { ds, on: false, seg: +(p?.obs.match(/^Duración (\d+):(\d\d)/)?.slice(1).reduce((a, b) => a * 60 + +b, 0) || 0), blob: null, url: null };
  openSheet("tprac", () => {
    $("#sheet").innerHTML = `<div class="sh-h"><h3>Charla de 3 minutos</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <label class="fl" for="tTema">Tema</label><input class="fi" id="tTema" value="${esc(p ? p.text.replace(/^Práctica: /, "") : tema)}">
      <p class="hint">Gancho sugerido: ${esc(preg)}</p>
      <div class="t-rec"><div class="t-reloj" id="tReloj">${mmss(tr.seg)}</div><button class="btn am" data-a="t-rec" id="tRec">Grabar</button></div><div id="tAud"></div>
      <label class="fl">¿Qué lograste?</label><div class="subs" id="tPasos">${PASOS.map(([k, n]) => `<div class="sub ${p?.subs.find(s => s.id === k)?.d ? "d" : ""}"><button class="chk" type="button" data-a="t-paso" data-k="${k}" aria-label="${n}">${I.check}</button><span class="st">${n}</span></div>`).join("")}</div>
      <label class="fl" for="tMej">Una mejora para mañana</label><textarea class="fi" id="tMej" rows="2" placeholder="Ej.: hacer una pausa después de la pregunta">${esc(p?.obs.replace(/^Duración \d+:\d\d\. /, "") || "")}</textarea>
      <p class="hint">El audio queda solo en este equipo y se borra a los 10 días. El resto se sincroniza.</p>
      <div class="sh-act"><button class="btn am" data-a="t-psave" style="flex:1">Guardar práctica</button></div>`;
  });
  idbGet("aud-" + ds).then(r => { if (r?.blob && tr?.ds === ds && !tr.blob) tAudio(r.blob); }).catch(() => {});
}
function tAudio(blob) { const b = $("#tAud"); if (!b) return; if (tr.url) URL.revokeObjectURL(tr.url); tr.url = URL.createObjectURL(blob); b.innerHTML = `<audio controls src="${tr.url}" class="t-audio"></audio>`; }
async function tRec() {
  if (!tr) return;
  if (tr.on) { tStopRec(); $("#tRec").textContent = "Grabar otra vez"; return; }
  const me = tr; me.on = true; me.seg = 0; me.mr = null; me.st = null; $("#tRec").textContent = "Terminar"; $("#tAud").innerHTML = "";
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (tr !== me || !me.on || sheetKind !== "tprac") { st.getTracks().forEach(x => x.stop()); return; }
    me.st = st; const ch = []; me.mr = new MediaRecorder(st);
    me.mr.ondataavailable = e => e.data.size && ch.push(e.data);
    me.mr.onstop = () => { if (ch.length && tr === me) { me.blob = new Blob(ch, { type: me.mr.mimeType || "audio/mp4" }); tAudio(me.blob); } };
    me.mr.start();
  } catch (e) { if (tr !== me || !me.on) return; toast("Sin micrófono: uso solo el cronómetro"); }
  const t0 = now();
  me.iv = setInterval(() => { me.seg = Math.min(REC_MAX, (now() - t0) / 1000); const r = $("#tReloj"); if (r) r.textContent = mmss(me.seg);
    if (me.seg >= REC_MAX) { tStopRec(); buzz("ok"); const b = $("#tRec"); if (b) b.textContent = "Grabar otra vez"; toast("Llegaste a los 3 minutos"); } }, 250);
}
async function tGuardarPrac() {
  const tema = $("#tTema").value.trim(), mej = $("#tMej").value.trim();
  if (!tema) { toast("Escribe el tema"); return; }
  if (!mej) { toast("Anota una mejora: es lo que cambia tu próxima charla"); $("#tMej").focus(); return; }
  if (tr.on) { tStopRec(); await new Promise(r => setTimeout(r, 200)); }
  const { ds, seg, blob } = tr, subs = [...document.querySelectorAll("#tPasos .sub")].map((e, i) => ({ id: PASOS[i][0], t: PASOS[i][1], d: e.classList.contains("d") }));
  if (blob) await idbPut("aud-" + ds, { blob }).catch(() => toast("No se pudo guardar el audio"));
  idbOp("readonly", s => s.getAllKeys()).then(ks => ks.filter(k => String(k).startsWith("aud-") && k.slice(4) < addDays(today(), -10)).forEach(k => idbDel(k))).catch(() => {});
  tPut("turno-p-" + ds, { text: "Práctica: " + tema, due: ds, done: true, doneAt: tPrac(ds)?.doneAt || (ds === today() ? now() : ymdToTs(ds)), prio: "media", area: "Charla 3 min", subs, obs: `Duración ${mmss(seg)}. ${mej}` });
  guardaDescarte.ok = true; closeSheet(); commit(); buzz("ok"); toast("Práctica guardada");
}
function tEditMetas() {
  reabre = tEditMetas;
  const f = tInfo();
  openSheet("tmetas", () => { $("#sheet").innerHTML = `<div class="sh-h"><h3>Metas hasta el ${pretty(f.fin)}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
    ${[1, 2, 3].map(n => `<label class="fl" for="tM${n}">Meta ${n}</label><input class="fi" id="tM${n}" value="${esc(tItem(`turno-m-${f.ini}-${n}`)?.text || "")}" placeholder="${["Profesional: qué documento o trámite cierras", "Aprendizaje: qué sabrás hacer", "Personal: salud, familia o ahorro"][n - 1]}">`).join("")}
    <p class="hint">Si dejas una vacía, se quita.</p><div class="sh-act"><button class="btn am" data-a="t-msave" data-ini="${f.ini}" data-fin="${f.fin}" style="flex:1">Guardar metas</button></div>`; });
}
function tGuardarMetas(ini, fin) {
  [1, 2, 3].forEach(n => { const id = `turno-m-${ini}-${n}`, v = $("#tM" + n).value.trim(), o = tItem(id);
    if (v && (!o || o.text !== v)) tPut(id, { text: v, due: fin, prio: "alta", area: "Meta de turno" });
    else if (!v && o) { o.deleted = true; touch(o, "item"); } });
  guardaDescarte.ok = true; closeSheet(); commit(); buzz("ok"); toast("Metas guardadas");
}
function tCierre(ini) {
  reabre = () => tCierre(ini);
  const c = tItem("turno-c-" + ini), ms = tMetas(ini), g = k => (c?.obs.split("\n").find(l => l.startsWith(k + ": ")) || "").slice(k.length + 2);
  openSheet("tcierre", () => { $("#sheet").innerHTML = `<div class="sh-h"><h3>Cierre del ${short(ini)} al ${short(addDays(ini, FASE - 1))}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
    ${ms.map((m, i) => `<label class="fl" for="tE${i}">${esc(m.text)}</label><div class="addsub"><button class="chk t-ck ${m.done ? "on" : ""}" type="button" data-a="t-lograda" data-i="${i}" aria-label="Lograda" aria-pressed="${m.done}">${I.check}</button><input class="fi" id="tE${i}" value="${esc(m.obs)}" placeholder="Evidencia: qué puedes mostrar"></div>`).join("") || `<p class="hint">Este periodo no tuvo metas.</p>`}
    <label class="fl" for="tAho">Ahorro del periodo</label><input class="fi" id="tAho" value="${esc(g("Ahorro"))}" placeholder="Cópialo de Bolsillo">
    <label class="fl" for="tRep">Qué repito</label><textarea class="fi" id="tRep" rows="2">${esc(g("Repito"))}</textarea>
    <label class="fl" for="tCam">Qué cambio en el siguiente</label><textarea class="fi" id="tCam" rows="2">${esc(g("Cambio"))}</textarea>
    <p class="hint">Una meta cuenta como lograda solo si escribes su evidencia.</p>
    <div class="sh-act"><button class="btn am" data-a="t-csave" data-ini="${ini}" style="flex:1">Guardar cierre</button></div>`; });
}
function tGuardarCierre(ini) {
  const ms = tMetas(ini), ck = [...document.querySelectorAll(".t-ck")], ln = s => s.trim().replace(/\s*\n\s*/g, " ");
  const falta = ms.findIndex((m, i) => ck[i].classList.contains("on") && !$("#tE" + i).value.trim());
  if (falta >= 0) { toast("Escribe la evidencia de la meta lograda"); $("#tE" + falta).focus(); buzz("warn"); return; }
  ms.forEach((m, i) => { const on = ck[i].classList.contains("on"); m.obs = $("#tE" + i).value.trim(); if (m.done !== on) setDone(m, on); else touch(m, "item"); });
  const fin = addDays(ini, FASE - 1), old = tItem("turno-c-" + ini);
  tPut("turno-c-" + ini, { text: `Cierre del ${short(ini)} al ${short(fin)}`, due: fin, done: true, doneAt: old?.doneAt || now(), prio: "media", area: "Cierre de turno",
    subs: ms.map(m => ({ id: m.id, t: m.text, d: m.done })), obs: [["Ahorro", "#tAho"], ["Repito", "#tRep"], ["Cambio", "#tCam"]].map(([k, s]) => `${k}: ${ln($(s).value)}`).join("\n") });
  guardaDescarte.ok = true; closeSheet(); commit(); buzz("ok"); toast("Periodo cerrado");
}
function tAccion(a, t) {
  if (gAccion(a, t)) return;
  switch (a) {
    case "t-cfg": if (tSaveCfg($("#tIng").value) && sheetOpen) closeSheet(); break;
    case "t-edit": tEditCfg(); break;
    case "t-prac": tPractica(t.dataset.ds); break;
    case "t-rec": tRec(); break;
    case "t-paso": t.closest(".sub").classList.toggle("d"); break;
    case "t-psave": tGuardarPrac(); break;
    case "t-metas": tEditMetas(); break;
    case "t-msave": tGuardarMetas(t.dataset.ini, t.dataset.fin); break;
    case "t-cierre": tCierre(t.dataset.ini); break;
    case "t-lograda": t.classList.toggle("on"); break;
    case "t-csave": tGuardarCierre(t.dataset.ini); break;
    case "t-bloque": { const d = today(), id = `turno-b-${d}-${t.dataset.k}`, o = tItem(id), b = BLOQUES.find(x => x[0] === t.dataset.k);
      if (o) { o.deleted = true; touch(o, "item"); } else tPut(id, { text: b[1], due: d, done: true, doneAt: now(), prio: "baja", area: "Bloque de descanso" });
      buzz("ok"); commit(); break; }
  }
}

/* ---- estudio y ejercicio guiados (contenido en guia.js) ---- */
const G = window.CUAD_GUIA || { LECCIONES: [], EJ: {}, RUTINAS: {}, ORDEN: [], NIVELES: [] };
const REPASO = 7;
const gHecha = id => tItem("turno-l-" + id);
const gSig = () => G.LECCIONES.find(l => !gHecha(l.id));
const gRepasos = () => G.LECCIONES.filter(l => { const h = gHecha(l.id); return h && !tItem("turno-r-" + l.id) && diffDays(today(), tsToYmd(h.doneAt)) >= REPASO; });
const gBloque = k => { const b = BLOQUES.find(x => x[0] === k), d = today(), id = `turno-b-${d}-${k}`; if (!tItem(id)) tPut(id, { text: b[1], due: d, done: true, doneAt: now(), prio: "baja", area: tInfo()?.fase === "campo" ? "Bloque en campo" : "Bloque de descanso" }); };
function gEstudioCard() {
  const s = gSig(), rep = gRepasos(), n = G.LECCIONES.filter(l => gHecha(l.id)).length;
  return `<div class="card c-half"><h4>Estudio · ${n} de ${G.LECCIONES.length} lecciones</h4>
    ${s ? `<div class="t-tema">${esc(s.t)}</div><p class="hint">${s.area}. Lectura, un ejercicio escrito y 3 preguntas, unos 20 minutos.</p>` : `<p class="hint">Terminaste todas las lecciones.</p>`}
    ${rep.length ? `<p class="warn">${rep.length} ${rep.length === 1 ? "lección lista" : "lecciones listas"} para repasar.</p>` : ""}
    <div class="btns">${s ? `<button class="btn am" data-a="t-lec" data-id="${s.id}">Estudiar</button>` : ""}${rep.length ? `<button class="btn ${s ? "gh" : "am"}" data-a="t-lec" data-id="${rep[0].id}" data-rep="1">Repasar</button>` : ""}<button class="btn gh" data-a="t-prog">Programa</button></div></div>`;
}
function gPrograma() {
  openSheet("tprog", () => {
    let ar = "", h = `<div class="sh-h"><h3>Programa de estudio</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div><p class="hint">Sigue el orden o abre la que necesites.</p>`;
    G.LECCIONES.forEach(l => { const d = gHecha(l.id); if (l.area !== ar) { ar = l.area; h += `<div class="group-h">${ar}</div>`; }
      h += `<button class="g-fila" data-a="t-lec" data-id="${l.id}"><span class="chk ${d ? "on" : ""}">${I.check}</span><span class="st">${esc(l.t)}${d ? `<small class="t-sm">${esc((d.obs.match(/^Preguntas: \d de \d/) || [""])[0])}${tItem("turno-r-" + l.id) ? " · repasada" : ""}</small>` : ""}</span></button>`; });
    $("#sheet").innerHTML = h + `<p class="hint">Normas revisadas en diciembre de 2026. Antes de un examen, confirma que sigan vigentes.</p>`;
  });
}
let lec = null;
const lecK = id => "cuad_lec_" + id;
const mezcla = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function gLeccion(id, rep) {
  const l = G.LECCIONES.find(x => x.id === id); if (!l) return;
  const h = gHecha(id), prev = h ? h.obs.split("\nMi respuesta: ")[1] || "" : lsGet(lecK(id), "");
  lec = { l, rep: !!rep, sel: [null, null, null], ops: l.quiz.map(q => mezcla(q[1])), visto: !!h };
  openSheet("tlec", () => {
    $("#sheet").innerHTML = `<div class="sh-h"><h3>${rep ? "Repaso: " : ""}${esc(l.t)}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      ${rep ? `<p class="hint">Responde de memoria. Si fallas, vuelve a la lectura desde el programa.</p>` : `<div class="g-lee">${l.leer.map(([t, x]) => `<h4>${esc(t)}</h4><p>${esc(x)}</p>`).join("")}
        ${l.voc ? `<h4>Frases</h4>${l.voc.map(([en, es], i) => `<div class="g-voc"><div><b lang="en">${esc(en)}</b><small>${esc(es)}</small></div>${"speechSynthesis" in window && !NATIVE ? `<button class="btn gh sm" data-a="t-voz" data-i="${i}">Oír</button>` : ""}</div>`).join("")}` : ""}
        ${l.fuente ? `<p><a href="${l.fuente}" target="_blank" rel="noopener">Leer la norma completa ↗</a></p>` : ""}</div>
      <label class="fl" for="lRes">Tu ejercicio</label><p class="g-caso">${esc(l.caso)}</p>
      <textarea class="fi" id="lRes" rows="5" placeholder="Escribe tu respuesta antes de ver la modelo">${esc(prev)}</textarea>
      <div class="btns"><button class="btn gh" data-a="t-modelo" id="lMod">Comparar con la respuesta modelo</button></div><div id="lModelo"></div>`}
      <label class="fl">Tres preguntas</label><div id="lQuiz"></div>
      <div class="sh-act"><button class="btn am" data-a="t-lsave" style="flex:1">${rep ? "Terminar repaso" : h ? "Guardar cambios" : "Terminar lección"}</button></div>`;
    gQuiz(); if (lec.visto && !rep) gModelo(true);
    const r = $("#lRes"); if (r && !h) r.oninput = () => lsSet(lecK(id), r.value);
  });
}
function gQuiz() {
  $("#lQuiz").innerHTML = lec.l.quiz.map(([q, ops, exp], i) => { const s = lec.sel[i];
    return `<div class="g-q"><p>${i + 1}. ${esc(q)}</p>${lec.ops[i].map((o, j) => `<button data-a="t-op" data-i="${i}" data-j="${j}" ${s !== null ? "disabled" : ""} class="${s !== null && o === ops[0] ? "bien" : s === o ? "mal" : ""}">${esc(o)}</button>`).join("")}
      ${s !== null ? `<p class="hint">${s === ops[0] ? "Correcto." : "Incorrecto."} ${esc(exp)}</p>` : ""}</div>`; }).join("");
}
function gModelo(ya) {
  if (!ya && $("#lRes").value.trim().length < 20) { toast("Escribe primero tu respuesta, aunque dudes"); $("#lRes").focus(); return; }
  lec.visto = true; $("#lMod").hidden = true;
  $("#lModelo").innerHTML = `<div class="g-mod"><b>Respuesta modelo</b><p>${esc(lec.l.modelo)}</p></div>`;
}
function gGuardarLec() {
  const { l, rep, sel } = lec, h = gHecha(l.id), listas = sel.every(s => s !== null), ok = sel.filter((s, i) => s === l.quiz[i][1][0]).length;
  if (!rep && !lec.visto) { toast("Haz el ejercicio y compáralo con la modelo"); $("#lRes").focus(); return; }
  if (!listas && (rep || !h || sel.some(s => s !== null))) { toast("Responde las tres preguntas"); return; }
  if (rep) tPut("turno-r-" + l.id, { text: "Repaso: " + l.t, due: today(), done: true, doneAt: now(), prio: "baja", area: l.area, obs: `Preguntas: ${ok} de 3` });
  else {
    const pq = listas ? `Preguntas: ${ok} de 3` : (h.obs.match(/^Preguntas: \d de \d/) || [""])[0];
    tPut("turno-l-" + l.id, { text: "Lección: " + l.t, due: h?.due || today(), done: true, doneAt: h?.doneAt || now(), prio: "media", area: l.area, obs: `${pq}\nMi respuesta: ${$("#lRes").value.trim()}` });
    try { localStorage.removeItem(lecK(l.id)); } catch (e) {}
  }
  if (rep || !h) gBloque("est");
  closeSheet(); commit(); buzz("ok"); toast(rep || !h ? `${ok} de 3. ${rep ? "Repaso guardado" : "La repasas en 7 días"}` : "Cambios guardados");
}

/* ejercicio */
const gUlt = () => Object.values(S.items).filter(i => !i.deleted && /^turno-b-.*-eje$/.test(i.id) && i.done && G.ORDEN.includes(i.subs[0]?.id)).sort((a, b) => a.id < b.id ? 1 : -1);
const gRut = campo => campo ? "M" : G.ORDEN[(G.ORDEN.indexOf(gUlt()[0]?.subs[0].id) + 1) % G.ORDEN.length];
const gMin = d => +(tItem("turno-w-" + d)?.obs.match(/^(\d+) min/) || [0, 0])[1];
const gSemana = () => { const l = monday(today()); let s = 0; for (let i = 0; i < 7; i++) s += gMin(addDays(l, i)); return s; };
function gSumaMin(m) { const d = today(), t = gMin(d) + m; tPut("turno-w-" + d, { text: "Minutos de caminata", due: d, done: true, doneAt: now(), prio: "baja", area: "Ejercicio", obs: `${t} min` }); }
function gEjercicioCard(campo) {
  const k = gRut(campo), r = G.RUTINAS[k], hecho = tItem(`turno-b-${today()}-eje`), m = gSemana(); if (!r) return "";
  return `<div class="card c-half"><h4>Ejercicio</h4>${hecho ? `<div class="t-tema">${esc(hecho.subs[0]?.t || "Hecho hoy")}</div><p class="hint">Hecho hoy. ${esc(hecho.obs)}</p>` : `<div class="t-tema">${r.n}</div><p class="hint">Unos ${r.min[prefs.nivel || 0]} minutos. Necesitas: ${r.eq.toLowerCase()}.</p>`}
    ${campo ? `<p class="hint">Hazla al terminar el turno. Si estás agotado o durmiendo mal, descansa.</p>` : `<div class="bar-r g-bar"><div class="top"><span class="nm">Caminata rápida de la semana</span><span class="v">${m} de 150 min</span></div><div class="track"><div class="fill ${m >= 150 ? "ok" : ""}" style="width:${Math.min(100, m / 1.5)}%"></div></div></div>`}
    <div class="btns"><button class="btn ${hecho ? "gh" : "am"}" data-a="t-ejer" data-k="${k}">${hecho ? "Hacer otra" : "Ver rutina"}</button>${campo ? "" : `<button class="btn gh" data-a="t-camine">Caminé aparte</button>`}</div></div>`;
}
const gFig = e => `<div class="g-fig">${(e.d || []).map(p => `<svg viewBox="0 0 100 70" aria-hidden="true"><path class="ps" d="M4 66.5H96"/>${e.x || ""}${p.x || ""}<circle cx="${p.h[0]}" cy="${p.h[1]}" r="5.5"/>${p.l.map(l => `<polyline points="${l.map(q => q.join(",")).join(" ")}"/>`).join("")}</svg>`).join("")}</div>`;
let ej = null;
function gTiempos(r, n) { // tramos de caminata en orden; los que se repiten se intercalan
  const out = [], p = r.p; for (let i = 0; i < p.length; i++) { if (p[i][3][n] > 1 && p[i + 1]?.[3][n] === p[i][3][n]) { for (let j = 0; j < p[i][3][n]; j++) out.push([p[i][2][n], p[i][4]], [p[i + 1][2][n], p[i + 1][4].split(".")[0]]); i++; } else out.push([p[i][2][n], p[i][4]]); }
  return out;
}
function gRutina(k) {
  const r = G.RUTINAS[k]; if (!r) return;
  gPara(); const n = prefs.nivel || 0; ej = { k, r, n, t0: now(), hechas: {}, seg: 0, corre: false };
  const u = gUlt().filter(i => i.subs[0].id === k).slice(0, 2), sube = n < 2 && u.length === 2 && u.every(i => i.obs.includes(G.NIVELES[n]) && +(i.obs.match(/esfuerzo (\d+)/) || [0, 10])[1] <= 5);
  openSheet("tejer", () => {
    const n = ej.n;
    $("#sheet").innerHTML = `<div class="sh-h"><h3>${r.n}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <div class="seg g-niv">${G.NIVELES.map((x, i) => `<button data-a="t-nivel" data-i="${i}" class="${i === n ? "on" : ""}">${x}</button>`).join("")}</div>
      ${sube ? `<p class="hint">Tus dos últimas sesiones de esta rutina fueron cómodas. Prueba el nivel ${G.NIVELES[n + 1] || G.NIVELES[2]}.</p>` : ""}
      <details class="g-seg" ${gUlt().length ? "" : "open"}><summary>Antes de empezar</summary><p class="hint">Consulta a un médico antes de seguir esta rutina si tienes una enfermedad del corazón, dolor de pecho, mareos, presión alta sin control, una lesión o una cirugía reciente. Para de inmediato si sientes dolor de pecho, falta de aire fuera de lo normal, mareo o dolor agudo. Si el dolor de pecho no cede, busca atención de emergencia.</p></details>
      ${r.tipo === "cardio" ? gCardioHTML() : r.p.map((p, i) => gPasoHTML(p, i, n)).join("")}
      <div class="g-reloj" id="gReloj" hidden></div>
      <label class="fl" for="gEsf">Esfuerzo que sentiste</label><select class="fi" id="gEsf"><option value="">Elige del 1 al 10</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}">${i + 1}${["", " · muy fácil", "", " · cómodo", "", " · exigente", "", " · duro", "", " · máximo"][i] || ""}</option>`).join("")}</select>
      <p class="hint">Apunta a un esfuerzo de 5 a 7. Deberías terminar cada serie con fuerza para 2 repeticiones más.</p>
      <div class="sh-act"><button class="btn am" data-a="t-esave" style="flex:1">Guardar sesión</button></div>`;
    if (r.tipo === "cardio") gTick();
  });
  try { navigator.wakeLock?.request("screen").then(w => { if (ej) ej.wl = w; else w.release(); }).catch(() => {}); } catch (e) {}
}
function gPasoHTML([id, tipo, v, c, nota], i, n) {
  const e = G.EJ[id], val = v[n], txt = tipo === "t" ? (val >= 60 ? `${val / 60} min` : `${val} s`) : `${val} repeticiones`;
  return `<div class="g-ej"><div class="g-ejh"><b>${e.n}</b><span>${c[n] > 1 ? c[n] + " × " : ""}${txt}</span></div>${gFig(e)}<p>${e.c}</p><p class="hint"><b>Evita:</b> ${e.e}${e.f ? ` <b>Más fácil:</b> ${e.f}` : ""}</p>
    <div class="g-ser">${Array.from({ length: c[n] }, (_, s) => `<button data-a="t-serie" data-i="${i}" data-s="${s}" data-t="${tipo === "t" ? val : 0}" data-d="${c[n] > 1 ? 1 : 0}">${tipo === "t" ? "▶ " : ""}${c[n] > 1 ? "Serie " + (s + 1) : tipo === "t" ? "Empezar" : "Hecho"}</button>`).join("")}</div></div>`;
}
function gCardioHTML() {
  const s = gTiempos(ej.r, ej.n);
  return `<div class="g-ej">${gFig(G.EJ.camina)}<div class="g-now"><div id="gQue">${esc(s[0][1])}</div><div class="t-reloj" id="gT">${mmss(s[0][0])}</div><div class="hint" id="gProx"></div></div>
    <div class="btns"><button class="btn am" data-a="t-cardio" id="gCar">Empezar</button></div></div>
    <p class="hint">Camina temprano o al atardecer, lleva agua y acorta la sesión si el calor te marea. Deja la pantalla encendida para sentir la vibración en cada cambio.</p>`;
}
function gSegs() { return ej.seg + (ej.corre ? (now() - ej.ini) / 1000 : 0); }
function gTick() {
  if (!ej || !$("#gT")) return;
  const s = gTiempos(ej.r, ej.n); let t = gSegs(), i = 0; while (i < s.length && t >= s[i][0]) t -= s[i++][0];
  if (ej.tramo !== undefined && ej.tramo !== i && ej.corre) buzz("ok"); ej.tramo = i;
  if (i >= s.length) { ej.seg = s.reduce((a, x) => a + x[0], 0); ej.corre = false; clearInterval(ej.iv); $("#gQue").textContent = "Terminaste"; $("#gT").textContent = "0:00"; $("#gProx").textContent = "Elige tu esfuerzo y guarda."; $("#gCar").hidden = true; return; }
  $("#gQue").textContent = s[i][1]; $("#gT").textContent = mmss(Math.ceil(s[i][0] - t)); $("#gProx").textContent = s[i + 1] ? `Tramo ${i + 1} de ${s.length}. Sigue: ${s[i + 1][1].split(":")[0].toLowerCase()}` : "Último tramo";
}
function gCardio() { if (ej.corre) { ej.seg = gSegs(); ej.corre = false; clearInterval(ej.iv); $("#gCar").textContent = "Seguir"; } else { ej.ini = now(); ej.corre = true; ej.iv = setInterval(gTick, 500); $("#gCar").textContent = "Pausar"; } gTick(); }
function gCuenta(s, txt, fin) {
  clearInterval(ej.iv); const hasta = now() + s * 1000, r = $("#gReloj");
  const f = () => { const q = Math.ceil((hasta - now()) / 1000); if (!ej || !$("#gReloj")) return; if (q <= 0) { clearInterval(ej.iv); r.hidden = true; buzz("ok"); if (fin) fin(); return; } r.innerHTML = `<span>${esc(txt)}</span><b>${mmss(q)}</b><button data-a="t-salta">Saltar</button>`; };
  r.hidden = false; ej.fin = fin; f(); ej.iv = setInterval(f, 250);
}
function gSerie(b) {
  if (b.classList.contains("ok")) { b.classList.remove("ok"); delete ej.hechas[b.dataset.i + "-" + b.dataset.s]; return; }
  const n = G.EJ[ej.r.p[b.dataset.i][0]].n, fin = () => { b.classList.add("ok"); ej.hechas[b.dataset.i + "-" + b.dataset.s] = 1; if (b.dataset.d === "1") gCuenta(ej.r.tipo === "movilidad" ? 15 : 60, "Descansa"); };
  if (+b.dataset.t) gCuenta(+b.dataset.t, n, fin); else fin();
}
function gPara() { if (!ej) return; clearInterval(ej.iv); try { ej.wl?.release(); } catch (e) {} ej = null; }
function gGuardarEj() {
  const { k, r, n } = ej, tot = r.p.reduce((a, p) => a + p[3][n], 0), h = Object.keys(ej.hechas).length, car = r.tipo === "cardio", m = car ? Math.round(gSegs() / 60) : Math.max(1, Math.round((now() - ej.t0) / 60000));
  if (car ? m < 1 : !h) { toast(car ? "Camina al menos un minuto antes de guardar" : "Marca las series que hiciste"); return; }
  if (!$("#gEsf").value) { toast("Elige el esfuerzo del 1 al 10"); $("#gEsf").focus(); return; }
  tPut(`turno-b-${today()}-eje`, { text: "Ejercicio", due: today(), done: true, doneAt: now(), prio: "baja", area: "Ejercicio", subs: [{ id: k, t: r.n, d: true }], obs: `${G.NIVELES[n]}, ${m} min, ${car ? "" : `${h} de ${tot} series, `}esfuerzo ${$("#gEsf").value} de 10` });
  if (car) { // solo cuentan los tramos rápidos: son los de intensidad moderada
    let t = gSegs(), q = 0; for (const [d, x] of gTiempos(r, n)) { const u = Math.min(d, Math.max(0, t)); if (x.startsWith("Rápido")) q += u; t -= d; }
    if (q >= 60) gSumaMin(Math.round(q / 60));
  }
  closeSheet(); commit(); buzz("ok"); toast("Sesión guardada");
}
async function gCamine() { const v = await promptDlg("¿Cuántos minutos caminaste?", "Cuenta la caminata a paso rápido de hoy que hiciste fuera de la rutina.", "", "30"); if (v == null) return; const m = +v; if (!Number.isInteger(m) || m < 1 || m > 300) { toast("Escribe los minutos, de 1 a 300"); return; } gSumaMin(m); commit(); toast(`${m} minutos sumados`); }
function gAccion(a, t) {
  switch (a) {
    case "t-empleos": NATIVE.openApp(EMPLEOS.pkg, EMPLEOS.url); return true;
    case "t-actualiza": actualizaYa(); return true;
    case "t-prog": gPrograma(); return true;
    case "t-lec": gLeccion(t.dataset.id, t.dataset.rep); return true;
    case "t-op": { const i = +t.dataset.i; lec.sel[i] = lec.ops[i][+t.dataset.j]; gQuiz(); return true; }
    case "t-modelo": gModelo(); return true;
    case "t-lsave": gGuardarLec(); return true;
    case "t-voz": { const u = new SpeechSynthesisUtterance(lec.l.voc[+t.dataset.i][0]); u.lang = "en-US"; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); return true; }
    case "t-ejer": gRutina(t.dataset.k); return true;
    case "t-nivel": prefs.nivel = ej.n = +t.dataset.i; savePrefs(); clearInterval(ej.iv); Object.assign(ej, { hechas: {}, seg: 0, corre: false, tramo: undefined }); sheetRender(); return true;
    case "t-serie": gSerie(t); return true;
    case "t-salta": { clearInterval(ej.iv); $("#gReloj").hidden = true; const f = ej.fin; ej.fin = null; if (f) f(); return true; }
    case "t-cardio": gCardio(); return true;
    case "t-esave": gGuardarEj(); return true;
    case "t-camine": gCamine(); return true;
  }
  return false;
}

/* =====================================================================
   PRO: captura rápida, vista Hoy, filtros, selección, papelera y reporte
   ===================================================================== */
/* ---- captura rápida: "Revisar eslingas mañana 8am @Carlos #Muelle_1 !alta" ---- */
const MES_RX = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";
const DIA_RX = "lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo";
const FIN = "(?=[\\s,.;:!?)]|$)";
const diaIdx = w => ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"].indexOf(norm(w));
const proxDia = (w, b) => { const k = diaIdx(w), h = (parseYmd(b).getDay() + 6) % 7; return addDays(b, ((k - h + 7) % 7) || 7); };
const fechaOk = (y, m, d) => { const x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d ? ymd(x) : null; };
const diaCorto = s => `${DOWS[(parseYmd(s).getDay() + 6) % 7].toLowerCase()} ${short(s)}`;
const completa = (v, lista) => { const q = norm(v), m = [...new Set(lista.filter(Boolean))].filter(x => norm(x) === q || norm(x).startsWith(q + " ")); return m.length === 1 ? m[0] : v; };
function leerRapido(txt, no = new Set(), hoy = today()) {
  let s = " " + String(txt).replace(/\s+/g, " ").trim() + " ";
  const r = { due: null, time: null, prio: null, resp: null, area: null, rec: null, hits: [] };
  const saca = (k, rx, fn) => { // fn devuelve la etiqueta, o null si no era lo que parecía
    if (no.has(k) || r[k]) return;
    const m = s.match(new RegExp("(\\s)" + rx, "iu")); if (!m) return;
    const antes = s.slice(0, m.index).toLowerCase(), l = fn(m, antes); if (!l) return;
    r.hits.push({ k, l }); s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
  };
  saca("prio", "!(alta|media|baja)" + FIN, m => (r.prio = m[2].toLowerCase(), "Prioridad " + r.prio));
  saca("resp", "@([\\p{L}\\d][\\p{L}\\d_.-]*)", m => (r.resp = completa(m[2].replace(/[_.]+/g, " ").trim(), allItems().map(i => i.resp)), "Responsable: " + r.resp));
  saca("area", "#([\\p{L}][\\p{L}\\d_.-]*)", m => (r.area = completa(m[2].replace(/[_.]+/g, " ").trim(), allItems().map(i => i.area)), "Área: " + r.area));
  const hora = (h, mi, ap) => { h = +h; mi = +(mi || 0); ap = (ap || "").toLowerCase()[0]; if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0; if (!ap && mi === 0 && h >= 1 && h <= 5) h += 12; return h < 24 && mi < 60 ? (r.time = `${pad(h)}:${pad(mi)}`) : null; };
  saca("time", "(?:a las? )?(\\d{1,2})(?::(\\d{2}))? ?(a\\.? ?m\\.?|p\\.? ?m\\.?)" + FIN, m => +m[2] <= 12 && hora(m[2], m[3], m[4]) && "Hora: " + r.time);
  saca("time", "(?:a las? )?([01]?\\d|2[0-3]):([0-5]\\d)" + FIN, m => (r.time = `${pad(m[2])}:${m[3]}`, "Hora: " + r.time));
  saca("time", "a las? (\\d{1,2})" + FIN, m => hora(m[2]) && "Hora: " + r.time);
  saca("rec", `(?:cada|todos los) (${DIA_RX})s?` + FIN, m => { r.rec = "w"; if (!no.has("due")) r.due = proxDia(m[2], hoy); return `Cada ${m[2].toLowerCase()}`; });
  saca("rec", "(cada d[ií]a|todos los d[ií]as|cada semana|cada mes|de lunes a viernes)" + FIN, m => { const q = norm(m[2]); r.rec = q.includes("semana") ? "w" : q.includes("mes") ? "m" : q.includes("viernes") ? "l" : "d"; return "Repetición " + REC[r.rec].toLowerCase(); });
  const f = (rx, fn) => saca("due", rx + FIN, (m, a) => { const d = fn(m, a); return d ? (r.due = d, "Fecha: " + diaCorto(d)) : null; });
  const pre = "(?:para |hasta )?";
  f(pre + "pasado ma[ñn]ana", () => addDays(hoy, 2));
  f(pre + "ma[ñn]ana", (m, a) => /(^|\s)(la|una|cada)$/.test(a) ? null : addDays(hoy, 1));
  f(pre + "hoy", () => hoy);
  f("en (\\d{1,3}) d[ií]as?", m => addDays(hoy, +m[2]));
  f("en (una|\\d) semanas?", m => addDays(hoy, 7 * (m[2].toLowerCase() === "una" ? 1 : +m[2])));
  f(`${pre}(?:el )?(\\d{1,2}) de (${MES_RX})(?: del? (\\d{4}))?`, m => { const mes = MONTHS.findIndex(x => norm(x) === norm(m[3]).replace("setiembre", "septiembre")) + 1, y = +hoy.slice(0, 4); let d = fechaOk(+m[4] || y, mes, +m[2]); if (d && !m[4] && d < hoy) d = fechaOk(y + 1, mes, +m[2]); return d; });
  f(pre + "(?:el )?(\\d{1,2})\\/(\\d{2})(?:\\/(\\d{4}|\\d{2}))?", m => { const y = +hoy.slice(0, 4), an = m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : 0; let d = fechaOk(an || y, +m[3], +m[2]); if (d && !an && d < hoy) d = fechaOk(y + 1, +m[3], +m[2]); return d; });
  f(`${pre}(?:el |este |pr[oó]ximo |el pr[oó]ximo )?(${DIA_RX})`, (m, a) => /(^|\s)(del|los|de|cada|un)$/.test(a) ? null : proxDia(m[2], hoy));
  if (r.time && !r.due && !no.has("due")) { r.due = hoy; r.hits.push({ k: "due", l: "Fecha: hoy" }); }
  r.text = r.hits.length ? s.replace(/\s+([,.;:])/g, "$1").replace(/\s+/g, " ").trim().replace(/[\s,;:]+$/, "").replace(/(\s(para|el|a|en|hasta|con|de|por))+$/i, "") : String(txt).trim();
  if (!r.text) return { text: String(txt).trim(), hits: [] };
  r.text = r.text[0].toUpperCase() + r.text.slice(1);
  return r;
}
const limpiaRapido = (t, d) => prefs.smart ? leerRapido(t, d.no).text : t;
const lineas = t => String(t).split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•▪·]|\d{1,2}[.)-]|\[.?\])\s+/, "").trim()).filter(Boolean);
const deRapido = (t, extra = {}) => { const p = prefs.smart ? leerRapido(t) : { text: t, hits: [] }; return { text: p.text, due: p.due || extra.due || null, time: p.time || extra.time || null, prio: p.prio || extra.prio || prefs.lastPrio, resp: p.resp || extra.resp || "", area: p.area || extra.area || "", rec: p.rec || extra.rec || null, hits: p.hits }; };
function creaRapida(t, extra) {
  const f = deRapido(t, extra), it = addItem(f), nb = S.nbs[it.nb]?.name || "";
  if (it.time) pideAvisos();
  commit(); buzz("ok");
  toast(`Agregada en ${nb}${f.hits.length ? ": " + f.hits.map(h => h.l.replace(/^[^:]+: /, "")).join(", ") : ""}`, { label: "Deshacer", fn: () => { const x = S.items[it.id]; if (x) { x.deleted = true; touch(x, "item"); commit(); } } });
}
function pintaRapido() {
  const d = draft, box = $("#eHits"); if (!d?.isNew || !box) return;
  const txt = $("#eText").value, lin = lineas(txt), p = prefs.smart && lin.length < 2 ? leerRapido(txt, d.no) : { hits: [] };
  const pon = (k, id) => { if (!d.tocado[k]) $(id).value = p[k] ?? d.pre[k] ?? ""; };
  pon("due", "#eDue"); pon("time", "#eTime"); pon("resp", "#eResp"); pon("area", "#eArea"); pon("rec", "#eRec");
  if (!d.tocado.prio) { d.it.prio = p.prio || d.pre.prio; $("#ePrio").querySelectorAll("button").forEach(x => x.classList.toggle("on", x.dataset.p === d.it.prio)); }
  box.innerHTML = lin.length > 1 ? `<button type="button" class="btn gh sm" data-lin="1">Crear ${lin.length} actividades, una por línea</button>`
    : p.hits.map(h => `<button type="button" class="hit" data-no="${h.k}" aria-label="Quitar ${esc(h.l)}">${esc(h.l)}<span>×</span></button>`).join("");
}
function creaLineas() {
  readDraft(); const d = draft, e = d.it, ids = lineas(e.text).map(l => addItem({ ...deRapido(l, e), nb: e.nb }).id);
  d.guardado = true; closeSheet(); commit(); buzz("ok");
  toast(`${ids.length} actividades agregadas`, { label: "Deshacer", fn: () => { ids.forEach(i => { const x = S.items[i]; if (x) { x.deleted = true; touch(x, "item"); } }); commit(); } });
}
function pideAvisos() { if (NATIVE?.ensureNotify) NATIVE.ensureNotify(); }
const hintAviso = () => NATIVE ? "Android te avisa a esa hora aunque no tengas internet." : prefs.push ? "Te avisa en los equipos con avisos activos, con hasta 5 minutos de diferencia." : "Para recibir el aviso, actívalo en Ajustes › Avisos.";

/* ---- vista Hoy: lo urgente de todos los cuadernos ---- */
function renderHoy() {
  const t = today(), d = parseYmd(t), its = workItems(), ab = its.filter(i => !i.done && i.due).sort(sortItems);
  const over = ab.filter(i => i.due < t), hoy = ab.filter(i => i.due === t), prox = ab.filter(i => i.due > t && i.due <= addDays(t, 7));
  const hechas = its.filter(i => i.done && i.doneAt && tsToYmd(i.doneAt) === t).length, tot = hechas + over.length + hoy.length;
  const grupo = (tit, l, btn = "") => l.length ? `<div class="h-sec"><h3>${tit}<span>${l.length}</span></h3>${btn}</div><div class="acts">${l.map(i => rowHTML(i, { nb: true })).join("")}</div>` : "";
  let h = `<div class="kpi-h h-top"><h2>${["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()}</h2></div>`;
  if (tot) h += `<div class="h-av"><div class="track"><div class="fill ${hechas === tot ? "ok" : ""}" style="width:${Math.round(hechas / tot * 100)}%"></div></div><span>${hechas} de ${tot} cerradas hoy</span></div>`;
  h += grupo("Vencidas", over, over.length > 1 ? `<button class="btn gh sm" data-a="over-fecha">Reprogramar todas</button>` : "");
  h += grupo("Para hoy", hoy);
  if (!over.length && !hoy.length) { const n = ab[0]; h += `<div class="empty h-vac"><h3>${its.length ? "Nada pendiente para hoy" : "Empieza con tu primera actividad"}</h3><p>${n ? `Lo siguiente es "${esc(n.text)}", el ${diaCorto(n.due)}.` : its.length ? "Ponle fecha a tus pendientes para verlos aquí." : "Escribe arriba qué tienes que hacer y cuándo."}</p></div>`; }
  h += turnoHoy(t);
  if (prox.length) {
    h += `<div class="h-sec"><h3>Próximos 7 días<span>${prox.length}</span></h3></div>`; let u = "";
    prox.forEach(i => { if (i.due !== u) { if (u) h += "</div>"; u = i.due; h += `<div class="group-h">${diaCorto(u)}</div><div class="acts">`; } h += rowHTML(i, { nb: true }); }); h += "</div>";
  }
  const sf = its.filter(i => !i.done && !i.due).length;
  if (sf) h += `<p class="cal-foot">${sf} pendiente${sf > 1 ? "s" : ""} sin fecha. Asígnale${sf > 1 ? "s" : ""} una para verla${sf > 1 ? "s" : ""} aquí.</p>`;
  $("#hoyBox").innerHTML = h;
}
function turnoHoy(t) {
  const f = tInfo(t); if (!f) return "";
  const campo = f.fase === "campo", l = gSig(), rep = gRepasos()[0], k = gRut(campo), fila = [];
  if (campo) fila.push([!!tPrac(t)?.done, "Charla de 3 minutos", tPrac(t)?.text.replace(/^Práctica: /, "") || TEMAS[f.dia - 1][0], `data-a="t-prac" data-ds="${t}"`]);
  const est = !!tItem(`turno-b-${t}-est`)?.done;
  if (l || rep || est) fila.push([est, "Estudio", est ? "Hecho hoy" : l ? l.t : "Repaso: " + rep.t, est ? `data-a="t-prog"` : l ? `data-a="t-lec" data-id="${l.id}"` : `data-a="t-lec" data-id="${rep.id}" data-rep="1"`]);
  const ej = tItem(`turno-b-${t}-eje`); if (G.RUTINAS[k]) fila.push([!!ej, "Ejercicio", ej ? ej.subs[0]?.t || "Hecho hoy" : `${G.RUTINAS[k].n}, ${G.RUTINAS[k].min[prefs.nivel || 0]} min`, `data-a="t-ejer" data-k="${k}"`]);
  return `<div class="h-sec"><h3>${campo ? "En campo" : "En descanso"}, día ${f.dia} de ${FASE}</h3><button class="btn gh sm" data-a="view" data-v="turno">Ver turno</button></div>
    <div class="card h-tur">${fila.map(([ok, n, s, at]) => `<button class="g-fila" ${at}><span class="chk ${ok ? "on" : ""}">${I.check}</span><span class="st">${n}<small class="t-sm">${esc(s)}</small></span><span class="h-ir">›</span></button>`).join("")}</div>`;
}

/* ---- cambios en bloque con deshacer ---- */
function conDeshacer(ids, msg, fn) {
  const antes = ids.map(i => S.items[i]).filter(Boolean).map(i => JSON.stringify(i)), habia = new Set(Object.keys(S.items));
  fn(); const nuevos = Object.keys(S.items).filter(i => !habia.has(i)); commit(); buzz("ok");
  toast(msg, { label: "Deshacer", fn: () => {
    antes.forEach(j => { const o = JSON.parse(j), c = S.items[o.id]; o.updated = c?.updated || o.updated; if (c?.photo) o.photo = c.photo; S.items[o.id] = o; touch(o, "item"); });
    nuevos.forEach(i => { const x = S.items[i]; if (x) { x.deleted = true; touch(x, "item"); } }); commit();
  } }, 7000);
}
async function pideFecha(tit) { // undefined: cancelar · null: sin fecha
  const t = today(), lun = addDays(monday(t), 7);
  let v = await dialog({ title: tit, col: true, buttons: [{ label: "Hoy", value: t }, { label: `Mañana, ${diaCorto(addDays(t, 1))}`, value: addDays(t, 1) }, { label: `Próxima semana, ${diaCorto(lun)}`, value: lun },
    { label: "Elegir fecha", value: "otra" }, { label: "Quitar fecha", value: "sin" }, { label: "Cancelar", value: undefined }] });
  if (v === "otra") { v = await dialog({ title: tit, input: { type: "date", value: t }, buttons: [{ label: "Cancelar", value: undefined }, { label: "Aceptar", value: "__input", kind: "am" }] }); if (!v) return undefined; }
  return v == null ? undefined : v === "sin" ? null : v;
}
async function reprograma(ids) {
  ids = ids.filter(i => S.items[i] && !S.items[i].done); if (!ids.length) { toast("Elige actividades pendientes"); return false; }
  const v = await pideFecha(ids.length === 1 ? "Reprogramar" : `Reprogramar ${ids.length} actividades`); if (v === undefined) return false;
  conDeshacer(ids, v ? `Fecha: ${diaCorto(v)}` : "Sin fecha", () => ids.forEach(i => { const x = S.items[i]; x.due = v; x.recDay = null; if (!v) x.time = null; touch(x, "item"); }));
  return true;
}

/* ---- selección múltiple ---- */
let sel = null, lpT = null, lpOk = false, lpXY = null;
function selOn(id) { sel = new Set(id ? [id] : []); buzz("ok"); renderView(); renderSel(); }
function selOff() { if (!sel) return; sel = null; renderView(); renderSel(); }
function selToggle(id) { sel.has(id) ? sel.delete(id) : sel.add(id); document.querySelectorAll(".act").forEach(e => { const on = sel.has(e.dataset.id); e.classList.toggle("sel", on); }); renderSel(); }
const selIds = () => [...sel].filter(i => S.items[i] && !S.items[i].deleted);
function renderSel() {
  const b = $("#selbar"); b.hidden = !sel; document.body.classList.toggle("selmode", !!sel); if (!sel) return;
  const n = selIds().length, off = n ? "" : "disabled";
  b.innerHTML = `<div class="sb-h"><b>${n ? `${n} seleccionada${n > 1 ? "s" : ""}` : "Toca las actividades"}</b><button class="btn gh sm" data-a="s-all">Todas</button><button class="x" data-a="s-x" aria-label="Salir de selección">×</button></div>
    <div class="sb-b"><button class="btn gh sm" data-a="s-done" ${off}>Hecha</button><button class="btn gh sm" data-a="s-date" ${off}>Fecha</button><button class="btn gh sm" data-a="s-prio" ${off}>Prioridad</button><button class="btn gh sm" data-a="s-move" ${off}>Mover</button><button class="btn dg sm" data-a="s-del" ${off}>Eliminar</button></div>`;
}
async function selAccion(a) {
  const ids = selIds(), n = `${ids.length} actividad${ids.length === 1 ? "" : "es"}`, cada = fn => ids.forEach(i => { fn(S.items[i]); touch(S.items[i], "item"); });
  if (a === "s-x") { selOff(); return; }
  if (a === "s-all") { const v = [...document.querySelectorAll(".view:not([hidden]) .act")].map(e => e.dataset.id), todas = v.every(i => sel.has(i)); sel = new Set(todas ? [] : v); renderView(); renderSel(); return; }
  if (!ids.length) return;
  if (a === "s-done") conDeshacer(ids, `${n} cerrada${ids.length === 1 ? "" : "s"}`, () => ids.forEach(i => { if (!S.items[i].done) setDone(S.items[i], true); }));
  else if (a === "s-date") { if (!await reprograma(ids)) return; }
  else if (a === "s-prio") { const v = await dialog({ title: "Prioridad", col: true, buttons: [{ label: "Alta", value: "alta" }, { label: "Media", value: "media" }, { label: "Baja", value: "baja" }, { label: "Cancelar", value: null }] }); if (!v) return; conDeshacer(ids, `Prioridad ${v} en ${n}`, () => cada(x => { x.prio = v; })); }
  else if (a === "s-move") { const v = await dialog({ title: "Mover a", col: true, buttons: [...nbList().map(b => ({ label: b.name, value: b.id })), { label: "Cancelar", value: null }] }); if (!v) return; conDeshacer(ids, `${n} en ${S.nbs[v].name}`, () => { cada(x => { x.nb = v; }); markNbUsed(v); }); }
  else if (a === "s-del") conDeshacer(ids, `${n} en la papelera`, () => cada(x => { x.deleted = true; }));
  selOff();
}
document.addEventListener("pointerdown", e => {
  const r = e.target.closest(".act"); lpOk = false; clearTimeout(lpT); if (!r || sel || sheetOpen || e.button) return;
  lpXY = [e.clientX, e.clientY]; lpT = setTimeout(() => { lpOk = true; selOn(r.dataset.id); }, 500);
}, { passive: true });
document.addEventListener("pointermove", e => { if (lpXY && Math.hypot(e.clientX - lpXY[0], e.clientY - lpXY[1]) > 10) clearTimeout(lpT); }, { passive: true });
["pointerup", "pointercancel"].forEach(k => document.addEventListener(k, () => clearTimeout(lpT), { passive: true }));
document.addEventListener("scroll", () => clearTimeout(lpT), { passive: true, capture: true });
document.addEventListener("click", e => { if (lpOk) { lpOk = false; e.stopPropagation(); e.preventDefault(); } }, true); // el toque que abrió la selección no cuenta como clic
document.addEventListener("contextmenu", e => { if (e.target.closest(".act") && matchMedia("(pointer:coarse)").matches) e.preventDefault(); });

/* ---- orden y filtros de la lista ---- */
const flt = { resp: "", area: "", prio: "" };
const ORD = { fecha: "Fecha tentativa", prio: "Prioridad", nueva: "Más recientes" };
const nFlt = () => Object.values(flt).filter(Boolean).length;
const pasaFlt = i => (!flt.resp || i.resp === flt.resp) && (!flt.area || i.area === flt.area) && (!flt.prio || i.prio === flt.prio);
const PR = { alta: 0, media: 1, baja: 2 };
function ordena(a, b) {
  if (a.done !== b.done || a.done || !prefs.sort || prefs.sort === "fecha") return sortItems(a, b);
  return prefs.sort === "prio" ? PR[a.prio] - PR[b.prio] || sortItems(a, b) : b.created - a.created;
}
function abreFiltros() {
  openSheet("flt", () => {
    const its = itemsOf(curNb().id), op = (k, tit, vals) => `<label class="fl" for="f_${k}">${tit}</label><select class="fi" id="f_${k}"><option value="">Cualquiera</option>${vals.map(v => `<option ${flt[k] === v ? "selected" : ""} value="${esc(v)}">${esc(v)}</option>`).join("")}</select>`;
    const un = k => [...new Set(its.map(i => i[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    $("#sheet").innerHTML = `<div class="sh-h"><h3>Orden y filtros</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <label class="fl">Ordenar por</label><div class="seg g-niv" id="fOrd">${Object.entries(ORD).map(([k, v]) => `<button data-o="${k}" class="${(prefs.sort || "fecha") === k ? "on" : ""}">${v}</button>`).join("")}</div>
      ${op("resp", "Responsable", un("resp"))}${op("area", "Área", un("area"))}${op("prio", "Prioridad", ["alta", "media", "baja"])}
      <div class="sh-act"><button class="btn gh" id="fNo">Quitar filtros</button><button class="btn am" data-a="close-sheet" style="flex:1">Ver lista</button></div>`;
    $("#fOrd").onclick = e => { const b = e.target.closest("[data-o]"); if (!b) return; prefs.sort = b.dataset.o; savePrefs(); renderList(); $("#fOrd").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
    ["resp", "area", "prio"].forEach(k => { $("#f_" + k).onchange = e => { flt[k] = e.target.value; renderList(); }; });
    $("#fNo").onclick = () => { flt.resp = flt.area = flt.prio = ""; renderList(); sheetRender(); };
  });
}

/* ---- papelera: 30 días ---- */
const DIAS_PAP = 30;
const papelera = () => Object.values(S.items).filter(i => i.deleted && i.text && !esRegistro(i) && i.updated > now() - DIAS_PAP * 864e5).sort((a, b) => b.updated - a.updated);
function abrePapelera() {
  openSheet("pap", () => {
    const l = papelera();
    $("#sheet").innerHTML = `<div class="sh-h"><h3>Papelera</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <p class="hint">Lo eliminado se conserva ${DIAS_PAP} días en todos tus equipos.</p>
      ${l.length ? l.map(i => `<div class="snap"><div class="w">${esc(i.text)}<small>${esc(S.nbs[i.nb]?.name || "Cuaderno")} · eliminada el ${pretty(tsToYmd(i.updated))}</small></div><button class="btn gh sm" data-a="pap-res" data-id="${esc(i.id)}">Restaurar</button></div>`).join("") : `<div class="empty"><p>La papelera está vacía.</p></div>`}`;
  });
}
function restaura(id) {
  const it = S.items[id]; if (!it) return; const nb = S.nbs[it.nb];
  if (!nb) it.nb = curNb().id; else if (nb.deleted) { nb.deleted = false; touch(nb, "nb"); }
  it.deleted = false; touch(it, "item"); commit(); toast(`Restaurada en ${S.nbs[it.nb].name}`); if (sheetKind === "pap") sheetRender();
}
function limpiaPapelera() { // pasado el plazo se liberan el registro local y la foto
  if (prefs.purga === today()) return; prefs.purga = today(); savePrefs(); let n = 0;
  for (const i of Object.values(S.items)) if (i.deleted && !S.dirty[i.id] && i.updated < now() - DIAS_PAP * 864e5) { if (i.photo?.path) S.photoDel.push(i.photo.path); idbDel(i.id).catch(() => {}); delete S.items[i.id]; n++; }
  if (n) persist();
}

/* ---- reporte en PDF con evidencia ---- */
function abreReporte() {
  const v = { nb: curNb().id, per: "todo", est: "todas", ...(prefs.rep || {}) }; if (v.nb !== "all" && (!S.nbs[v.nb] || S.nbs[v.nb].deleted)) v.nb = curNb().id;
  openSheet("rep", () => {
    const op = (l, x) => l.map(([k, t]) => `<option value="${esc(k)}" ${k === x ? "selected" : ""}>${esc(t)}</option>`).join("");
    $("#sheet").innerHTML = `<div class="sh-h"><h3>Reporte en PDF</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
      <label class="fl" for="rTit">Título</label><input class="fi" id="rTit" value="${esc(prefs.repTit || "Reporte de actividades")}" maxlength="90">
      <div class="g2"><div><label class="fl" for="rNb">Cuaderno</label><select class="fi" id="rNb">${op([["all", "Todos"], ...nbList().map(n => [n.id, n.name])], v.nb)}</select></div>
      <div><label class="fl" for="rEst">Estado</label><select class="fi" id="rEst">${op([["todas", "Todas"], ["pend", "Pendientes"], ["over", "Vencidas"], ["done", "Hechas"]], v.est)}</select></div>
      <div><label class="fl" for="rPer">Periodo</label><select class="fi" id="rPer">${op([["todo", "Todo"], ["sem", "Esta semana"], ["mes", "Este mes"], ["rango", "Elegir fechas"]], v.per)}</select></div>
      <div><label class="fl" for="rAut">Elaborado por</label><input class="fi" id="rAut" value="${esc(prefs.autor || "")}" placeholder="Nombre y cargo" maxlength="80"></div></div>
      <div class="g2" id="rRan" ${v.per === "rango" ? "" : "hidden"}><div><label class="fl" for="rDe">Desde</label><input type="date" class="fi" id="rDe" value="${v.de || today().slice(0, 8) + "01"}"></div><div><label class="fl" for="rHa">Hasta</label><input type="date" class="fi" id="rHa" value="${v.ha || today()}"></div></div>
      <div class="set-row"><div class="lb">Incluir fotos de evidencia</div><button class="sw ${prefs.repFoto === false ? "" : "on"}" id="rFot" role="switch" aria-checked="${prefs.repFoto !== false}" aria-label="Incluir fotos"></button></div>
      <p class="hint" id="rMsg">Se abre la ventana de impresión: elige "Guardar como PDF" o tu impresora.</p>
      <div class="sh-act"><button class="btn gh" data-a="report">Copiar como texto</button><button class="btn am" id="rGen" style="flex:1">Generar PDF</button></div>`;
    $("#rPer").onchange = e => { $("#rRan").hidden = e.target.value !== "rango"; };
    $("#rFot").onclick = e => { const b = e.currentTarget, on = b.classList.toggle("on"); b.setAttribute("aria-checked", on); };
    $("#rGen").onclick = () => generaPDF().catch(e => { toast("No se pudo generar: " + msgErr(e)); const b = $("#rGen"); if (b) b.disabled = false; });
  });
}
function filtraReporte({ nb, est, per, de, ha }) {
  const t = today(); if (per === "sem") { de = monday(t); ha = addDays(de, 6); } if (per === "mes") { de = t.slice(0, 8) + "01"; const d = parseYmd(de); d.setMonth(d.getMonth() + 1); d.setDate(0); ha = ymd(d); }
  const en = s => !!s && s >= de && s <= ha;
  const l = (nb === "all" ? workItems() : itemsOf(nb).filter(i => !esRegistro(i))).filter(i => passFilter(i, est === "todas" ? "all" : est, t) && (per === "todo" || en(i.due) || (i.done && en(tsToYmd(i.doneAt)))));
  return { l: l.sort(sortItems), rango: per === "todo" ? "Todo el registro" : `${pretty(de)} al ${pretty(ha)}` };
}
async function generaPDF() {
  const v = { nb: $("#rNb").value, est: $("#rEst").value, per: $("#rPer").value, de: $("#rDe").value, ha: $("#rHa").value }, fotos = $("#rFot").classList.contains("on"), tit = $("#rTit").value.trim() || "Reporte de actividades", aut = $("#rAut").value.trim();
  if (v.per === "rango" && (!v.de || !v.ha || v.de > v.ha)) { toast("Revisa las fechas: \"Desde\" va antes que \"Hasta\""); return; }
  const { l, rango } = filtraReporte(v); if (!l.length) { toast("No hay actividades con esos filtros"); return; }
  Object.assign(prefs, { rep: v, repFoto: fotos, repTit: tit, autor: aut }); savePrefs();
  $("#rGen").disabled = true; const s = stats(l), t = today(), con = fotos ? l.map((i, n) => [i, n + 1]).filter(([i]) => i.photo) : [], figs = [];
  for (const [i, n] of con) { const m = $("#rMsg"); if (!m) return; m.textContent = `Preparando foto ${figs.length + 1} de ${con.length}`; figs.push([i, n, await photoURL(i).catch(() => null)]); }
  const est = i => i.done ? (lateDays(i) ? `Hecha, ${lateDays(i)} d tarde` : "Hecha") : i.due && i.due < t ? `Vencida, ${diffDays(t, i.due)} d` : "Pendiente";
  $("#print").innerHTML = `<header><h1>${esc(tit)}</h1><table class="p-cab"><tr><td><b>Cuaderno</b>${esc(v.nb === "all" ? "Todos" : S.nbs[v.nb].name)}</td><td><b>Periodo</b>${rango}</td><td><b>Elaborado por</b>${esc(aut) || "Sin indicar"}</td><td><b>Fecha</b>${pretty(t)}</td></tr></table></header>
    <div class="p-kpi">${[[s.total, "Actividades"], [s.done, "Hechas"], [s.pend, "Pendientes"], [s.over, "Vencidas"], [s.pct + "%", "Avance"], [s.plazo == null ? "Sin dato" : s.plazo + "%", "En plazo"]].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("")}</div>
    <table class="p-tab"><thead><tr><th>N.°</th><th>Actividad</th><th>Responsable</th><th>Área</th><th>Prioridad</th><th>Tentativa</th><th>Real</th><th>Estado</th></tr></thead><tbody>
    ${l.map((i, n) => `<tr><td>${n + 1}</td><td><b>${esc(i.text)}</b>${v.nb === "all" ? `<small>${esc(S.nbs[i.nb]?.name || "")}</small>` : ""}${i.subs.map(x => `<small>${x.d ? "☑" : "☐"} ${esc(x.t)}</small>`).join("")}${i.obs ? `<small>Obs.: ${esc(i.obs)}</small>` : ""}</td><td>${esc(i.resp)}</td><td>${esc(i.area)}</td><td>${i.prio[0].toUpperCase() + i.prio.slice(1)}</td><td>${i.due ? pretty(i.due) : ""}${i.time ? " " + i.time : ""}</td><td>${i.done ? pretty(tsToYmd(i.doneAt)) : ""}</td><td class="${i.done ? "" : i.due && i.due < t ? "p-v" : ""}">${est(i)}</td></tr>`).join("")}</tbody></table>
    ${figs.length ? `<h2>Evidencia fotográfica</h2><div class="p-fot">${figs.map(([i, n, u]) => `<figure>${u ? `<img src="${u}" alt="">` : `<div class="p-no">Foto no disponible en este equipo</div>`}<figcaption><b>N.° ${n}.</b> ${esc(i.text)}${i.done ? ` (${pretty(tsToYmd(i.doneAt))})` : ""}</figcaption></figure>`).join("")}</div>` : ""}
    <div class="p-fir"><div>Elaborado por<br>${esc(aut)}</div><div>Revisado por</div></div>`;
  await Promise.all([...document.querySelectorAll("#print img")].map(x => x.decode().catch(() => {})));
  const b = $("#rGen"); if (b) b.disabled = false; const m = $("#rMsg"); if (m) m.textContent = "Listo. Si no ves la ventana de impresión, toca otra vez Generar PDF.";
  const nom = `${tit} ${t}`.replace(/[^\p{L}\d _.-]/gu, ""), ant = document.title;
  if (NATIVE?.print) { NATIVE.print(nom); return; }
  document.title = nom; window.print(); setTimeout(() => { document.title = ant; }, 1500);
}

/* ---- respaldo completo con fotos ---- */
const aDataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
function deDataURL(u) { const [h, b] = u.split(","), s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: (h.match(/^data:(image\/[\w+.-]+)/) || [])[1] || "image/jpeg" }); }
async function exportCompleto() {
  const d = exportState(); d.photos = {}; let mal = 0; const l = allItems().filter(i => i.photo);
  for (const i of l) { try { await photoURL(i); const r = await idbGet(i.id); d.photos[i.id] = await aDataURL(r.blob); } catch (e) { mal++; } }
  download(new Blob([JSON.stringify(d)], { type: "application/json" }), `cuadernillo-completo-${today()}.json`);
  if (mal || !NATIVE) toast(`Respaldo con ${l.length - mal} foto${l.length - mal === 1 ? "" : "s"}${mal ? `. ${mal} no se pudieron leer` : ""}`);
}
async function importaFotos(ph) {
  for (const k in ph || {}) { const it = S.items[safeId(k)]; if (!it || it.deleted || !/^data:image\//.test(ph[k])) continue; const v = now(); try { await idbPut(it.id, { blob: deDataURL(ph[k]), v }); } catch (e) { continue; } photoCache.delete(it.id); it.photo = { path: null, v, pending: true }; touch(it, "item"); }
  commit();
}

/* ---- versión nueva del APK ---- */
const apkN = v => +(String(v).match(/(\d+)$/) || [0, 0])[1];
let apkNuevo = null;
async function buscaApk(manual) {
  if (!NATIVE?.version || (!manual && prefs.apkDia === today())) return;
  try {
    const l = await (await pide("https://api.github.com/repos/juancnr25/calc-natural/releases?per_page=15", {}, 15000)).json();
    prefs.apkDia = today(); savePrefs();
    const x = l.find(r => /^cuadernillo-v/.test(r.tag_name) && r.assets?.[0]); apkNuevo = x && apkN(x.tag_name) > apkN(NATIVE.version()) ? { v: x.tag_name.replace("cuadernillo-", ""), url: x.assets[0].browser_download_url } : null;
    if (apkNuevo) toast(`Hay una versión nueva: ${apkNuevo.v}`, { label: "Descargar", fn: () => { location.href = apkNuevo.url; } }, 12000); else if (manual) toast("Tienes la última versión");
  } catch (e) { if (manual) toast("No se pudo consultar: " + msgErr(e)); }
  if (sheetKind === "settings") renderSettings();
}

/* ---- novedades, una sola vez por versión ---- */
function novedades() {
  prefs.visto = VERSION; savePrefs();
  const n = [["Hoy", "Reúne lo vencido, lo de hoy y tu turno, de todos los cuadernos."], ["Escribe natural", "Prueba: Revisar eslingas mañana 8am @Carlos #Muelle !alta"], ["Avisos con hora", "Ponle hora a una actividad y te avisa en ese momento."],
    ["Reporte en PDF", "Menú ⋯ del cuaderno. Incluye indicadores, fotos y firmas."], ["Varias a la vez", "Mantén presionada una actividad para seleccionar y cambiar varias."], ["Papelera", "Lo eliminado se recupera durante 30 días, desde Ajustes."]];
  openSheet("nov", () => { $("#sheet").innerHTML = `<div class="sh-h"><h3>Novedades de la versión 5</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>${n.map(([t, x]) => `<div class="nov"><b>${t}</b><p>${esc(x)}</p></div>`).join("")}<p class="hint">Ajustes ahora está arriba, en el engranaje.</p><div class="sh-act"><button class="btn am" data-a="close-sheet" style="flex:1">Entendido</button></div>`; });
}
function proAccion(a, t) {
  const id = t.dataset.id;
  switch (a) {
    case "pos": reprograma([id]); return true;
    case "over-fecha": reprograma(workItems().filter(i => !i.done && i.due && i.due < today()).map(i => i.id)); return true;
    case "sel-on": sel ? selOff() : selOn(); return true;
    case "flt": abreFiltros(); return true;
    case "flt-x": flt[t.dataset.k] = ""; renderList(); return true;
    case "papelera": abrePapelera(); return true;
    case "pap-res": restaura(id); return true;
    case "rep": abreReporte(); return true;
    case "x-full": exportCompleto(); return true;
    case "smart": prefs.smart = !prefs.smart; savePrefs(); renderSettings(); return true;
    case "apk": apkNuevo ? location.href = apkNuevo.url : buscaApk(true); return true;
    case "cal-all": prefs.calAll = !prefs.calAll; savePrefs(); renderCal(); return true;
    case "novedades": novedades(); return true;
  }
  if (a.startsWith("s-")) { selAccion(a); return true; }
  return false;
}
/* teclado en la PC */
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || sheetOpen || $("#dlgBg").classList.contains("open") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === "Escape" && sel) selOff();
  else if (e.key === "n") { e.preventDefault(); openItem(null); }
  else if (e.key === "/") { e.preventDefault(); setView("list"); $("#q").focus(); }
  else if (/^[1-5]$/.test(e.key) && VIEWS[e.key - 1]) setView(VIEWS[e.key - 1][0]);
});

/* ---- editor de actividad ---- */
let draft = null;
function openItem(id, preset = {}) {
  const base = id ? S.items[id] : normItem({ id: uid(), nb: curNb().id, prio: prefs.lastPrio, created: now(), ...preset });
  if (!base) return;
  draft = { isNew: !id, it: JSON.parse(JSON.stringify(base)), real: base.done ? tsToYmd(base.doneAt) : "", photoBlob: null, photoChanged: false, previewURL: null, no: new Set(), tocado: {} };
  const b = draft.it; draft.pre = { due: b.due, time: b.time, resp: b.resp, area: b.area, rec: b.rec, prio: b.prio }; draft.ini = borradorDe({ ...draft, it: { ...b, text: id ? b.text : "" } });
  openSheet("item", renderEditor);
  if (!id) setTimeout(() => $("#eText")?.focus(), 260);
}
function readDraft() {
  if (!draft || !$("#eText")) return;
  const it = draft.it;
  it.text = $("#eText").value; it.due = $("#eDue").value || null; it.time = $("#eTime").value || null; it.resp = $("#eResp").value; it.area = $("#eArea").value;
  it.obs = $("#eObs").value; it.rec = $("#eRec").value || null; it.nb = $("#eNb").value; draft.real = $("#eReal").value;
}
function renderEditor() {
  const d = draft, it = d.it;
  const resps = [...new Set(allItems().map(i => i.resp).filter(Boolean))].sort();
  const areas = [...new Set(allItems().map(i => i.area).filter(Boolean))].sort();
  $("#sheet").innerHTML = `<div class="sh-h"><h3>${d.isNew ? "Nueva actividad" : "Editar actividad"}</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
    <label class="fl" for="eText">Actividad</label>
    <textarea class="fi" id="eText" rows="2" placeholder="${d.isNew && prefs.smart ? "Ej.: Inspección de eslingas mañana 8am @Carlos #Muelle_1" : "Ej.: Inspección de eslingas en Muelle 1"}">${esc(it.text)}</textarea><div class="hits" id="eHits"></div>
    <label class="fl">Prioridad</label>
    <div class="prio" id="ePrio">${["alta", "media", "baja"].map(p => `<button type="button" data-p="${p}" class="${it.prio === p ? "on" : ""}" style="flex:1">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</div>
    <div class="g2">
      <div><label class="fl" for="eDue">Fecha tentativa</label><input type="date" class="fi" id="eDue" value="${it.due || ""}"></div>
      <div><label class="fl" for="eTime">Hora de aviso</label><input type="time" class="fi" id="eTime" value="${it.time || ""}"></div>
      <div><label class="fl" for="eReal">Fecha real</label><input type="date" class="fi" id="eReal" value="${d.real}"></div>
      <div><label class="fl" for="eResp">Responsable</label><input class="fi" id="eResp" list="dlResp" value="${esc(it.resp)}" placeholder="Nombre" autocomplete="off"></div>
      <div><label class="fl" for="eArea">Área</label><input class="fi" id="eArea" list="dlArea" value="${esc(it.area)}" placeholder="Ej.: Muelle 1" autocomplete="off"></div>
      <div class="g-rec"><label class="fl" for="eRec">Repetición</label><select class="fi" id="eRec"><option value="">No se repite</option>${Object.entries(REC).map(([k, v]) => `<option value="${k}" ${it.rec === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="g-nb"><label class="fl" for="eNb">Cuaderno</label><select class="fi" id="eNb">${nbList().map(n => `<option value="${esc(n.id)}" ${it.nb === n.id ? "selected" : ""}>${esc(n.name)}</option>`).join("")}</select></div>
    </div>
    <datalist id="dlResp">${resps.map(r => `<option value="${esc(r)}">`).join("")}</datalist>
    <datalist id="dlArea">${areas.map(r => `<option value="${esc(r)}">`).join("")}</datalist>
    <p class="hint" id="eAviso" ${it.time ? "" : "hidden"}>${hintAviso()}</p>
    <p class="hint">Al poner la fecha real, la actividad queda como desarrollada.${it.rec ? " Al cerrarla se crea la siguiente repetición." : ""}</p>
    <label class="fl">Subtareas</label>
    <div class="subs" id="eSubs"></div>
    <div class="addsub"><input class="fi" id="eSubNew" placeholder="Agregar subtarea" enterkeyhint="done"><button class="btn gh" type="button" id="eSubAdd" aria-label="Agregar subtarea">+</button></div>
    <label class="fl" for="eObs">Observación</label>
    <textarea class="fi" id="eObs" rows="2" placeholder="Hallazgos, acuerdos, evidencia adicional">${esc(it.obs)}</textarea>
    <label class="fl">Evidencia fotográfica</label>
    <div class="photo-box" id="ePhoto"></div>
    <div class="sh-act">
      ${d.isNew ? "" : `<button class="btn dg" type="button" id="eDel">Eliminar</button><button class="btn gh" type="button" id="eDup">Duplicar</button>`}
      <span class="sp"></span>
      ${d.real ? "" : `<button class="btn gh" type="button" id="eDoneNow">Hecha hoy</button>`}
      <button class="btn am" type="button" id="eSave">Guardar</button>
    </div>`;
  renderSubs(); renderPhotoBox();
  $("#ePrio").onclick = e => { const b = e.target.closest("[data-p]"); if (!b) return; it.prio = b.dataset.p; d.tocado.prio = true;
    $("#ePrio").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
  const addSub = () => { const v = $("#eSubNew").value.trim(); if (!v) return; it.subs.push({ id: uid(), t: v, d: false }); $("#eSubNew").value = ""; renderSubs(); $("#eSubNew").focus(); };
  $("#eSubAdd").onclick = addSub;
  $("#eSubNew").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addSub(); } };
  $("#eSave").onclick = saveDraft;
  if ($("#eDoneNow")) $("#eDoneNow").onclick = () => { $("#eReal").value = today(); saveDraft(); };
  if ($("#eDel")) $("#eDel").onclick = () => { const id = it.id; d.guardado = true; closeSheet(); setTimeout(() => delItem(id), 60); };
  if ($("#eDup")) $("#eDup").onclick = () => { readDraft(); const c = { ...it }; d.guardado = true; closeSheet(); setTimeout(() => {
    const n = addItem({ ...c, id: uid(), created: now(), done: false, doneAt: null, photo: null, recNext: null, subs: c.subs.map(x => ({ id: uid(), t: x.t, d: false })) }); commit(); openItem(n.id); toast("Copia creada"); }, 80); };
  if (d.isNew) {
    $("#eText").oninput = pintaRapido;
    [["due", "#eDue"], ["time", "#eTime"], ["resp", "#eResp"], ["area", "#eArea"], ["rec", "#eRec"]].forEach(([k, q]) => $(q).addEventListener("input", () => { d.tocado[k] = true; }));
    $("#eHits").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.lin) creaLineas(); else { d.no.add(b.dataset.no); pintaRapido(); } };
    pintaRapido();
  }
  $("#eTime").addEventListener("input", () => { $("#eAviso").hidden = !$("#eTime").value; if ($("#eTime").value && !$("#eDue").value) { $("#eDue").value = today(); d.tocado.due = true; } });
  $("#eRec").onchange = () => { readDraft(); renderEditor(); };
}
function renderSubs() {
  const it = draft.it;
  $("#eSubs").innerHTML = it.subs.map(s => `<div class="sub ${s.d ? "d" : ""}"><button class="chk" type="button" data-sid="${s.id}" data-op="t">${I.check}</button>
    <span class="st">${esc(s.t)}</span><button class="rm" type="button" data-sid="${s.id}" data-op="r" aria-label="Quitar">×</button></div>`).join("");
  $("#eSubs").onclick = e => { const b = e.target.closest("[data-sid]"); if (!b) return; const s = it.subs.find(x => x.id === b.dataset.sid); if (!s) return;
    if (b.dataset.op === "t") s.d = !s.d; else it.subs = it.subs.filter(x => x !== s); renderSubs(); };
}
async function renderPhotoBox() {
  const d = draft, box = $("#ePhoto"); if (!box) return;
  let url = null;
  if (d.photoChanged) url = d.photoBlob ? (d.previewURL = d.previewURL || URL.createObjectURL(d.photoBlob)) : null;
  else if (d.it.photo) { box.innerHTML = `<span class="ph-empty">Cargando foto…</span>`; url = await photoURL(S.items[d.it.id] || d.it).catch(() => null); }
  if (!draft || $("#ePhoto") !== box) return;
  box.innerHTML = (url ? `<img class="thumb" src="${url}" alt="Evidencia" id="eThumb">` : d.it.photo && !d.photoChanged ? `<span class="ph-empty">La foto se descargará al sincronizar.</span>` : `<span class="ph-empty">Sin foto</span>`) +
    `<button class="btn gh sm" type="button" data-ph="cam">${I.cam} Tomar foto</button><button class="btn gh sm" type="button" data-ph="lib">Galería</button>` +
    ((url || d.it.photo) && !(d.photoChanged && !d.photoBlob) ? `<button class="btn dg sm" type="button" data-ph="rm">Quitar</button>` : "");
  box.onclick = e => {
    if (e.target.id === "eThumb") { $("#lbImg").src = e.target.src; $("#lightbox").classList.add("open"); return; }
    const b = e.target.closest("[data-ph]"); if (!b) return;
    if (b.dataset.ph === "cam") $("#photoCam").click();
    else if (b.dataset.ph === "lib") $("#photoLib").click();
    else { d.photoChanged = true; d.photoBlob = null; renderPhotoBox(); }
  };
}
async function onPhotoPicked(e) {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !draft) return;
  try { const blob = await compressImage(f); draft.photoBlob = blob; draft.photoChanged = true; if (draft.previewURL) URL.revokeObjectURL(draft.previewURL); draft.previewURL = null; renderPhotoBox(); buzz("ok"); }
  catch (err) { toast("No se pudo leer la imagen"); }
}
async function saveDraft() {
  if (draft.guardando) return;
  readDraft();
  const d = draft, src = d.it, text = (d.isNew ? limpiaRapido(src.text, d) : src.text).trim();
  if (!text) { toast("Escribe la actividad"); $("#eText").focus(); buzz("warn"); return; }
  d.guardando = true;
  let foto;
  if (d.photoChanged) {
    if (d.photoBlob) {
      const v = now();
      try { await idbPut(src.id, { blob: d.photoBlob, v }); } catch (e) { d.guardando = false; toast("No hay espacio para la foto en este equipo"); return; }
      foto = { v, pending: true };
    } else { await idbDel(src.id).catch(() => {}); foto = null; }
    photoCache.delete(src.id);
  }
  let it = S.items[src.id]; // se lee después de esperar: la sincronización pudo traer otra versión
  if (d.isNew) it = S.items[src.id] = normItem({ ...src, text });
  else if (!it || it.deleted) { d.guardado = true; closeSheet(); toast("Esa actividad ya no existe"); return; }
  if (it.due !== src.due || it.rec !== src.rec) it.recDay = null;
  Object.assign(it, { text, prio: src.prio, due: src.due, time: src.due ? src.time : null, resp: src.resp.trim(), area: src.area.trim(), obs: src.obs.trim(),
    subs: src.subs, rec: src.rec, nb: S.nbs[src.nb] ? src.nb : curNb().id });
  if (foto) it.photo = { path: it.photo?.path || null, ...foto };
  else if (foto === null) { if (it.photo?.path) S.photoDel.push(it.photo.path); it.photo = null; }
  touch(it, "item"); markNbUsed(it.nb);
  if (d.real && !it.done) setDone(it, true, d.real);
  else if (d.real && it.done) it.doneAt = ymdToTs(d.real);
  else if (!d.real && it.done) setDone(it, false);
  prefs.lastPrio = src.prio; savePrefs();
  if (d.previewURL) URL.revokeObjectURL(d.previewURL);
  if (it.time && !it.done) pideAvisos();
  d.guardado = true;
  closeSheet(); commit(); buzz("ok");
  toast(d.isNew ? "Actividad agregada" : "Cambios guardados");
}

/* ---- cuadernos ---- */
async function newNb() {
  const name = await promptDlg("Nuevo cuaderno", "", `Apuntes ${nbList().length + 1}`, "Nombre del cuaderno");
  if (!name) return;
  const id = uid(); S.nbs[id] = { id, name, created: now(), updated: now(), deleted: false }; touch(S.nbs[id], "nb");
  S.active = id; commit(); toast("Cuaderno creado");
}
async function nbMenu(id) {
  const nb = S.nbs[id]; if (!nb) return;
  const a = await dialog({ title: nb.name, msg: `${itemsOf(id).length} actividades`, col: true, buttons: [
    { label: "Reporte en PDF", value: "rep", kind: "am" }, { label: "Exportar a Excel", value: "xls" }, { label: "Borrar hechas", value: "limpia" },
    { label: "Renombrar", value: "ren", kind: "gh" }, { label: "Eliminar cuaderno", value: "del", kind: "dg" }, { label: "Cancelar", value: null, kind: "gh" }] });
  if (a === "rep" || a === "limpia") { if (S.active !== id) { S.active = id; persist(); renderAll(); } if (a === "rep") { prefs.rep = { ...(prefs.rep || {}), nb: id }; abreReporte(); } else clearDone(); }
  else if (a === "xls") exportExcel();
  else if (a === "ren") {
    const n = await promptDlg("Renombrar cuaderno", "", nb.name);
    if (n) { nb.name = n; nb.auto = false; touch(nb, "nb"); commit(); }
  } else if (a === "del") {
    if (nbList().length === 1) { toast("Debe quedar al menos un cuaderno"); return; }
    if (!await confirmDlg("Eliminar cuaderno", `Se eliminan "${nb.name}" y sus ${itemsOf(id).length} actividades en todos tus equipos. Puedes recuperarlas desde la papelera durante 30 días.`, "Eliminar", true)) return;
    nb.deleted = true; touch(nb, "nb");
    itemsOf(id).forEach(i => { i.deleted = true; touch(i, "item"); });
    if (S.active === id) S.active = nbList()[0].id;
    buzz("warn"); commit(); toast("Cuaderno eliminado");
  }
}
async function clearDone() {
  const done = itemsOf(curNb().id).filter(i => i.done && !i.id.startsWith("turno-")); // el historial del turno no se borra en bloque
  if (!done.length) { toast("No hay actividades desarrolladas"); return; }
  if (!await confirmDlg("Borrar desarrolladas", `${done.length} actividades hechas pasan a la papelera.`, "Borrar", true)) return;
  done.forEach(i => { i.deleted = true; touch(i, "item"); }); buzz("warn"); commit();
  toast(`${done.length} eliminadas`, { label: "Deshacer", fn: () => { done.forEach(({ id }) => { const i = S.items[id]; if (i) { i.deleted = false; touch(i, "item"); } }); commit(); } });
}

/* ---- reporte ---- */
function copyReport() {
  const nb = curNb(), items = itemsOf(nb.id).sort(sortItems), s = stats(items);
  let t = `CUADERNILLO DE APUNTES: ${nb.name}\nAvance ${s.pct}% (${s.done}/${s.total}) · En plazo ${s.plazo == null ? "—" : s.plazo + "%"} · Vencidas ${s.over}\nGenerado ${new Date().toLocaleString("es-PE")}\n${"=".repeat(48)}\n`;
  items.forEach((i, n) => {
    t += `${i.done ? "[X]" : "[ ]"} ${n + 1}. ${i.text} (${i.prio})\n`;
    t += `    Tentativa ${pretty(i.due)} | Real ${i.done ? pretty(tsToYmd(i.doneAt)) : "—"}${i.done && i.due ? (onTime(i) ? " | en plazo" : ` | +${lateDays(i)}d`) : ""}\n`;
    if (i.resp || i.area) t += `    ${i.resp ? "Resp.: " + i.resp : ""}${i.resp && i.area ? " | " : ""}${i.area ? "Área: " + i.area : ""}\n`;
    if (i.subs.length) t += `    Subtareas ${i.subs.filter(x => x.d).length}/${i.subs.length}\n`;
    if (i.obs) t += `    Obs.: ${i.obs}\n`;
  });
  if (NATIVE) { NATIVE.copy(t); toast("Reporte copiado"); return; }
  navigator.clipboard.writeText(t).then(() => toast("Reporte copiado")).catch(() => toast("No se pudo copiar"));
}

/* ---- Excel y JSON ---- */
const XH = ["Cuaderno", "Actividad", "Prioridad", "Estado", "Responsable", "Área", "Fecha tentativa", "Fecha real", "En plazo", "Días de atraso", "Repetición", "Subtareas", "Observación", "Evidencia", "ID", "Hora de aviso"];
function xRow(i) {
  const ot = onTime(i);
  return [S.nbs[i.nb]?.name || "", i.text, i.prio, i.done ? "Desarrollada" : (i.due && i.due < today() ? "Vencida" : "Pendiente"),
    i.resp, i.area, pretty(i.due), i.done ? pretty(tsToYmd(i.doneAt)) : "", ot == null ? "" : ot ? "Sí" : "No",
    i.done ? lateDays(i) : "", i.rec ? REC[i.rec] : "", i.subs.length ? `${i.subs.filter(s => s.d).length}/${i.subs.length}` : "", i.obs, i.photo ? "Sí" : "", i.id, i.time || ""];
}
const fname = ext => `cuadernillo-${today()}.${ext}`;
function download(blob, name) {
  if (NATIVE) { const r = new FileReader(); r.onload = () => NATIVE.saveFile(name, blob.type || "application/octet-stream", String(r.result).split(",")[1]); r.readAsDataURL(blob); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function sheetName(n, used) { let s = String(n).replace(/[\\/?*[\]:]/g, "-").slice(0, 28).trim() || "Cuaderno"; const b = s; let k = 2; while (used.has(s.toLowerCase())) s = b.slice(0, 25) + " " + k++; used.add(s.toLowerCase()); return s; }
let xlsxP = null;
function cargaXLSX() { // 880 KB: se carga solo cuando exportas o importas
  if (typeof XLSX !== "undefined") return Promise.resolve();
  if (!xlsxP) xlsxP = new Promise((ok, no) => { const e = document.createElement("script"); e.src = "xlsx.full.min.js"; e.onload = ok; e.onerror = () => { xlsxP = null; e.remove(); no(new Error("no se pudo cargar el módulo de Excel")); }; document.head.append(e); });
  return xlsxP;
}
async function exportExcel() {
  try { await cargaXLSX(); } catch (e) { toast("No se pudo exportar: " + e.message); return; }
  const wb = XLSX.utils.book_new(), used = new Set(["resumen", "todas"]);
  const g = stats(workItems());
  const res = [["CUADERNILLO DE APUNTES"], ["Generado", new Date().toLocaleString("es-PE")], [],
    ["Cuaderno", "Total", "Hechas", "Pendientes", "Vencidas", "% Avance", "% En plazo"]];
  nbList().map(n => [n, itemsOf(n.id).filter(i => !esRegistro(i))]).filter(([n, l]) => n.id !== TNB || l.length).forEach(([n, l]) => { const x = stats(l); res.push([n.name, x.total, x.done, x.pend, x.over, x.pct / 100, x.plazo == null ? "" : x.plazo / 100]); });
  res.push(["TOTAL", g.total, g.done, g.pend, g.over, g.pct / 100, g.plazo == null ? "" : g.plazo / 100]);
  const wr = XLSX.utils.aoa_to_sheet(res); wr["!cols"] = [{ wch: 32 }, { wch: 8 }, { wch: 8 }, { wch: 11 }, { wch: 9 }, { wch: 10 }, { wch: 11 }];
  for (let r = 4; r < res.length; r++) ["F", "G"].forEach(c => { const cell = wr[c + (r + 1)]; if (cell && typeof cell.v === "number") cell.z = "0%"; });
  XLSX.utils.book_append_sheet(wb, wr, "Resumen");
  const cols = [{ wch: 22 }, { wch: 48 }, { wch: 9 }, { wch: 13 }, { wch: 20 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 9 }, { wch: 9 }, { wch: 15 }, { wch: 10 }, { wch: 40 }, { wch: 9 }, { wch: 16 }];
  const all = [XH, ...allItems().sort(sortItems).map(xRow)];
  const wa = XLSX.utils.aoa_to_sheet(all); wa["!cols"] = cols; wa["!autofilter"] = { ref: `A1:P${all.length}` };
  XLSX.utils.book_append_sheet(wb, wa, "Todas");
  nbList().forEach(n => { const rows = [XH, ...itemsOf(n.id).sort(sortItems).map(xRow)]; const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = cols; XLSX.utils.book_append_sheet(wb, ws, sheetName(n.name, used)); });
  download(new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fname("xlsx")); if (!NATIVE) toast("Excel descargado");
}
function exportJSON() { download(new Blob([JSON.stringify(exportState(), null, 2)], { type: "application/json" }), fname("json")); if (!NATIVE) toast("Respaldo JSON descargado"); }
function toV4(d) {
  if (d && Array.isArray(d.lists)) { const s = fromLegacy(d); return { active: s.active, nbs: Object.values(s.nbs), items: Object.values(s.items) }; }
  if (d && Array.isArray(d.nbs)) return { active: d.active, nbs: d.nbs, items: d.items || [] };
  return null;
}
function applyImport(d, mode) {
  const v = toV4(d); if (!v || !v.nbs.length) throw new Error("Formato no reconocido");
  const keepN = new Set(), keepI = new Set();
  v.nbs = v.nbs.map(n => ({ ...n, id: safeId(n.id) || uid() }));
  v.items = v.items.map(x => ({ ...x, id: safeId(x.id) || uid(), nb: safeId(x.nb) }));
  v.nbs.forEach(n => { const nb = S.nbs[n.id] = { id: n.id, name: n.name || "Cuaderno", created: n.created || now(), updated: 0, deleted: false }; touch(nb, "nb"); keepN.add(n.id); });
  v.items.forEach(x => { const it = S.items[x.id] = normItem({ ...x, deleted: false }); touch(it, "item"); keepI.add(it.id); });
  if (mode === "replace") {
    Object.values(S.nbs).forEach(n => { if (!keepN.has(n.id) && !n.deleted) { n.deleted = true; touch(n, "nb"); } });
    Object.values(S.items).forEach(i => { if (!keepI.has(i.id) && !i.deleted) { i.deleted = true; touch(i, "item"); } });
  }
  pruneAutoNbs();
  if (v.active && S.nbs[v.active] && !S.nbs[v.active].deleted) S.active = v.active;
  commit();
}
async function importJSONData(data) {
  const v = toV4(data); if (!v) { toast("El JSON no tiene el formato del Cuadernillo"); return; }
  const a = await dialog({ title: "Importar respaldo JSON", msg: `${v.nbs.length} cuadernos y ${v.items.length} actividades.\n\nCombinar agrega y actualiza sin borrar nada. Reemplazar deja el cuadernillo igual al archivo.`,
    col: true, buttons: [{ label: "Combinar", value: "merge", kind: "am" }, { label: "Reemplazar todo", value: "replace", kind: "dg" }, { label: "Cancelar", value: null }] });
  if (!a) return;
  if (a === "replace" && signedIn()) await saveSnapshot("Antes de importar JSON").catch(() => {});
  applyImport(data, a); if (data.photos) await importaFotos(data.photos); toast("Respaldo importado"); buzz("ok");
}
function parseCellDate(v) {
  if (v === "" || v == null) return null;
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v).trim(); let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
async function importExcel(buf) {
  const wb = XLSX.read(buf, { type: "array" });
  const names = wb.SheetNames.some(n => norm(n) === "todas") ? wb.SheetNames.filter(n => norm(n) === "todas") : wb.SheetNames.filter(n => norm(n) !== "resumen");
  const plan = []; const nbByName = new Map(nbList().slice().reverse().map(n => [norm(n.name), n.id]));
  for (const sn of names) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: "", raw: true });
    let hi = rows.findIndex(r => r.some(c => norm(c) === "actividad")); if (hi < 0) continue;
    const H = rows[hi].map(norm); const col = k => H.findIndex(h => h === k || h.includes(k));
    const c = { id: H.indexOf("id"), act: col("actividad"), nb: col("cuaderno"), pr: col("prioridad"), est: col("estado"), resp: col("responsable"), area: col("area"), ten: col("tentativa"), real: col("real"), obs: col("observacion"), rec: col("repeticion"), hora: col("hora de aviso") };
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r], txt = String(row[c.act] || "").trim(); if (!txt) continue;
      const g = k => c[k] >= 0 ? row[c[k]] : "";
      const realS = parseCellDate(g("real")), estado = norm(g("est"));
      const done = c.est >= 0 && estado ? /desarroll|hech|list|complet|cerrad|^si$|^x$/.test(estado) : !!realS;
      const recS = norm(g("rec")); const rec = recS.includes("laborable") ? "l" : recS.includes("diar") ? "d" : recS.includes("seman") ? "w" : recS.includes("mens") ? "m" : null;
      plan.push({ id: String(g("id") || "").trim(), nbName: String((c.nb >= 0 && g("nb")) || sn).trim(), text: txt,
        prio: ["alta", "media", "baja"].find(p => norm(g("pr")).includes(p)) || "media", due: parseCellDate(g("ten")),
        done, real: realS, resp: String(g("resp") || "").trim(), area: String(g("area") || "").trim(), obs: String(g("obs") || "").trim(), rec, time: (String(g("hora") || "").trim().match(/^\d{1,2}:\d{2}$/) || [""])[0].padStart(5, "0").replace(/^0{5}$/, "") });
    }
  }
  if (!plan.length) { toast("No encontré actividades: la hoja necesita una columna \"Actividad\""); return; }
  const upd = plan.filter(p => p.id && S.items[p.id] && !S.items[p.id].deleted).length, nuevas = plan.length - upd;
  const nbNew = [...new Set(plan.filter(p => !(p.id && S.items[p.id])).map(p => norm(p.nbName)))].filter(n => !nbByName.has(n)).length;
  if (!await confirmDlg("Importar desde Excel", `${upd} actividad${upd === 1 ? " se actualiza" : "es se actualizan"} y ${nuevas} ${nuevas === 1 ? "se agrega" : "se agregan"}${nbNew ? ` (${nbNew} cuaderno${nbNew === 1 ? "" : "s"} nuevo${nbNew === 1 ? "" : "s"})` : ""}. No se borra nada.`, "Importar")) return;
  for (const p of plan) {
    let it = p.id && S.items[p.id] && !S.items[p.id].deleted ? S.items[p.id] : null;
    if (!it) {
      let nid = nbByName.get(norm(p.nbName));
      if (!nid) { nid = uid(); S.nbs[nid] = { id: nid, name: p.nbName, created: now(), updated: now(), deleted: false }; touch(S.nbs[nid], "nb"); nbByName.set(norm(p.nbName), nid); }
      it = addItem({ nb: nid, text: p.text });
    }
    Object.assign(it, { text: p.text, prio: p.prio, due: p.due, resp: p.resp, area: p.area, obs: p.obs, rec: p.rec, ...(p.time || !p.due ? { time: p.time || null } : {}) });
    if (p.done) { it.done = true; it.doneAt = p.real ? ymdToTs(p.real) : (it.doneAt || now()); } else { it.done = false; it.doneAt = null; }
    touch(it, "item"); markNbUsed(it.nb);
  }
  commit(); toast(`Excel importado: ${plan.length} filas`); buzz("ok");
}
function handleImportFile(f) {
  if (!f) return; const n = f.name.toLowerCase(), rd = new FileReader();
  if (n.endsWith(".json")) { rd.onload = () => { try { importJSONData(JSON.parse(rd.result)); } catch (e) { toast("JSON no válido"); } }; rd.readAsText(f); }
  else if (/\.xlsx?$/.test(n)) {
    rd.onload = () => { cargaXLSX().then(() => importExcel(rd.result)).catch(e => toast("No se pudo leer el Excel: " + e.message)); }; rd.readAsArrayBuffer(f);
  } else toast("Usa un archivo .json o .xlsx");
}

/* ---- ajustes ---- */
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (sheetKind === "settings") renderSettings(); });
function renderSettings() {
  if (sheetKind !== "settings") return;
  const hours = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${+prefs.pushHour === h ? "selected" : ""}>${pad(h)}:00</option>`).join("");
  let acc;
  if (!cloudReady()) acc = `<p class="warn">Falta la conexión a Supabase. Abre "Conexión avanzada" o completa config.js.</p>`;
  else if (!signedIn()) acc = `<p class="hint">Escribe tu clave de sincronización. Usa la misma en tu PC, tu Xiaomi y tu iPhone: con ella ves los mismos datos en los tres.</p>
    <label class="fl" for="auKey">Clave de sincronización</label>
    <input class="fi" id="auKey" value="${esc(auth.key)}" placeholder="Escribe tu clave" autocomplete="off" autocapitalize="off" spellcheck="false" style="font-family:var(--mono)">
    <div class="btns"><button class="btn am" data-a="au-key" ${auth.busy ? "disabled" : ""}>${auth.busy ? "Conectando…" : "Conectar"}</button></div>
    <p class="hint">Quien conozca la clave puede ver tus datos. Usa una de 10 caracteres o más, con letras y números, y no la compartas.</p>
    <details><summary>Entrar con correo</summary>
    <label class="fl" for="auEmail">Correo</label>
    <input class="fi" id="auEmail" type="email" inputmode="email" autocomplete="email" placeholder="tu@correo.com" value="${esc(auth.email)}">
    ${auth.sent ? `<label class="fl" for="auCode">Código o enlace del correo</label>
      <input class="fi" id="auCode" autocomplete="one-time-code" placeholder="123456 o pega el enlace" spellcheck="false" autocapitalize="off" style="font-family:var(--mono)">
      <div class="btns"><button class="btn am" data-a="au-verify" ${auth.busy ? "disabled" : ""}>Entrar</button><button class="btn gh" data-a="au-send" ${auth.busy ? "disabled" : ""}>Enviar otro código</button></div>
      <p class="hint">Si el correo no trae código: mantén presionado <b>Sign in</b>, elige <b>Copiar dirección del enlace</b> y pégalo aquí. No lo abras: el enlace sirve una sola vez.</p>`
    : `<div class="btns"><button class="btn am" data-a="au-send" ${auth.busy ? "disabled" : ""}>${auth.busy ? "Enviando…" : "Enviar código"}</button></div>`}</details>`;
  else acc = `<div class="acct"><span class="dot ${sync$.st}"></span><div style="min-width:0"><b>${keyMode() ? "Clave de sincronización" : esc(session.user.email)}</b><small id="setSyncMsg">${esc(sync$.msg)}</small></div></div>
    <div class="btns"><button class="btn am sm" data-a="sync-now">Sincronizar ahora</button><button class="btn gh sm" data-a="au-out">Cerrar sesión</button></div>`;
  const iosHint = isIOS && !isStandalone();
  $("#sheet").innerHTML = `<div class="sh-h"><h3>Ajustes</h3><button class="x" data-a="close-sheet" aria-label="Cerrar">×</button></div>
  <section class="set"><h4>Cuenta y sincronización</h4>${acc}
    <details><summary>Conexión avanzada</summary>
      <label class="fl" for="cfUrl">URL del proyecto</label><input class="fi" id="cfUrl" value="${esc(sbUrl())}" autocomplete="off" spellcheck="false">
      <label class="fl" for="cfKey">Clave publicable</label><input class="fi" id="cfKey" value="${esc(sbKey())}" autocomplete="off" spellcheck="false">
      <div class="btns"><button class="btn gh sm" data-a="save-conn">Guardar conexión</button></div></details></section>
  <section class="set"><h4>Avisos</h4>
    <div class="set-row"><div class="lb">Aviso diario en el celular<small>${NATIVE ? "Lo genera el propio celular, sin internet: vencidas, para hoy y próximos 3 días." : "Te llega con la app cerrada: vencidas, para hoy y próximos 3 días."}</small></div>
      <button class="sw ${prefs.push ? "on" : ""}" role="switch" aria-checked="${!!prefs.push}" data-a="push-toggle" aria-label="Aviso diario"></button></div>
    <div class="set-row"><div class="lb">Hora del aviso</div><select class="fi" id="pushHour" style="width:auto;min-width:110px">${hours}</select></div>
    <p class="hint">Las actividades con hora avisan en ese momento${NATIVE ? ", con el aviso diario activo o no. En Xiaomi activa también Inicio automático para esta app: Ajustes de Android › Aplicaciones › Cuadernillo." : " si el aviso está activo en este equipo."}</p>
    ${prefs.push ? `<div class="btns"><button class="btn gh sm" data-a="push-test">Enviar prueba ahora</button></div>` : ""}
    ${iosHint ? `<p class="warn">En iPhone y iPad instala primero la app: Safari › Compartir › "Añadir a pantalla de inicio". Luego activa el aviso desde la app instalada (iOS 16.4 o superior).</p>` : ""}
    ${!signedIn() && !NATIVE ? `<p class="hint">Necesitas iniciar sesión para recibir avisos.</p>` : ""}</section>
  <section class="set"><h4>Captura rápida</h4>
    <div class="set-row"><div class="lb">Entender fecha, hora y responsable<small>Al escribir "mañana 8am @Carlos #Muelle !alta" se llenan los campos.</small></div>
      <button class="sw ${prefs.smart ? "on" : ""}" role="switch" aria-checked="${!!prefs.smart}" data-a="smart" aria-label="Captura rápida"></button></div></section>
  <section class="set"><h4>Vibración háptica</h4>
    <div class="set-row"><div class="lb">Vibrar al tocar y escribir<small>Android vibra siempre. iPhone vibra con iOS 18 o superior al tocar botones. El iPad no tiene motor de vibración.</small></div>
      <button class="sw ${prefs.hap ? "on" : ""}" role="switch" aria-checked="${prefs.hap}" data-a="hap-toggle" aria-label="Vibración"></button></div></section>
  ${signedIn() ? `<section class="set"><h4>Historial de versiones</h4><p class="hint">Se guarda una copia automática por día (se conservan las 40 más recientes).</p>
    <div class="btns"><button class="btn gh sm" data-a="snap-now">Guardar versión ahora</button></div><div id="snapList"><p class="hint">Cargando…</p></div></section>` : ""}
  <section class="set"><h4>Datos</h4>
    <div class="btns"><button class="btn gh sm" data-a="x-excel">Exportar Excel</button><button class="btn gh sm" data-a="x-full">Respaldo con fotos</button><button class="btn gh sm" data-a="x-json">Exportar JSON</button><button class="btn gh sm" data-a="papelera">Papelera (${papelera().length})</button><button class="btn am sm" data-a="x-import">Importar Excel o JSON</button></div>
    <p class="hint">Para actualizar desde Excel: exporta, edita o agrega filas y vuelve a importar. La columna ID enlaza cada fila con su actividad.</p></section>
  <section class="set"><h4>Instalar como app</h4>
    ${installEvt && !NATIVE ? `<div class="btns"><button class="btn am sm" data-a="install">Instalar Cuadernillo</button></div>` : ""}
    <p class="hint">${NATIVE ? "Estás usando el APK de Android. La app revisa una vez al día si hay una versión nueva." : isStandalone() ? "Ya estás usando la app instalada." : isIOS ? "Safari › Compartir › \"Añadir a pantalla de inicio\"." : "Chrome › menú ⋮ › \"Instalar app\" o \"Agregar a pantalla principal\"."}</p></section>
  <div class="btns">${NATIVE ? (NATIVE.version ? `<button class="btn ${apkNuevo ? "am" : "gh"}" data-a="apk">${apkNuevo ? "Descargar " + apkNuevo.v : "Buscar actualización"}</button>` : "") : `<button class="btn gh" data-a="t-actualiza">Buscar actualización</button>`}<button class="btn gh" data-a="novedades">Novedades</button></div><p class="ver">Cuadernillo ${VERSION}${NATIVE ? (NATIVE.version ? ` · APK ${esc(NATIVE.version())}` : "") : `<br>${esc(location.host + location.pathname)}`}</p>`;
  const ph = $("#pushHour"); if (ph) ph.onchange = () => changePushHour(ph.value);
  if (signedIn()) loadSnaps();
}
async function loadSnaps() {
  const box = $("#snapList"); if (!box) return;
  try {
    const rows = await api("/rest/v1/cuad_snapshots?select=id,created_at,label,items_count&order=created_at.desc&limit=40");
    if (!$("#snapList")) return;
    box.innerHTML = rows.length ? rows.map(r => `<div class="snap"><div class="w">${esc(r.label || "Versión")}<small>${new Date(r.created_at).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" })} · ${r.items_count ?? "?"} act.</small></div>
      <button class="btn gh sm" data-a="snap-restore" data-id="${r.id}">Restaurar</button></div>`).join("") : `<p class="hint">Aún no hay versiones guardadas.</p>`;
  } catch (e) { box.innerHTML = `<p class="hint">No se pudo cargar el historial: ${esc(e.message)}</p>`; }
}

/* =====================================================================
   EVENTOS
   ===================================================================== */
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-a]"); if (!t) return;
  const a = t.dataset.a, id = t.dataset.id;
  if (t.tagName === "BUTTON" || a !== "open") e.stopPropagation();
  if (sel && t.closest(".act") && ["open", "toggle", "del", "pos"].includes(a)) { selToggle(t.closest(".act").dataset.id); return; }
  if (a.startsWith("t-")) { tAccion(a, t); return; }
  if (proAccion(a, t)) return;
  switch (a) {
    case "toggle": toggle(id); break;
    case "open": openItem(id); break;
    case "del": delItem(id); break;
    case "view": setView(t.dataset.v); break;
    case "nb": S.active = id; persist(); calRef = today(); if (prefs.view === "hoy" || prefs.view === "turno") setView("list"); renderAll(); break;
    case "nbmenu": nbMenu(id || curNb().id); break;
    case "newnb": newNb(); break;
    case "filter": prefs.filter = t.dataset.f; savePrefs(); if (t.id === "reminder" && prefs.view !== "list") setView("list"); renderView(); break;
    case "cprio": prefs.lastPrio = t.dataset.p; savePrefs(); renderList(); break;
    case "fab": openItem(null); break;
    case "cal-nav": calNav(+t.dataset.d); break;
    case "cal-today": calRef = today(); renderCal(); break;
    case "cal-mode": prefs.calMode = t.dataset.m; savePrefs(); renderCal(); break;
    case "day": openDay(t.dataset.ds); break;
    case "add-day": openItem(null, { due: t.dataset.ds }); break;
    case "kpi-scope": prefs.kpiScope = t.dataset.s; savePrefs(); renderKpi(); break;
    case "report": copyReport(); break;
    case "cleardone": clearDone(); break;
    case "settings": openSheet("settings", renderSettings); break;
    case "close-sheet": closeSheet(); break;
    case "lb-close": $("#lightbox").classList.remove("open"); break;
    case "au-key": loginWithKey(); break;
    case "au-send": sendCode(); break;
    case "au-verify": verifyCode(); break;
    case "au-out": signOut(); break;
    case "sync-now": sync({ quiet: false }); break;
    case "save-conn": prefs.url = $("#cfUrl").value.trim(); prefs.key = $("#cfKey").value.trim(); savePrefs(); toast("Conexión guardada"); renderSettings(); sync(); break;
    case "push-toggle": prefs.push ? disablePush() : enablePush(); break;
    case "push-test": testPush(); break;
    case "hap-toggle": prefs.hap = !prefs.hap; savePrefs(); buzz("ok"); renderSettings(); break;
    case "snap-now": try { await saveSnapshot("Manual"); toast("Versión guardada"); loadSnaps(); } catch (err) { toast("No se pudo guardar: " + err.message); } break;
    case "snap-restore": restoreSnapshot(id).catch(err => toast("No se pudo restaurar: " + err.message)); break;
    case "x-excel": exportExcel(); break;
    case "x-json": exportJSON(); break;
    case "x-import": $("#fileImport").click(); break;
    case "install": if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderSettings(); } break;
  }
});
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches(".act,.nb,.chip") && !e.target.matches("button")) { e.preventDefault(); e.target.click(); }
});
$("#composer").addEventListener("submit", e => {
  e.preventDefault();
  const txt = $("#cText").value.trim(); if (!txt) return;
  $("#cText").value = ""; creaRapida(txt, { due: $("#cDue").value || null }); $("#cDue").value = ""; $("#cText").focus();
});
$("#qa").addEventListener("submit", e => { e.preventDefault(); const i = $("#qaIn"), v = i.value.trim(); if (!v) return; i.value = ""; $("#qaHits").innerHTML = ""; creaRapida(v); });
$("#qaIn").addEventListener("input", e => { $("#qaHits").innerHTML = prefs.smart ? leerRapido(e.target.value).hits.map(h => `<span class="hit">${esc(h.l)}</span>`).join("") : ""; });
$("#q").addEventListener("input", e => { query = e.target.value; renderList(); });
$("#fileImport").addEventListener("change", e => { handleImportFile(e.target.files[0]); e.target.value = ""; });
$("#photoCam").addEventListener("change", onPhotoPicked);
$("#photoLib").addEventListener("change", onPhotoPicked);
$("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox") $("#lightbox").classList.remove("open"); });

let wasNarrow = narrow();
addEventListener("resize", () => { if (narrow() !== wasNarrow) { wasNarrow = narrow(); renderView(); } });
addEventListener("online", () => sync());
addEventListener("offline", () => setSync("off", "Sin conexión: tus cambios quedan en el equipo"));
document.addEventListener("visibilitychange", () => { if (!document.hidden) { renderAll(); sync(); } });
setInterval(() => { if (!document.hidden) sync(); }, 45000);
let diaVisto = today();
setInterval(() => { const t = today(); if (t === diaVisto) return; if (calRef === diaVisto) calRef = t; diaVisto = t; renderAll(); }, 20000);

/* ---- service worker y actualizaciones ----
   La versión nueva se activa sola. La página se recarga cuando no estás escribiendo ni con una ventana abierta. */
let swReg = null, swT = 0, swPend = false;
const ocupado = () => sheetOpen || $("#dlgBg").classList.contains("open") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
function aplicaVersion() { if (!swPend) return; if (ocupado()) { setTimeout(aplicaVersion, 3000); return; } swPend = false; location.reload(); }
function buscaVersion() { if (swReg && now() - swT > 60000) { swT = now(); swReg.update().catch(() => {}); } }
if ("serviceWorker" in navigator && !NATIVE) {
  let habia = !!navigator.serviceWorker.controller; // el primer cambio de una instalación nueva no trae otra versión; los siguientes sí
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!habia) { habia = true; return; } if (!swPend) { swPend = true; aplicaVersion(); } });
  const reg = async () => { try { swReg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }); swReg.waiting?.postMessage("SKIP"); buscaVersion(); } catch (e) {} };
  if (document.readyState === "complete") reg(); else addEventListener("load", reg);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) buscaVersion(); });
  addEventListener("pageshow", buscaVersion);
  setInterval(buscaVersion, 30 * 60 * 1000);
}
async function actualizaYa() {
  toast("Buscando versión nueva");
  let v; try { v = (await (await fetch("app.js?t=" + now(), { cache: "no-store" })).text()).match(/VERSION = "([^"]+)"/)[1]; } catch (e) { toast("Sin conexión: inténtalo con internet"); return; }
  if (v === VERSION) { toast(`Tienes la última versión publicada aquí: ${VERSION}`); return; }
  toast(`Descargando ${v}`, null, 15000);
  try { // Camino normal: espera a que la versión nueva quede descargada y activa, y recarga desde ella.
    const r = swReg || await navigator.serviceWorker.getRegistration(), cambio = new Promise(ok => navigator.serviceWorker.addEventListener("controllerchange", () => ok(true), { once: true }));
    if (r) { await r.update(); const w = r.installing || r.waiting; if (w) { r.waiting?.postMessage("SKIP"); if (await Promise.race([cambio, new Promise(ok => setTimeout(ok, 20000))])) { location.reload(); return; } } }
  } catch (e) {}
  // Salida segura: quita solo la caché de la app. Tus actividades viven en otro almacén y no se tocan.
  const vacia = async () => { for (const k of await caches.keys()) if (k.startsWith("cuadernillo-v")) await caches.delete(k); };
  try {
    await vacia(); await (swReg || await navigator.serviceWorker.getRegistration())?.unregister();
    // GitHub Pages permite reutilizar archivos 10 minutos: "reload" renueva también esa caché del navegador.
    await Promise.all(["./", "app.js", "guia.js", "config.js"].map(f => fetch(f, { cache: "reload" }))); await vacia();
  } catch (e) {}
  location.reload();
}

/* ---- arranque ---- */
(function boot() {
  const qp = new URLSearchParams(location.search);
  if (qp.get("v") && VIEWS.some(x => x[0] === qp.get("v"))) prefs.view = qp.get("v");
  if (qp.get("f") && FILTERS.some(f => f[0] === qp.get("f"))) prefs.filter = qp.get("f");
  else if (!prefs.v5) prefs.view = "hoy";
  prefs.v5 = true; savePrefs();
  const abrir = qp.get("id"), llega = [qp.get("st_title"), qp.get("st"), qp.get("st_url")].filter(Boolean).join("\n");
  if (qp.toString()) history.replaceState(null, "", location.pathname);
  renderNav(); renderAll(); persist();
  if (!signedIn()) setSync("local", cloudReady() ? "Inicia sesión en Ajustes para sincronizar" : "Solo en este equipo");
  rescate(); limpiaPapelera();
  if (allItems().length) navigator.storage?.persist?.().catch(() => {}); // pide que el sistema no borre los datos
  if (abrir && S.items[abrir] && !S.items[abrir].deleted) openItem(abrir);
  else if (llega) openItem(null, { text: llega });
  else if (!recibeTexto() && prefs.visto !== VERSION && allItems().length) novedades();
  if (!allItems().length) { prefs.visto = VERSION; savePrefs(); }
  loginFromHash().then(() => sync()); setTimeout(() => buscaApk(false), 6000);
})();
/* texto compartido desde otra app hacia el APK */
function recibeTexto() { const x = NATIVE?.takeShared?.(); if (!x) return false; if (x.startsWith("id:")) { const i = S.items[x.slice(3)]; if (i && !i.deleted) openItem(i.id); } else openItem(null, { text: x }); return true; }

window.__androidBack = () => {
  if ($("#dlgBg").classList.contains("open")) { $("#dlgBg").click(); return true; }
  if ($("#lightbox").classList.contains("open")) { $("#lightbox").classList.remove("open"); return true; }
  if (sel && !sheetOpen) { selOff(); return true; }
  if (sheetOpen) { hideSheet(); return true; }
  if (prefs.view !== "hoy") { setView("hoy"); return true; }
  return false;
};
// el APK avisa cuando vuelve a primer plano
window.__appResume = () => { renderAll(); sync(); recibeTexto(); buscaApk(false); };

// acceso para pruebas en consola
window.__cuad = { get S() { return S; }, sync, stats, VERSION };
})();
