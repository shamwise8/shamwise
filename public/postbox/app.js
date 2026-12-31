import { LIMIT, BLANK, esc, firstLine, tweetLen, segments, linkify, lastLink, parseCampaign, parseImport, normalizeNumberedThread, TEMPLATES, placeholders } from "/postbox/text.js";
import { localStore, teamStore, uuid } from "/postbox/store.js";

// ---------------------------------------------------------------- small helpers
const cfg = window.PLANNER_CONFIG || {};
const params = new URLSearchParams(location.search);
const TEAM = !!(cfg.supabaseUrl && cfg.supabaseAnonKey) && !params.has("local");
const $ = (id) => document.getElementById(id);
const phone = matchMedia("(max-width: 760px)");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const remember = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const ICONS = {
  posts: '<path d="M4 6h16M4 12h16M4 18h10"/>', calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6M16 2.8V6"/>',
  settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 3.5 2.5L16 12l4.5 4"/>',
  spark: '<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9zM19 16.5v4M17 18.5h4"/>',
  note: '<path d="M5 4.5h14a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5h-7L7 20.5v-4H5A1.5 1.5 0 013.5 15V6A1.5 1.5 0 015 4.5z"/>',
  share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19v-6.5"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  filter: '<path d="M4 6.5h16M7 12h10M10 17.5h4"/>', trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>', lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 017 0v3"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0013 3.5H6A2.5 2.5 0 003.5 6v7A2.5 2.5 0 006 15.5h2.5"/>', check: '<path d="M4.5 12.5l5 5 10-11"/>', warn: '<path d="M12 4l9 16H3zM12 10v4.5M12 17.2v.1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-4 4-5.5 7.5-5.5s6.700 1.500 7.500 5.500"/>', tag: '<path d="M4 4h7.500l8.500 8.500-7.500 7.500L4 11.500zM8.300 8.300v.1"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>', link: '<path d="M10 14a4 4 0 005.700 0l3.300-3.300a4 4 0 00-5.700-5.700L12 6.300M14 10a4 4 0 00-5.700 0L5 13.300A4 4 0 0010.700 19l1.300-1.300"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', dn: '<path d="M12 5v14M6 13l6 6 6-6"/>', send: '<path d="M4.500 12h14M12.500 6l6 6-6 6"/>', phone: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M11 18.500h2"/>', out: '<path d="M14 4.500H6.500A1.500 1.500 0 005 6v12a1.500 1.500 0 001.500 1.500H14M10.500 12h10M17 8.500l3.500 3.500-3.500 3.500"/>', undo: '<path d="M8.500 5L4 9.500 8.500 14M4.500 9.500H14a5.500 5.500 0 010 11h-3"/>', edit: '<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/>',
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

let toastTimer;
function toast(msg, action, fn) {
  const t = $("toast"), b = t.lastElementChild;
  t.firstElementChild.textContent = msg;
  b.hidden = !action; b.textContent = action || ""; b.onclick = () => { t.hidePopover(); fn(); };
  if (t.matches(":popover-open")) t.hidePopover();           // re-open so it sits above any sheet
  t.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.matches(":popover-open") && t.hidePopover(), action ? 7000 : 2600);
}
const fail = (what) => (e) => { toast(`${what}: ${e?.message || e}`); };
addEventListener("unhandledrejection", (e) => fail("Something went wrong")(e.reason));

function sheet(title, body, { foot = "", wide = false } = {}) {
  const d = $("sheet");
  d.className = wide ? "wide" : "";
  d.innerHTML = `<div class="sheet"><header><h2>${esc(title)}</h2><button class="icon" data-a="closeSheet" aria-label="Close">${ic("x")}</button></header>
    <div class="in">${body}</div>${foot ? `<footer>${foot}</footer>` : ""}</div>`;
  if (!d.open) d.showModal();
  return d;
}
const closeSheet = () => $("sheet").open && $("sheet").close();
$("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) closeSheet(); });

let menuItems = [];
function menu(anchor, items) {
  menuItems = items.filter(Boolean);
  const m = $("menu");
  m.innerHTML = menuItems.map((x, i) => x === "-" ? "<hr>" : x.head ? `<h4>${esc(x.head)}</h4>`
    : `<button data-m="${i}" class="${x.bad ? "bad" : ""}" ${x.off ? "disabled" : ""}>${x.icon ? ic(x.icon) : x.dot ? `<span class="dot ${x.dot}"></span>` : x.color ? `<span class="dot" style="--c:${x.color}"></span>` : ""}<span>${esc(x.label)}</span>${x.on ? `<span class="tick">${ic("check")}</span>` : ""}</button>`).join("");
  // a menu opened from inside a modal sheet has to live in it to be clickable
  (anchor.closest("dialog") || document.body).append(m);
  m.showPopover();
  const a = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(12, Math.min(a.left, innerWidth - w - 12)) + "px";
  m.style.top = Math.max(12, a.bottom + h + 12 > innerHeight ? a.top - h - 6 : a.bottom + 6) + "px";
}
$("menu").addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]"); if (!b) return;
  $("menu").hidePopover(); menuItems[+b.dataset.m].do();
});

async function copy(text, said) {
  try { await navigator.clipboard.writeText(text); toast(said); } catch { prompt("Copy this:", text); }
}

// ---------------------------------------------------------------- dates
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const midnight = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dkey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const localInput = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fmtTime = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function fmtDay(d) {
  const t = new Date();
  if (sameDay(d, t)) return "Today";
  if (sameDay(d, addDays(t, 1))) return "Tomorrow";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() !== t.getFullYear() && { year: "numeric" }) });
}
const fmtWhen = (iso) => { const d = new Date(iso); return `${fmtDay(d)}, ${fmtTime(d)}`; };

// ---------------------------------------------------------------- state
const STAGES = { idea: "Idea", draft: "Draft", review: "In review", approved: "Ready", posted: "Posted" };
const TABS = [["draft", "Drafts"], ["review", "Review"], ["approved", "Ready"], ["posted", "Posted"]];
const tabOf = (d) => (d.status === "idea" ? "draft" : d.status);
const COLORS = { grey: "#9a9aa2", red: "#e84142", orange: "#fb923c", yellow: "#fbbf24", green: "#34d399", blue: "#60a5fa", purple: "#a78bfa", pink: "#f472b6" };
const FLAGS = { team1th: "🇹🇭", team1br: "🇧🇷", team1in: "🇮🇳", team1kr: "🇰🇷", team1latam: "🌎", team1tr: "🇹🇷", team1us: "🇺🇸", team1vn: "🇻🇳", team1jp: "🇯🇵", team1fr: "🇫🇷", team1africa: "🌍", team1za: "🇿🇦", team1uk: "🇬🇧", team1oceania: "🌏", team1cn: "🇨🇳", team1global: "🌐", team1it: "🇮🇹", team1eastafrica: "🌍", team1ng: "🇳🇬", shamwise: "🛠️" };
const flagOf = (id) => FLAGS[id] || "🔺";
const THEMES = [["team1", "team1 (default)"], ["avalanche", "Avalanche"], ["solana", "Solana"], ["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"], ["base", "Base"], ["robinhood", "Robinhood"], ["forest", "Forest"], ["sunset", "Sunset"], ["mono", "Mono"]];

let store, me = "you", myRole = "admin", myName = "You", memberships = [];
let ws = { id: "", name: cfg.chapterName || "Postbox", handle: "", avatar_url: "", theme: "team1", ai_context: "", ai_handles: "" };
let drafts = [], labels = [], members = [], mentioned = new Set(), xAcc = null;
let slots = { times: ["09:00", "12:00", "18:00"], weekends: true };
let tab = "draft", filterMine = false, filterLabel = null, picking = null;
let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

// The open draft. id is null until the first keystroke, so opening the app never litters the list.
let cur = null;
let blocks = [];       // [{key, text, media: [...], uploads: [...]}]
let focusKey = null;   // which post the cursor was last in
let edits = 0, savedAt = 0, saveTimer = null, saving = null;

const locked = () => !!cur?.locked;
const block = (key) => blocks.find((b) => b.key === key);
const focused = () => block(focusKey) || blocks[blocks.length - 1];
const nameOf = (d) => d.title || firstLine(d.content) || ((d.media || []).length ? "Media post" : "Untitled");
const memberName = (email) => { const m = members.find((x) => x.email === email); return m?.name || String(email || "").split("@")[0]; };
const label = (id) => labels.find((l) => l.id === id);
const colorOf = (l) => COLORS[l?.color] || COLORS.grey;
const isAdmin = () => myRole === "admin";
const solo = () => members.filter((m) => !m.hidden).length < 2;
const avatar = () => `<span class="av">${ws.avatar_url ? `<img src="${esc(ws.avatar_url)}" alt="">` : esc(TEAM ? flagOf(ws.id) : ws.name[0].toUpperCase())}</span>`;

// ---------------------------------------------------------------- navigation
const app = $("app");
function go(view, pane) {
  if (view !== "posts") flush();
  app.dataset.view = view;
  if (pane) app.dataset.pane = pane;
  closePanel();
  renderNav();
  if (view === "calendar") renderCalendar();
  if (view === "settings") renderSettings();
}
// On a phone the editor is a screen of its own, so the system back gesture must leave it.
function showEditor() {
  if (phone.matches && !(app.dataset.pane === "editor" && app.dataset.view === "posts")) history.pushState({ ed: 1 }, "");
  go("posts", "editor");
}
addEventListener("popstate", () => { if (app.dataset.pane === "editor") leaveEditor(); });
function leaveEditor() { flush(); go("posts", "list"); renderList(); }

function renderNav() {
  const v = app.dataset.view, waiting = drafts.filter((d) => d.status === "review").length;
  const b = (id, icon, text) => `<button data-a="nav" data-v="${id}" class="${v === id ? "on" : ""}" ${v === id ? 'aria-current="page"' : ""}>${ic(icon)}${text}</button>`;
  $("nav").innerHTML = b("posts", "posts", "Posts") + b("calendar", "calendar", "Calendar") + b("settings", "settings", "Settings");
  $("tabbar").innerHTML = b("posts", "posts", "Posts") + b("calendar", "calendar", "Calendar") + `<button class="plus" data-a="new">${ic("plus")}New</button>` + b("settings", "settings", "Settings");
  $("wsBtn").innerHTML = `<span>${TEAM ? flagOf(ws.id) + " " : ""}</span><span class="cut">${esc(ws.name)}</span>${ic("down")}`;
  $("newBtn").innerHTML = `${ic("plus")}New post`;
  $("tabs").innerHTML = TABS.map(([id, t]) => `<button role="tab" data-a="tab" data-t="${id}" aria-selected="${tab === id}">${t}${id === "review" && waiting ? `<span class="n">${waiting}</span>` : ""}</button>`).join("");
  $("filterBtn").innerHTML = ic("filter");
  $("filterBtn").classList.toggle("on", filterMine || !!filterLabel);
}

// ---------------------------------------------------------------- list
const passes = (d) => (!filterMine || d.assignee === me) && (!filterLabel || (d.labels || []).includes(filterLabel));
function visible() {
  const needle = $("q").value.trim().toLowerCase();
  return drafts.filter((d) => passes(d) && (needle ? `${d.title}\n${d.content}`.toLowerCase().includes(needle) : tabOf(d) === tab));
}
// Dates put themselves in order, so there is nothing to sort and no "hide past" to remember.
function groups(rows) {
  const t = (d) => new Date(d.planned_at).getTime(), upd = (a, b) => (b.updated_at || "").localeCompare(a.updated_at || "");
  if (tab === "posted" && !$("q").value.trim()) return [["", [...rows].sort((a, b) => (b.posted_at || b.planned_at || b.updated_at || "").localeCompare(a.posted_at || a.planned_at || a.updated_at || ""))]];
  const today = midnight().getTime(), tmr = midnight(addDays(new Date(), 1)).getTime();
  const dated = rows.filter((d) => d.planned_at);
  return [
    ["Today", dated.filter((d) => t(d) >= today && t(d) < tmr).sort((a, b) => t(a) - t(b))],
    ["Coming up", dated.filter((d) => t(d) >= tmr).sort((a, b) => t(a) - t(b))],
    ["No date yet", rows.filter((d) => !d.planned_at).sort(upd)],
    ["Date has passed", dated.filter((d) => t(d) < today).sort((a, b) => t(b) - t(a))],
  ].filter(([, r]) => r.length);
}
const EMPTY = {
  draft: ["Nothing in progress.", "Write a post"], review: ["Nothing waiting for review."],
  approved: ["Nothing is ready to post yet."], posted: ["Posts you publish show up here."],
};
function renderList() {
  renderNav(); renderBulk();
  const gs = groups(visible()), searching = $("q").value.trim();
  if (!gs.some(([, r]) => r.length)) {
    const [msg, cta] = searching ? [`No posts match “${searching}”.`] : filterMine || filterLabel ? ["Nothing matches this filter."] : EMPTY[tab];
    $("list").innerHTML = `<div class="none">${esc(msg)}${cta ? `<br><button class="btn m" data-a="new">${ic("plus")}${cta}</button>` : ""}${!searching && (filterMine || filterLabel) ? `<br><button class="btn" data-a="clearFilter">Clear filter</button>` : ""}</div>`;
    return;
  }
  $("list").innerHTML = gs.map(([h, rows]) => (h ? `<h3>${h}</h3>` : "") + rows.map((d) => {
    const pic = (d.media || []).find((m) => m.type !== "video"), n = segments(d.content || "").length, ls = (d.labels || []).map(label).filter(Boolean);
    const bits = [searching && STAGES[d.status], d.planned_at && fmtWhen(d.planned_at), n > 1 && plural(n, "post"), d.assignee && !solo() && memberName(d.assignee)].filter(Boolean);
    return `<button class="item ${cur?.id === d.id && !phone.matches ? "on" : ""}" data-a="open" data-id="${esc(d.id)}">
      ${picking ? `<input type="checkbox" tabindex="-1" ${picking.has(d.id) ? "checked" : ""} aria-label="Select">` : ""}
      <span class="grow"><span class="t cut" style="display:block">${esc(nameOf(d))}</span>
        <span class="m">${ls.map((l) => `<span class="dot" style="--c:${colorOf(l)}" title="${esc(l.name)}"></span>`).join("")}<span class="cut">${esc(bits.join(" · ") || "Edited " + fmtDay(new Date(d.updated_at)).toLowerCase())}</span></span></span>
      ${mentioned.has(d.id) ? `<span class="unread" title="You were mentioned"></span>` : ""}${pic ? `<img class="thumb" src="${esc(pic.url)}" alt="" loading="lazy">` : ""}</button>`;
  }).join("")).join("");
}
$("q").addEventListener("input", renderList);
function renderBulk() {
  $("bulk").hidden = !picking;
  if (picking) $("bulk").innerHTML = `<span class="grow small muted">${picking.size ? picking.size + " selected" : "Tap posts to select"}</span>
    ${TEAM ? `<button class="btn s" data-a="bulkShare" ${picking.size ? "" : "disabled"}>Share</button>` : ""}<button class="btn s bad" data-a="bulkDelete" ${picking.size ? "" : "disabled"}>Delete</button><button class="btn s quiet" data-a="pickOff">Done</button>`;
}

async function refresh() {
  try { drafts = await store.listDrafts(); } catch (e) { return fail("Could not load posts")(e); }
  renderList();
  if (app.dataset.view === "calendar") renderCalendar();
  if (cur?.id) {
    const fresh = drafts.find((d) => d.id === cur.id);
    const idle = edits === savedAt && !saving && !blocks.some((b) => b.uploads.length);
    if (fresh && idle && fresh.updated_at !== cur.updated_at) load(fresh, true);
  }
}

// ---------------------------------------------------------------- editor: loading and saving
const newBlock = (text = "", media = []) => ({ key: uuid(), text, media, uploads: [] });
function toBlocks(content, media = []) {
  const segs = segments(content || "");
  if (!segs.length) return [newBlock("", media)];
  return segs.map((s, i) => newBlock(s.replaceAll(BLANK, ""), media.filter((m) => Math.min(m.seg ?? 0, segs.length - 1) === i)));
}
// Empty posts are dropped on save. One with media but no words is kept, held open by BLANK.
function serialise() {
  const keep = blocks.filter((b) => b.text.trim() || b.media.length);
  return {
    content: keep.map((b) => b.text.trim() || BLANK).join("\n---\n"),
    media: keep.flatMap((b, i) => b.media.map((m) => ({ ...m, seg: i }))),
  };
}
const isEmpty = () => blocks.every((b) => !b.text.trim() && !b.media.length && !b.uploads.length);

function load(d, quiet = false) {
  const at = quiet && document.activeElement?.closest?.(".blk");
  const idx = at ? [...$("blocks").children].indexOf(at) : -1, pos = at && document.activeElement.selectionStart;
  cur = { title: "", status: "draft", planned_at: null, assignee: null, labels: [], locked: false, ...d };
  cur.labels = Array.isArray(cur.labels) ? cur.labels : [];
  blocks = toBlocks(cur.content, Array.isArray(cur.media) ? cur.media : []);
  edits = savedAt = 0;
  focusKey = blocks[Math.max(0, idx)]?.key || blocks[0].key;
  renderEditor();
  if (idx > -1) focusBlock(focusKey, pos);
  if (!quiet) $("edScroll").scrollTop = 0;
}
function open(d) {
  flush();
  const swap = cur?.id !== d.id;
  load(d);
  showEditor();
  if (swap) undoStack = [];
  if (mentioned.delete(d.id)) openPanel("notes");
  store.markRead(d.id).catch(() => {});
  loadNotes(); renderList();
}
function compose(fields = {}) {
  flush();
  load({ id: null, ...fields });
  undoStack = []; notes = []; renderHead();
  showEditor(); renderList();
  focusBlock(blocks[0].key, 0);
}
function touch() { edits++; renderHead(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 800); }
function flush() { if (cur && edits !== savedAt) { clearTimeout(saveTimer); return save(); } return saving; }

// Saves run one after another and always against the draft they were made on, even if another was opened since.
function save(patch = {}) {
  if (!cur || (locked() && !("locked" in patch))) return Promise.resolve();
  const d = cur, mark = edits;
  const body = { ...serialise(), title: d.title, status: d.status, planned_at: d.planned_at, labels: d.labels, assignee: d.assignee || null, ...patch };
  if (!d.id && !body.content && !d.title) return Promise.resolve();
  const run = async () => {
    try {
      const row = d.id ? await store.updateDraft(d.id, body) : await store.createDraft(body);
      const i = drafts.findIndex((x) => x.id === row.id);
      if (i > -1) drafts[i] = row; else drafts.unshift(row);
      d.id = row.id; d.updated_at = row.updated_at;
      if (cur === d) savedAt = Math.max(savedAt, mark);
      forget(d);
      renderList();
      return row;
    } catch (e) {
      keep(d, body);
      if (cur === d) d.failed = true;
      toast(navigator.onLine ? `Not saved: ${e.message}` : "You're offline. This is kept on your device and will save when you're back.");
    } finally { if (cur === d) renderHead(); }
  };
  const p = (saving || Promise.resolve()).then(run).finally(() => { if (saving === p) { saving = null; if (cur === d) renderHead(); } });
  saving = p; renderHead();
  return p;
}
// Words that could not be saved stay on this device until they can be.
const KEPT = "postbox.kept";
const kept = () => { try { return JSON.parse(localStorage.getItem(KEPT)) || {}; } catch { return {}; } };
const keepKey = (d) => d.id || (d.tmp ||= uuid());
function keep(d, body) { remember(KEPT, JSON.stringify({ ...kept(), [keepKey(d)]: { ws: ws.id, id: d.id, base: d.updated_at || null, body } })); }
function forget(d) {
  d.failed = false;
  const k = kept(); let hit = false;
  for (const x of [d.id, d.tmp]) if (x && k[x]) { delete k[x]; hit = true; }
  if (hit) remember(KEPT, JSON.stringify(k));
}
let recovering = false;
async function recover() {
  if (recovering) return;
  recovering = true;
  let n = 0;
  try {
    for (const [key, v] of Object.entries(kept())) {
      if (v.ws !== ws.id) continue;
      if (cur && keepKey(cur) === key) { await save(); if (!cur.failed) n++; continue; }
      const there = v.id && drafts.find((d) => d.id === v.id);
      try {
        // someone else changed it meanwhile: keep both rather than overwrite either
        if (there && there.updated_at === v.base) await store.updateDraft(v.id, v.body);
        else await store.createDraft({ ...v.body, title: `${v.body.title || firstLine(v.body.content)} (recovered)` });
        const k = kept(); delete k[key]; remember(KEPT, JSON.stringify(k)); n++;
      } catch { break; }
    }
  } finally { recovering = false; }
  if (n) { await refresh(); toast(`Saved ${plural(n, "post")} written offline`); }
}
addEventListener("online", recover);
addEventListener("pagehide", flush);
document.addEventListener("visibilitychange", () => document.hidden && flush());

// Undo for changes a text field cannot undo itself: AI rewrites, removing or moving a post.
let undoStack = [];
function snapshot() { undoStack.push(blocks.map((b) => ({ ...b, media: [...b.media] }))); if (undoStack.length > 20) undoStack.shift(); }
function undo() { const s = undoStack.pop(); if (!s) return; blocks = s; focusKey = blocks[0].key; renderBlocks(); touch(); }

// ---------------------------------------------------------------- editor: drawing
function renderEditor() { renderHead(); renderMeta(); renderBlocks(); }

function nextStep() {
  if (cur.status === "posted") return cur.x_tweet_id ? ["viewOnX", "View on X"] : ["duplicate", "Duplicate"];
  if (cur.status === "approved") return ["publish", "Publish"];
  if (cur.status === "review") return ["approve", "Approve"];
  return solo() ? ["publish", "Publish"] : ["toReview", phone.matches ? "To review" : "Send for review"];
}
function renderHead() {
  if (!cur) return;
  const [act, text] = nextStep(), empty = isEmpty(), fresh = empty && !cur.id, open = notes.filter((c) => !c.resolved_at).length;
  const state = cur.failed ? "Not saved" : saving || edits !== savedAt ? "Saving…" : cur.id ? "Saved" : "";
  $("edHead").innerHTML = `<button class="icon m" data-a="back" aria-label="Back to posts">${ic("back")}</button>
    <button class="chip" data-a="stageMenu" aria-label="Stage: ${STAGES[cur.status]}" ${fresh ? "hidden" : ""}><span class="dot ${cur.status}"></span><span class="${cur.planned_at ? "d" : ""}">${STAGES[cur.status]}</span></button>
    <button class="chip" data-a="when">${ic("clock")}<span class="${cur.planned_at ? "" : "d"}">${cur.planned_at ? `${esc(fmtDay(new Date(cur.planned_at)))}<span class="d">, ${esc(fmtTime(new Date(cur.planned_at)))}</span>` : "Pick a time"}</span></button>
    <span class="grow"></span><span class="save d">${state}</span>
    <button class="icon ${panel === "notes" ? "on" : ""}" data-a="notes" aria-label="Notes" ${cur.id ? "" : "hidden"}>${ic("note")}${open ? `<span class="n hot">${open}</span>` : ""}</button>
    <button class="icon d" data-a="share" aria-label="Share" ${empty ? "hidden" : ""}>${ic("share")}</button>
    <button class="icon" data-a="moreMenu" aria-label="More" ${fresh ? "hidden" : ""}>${ic("more")}</button>
    <button class="btn primary" data-a="${act}" ${empty ? "hidden" : ""}>${text}</button>`;
}
function renderMeta() {
  const ls = cur.labels.map(label).filter(Boolean);
  const bits = [cur.locked && ic("lock") + "Locked", cur.title && `<b>${esc(cur.title)}</b>`, ...ls.map((l) => `<span class="dot" style="--c:${colorOf(l)}"></span>${esc(l.name)}`), cur.assignee && esc(memberName(cur.assignee))].filter(Boolean);
  $("meta").innerHTML = bits.length ? bits.join(" · ") : solo() ? "Add a title or category" : "Add a title, owner or category";
}
function renderBlocks() {
  $("blocks").innerHTML = blocks.map(blockHtml).join("");
  for (const t of $("blocks").querySelectorAll("textarea")) fit(t);
  renderBar(); cards();
}
function blockHtml(b, i) {
  return `<div class="blk" data-k="${b.key}">
    <div class="rail">${avatar()}${i < blocks.length - 1 ? "<i></i>" : ""}</div>
    <div class="body"><div class="name"><b class="cut">${esc(ws.name)}</b><span class="dim cut">${esc(ws.handle || "")}</span>
      <span class="tools">${blocks.length > 1 && !locked() ? `<button class="icon" data-a="blockMenu" aria-label="Post ${i + 1} options">${ic("more")}</button>` : ""}</span></div>
      <textarea rows="1" aria-label="Post ${i + 1}" placeholder="${i ? "Add another post" : "What do you want to say?"}" ${locked() ? "readonly" : ""}>${esc(b.text)}</textarea>
      <div class="att">${mediaHtml(b)}</div><div class="cardslot"></div><div class="fix" hidden></div></div></div>`;
}
const CSS_FIELD = CSS.supports("field-sizing", "content");
const fit = (t) => { if (CSS_FIELD) return; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
const elOf = (key) => $("blocks").querySelector(`[data-k="${key}"]`);
function focusBlock(key, pos) {
  const t = elOf(key)?.querySelector("textarea"); if (!t) return;
  t.focus(); const p = pos ?? t.value.length; t.setSelectionRange(p, p); focusKey = key;
}
function renderBar() {
  const f = focused(), n = tweetLen(f.text), over = blocks.filter((b) => tweetLen(b.text) > LIMIT).length, many = blocks.length > 1;
  $("edBar").innerHTML = locked() ? `<span class="muted small">This post is locked.</span><button class="btn s" data-a="unlock">Unlock</button>` : `
    ${TEAM ? `<button class="chip" data-a="addMedia">${ic("image")}<span class="d">Photo or video</span></button>` : ""}
    <button class="chip ${panel === "ai" ? "on" : ""}" data-a="ai">${ic("spark")}<span>${isEmpty() ? "Write with AI" : "Improve"}</span></button>
    <button class="chip" data-a="addPost">${ic("plus")}<span>Add post</span></button>
    <span class="total ${over ? "bad" : ""}">${many ? `<span class="d">${blocks.length} posts · </span>` : ""}${n}/${LIMIT}</span>`;
  for (const b of blocks) {
    const el = elOf(b.key)?.querySelector(".fix"), len = tweetLen(b.text); if (!el) continue;
    el.hidden = len <= LIMIT;
    if (len > LIMIT) el.innerHTML = `${len - LIMIT} over${locked() ? "" : `<button class="btn s" data-a="split">Split into posts</button>${TEAM ? `<button class="btn s" data-a="aiFit">${ic("spark")}Shorten</button>` : ""}`}`;
  }
  $("starters").innerHTML = isEmpty() && !cur.id && blocks.length === 1 ? `<button class="btn s" data-a="templates">Use a template</button><button class="btn s" data-a="campaign">Import a plan</button>` : "";
}

// ---------------------------------------------------------------- editor: typing
$("blocks").addEventListener("focusin", (e) => { const b = e.target.closest(".blk"); if (b && e.target.matches("textarea")) { focusKey = b.dataset.k; renderBar(); } });
$("blocks").addEventListener("input", (e) => {
  if (!e.target.matches("textarea")) return;
  const b = block(e.target.closest(".blk").dataset.k);
  b.text = e.target.value;
  // two empty lines, or --- on its own line, start the next post
  const cut = b.text.match(/\n[ \t]*\n[ \t]*\n|\n---[ \t]*\n/);
  if (cut) return splitAt(b, cut.index, cut.index + cut[0].length);
  fit(e.target); touch(); renderBar();
  clearTimeout(cards.t); cards.t = setTimeout(cards, 900);
});
function splitAt(b, from, to) {
  const next = newBlock(b.text.slice(to).replace(/^\s+/, ""));
  b.text = b.text.slice(0, from).trimEnd();
  blocks.splice(blocks.indexOf(b) + 1, 0, next);
  renderBlocks(); focusBlock(next.key, 0); touch();
}
$("blocks").addEventListener("keydown", (e) => {
  const t = e.target; if (!t.matches("textarea")) return;
  if (e.isComposing) return;
  const b = block(t.closest(".blk").dataset.k), i = blocks.indexOf(b), flat = t.selectionStart === t.selectionEnd;
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); if (!locked()) splitAt(b, t.selectionStart, t.selectionEnd); }
  else if (e.key === "Backspace" && flat && t.selectionStart === 0 && i > 0 && !locked()) {
    const p = blocks[i - 1];
    if (b.uploads.length || p.media.length + b.media.length > 4 || (b.media.length && [...p.media, ...b.media].some((m) => m.type !== "image"))) return;
    e.preventDefault();
    p.text += p.text && b.text ? "\n" : ""; const at = p.text.length;
    p.text += b.text; p.media = [...p.media, ...b.media]; blocks.splice(i, 1);
    renderBlocks(); focusBlock(p.key, at); touch();
  }
  else if (e.key === "ArrowUp" && flat && t.selectionStart === 0 && i > 0) { e.preventDefault(); focusBlock(blocks[i - 1].key); }
  else if (e.key === "ArrowDown" && flat && t.selectionStart === t.value.length && blocks[i + 1]) { e.preventDefault(); focusBlock(blocks[i + 1].key, 0); }
});
$("blocks").addEventListener("paste", (e) => {
  if (!e.target.matches("textarea") || locked()) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length && TEAM) { e.preventDefault(); return addFiles(files, focusKey); }
  const raw = (e.clipboardData?.getData("text") || "").replace(/\r\n/g, "\n");
  const thread = normalizeNumberedThread(raw) || (segments(raw).length > 1 ? raw : null);
  const b = block(focusKey);
  if (thread) {
    e.preventDefault(); snapshot();
    const [first, ...rest] = segments(thread), t = e.target, tail = b.text.slice(t.selectionEnd).trim();
    b.text = b.text.slice(0, t.selectionStart) + first;
    const added = rest.map((s) => newBlock(s));
    added[added.length - 1].text += tail && "\n" + tail;
    blocks.splice(blocks.indexOf(b) + 1, 0, ...added);
    renderBlocks(); focusBlock(added.at(-1).key); touch();
    toast(`Pasted as ${rest.length + 1} posts`);
  } else if (tweetLen(raw) > LIMIT) setTimeout(() => toast("That's longer than one post.", "Split it", () => splitLong(b)), 50);
});
function splitLong(b) {
  const parts = parseImport(b.text); if (parts.length < 2) return toast("No natural place to split. Add a break where you want one.");
  snapshot();
  b.text = parts[0]; blocks.splice(blocks.indexOf(b) + 1, 0, ...parts.slice(1).map((s) => newBlock(s)));
  renderBlocks(); touch(); toast(`Split into ${parts.length} posts`, "Undo", undo);
}
function setThread(text) { // replaces the words, keeps media beside the post it was on
  snapshot();
  const old = blocks, segs = segments(text);
  blocks = segs.map((s, i) => ({ ...newBlock(s.replaceAll(BLANK, "")), media: old[i]?.media || [], uploads: old[i]?.uploads || [] }));
  for (const b of old.slice(segs.length)) blocks.at(-1).media.push(...b.media);
  focusKey = blocks[0].key; renderBlocks(); touch();
}

// ---------------------------------------------------------------- link cards
const cardCache = new Map();
const cardHtml = (m) => !m ? "" : m.type === "tweet"
  ? `<a class="qt" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer"><div class="qh">${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : ""}<b>${esc(m.author)}</b><span class="dim">${esc(m.handle)}</span></div><div class="qx">${esc(m.text)}</div>${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : ""}</a>`
  : `<a class="lcard ${m.image && !m.large ? "sm" : ""}" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : ""}<div><div class="dim">${esc(m.domain)}</div><div>${esc(m.title || m.domain)}</div>${m.desc ? `<div class="ds">${esc(m.desc)}</div>` : ""}</div></a>`;
// X shows one card, for the last link, and none when the post has media.
async function cards() {
  for (const b of [...blocks]) {
    const u = b.media.length ? null : lastLink(b.text);
    if (u && !cardCache.has(u)) cardCache.set(u, await fetch("/api/unfurl?v=4&url=" + encodeURIComponent(u)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    const slot = elOf(b.key)?.querySelector(".cardslot"), still = b.media.length ? null : lastLink(b.text);
    if (slot && still === u) slot.innerHTML = cardHtml(u && cardCache.get(u));
  }
}

// ---------------------------------------------------------------- media
const MB = 1048576;
function mediaHtml(b) {
  const all = [...b.media, ...b.uploads]; if (!all.length) return "";
  return `<div class="media n${Math.min(all.length, 4)}">${all.map((m) => {
    const pic = m.type === "video" ? `<video src="${esc(m.url)}#t=0.1" muted playsinline preload="metadata" ${m.pct === undefined ? "controls" : ""}></video>` : `<img src="${esc(m.url)}" alt="${esc(m.alt || "")}">`;
    if (m.pct !== undefined) return `<span class="cell up" data-up="${m.key}">${pic}<span class="pct"><i style="width:${m.pct}%"></i></span></span>`;
    return `<span class="cell" ${locked() ? "" : 'draggable="true"'} data-media="${esc(m.id)}">${pic}${m.type !== "video" ? (m.alt || m.type === "gif" ? `<span class="badge">${m.type === "gif" ? "GIF" : "ALT"}</span>` : "") : ""}${locked() ? "" : `<button class="mm" data-a="mediaMenu" aria-label="Media options">${ic("more")}</button>`}</span>`;
  }).join("")}</div>`;
}
const drawMedia = (b) => { const el = elOf(b.key)?.querySelector(".att"); if (el) el.innerHTML = mediaHtml(b); };
// Phones hand over HEIC and 12 MB originals; X takes JPEG, PNG, WebP or GIF up to 5 MB.
async function prepImage(f) {
  const heic = /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
  if (f.type === "image/gif") { if (f.size > 15 * MB) throw new Error("GIFs can be up to 15 MB"); return f; }
  if (!heic && f.size <= 5 * MB && /jpe?g|png|webp/.test(f.type)) return f;
  let bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp && heic) {
    await new Promise((ok, no) => { if (window.heic2any) return ok(); const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js"; s.onload = ok; s.onerror = () => no(new Error("couldn't load the HEIC converter")); document.head.append(s); });
    const out = await window.heic2any({ blob: f, toType: "image/jpeg", quality: 0.92 });
    bmp = await createImageBitmap(Array.isArray(out) ? out[0] : out).catch(() => null);
  }
  if (!bmp) throw new Error("can't be read here. Save it as a JPEG and try again");
  const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let blob;
  for (let q = 0.92; q > 0.4; q -= 0.1) { blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q)); if (blob.size <= 5 * MB) break; }
  return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}
const videoInfo = (f) => new Promise((ok) => {
  const v = document.createElement("video"); v.preload = "metadata";
  const done = (x) => { URL.revokeObjectURL(v.src); ok(x); };
  v.onloadedmetadata = () => done({ dur: Math.round(v.duration) || 0, w: v.videoWidth, h: v.videoHeight }); v.onerror = () => done({});
  setTimeout(() => done({}), 5000); v.src = URL.createObjectURL(f);
});
const typeOfFile = (f) => (f.type.startsWith("video/") ? "video" : f.type === "image/gif" ? "gif" : "image");
// One video, or one GIF, or up to four images: the combinations X's API accepts.
function whyNot(b, type) {
  const have = [...b.media, ...b.uploads];
  if (!have.length) return "";
  if (type !== "image" || have.some((m) => m.type !== "image")) return "A post holds one video, one GIF, or up to 4 images";
  return have.length >= 4 ? "A post holds up to 4 images" : "";
}
async function addFiles(files, key) {
  if (!TEAM) return toast("Photos and video need a shared workspace");
  if (locked()) return toast("Unlock this post first");
  const ok = files.filter((f) => /^(image|video)\//.test(f.type) || /\.hei[cf]$/i.test(f.name));
  if (ok.length < files.length) toast("Only images and video can be attached");
  if (!ok.length) return;
  const d = cur, b = block(key) || focused();
  await Promise.all(ok.map(async (file) => {
    const type = typeOfFile(file), no = whyNot(b, type);
    if (no) return toast(no);
    if (type === "video" && file.size > 50 * MB) return toast(`${file.name} is over 50 MB. Trim or compress it first.`);
    const up = { key: uuid(), type, url: URL.createObjectURL(file), pct: 0 };
    b.uploads.push(up); drawMedia(b); renderHead();
    try {
      const [f, info] = await Promise.all([type === "video" ? file : prepImage(file), type === "video" ? videoInfo(file) : {}]);
      if (!d.id) { await save(); if (!d.id) await createEmpty(d); }
      const path = `${ws.id}/${d.id}/${uuid()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60)}`;
      const url = await store.upload(path, f, (p) => { up.pct = p; const i = $("blocks").querySelector(`[data-up="${up.key}"] .pct i`); if (i) i.style.width = p + "%"; });
      const item = { id: path, url, type, ...info };
      if (cur !== d) { // moved on to another post while this was uploading
        const row = drafts.find((x) => x.id === d.id), media = [...(row?.media || []), { ...item, seg: Math.max(0, d.at ?? 0) }];
        const saved = await store.updateDraft(d.id, { media, content: row?.content || BLANK });
        drafts = drafts.map((x) => (x.id === d.id ? saved : x)); renderList();
      } else { b.media.push(item); touch(); }
    } catch (e) { toast(`${file.name}: ${e.message}`); }
    b.uploads = b.uploads.filter((x) => x !== up); URL.revokeObjectURL(up.url);
    if (cur === d) { drawMedia(b); renderHead(); renderBar(); cards(); }
  }));
}
async function createEmpty(d) {
  const row = await store.createDraft({ title: d.title, status: d.status, planned_at: d.planned_at, labels: d.labels, assignee: d.assignee || null });
  d.id = row.id; d.updated_at = row.updated_at; drafts.unshift(row);
}
$("mediaFile").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; addFiles(f, focusKey); });
let drag = null;
$("blocks").addEventListener("dragstart", (e) => { const c = e.target.closest("[data-media]"); if (c) { drag = { id: c.dataset.media, from: c.closest(".blk").dataset.k }; e.dataTransfer.effectAllowed = "move"; } });
$("editor").addEventListener("dragover", (e) => {
  if (!drag && !e.dataTransfer.types.includes("Files")) return;
  e.preventDefault();
  for (const x of $("blocks").children) x.classList.toggle("drop", x === (e.target.closest(".blk") || (drag ? null : elOf(focused().key))));
});
$("editor").addEventListener("dragleave", (e) => { if (!$("editor").contains(e.relatedTarget)) clearDrop(); });
const clearDrop = () => { for (const x of $("blocks").children) x.classList.remove("drop"); };
$("editor").addEventListener("drop", (e) => {
  const to = e.target.closest(".blk")?.dataset.k; clearDrop();
  if (e.dataTransfer.files.length) { e.preventDefault(); return addFiles([...e.dataTransfer.files], to || focused().key); }
  if (!drag) return;
  e.preventDefault();
  const before = e.target.closest("[data-media]")?.dataset.media; if (to) moveMedia(drag.id, drag.from, to, before); drag = null;
});
$("blocks").addEventListener("dragend", () => { drag = null; clearDrop(); });
function moveMedia(id, from, to, before) {
  const a = block(from), b = block(to), m = a.media.find((x) => x.id === id); if (!m || before === id) return;
  if (a !== b) { const no = whyNot(b, m.type); if (no) return toast(no); }
  const target = before ? b.media.findIndex((x) => x.id === before) : b.media.length, was = a.media.indexOf(m);
  a.media.splice(was, 1);
  b.media.splice(a === b && !before ? b.media.length : target, 0, m);
  drawMedia(a); drawMedia(b); cards(); touch();
}
function altSheet(b, m) {
  sheet("Describe this " + (m.type === "gif" ? "GIF" : "image"), `<img src="${esc(m.url)}" alt="" style="max-height:34vh;max-width:100%;border-radius:12px;justify-self:center">
    <label class="l">Alt text, read aloud to people who can't see it<textarea class="field" id="altText" rows="4" maxlength="1000">${esc(m.alt || "")}</textarea></label><div id="altMsg" class="small muted"></div>`,
  { foot: `<button class="btn" id="altAi">${ic("spark")}Write it for me</button><button class="btn primary" id="altSave">Save</button>` });
  $("altAi").onclick = async () => {
    $("altAi").disabled = true; $("altMsg").innerHTML = `<div class="busy">Looking at the image…</div>`;
    try { const t = await ask("alt", { image: m.url, content: b.text || " " }); if ($("altText")) { $("altText").value = t; $("altMsg").textContent = "Check it says what matters, then save."; } }
    catch (e) { if ($("altMsg")) $("altMsg").textContent = e.message; }
    if ($("altAi")) $("altAi").disabled = false;
  };
  $("altSave").onclick = () => { m.alt = $("altText").value.trim(); closeSheet(); drawMedia(b); touch(); };
}

// ---------------------------------------------------------------- side panel: notes
let panel = null, notes = [];
function openPanel(which) { panel = which; $("panel").hidden = false; which === "ai" ? renderAi() : renderNotes(); renderHead(); renderBar(); }
function closePanel() { if (!panel) return; panel = null; $("panel").hidden = true; if (cur) { renderHead(); renderBar(); } }
const panelHead = (t) => `<header>${t}<button class="icon" data-a="closePanel" aria-label="Close">${ic("x")}</button></header>`;

async function loadNotes() {
  const id = cur?.id; notes = [];
  if (id) try { const r = await store.listComments(id); if (cur?.id !== id) return; notes = r; } catch { return; }
  renderHead(); if (panel === "notes") renderNotes();
}
const handleOf = (m) => (m.name || m.email.split("@")[0]).replace(/\s+/g, "");
const mentionsIn = (t) => [...new Set([...t.matchAll(/@([\p{L}\p{N}._-]+)/gu)].map(([, h]) => members.find((m) => handleOf(m).toLowerCase() === h.toLowerCase())?.email).filter(Boolean))];
function renderNotes() {
  const draft = $("noteText")?.value || "", had = document.activeElement?.id === "noteText";
  const todo = notes.filter((c) => !c.resolved_at), done = notes.filter((c) => c.resolved_at);
  const row = (c) => `<div class="note ${c.resolved_at ? "done" : ""}"><div class="h"><b>${esc(memberName(c.author))}</b>${esc(fmtWhen(c.created_at))}${"resolved_at" in c && !c.resolved_at ? `<button data-a="resolve" data-id="${esc(c.id)}">Resolve</button>` : ""}</div><p>${esc(c.body).replace(/@[\p{L}\p{N}._-]+/gu, (h) => `<b>${h}</b>`)}</p></div>`;
  $("panel").innerHTML = panelHead("Notes") + `<div class="scroll">${todo.map(row).join("")}
    ${todo.length && TEAM && !locked() ? `<button class="btn" data-a="aiNotes">${ic("spark")}Apply ${todo.length === 1 ? "this note" : "these notes"} with AI</button>` : ""}
    ${notes.length ? "" : `<p class="muted">${solo() ? "Notes to yourself about this post." : "Feedback on this post goes here. Type @ to flag a teammate."}</p>`}
    ${done.length ? `<details><summary class="dim small">${done.length} resolved</summary><div style="display:grid;gap:12px;margin-top:10px">${done.map(row).join("")}</div></details>` : ""}</div>
    <form id="noteForm"><div id="mentions" hidden></div><input id="noteText" autocomplete="off" placeholder="Add a note" aria-label="Add a note"><button class="btn primary" aria-label="Send">${ic("send")}</button></form>`;
  $("noteText").value = draft; if (had) $("noteText").focus();
}
let hits = [], hit = 0;
function renderMentions() {
  const el = $("noteText"), q = el.value.slice(0, el.selectionStart).match(/(?:^|\s)@([\p{L}\p{N}._-]*)$/u);
  hits = q ? members.filter((m) => !m.hidden && m.email !== me && handleOf(m).toLowerCase().startsWith(q[1].toLowerCase())).slice(0, 6) : [];
  hit = Math.min(hit, Math.max(0, hits.length - 1));
  $("mentions").hidden = !hits.length;
  $("mentions").innerHTML = hits.map((m, i) => `<button type="button" data-a="mention" data-i="${i}" class="${i === hit ? "on" : ""}">${esc(m.name || m.email)}</button>`).join("");
}
function pickMention(i) {
  const el = $("noteText"), at = el.selectionStart, head = el.value.slice(0, at).replace(/@[\p{L}\p{N}._-]*$/u, `@${handleOf(hits[i])} `);
  el.value = head + el.value.slice(at); el.focus(); el.setSelectionRange(head.length, head.length); renderMentions();
}
$("panel").addEventListener("input", (e) => { if (e.target.id === "noteText") { hit = 0; renderMentions(); } });
$("panel").addEventListener("keydown", (e) => {
  if (e.target.id !== "noteText" || !hits.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hit = (hit + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length; renderMentions(); }
  else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pickMention(hit); }
});
$("panel").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (e.target.id === "aiForm") { const v = $("aiAsk").value.trim(); if (v) runAi(isEmpty() ? "draft" : "custom", v); return; }
  const v = $("noteText").value.trim(); if (!v || !cur?.id) return;
  const who = mentionsIn(v); $("noteText").value = "";
  try { await store.addComment(cur.id, v, who); } catch (err) { $("noteText").value = v; return fail("Note not sent")(err); }
  if (who.length) toast(`Flagged ${who.map(memberName).join(", ")}`);
  loadNotes();
});

// ---------------------------------------------------------------- side panel: writing assistant
const LEGACY = ["tighten", "punchier", "clearer", "thai"];
let ai = { scope: "all", busy: false, out: null, action: null, ask: "", err: "" };
// Every AI call goes through one server function; the API key never reaches this page.
async function ask(action, extra) {
  if (!TEAM) throw new Error("AI works in a shared workspace. Sign in to use it.");
  const { ok, status, data } = await store.call("rewrite", { workspace: ws.id, action, ...extra });
  if (!ok) throw new Error(data.error || `The AI service didn't answer (${status || "offline"})`);
  // The previous server version silently treats an action it doesn't know as "tighten".
  if (data.action !== action && !LEGACY.includes(action)) throw new Error("This needs the updated AI function. Deploy supabase/functions/rewrite, then try again.");
  return data.result || "";
}
const AI_CHIPS = [["tighten", `Fit ${LIMIT}`], ["punchier", "Punchier"], ["clearer", "Clearer"], ["grammar", "Fix grammar"], ["hooks", "New opening line"], ["thai", "To Thai"], ["english", "To English"]];
const scopeText = () => (ai.scope === "all" ? serialise().content : (block(ai.scope) || focused()).text);
function renderAi() {
  const empty = isEmpty(), i = blocks.findIndex((b) => b.key === ai.scope), many = blocks.length > 1, todo = notes.filter((c) => !c.resolved_at).length;
  const typed = $("aiAsk")?.value ?? ai.ask;
  let body;
  if (ai.busy) body = `<div class="busy">${empty ? "Drafting…" : "Rewriting…"}</div>`;
  else if (ai.out && ai.action === "hooks") body = `<p class="muted small">Pick one to replace your first line.</p>` + ai.out.map((o, k) => `<button class="pick" data-a="aiHook" data-i="${k}">${esc(o)}</button>`).join("") + `<button class="btn quiet" data-a="aiDiscard">Keep mine</button>`;
  else if (ai.out) body = segments(ai.out).map((s) => { const n = tweetLen(s); return `<div class="pick">${linkify(s)}<span class="cnt" ${n > LIMIT ? 'style="color:var(--bad)"' : ""}>${n}/${LIMIT}</span></div>`; }).join("") +
      `<div class="row wrap"><button class="btn primary grow" data-a="aiUse">Use this</button><button class="btn" data-a="aiAgain">Try again</button><button class="btn quiet" data-a="aiDiscard">Discard</button></div>`;
  else if (empty) body = `<p class="muted">Paste rough notes, a brief or an event's details. You get a draft in your account's voice, using only the facts you give it. Anything missing is left as a [PLACEHOLDER].</p>`;
  else body = `${many ? `<div class="seg"><button data-a="aiScope" data-s="all" class="${ai.scope === "all" ? "on" : ""}">Whole thread</button><button data-a="aiScope" data-s="${focused().key}" class="${ai.scope !== "all" ? "on" : ""}">Only post ${(i > -1 ? i : blocks.indexOf(focused())) + 1}</button></div>` : ""}
      <div class="chips">${todo ? `<button class="btn s" data-a="aiNotes">Apply ${plural(todo, "note")}</button>` : ""}${AI_CHIPS.map(([a, t]) => `<button class="btn s" data-a="aiDo" data-do="${a}">${t}</button>`).join("")}</div>
      <p class="dim small">Facts, numbers, handles and links stay as you wrote them. Nothing changes until you choose “Use this”.</p>`;
  const askBox = ai.busy || ai.out ? "" : `<form id="aiForm" ${empty ? 'style="display:grid"' : ""}>${empty
    ? `<textarea class="field" id="aiAsk" rows="6" aria-label="Your notes" placeholder="Workshop at Chula on Friday, 60 people came, built their first app on Avalanche…"></textarea><button class="btn primary">${ic("spark")}Write a draft</button>`
    : `<input id="aiAsk" autocomplete="off" aria-label="Ask for a change" placeholder="Or say what to change"><button class="btn primary" aria-label="Go">${ic("send")}</button>`}</form>`;
  $("panel").innerHTML = panelHead(empty ? "Write with AI" : "Improve") + `<div class="scroll">${ai.err ? `<p style="color:var(--bad)">${esc(ai.err)}</p>` : ""}${body}</div>${askBox}`;
  if ($("aiAsk")) $("aiAsk").value = typed;
}
async function runAi(action, instruction = "", again = false) {
  const d = cur, scope = blocks.length > 1 && block(ai.scope) ? ai.scope : "all";
  if (!again) ai.source = { text: action === "draft" ? instruction : scopeText(), notes: action === "comments" ? notes.filter((c) => !c.resolved_at) : [] };
  Object.assign(ai, { scope, busy: true, out: null, err: "", action, instruction, ask: "" });
  if ($("aiAsk")) $("aiAsk").value = "";
  if (panel !== "ai") openPanel("ai"); else renderAi();
  try {
    const out = await ask(action, { content: ai.source.text, scope: scope === "all" ? "all" : "tweet", notes: ai.source.notes.map((c) => c.body), ...(action === "custom" && { instruction }) });
    if (cur !== d) return;
    ai.out = action === "hooks" ? out.split(/\n\s*={3,}\s*\n/).map((s) => s.trim()).filter(Boolean) : out;
    if (!ai.out.length) throw new Error("The AI sent back nothing. Try again.");
  } catch (e) { ai.err = e.message; ai.ask = instruction; ai.out = null; }
  ai.busy = false; if (panel === "ai" && cur === d) renderAi();
}
async function useAi() {
  const from = ai.action === "comments" ? ai.source.notes : [];
  if (ai.scope === "all") setThread(ai.out);
  else { const b = block(ai.scope); if (!b) return toast("That post was removed"); snapshot(); b.text = segments(ai.out).join("\n\n"); renderBlocks(); touch(); }
  ai.out = null; closePanel(); toast("Updated", "Undo", undo);
  if (from.length && "resolved_at" in from[0]) { await store.resolveComments(from.map((c) => c.id)).catch(fail("Notes not resolved")); loadNotes(); }
}

// ---------------------------------------------------------------- when
// Next free posting times, skipping any that already have a post.
function freeSlots(n, except) {
  const taken = new Set(drafts.filter((d) => d.planned_at && d.id !== except && d.status !== "posted").map((d) => Math.floor(new Date(d.planned_at) / 6e4)));
  const out = [], times = [...slots.times].sort();
  for (let i = 0; i < 120 && out.length < n && times.length; i++) {
    const day = midnight(addDays(new Date(), i));
    if (!slots.weekends && [0, 6].includes(day.getDay())) continue;
    for (const t of times) {
      const [h, m] = t.split(":").map(Number), at = new Date(day); at.setHours(h, m);
      if (at > Date.now() + 5 * 6e4 && !taken.has(Math.floor(at / 6e4)) && out.length < n) out.push(at);
    }
  }
  return out;
}
function whenSheet(d, apply) {
  sheet("When should this go out?", `<div style="display:grid;gap:8px">${freeSlots(3, d.id).map((s, i) => `<button class="opt" data-slot="${s.toISOString()}">${ic("clock")}<span>${esc(fmtDay(s))}, ${esc(fmtTime(s))}</span>${i ? "" : `<span class="dim small">Next free time</span>`}</button>`).join("")}</div>
    <label class="l">Or pick a time<input type="datetime-local" id="whenIn" value="${d.planned_at ? localInput(d.planned_at) : ""}"></label>
    <p class="dim small">This puts the post on the team calendar. Postbox won't publish it by itself.</p>`,
  { foot: `${d.planned_at ? `<button class="btn quiet" data-slot="">Remove date</button><span class="grow d"></span>` : ""}<button class="btn primary" id="whenSet">Set time</button>` });
  const done = (v) => { closeSheet(); apply(v || null); };
  for (const b of $("sheet").querySelectorAll("[data-slot]")) b.onclick = () => done(b.dataset.slot);
  $("whenSet").onclick = () => { const v = $("whenIn").value; if (!v) return toast("Pick a date and time first"); done(new Date(v).toISOString()); };
}
async function reschedule(d, planned_at) {
  if (cur?.id === d.id) { cur.planned_at = planned_at; await save(); }
  else try { const row = await store.updateDraft(d.id, { planned_at }); drafts = drafts.map((x) => (x.id === d.id ? row : x)); } catch (e) { return fail("Not moved")(e); }
  renderList(); if (app.dataset.view === "calendar") renderCalendar();
  toast(planned_at ? `Planned for ${fmtWhen(planned_at)}` : "Date removed");
}

// ---------------------------------------------------------------- publish
const LINKY = /(https?:\/\/[^\s]+)|(^|\s)(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/i;
// X charges per post, and more when it holds a link.
const cost = (texts) => texts.reduce((n, t) => n + (LINKY.test(t) ? 0.2 : 0.015), 0);
function checks() {
  const real = blocks.filter((b) => b.text.trim() || b.media.length), text = real.map((b) => b.text).join("\n"), out = [];
  const say = (kind, t) => out.push([kind, t]), media = real.flatMap((b) => b.media);
  if (blocks.some((b) => b.uploads.length)) say("err", "Media is still uploading.");
  real.forEach((b, i) => { const n = tweetLen(b.text); if (n > LIMIT) say("err", `Post ${i + 1} is ${n - LIMIT} characters too long.`); });
  const ph = [...new Set(placeholders(text))]; if (ph.length) say("err", `Still to fill in: ${ph.slice(0, 4).join(", ")}${ph.length > 4 ? "…" : ""}`);
  if (real.length > 25) say("err", "Threads can be up to 25 posts.");
  const noAlt = media.filter((m) => m.type === "image" && !m.alt).length; if (noAlt) say("warn", `${plural(noAlt, "image")} without alt text.`);
  if (media.some((m) => m.dur > 140)) say("warn", "A video runs past 2:20. X only accepts that from Premium accounts.");
  if (!solo() && ["idea", "draft", "review"].includes(cur.status)) say("warn", "Nobody has approved this yet.");
  const todo = notes.filter((c) => "resolved_at" in c && !c.resolved_at).length; if (todo) say("warn", `${plural(todo, "note")} still open.`);
  return out;
}
async function publishSheet() {
  await flush();
  const list = checks(), blocked = list.some(([k]) => k === "err"), real = blocks.filter((b) => b.text.trim() || b.media.length);
  const texts = real.map((b) => b.text.trim());
  const lines = list.length ? list.map(([k, t]) => `<div class="check ${k}">${ic("warn")}<span>${esc(t)}</span></div>`).join("") : `<div class="check good">${ic("check")}<span>Everything checks out.</span></div>`;
  if (xAcc) {
    sheet("Post to X", `${lines}<p>${plural(real.length, "post")} will go out now as <b>${esc(xAcc.handle)}</b>. X charges about $${cost(texts).toFixed(2)} for this. It can't be undone from here.</p>`,
      { foot: `<button class="btn" data-a="manual">Post by hand</button><button class="btn primary" id="goLive" ${blocked ? "disabled" : ""}>Post now</button>` });
    $("goLive").onclick = () => postNow();
  } else manualSheet(lines);
}
function manualSheet(lines = "") {
  const real = blocks.filter((b) => b.text.trim() || b.media.length), one = real.length === 1 && !real[0].media.length;
  sheet("Publish", `${lines}${one ? "" : `<p class="muted">Copy each post into X, in order.${real.some((b) => b.media.length) ? " Save its media with the arrow." : ""}</p>`}
    <div style="display:grid;gap:8px">${real.map((b, i) => `<div class="opt"><span class="dim">${i + 1}</span><span class="grow cut">${esc(firstLine(b.text) || "Media only")}</span><span class="row">${b.media.map((m) => `<a class="btn s" href="${esc(m.url)}" target="_blank" rel="noopener" download aria-label="Open media">${ic("dn")}</a>`).join("")}${b.text.trim() ? `<button class="btn s" data-copy="${i}">Copy</button>` : ""}</span></div>`).join("")}</div>`,
  { foot: `<button class="btn" id="openX">Open X</button><button class="btn primary" id="markPosted">Mark as posted</button>` });
  for (const b of $("sheet").querySelectorAll("[data-copy]")) b.onclick = () => { copy(real[+b.dataset.copy].text.trim(), "Copied"); b.textContent = "Copied"; };
  $("openX").onclick = () => window.open("https://x.com/intent/post?text=" + encodeURIComponent(real[0].text.trim()), "_blank", "noopener");
  $("markPosted").onclick = () => { closeSheet(); setStage("posted"); };
}
async function postNow(again = false) {
  const b = $("goLive"); b.disabled = true; b.textContent = "Posting…";
  const d = cur, { ok, status, data } = await store.call("x-post", { draft_id: d.id, ...(again && { confirm_repost: true }) }).catch(() => ({ ok: false, data: { error: "The connection dropped. Check X before trying again, as some of it may be live." } }));
  if (status === 409 && data.error === "already_posted") {
    if (confirm(`This already went out ${fmtWhen(data.posted_at)}. Post it again?`)) return postNow(true);
    return closeSheet();
  }
  if (!ok) {
    const out = data.posted?.length;
    sheet("That didn't post", `<div class="check err">${ic("warn")}<span>${esc(data.error || "X didn't accept it.")}</span></div>${out ? `<p>${plural(out, "post")} of the thread did go out. Finish or delete it on X; posting again from here would repeat them.</p>` : `<p class="muted">Nothing went out.</p>`}`,
      { foot: `<button class="btn primary" data-a="closeSheet">OK</button>` });
    return;
  }
  Object.assign(d, { status: "posted", x_tweet_id: data.tweet_ids?.[0], posted_at: new Date().toISOString() });
  await refresh(); if (cur === d) renderHead();
  sheet("It's live", `<div class="check good">${ic("check")}<span>${plural(data.tweets, "post")} went out as ${esc(xAcc.handle)}.</span></div>${(data.warnings || []).map((w) => `<div class="check warn">${ic("warn")}<span>${esc(w)}</span></div>`).join("")}`,
    { foot: `<a class="btn primary" href="${esc(data.url)}" target="_blank" rel="noopener" style="text-decoration:none">View on X</a>` });
}
async function setStage(status) {
  const was = cur.status; if (was === status) return;
  cur.status = status; tab = tabOf(cur); renderHead();
  await save(status === "posted" && !cur.posted_at && TEAM ? { posted_at: cur.posted_at = new Date().toISOString() } : {});
  toast({ review: "Sent for review", approved: "Ready to post", posted: "Marked as posted" }[status] || `Moved to ${STAGES[status].toLowerCase()}`, "Undo", () => { cur.status = was; cur.posted_at = null; tab = tabOf(cur); renderHead(); save(TEAM ? { posted_at: null } : {}); });
}

// ---------------------------------------------------------------- share: one place for all three kinds of link
const publicUrl = (t) => `${location.origin}/postbox/p/?t=${t}`, reviewUrl = (t) => `${location.origin}/postbox/r/?t=${t}`;
async function shareSheet() {
  await flush();
  const on = !!cur.public_token;
  sheet("Share", `<button class="opt" id="shTeam">${ic("user")}<span>Teammates<br><span class="dim small">Opens the post here, to edit or leave notes</span></span><span class="muted">Copy link</span></button>
    <button class="opt" id="shPub">${ic("link")}<span>Anyone with the link<br><span class="dim small">A read-only preview, no sign-in</span></span><span class="muted">${on ? "Copy link" : "Create link"}</span></button>
    ${on ? `<button class="btn s quiet" id="shOff" style="justify-self:start">Turn off the public link</button>` : ""}
    <button class="opt" id="shKey">${ic("lock")}<span>Protected with a key<br><span class="dim small">For outside reviewers. Can hold several posts</span></span><span class="muted">Set up</span></button>`);
  if (!TEAM) { for (const id of ["shTeam", "shPub", "shKey"]) $(id).disabled = true; return toast("Sharing needs a shared workspace"); }
  $("shTeam").onclick = () => copy(`${location.origin}/postbox?ws=${encodeURIComponent(ws.id)}&d=${encodeURIComponent(cur.id)}`, "Link copied");
  $("shPub").onclick = async () => {
    const t = cur.public_token || uuid();
    if (!cur.public_token) { try { await store.updateDraft(cur.id, { public_token: t }).then((r) => { cur.updated_at = r.updated_at; }); } catch (e) { return fail("No link made")(e); } cur.public_token = t; }
    await copy(publicUrl(t), "Public link copied"); shareSheet();
  };
  if (on) $("shOff").onclick = async () => { try { const r = await store.updateDraft(cur.id, { public_token: null }); cur.updated_at = r.updated_at; } catch (e) { return fail("Still on")(e); } cur.public_token = null; shareSheet(); toast("Public link turned off"); };
  $("shKey").onclick = () => reviewSheet([cur.id]);
}
function pickerHtml(on = [], skip = []) {
  const rows = drafts.filter((d) => !skip.includes(d.id)).sort((a, b) => on.includes(b.id) - on.includes(a.id));
  return `<input type="search" id="pkq" placeholder="Search posts" aria-label="Search posts"><div class="picker">${rows.map((d) => `<label data-s="${esc((nameOf(d) + " " + d.content).toLowerCase())}"><input type="checkbox" value="${esc(d.id)}" ${on.includes(d.id) ? "checked" : ""}><span class="grow cut">${esc(nameOf(d))}</span><span class="dim small">${STAGES[d.status]}</span></label>`).join("")}</div>`;
}
const picked = () => [...$("sheet").querySelectorAll(".picker input:checked")].map((x) => x.value);
$("sheet").addEventListener("input", (e) => { if (e.target.id === "pkq") for (const l of $("sheet").querySelectorAll(".picker label")) l.hidden = !l.dataset.s.includes(e.target.value.toLowerCase()); });
function reviewSheet(ids) {
  const w = ["amber", "harbor", "cobalt", "willow", "ember", "quartz", "tundra", "lantern", "marble", "cedar"], r = crypto.getRandomValues(new Uint32Array(3));
  sheet("Share with a key", `${pickerHtml(ids)}
    <label class="l">What is this?<input id="rvName" placeholder="Launch week, for HQ"></label>
    <div class="row"><label class="l grow">Key<input id="rvKey" autocomplete="off" value="${w[r[0] % 10]}-${w[r[1] % 10]}-${(r[2] % 900) + 100}"></label>
    <label class="l grow">Works for<select id="rvTtl"><option value="1">1 day</option><option value="7" selected>7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="">Until I turn it off</option></select></label></div>`,
  { wide: true, foot: `<button class="btn primary" id="rvGo">Create link</button>` });
  $("rvGo").onclick = async () => {
    const list = picked(), key = $("rvKey").value.trim();
    if (!list.length) return toast("Pick at least one post");
    if (key.length < 4) return toast("The key needs at least 4 characters");
    $("rvGo").disabled = true;
    let t; try { t = await store.createReviewSet($("rvName").value.trim() || "Review", key, list, $("rvTtl").value ? +$("rvTtl").value : null); } catch (e) { $("rvGo").disabled = false; return fail("No link made")(e); }
    picking = null; renderList();
    sheet("Link ready", `<label class="l">Link<input readonly value="${esc(reviewUrl(t))}"></label><label class="l">Key<input readonly value="${esc(key)}"></label><p class="muted small">Send the key separately from the link. The key isn't shown again.</p>`, { foot: `<button class="btn" id="c1">Copy key</button><button class="btn primary" id="c2">Copy link</button>` });
    $("c1").onclick = () => copy(key, "Key copied"); $("c2").onclick = () => copy(reviewUrl(t), "Link copied");
  };
}

// ---------------------------------------------------------------- details, templates, campaign
function detailsSheet() {
  const draw = () => labels.map((l) => `<button class="btn s" data-l="${esc(l.id)}" ${cur.labels.includes(l.id) ? 'style="border-color:var(--ink)" aria-pressed="true"' : 'aria-pressed="false"'}><span class="dot" style="--c:${colorOf(l)}"></span>${esc(l.name)}</button>`).join("");
  sheet("Details", `<label class="l">Title, only your team sees it<input id="dTitle" value="${esc(cur.title)}" placeholder="${esc(firstLine(serialise().content).slice(0, 60)) || "Launch day thread"}"></label>
    ${solo() ? "" : `<label class="l">Owner<select id="dOwner"><option value="">Nobody</option>${members.map((m) => `<option value="${esc(m.email)}" ${m.email === cur.assignee ? "selected" : ""}>${esc(m.name || m.email)}</option>`).join("")}</select></label>`}
    <div class="small muted">Categories</div><div class="chips" id="dLabels">${draw()}</div>
    <form class="row" id="dNew"><input id="dNewName" placeholder="New category" aria-label="New category"><button class="btn">Add</button></form>`, { foot: `<button class="btn primary" data-a="closeSheet">Done</button>` });
  const commit = () => { renderMeta(); touch(); renderList(); };
  $("dTitle").oninput = (e) => { cur.title = e.target.value; commit(); };
  if ($("dOwner")) $("dOwner").onchange = (e) => { cur.assignee = e.target.value || null; commit(); };
  $("dLabels").onclick = (e) => { const id = e.target.closest("[data-l]")?.dataset.l; if (!id) return; cur.labels = cur.labels.includes(id) ? cur.labels.filter((x) => x !== id) : [...cur.labels, id]; $("dLabels").innerHTML = draw(); commit(); };
  $("dNew").onsubmit = async (e) => { e.preventDefault(); const l = await addLabel($("dNewName").value); if (l) { cur.labels = [...cur.labels, l.id]; $("dNewName").value = ""; $("dLabels").innerHTML = draw(); commit(); } };
}
async function addLabel(name) {
  name = name.trim(); if (!name) return;
  const was = labels.find((l) => l.name.toLowerCase() === name.toLowerCase()); if (was) return was;
  try { const l = await store.createLabel(name, Object.keys(COLORS)[(labels.length + 1) % 8]); labels = [...labels, l].sort((a, b) => a.name.localeCompare(b.name)); return l; } catch (e) { fail("Category not added")(e); }
}
function campaignSheet() {
  let plan = [];
  sheet("Import a plan", `<p class="muted">Paste a dated plan (Day 1, D-Day, D+1, or dated headings). Each day becomes its own draft on the calendar.</p>
    <textarea class="field" id="cText" rows="8" placeholder="Day 1 — Announcement&#10;We're bringing builders together in Bangkok…&#10;&#10;Day 2 — Speakers&#10;…"></textarea>
    <div class="row wrap"><label class="l grow">First day<input type="date" id="cStart" value="${dkey(new Date())}"></label><label class="l grow">Languages<select id="cLang"><option value="thread">English and Thai in one thread</option><option value="en">English only</option><option value="th">Thai only</option><option value="both">Separate drafts for each</option></select></label></div>
    <div id="cOut"></div>`, { wide: true, foot: `<button class="btn primary" id="cGo" disabled>Create drafts</button>` });
  $("cText").value = localStorage.getItem("postbox.cmText") || "";
  const read = () => {
    remember("postbox.cmText", $("cText").value);
    plan = parseCampaign($("cText").value, { startDate: $("cStart").value }).filter((p) => p.en || p.th);
    $("cGo").disabled = !plan.length; $("cGo").textContent = plan.length ? `Create ${plural(plan.length, "draft")}` : "Create drafts";
    $("cOut").innerHTML = plan.length ? `<div class="picker">${plan.map((p, i) => `<label><input type="date" data-i="${i}" value="${p.date ? dkey(p.date) : ""}" style="width:auto" aria-label="Date"><span class="grow cut">${esc(p.title || p.day)}</span><span class="dim small">${esc(p.category)}</span></label>`).join("")}</div>` : $("cText").value.trim() ? `<p class="muted small">No days found yet. Start each one with a line like “Day 1 — Title”.</p>` : "";
  };
  $("cText").oninput = $("cStart").onchange = read; read();
  $("cOut").onchange = (e) => { const [y, m, d] = e.target.value.split("-").map(Number); plan[+e.target.dataset.i].date = y ? new Date(y, m - 1, d, 12) : null; };
  $("cGo").onclick = async () => {
    const lang = $("cLang").value, b = $("cGo"); b.disabled = true; let n = 0;
    try {
      for (const p of plan) {
        const l = p.category && await addLabel(p.category);
        const bodies = lang === "thread" ? [[[p.en, p.th].filter(Boolean).join("\n---\n"), ""]] : lang === "th" ? [[p.th || p.en, ""]] : lang === "both" && p.en && p.th ? [[p.en, ""], [p.th, " (TH)"]] : [[p.en || p.th, ""]];
        for (const [content, tail] of bodies) { await store.createDraft({ title: (p.title || p.day) + tail, content, status: p.spare ? "idea" : "draft", planned_at: p.date ? p.date.toISOString() : null, labels: l ? [l.id] : [] }); b.textContent = `Creating… ${++n}`; }
      }
    } catch (e) { b.textContent = "Try again"; b.disabled = false; await refresh(); return fail(`Stopped after ${plural(n, "draft")}`)(e); }
    localStorage.removeItem("postbox.cmText"); closeSheet(); await refresh(); go("calendar"); toast(`${plural(n, "draft")} added`);
  };
}

// ---------------------------------------------------------------- calendar
const evHtml = (d) => `<button class="ev" data-a="calOpen" data-id="${esc(d.id)}" draggable="true"><span class="dot ${d.status}"></span><span class="cut">${esc(nameOf(d))}</span></button>`;
function renderCalendar() {
  const rows = drafts.filter(passes), by = {}, loose = rows.filter((d) => !d.planned_at && d.status !== "posted");
  for (const d of rows) if (d.planned_at) (by[dkey(new Date(d.planned_at))] ||= []).push(d);
  for (const k in by) by[k].sort((a, b) => a.planned_at.localeCompare(b.planned_at));
  const head = `<div class="cal-h"><h2>${calMonth.toLocaleString([], { month: "long", year: "numeric" })}</h2><button class="icon" data-a="calPrev" aria-label="Previous month">${ic("back")}</button><button class="icon" data-a="calNext" aria-label="Next month">${ic("right")}</button><button class="btn s quiet" data-a="calToday">Today</button></div>`;
  const tray = loose.length ? `<div class="tray"><span class="dim small">No date yet</span>${loose.slice(0, 12).map(evHtml).join("")}${loose.length > 12 ? `<span class="dim small">and ${loose.length - 12} more</span>` : ""}</div>` : "";
  if (phone.matches) { // a month grid is unreadable on a phone, so show the days that have something
    const days = Object.keys(by).filter((k) => k.startsWith(dkey(calMonth).slice(0, 7))).sort(), today = dkey(new Date());
    $("calendar").innerHTML = head + tray + `<div class="agenda">${days.map((k) => { const [y, m, d] = k.split("-").map(Number); return `<h3 class="${k === today ? "now" : ""}">${esc(fmtDay(new Date(y, m - 1, d)))}</h3>${by[k].map(evHtml).join("")}`; }).join("") || `<div class="none">Nothing planned this month.</div>`}</div>`;
    return;
  }
  const start = addDays(calMonth, -((calMonth.getDay() + 6) % 7)), weeks = Math.ceil(((calMonth.getDay() + 6) % 7 + new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate()) / 7);
  $("calendar").innerHTML = head + tray + `<div class="grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("")}${Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(start, i), k = dkey(d);
    return `<div class="day ${d.getMonth() !== calMonth.getMonth() ? "off" : ""} ${sameDay(d, new Date()) ? "today" : ""}" data-day="${k}"><div class="dn"><span>${d.getDate()}</span><button class="add" data-a="calAdd" aria-label="New post on ${esc(fmtDay(d))}">${ic("plus")}</button></div>${(by[k] || []).map(evHtml).join("")}</div>`;
  }).join("")}</div>`;
}
let calDrag = null;
$("calendar").addEventListener("dragstart", (e) => { calDrag = e.target.closest?.(".ev")?.dataset.id; });
$("calendar").addEventListener("dragover", (e) => { if (!calDrag) return; e.preventDefault(); const c = e.target.closest(".day"); for (const x of $("calendar").querySelectorAll(".over")) if (x !== c) x.classList.remove("over"); c?.classList.add("over"); });
$("calendar").addEventListener("dragend", () => { calDrag = null; for (const x of $("calendar").querySelectorAll(".over")) x.classList.remove("over"); });
$("calendar").addEventListener("drop", (e) => {
  e.preventDefault(); const d = drafts.find((x) => x.id === calDrag), k = e.target.closest(".day")?.dataset.day; calDrag = null; if (!d) return;
  if (k) reschedule(d, onDay(k, d.planned_at)); else if (e.target.closest(".tray")) reschedule(d, null);
});
function onDay(k, was) { const [y, m, d] = k.split("-").map(Number), t = was ? new Date(was) : null, [h, n] = t ? [t.getHours(), t.getMinutes()] : (slots.times[0] || "12:00").split(":").map(Number); return new Date(y, m - 1, d, h, n).toISOString(); }

// ---------------------------------------------------------------- settings
let installEvent = null, sets = null, joinable = [], claimable = new Set(), openSect = null;
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; if (app.dataset.view === "settings") renderSettings(); });
const sect = (id, icon, name, hint, body) => `<details id="s-${id}" ${openSect === id ? "open" : ""}><summary>${ic(icon)}<span>${name}</span><span class="hint cut">${esc(hint)}</span>${ic("right")}</summary><div class="sect">${body}</div></details>`;
function renderSettings() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), adm = TEAM && isAdmin();
  $("settings").innerHTML = `<div><h2>Settings</h2>
  ${installed() ? "" : sect("app", "phone", "Get the app", "iPhone, Android, desktop", installEvent ? `<p class="muted">Adds Postbox to this device with its own icon and full screen.</p><button class="btn primary" data-a="install" style="justify-self:start">Install Postbox</button>`
    : ios ? `<p class="muted">In Safari, tap Share ${ic("share")} then <b>Add to Home Screen</b>.</p>` : `<p class="muted">In your browser's menu, choose <b>Install app</b> or <b>Add to Home screen</b>.</p>`)}
  ${adm ? sect("profile", "user", "Profile", ws.handle, `<div class="row">${avatar()}<button class="btn s" data-a="logo">Change picture</button></div>
    <label class="l">Name<input id="pName" value="${esc(ws.name)}"></label><label class="l">Handle<input id="pHandle" value="${esc(ws.handle || "")}" placeholder="@team1TH"></label>
    <label class="l">Colours<select id="pTheme">${THEMES.map(([v, t]) => `<option value="${v}" ${v === ws.theme ? "selected" : ""}>${t}</option>`).join("")}</select></label><button class="btn primary" data-a="saveProfile" style="justify-self:start">Save</button>`) : ""}
  ${adm ? sect("voice", "spark", "Voice", ws.ai_context ? "Set" : "Not set", `<label class="l">How this account sounds<textarea class="field" id="pVoice" rows="4" placeholder="Plain English, no hype. We report what shipped, not what might.">${esc(ws.ai_context || "")}</textarea></label>
    <label class="l">Handles the AI may tag, one per line<textarea class="field" id="pHandles" rows="4" placeholder="Avalanche @avax">${esc(ws.ai_handles || "")}</textarea></label><p class="dim small">The AI also studies the last few posts you've published. Anyone not listed here gets their plain name, never a guessed handle.</p><button class="btn primary" data-a="saveVoice" style="justify-self:start">Save</button>`) : ""}
  ${!TEAM || isAdmin() ? sect("times", "clock", "Posting times", slots.times.join(", "), `<p class="muted small">Used to suggest the next free time. Shown in your local time.</p><div class="times">${[...slots.times].sort().map((t) => `<span>${t}<button class="icon" data-a="rmTime" data-t="${t}" aria-label="Remove ${t}">${ic("x")}</button></span>`).join("")}<input type="time" id="newTime" value="15:00" aria-label="New time"><button class="btn s" data-a="addTime">Add</button></div>
    <label class="line"><input type="checkbox" id="weekends" ${slots.weekends ? "checked" : ""}>Include weekends</label>`) : ""}
  ${TEAM ? sect("x", "link", "X account", xAcc ? xAcc.handle : "Not connected", xAcc ? `<p class="muted">Anyone in this workspace can post as ${esc(xAcc.handle)}.</p>${isAdmin() ? `<button class="btn bad" data-a="xOff" style="justify-self:start">Disconnect</button>` : ""}` : isAdmin() ? `<p class="muted">Publish straight from Postbox. X charges per post; you'll see the price before each one.</p><button class="btn primary" data-a="xOn" style="justify-self:start">Connect X</button>` : `<p class="muted">An admin can connect the account here.</p>`) : ""}
  ${TEAM ? sect("team", "user", "Team", plural(members.length, "person").replace("persons", "people"), `${members.map((m) => `<div class="line"><span class="grow"><span>${esc(m.name || m.email.split("@")[0])}</span> <span class="dim small">${esc(m.email)}</span></span><span class="dim small">${m.role === "admin" ? "Admin" : ""}${m.hidden ? " Hidden" : ""}</span>${isAdmin() ? `<button class="icon" data-a="memberMenu" data-e="${esc(m.email)}" aria-label="Options for ${esc(m.name || m.email)}">${ic("more")}</button>` : ""}</div>`).join("")}
    ${isAdmin() ? `<form class="row wrap" id="addMember"><input type="email" id="mEmail" required placeholder="Email" style="flex:2 1 180px" aria-label="Email"><input id="mName" placeholder="Name" style="flex:1 1 100px" aria-label="Name"><button class="btn primary">Add</button></form>` : ""}`) : ""}
  ${sect("cats", "tag", "Categories", labels.length ? String(labels.length) : "None", `${labels.map((l) => `<div class="line"><button class="icon" data-a="labelColor" data-id="${esc(l.id)}" aria-label="Colour" ${l.locked ? "disabled" : ""}><span class="dot" style="--c:${colorOf(l)};width:14px;height:14px"></span></button><input data-lname="${esc(l.id)}" value="${esc(l.name)}" aria-label="Category name" ${l.locked ? "readonly" : ""}><button class="icon" data-a="labelMenu" data-id="${esc(l.id)}" aria-label="Options">${ic(l.locked ? "lock" : "more")}</button></div>`).join("")}<form class="row" id="addLabel"><input id="lName" placeholder="New category" aria-label="New category"><button class="btn">Add</button></form>`)}
  ${TEAM ? sect("links", "lock", "Shared links", sets ? String(sets.length) : "", sets === null ? `<div class="busy">Loading…</div>` : `${sets.map((r) => { const left = r.expires_at ? Math.ceil((new Date(r.expires_at) - Date.now()) / 864e5) : null; return `<div class="line"><span class="grow"><span>${esc(r.name)}</span><br><span class="dim small">${plural((r.draft_ids || []).length, "post")} · ${left === null ? "no expiry" : left > 0 ? plural(left, "day") + " left" : "expired"}</span></span><button class="btn s" data-a="setCopy" data-id="${r.id}">Copy</button><button class="icon" data-a="setMenu" data-id="${r.id}" aria-label="Options">${ic("more")}</button></div>`; }).join("")}<button class="btn" data-a="newSet" style="justify-self:start">New protected link</button>`) : ""}
  ${joinable.length ? sect("join", "plus", "Join another chapter", "", `<form class="row" id="joinForm"><select id="joinSel" aria-label="Chapter">${joinable.map((w) => `<option value="${esc(w.id)}">${flagOf(w.id)} ${esc(w.name)}</option>`).join("")}</select><button class="btn primary">Join</button></form>`) : ""}
  <div style="padding-top:20px" class="row">${TEAM ? `<span class="dim small grow">Signed in as ${esc(me)}</span><button class="btn s" data-a="signOut">Sign out</button>` : `<span class="dim small">Posts are kept in this browser only.</span>`}</div></div>`;
}
$("settings").addEventListener("toggle", async (e) => {
  if (!e.target.open) { if (openSect === e.target.id.slice(2)) openSect = null; return; }
  openSect = e.target.id.slice(2);
  for (const d of $("settings").querySelectorAll("details[open]")) if (d !== e.target) d.open = false;
  if (openSect === "links" && sets === null) { sets = await store.listReviewSets().catch(() => []); renderSettings(); }
}, true);
async function saveSlots(next) { const was = slots; slots = next; renderSettings(); try { await store.saveSlots(next); } catch (e) { slots = was; renderSettings(); toast(/slots/.test(e.message) ? "Run migrate-v2.sql in Supabase first, then set posting times." : `Not saved: ${e.message}`); } }
const saveWs = async (patch, said) => { try { await store.updateWorkspace(patch); } catch (e) { return fail("Not saved")(e); } Object.assign(ws, patch); theme(ws.theme); renderNav(); renderSettings(); if (cur) renderBlocks(); toast(said); };
function theme(t) {
  if (!t || t === "team1") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
}
$("settings").addEventListener("change", async (e) => {
  if (e.target.id === "weekends") saveSlots({ ...slots, weekends: e.target.checked });
  if (e.target.id === "pTheme") theme(e.target.value);
  const id = e.target.dataset.lname, v = e.target.value.trim();
  if (id && v) { try { await store.updateLabel(id, { name: v }); label(id).name = v; toast("Renamed"); } catch (err) { fail("Not renamed")(err); } }
});
$("settings").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (e.target.id === "addMember") { try { await store.addMember({ email: $("mEmail").value.trim().toLowerCase(), name: $("mName").value.trim(), role: "member" }); } catch (err) { return fail("Not added")(err); } toast("Added. They can sign in now"); await loadMembers(); renderSettings(); }
  if (e.target.id === "addLabel" && await addLabel($("lName").value)) renderSettings();
  if (e.target.id === "joinForm") { const err = await join($("joinSel").value); err ? fail("Could not join")(err) : location.assign("/postbox"); }
});
$("logoFile").addEventListener("change", async (e) => {
  let f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    if (f.type !== "image/svg+xml") {
      const bmp = await createImageBitmap(f), k = Math.min(1, 512 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/png")); f = new File([blob], "logo.png", { type: "image/png" });
    } else if (f.size > 5 * MB) throw new Error("that file is over 5 MB");
    const url = await store.upload(`${ws.id}/_brand/${uuid()}.${f.type === "image/svg+xml" ? "svg" : "png"}`, f);
    await saveWs({ avatar_url: url }, "Picture updated");
  } catch (err) { fail("Picture not changed")(err); }
});

// ---------------------------------------------------------------- actions: every data-a button lands here
const byId = (el) => drafts.find((d) => d.id === el.closest("[data-id]").dataset.id);
async function removeDraft() {
  if (!cur.id) return compose();
  if (locked()) return toast("Unlock this post first");
  if (!confirm("Delete this post for everyone?")) return;
  clearTimeout(saveTimer); await saving;
  const id = cur.id;
  try { await store.deleteDraft(id); } catch (e) { return fail("Not deleted")(e); }
  drafts = drafts.filter((d) => d.id !== id); load({ id: null }); notes = []; renderHead();
  phone.matches ? history.back() : renderList(); toast("Deleted");
}
const setLock = async (v) => { await flush(); cur.locked = v; await save({ locked: v }); renderEditor(); toast(v ? "Locked. Nobody can edit or delete it until it's unlocked" : "Unlocked"); };
const A = {
  closeSheet, closePanel, details: detailsSheet, share: shareSheet, publish: publishSheet, manual: () => manualSheet(), campaign: campaignSheet, undo,
  nav: (el) => { const v = el.dataset.v; v === "posts" && phone.matches ? go("posts", "list") : go(v); if (v === "posts") renderList(); },
  new: () => compose(), back: () => history.state?.ed ? history.back() : leaveEditor(),
  tab: (el) => { tab = el.dataset.t; $("q").value = ""; renderList(); },
  open: (el) => { const d = byId(el); if (picking) { picking.has(d.id) ? picking.delete(d.id) : picking.add(d.id); return renderList(); } open(d); },
  clearFilter: () => { filterMine = false; filterLabel = null; renderList(); },
  filterMenu: (el) => menu(el, [
    !solo() && { label: "Assigned to me", icon: "user", on: filterMine, do: () => { filterMine = !filterMine; renderList(); } },
    labels.length && { head: "Category" }, ...labels.map((l) => ({ label: l.name, color: colorOf(l), on: filterLabel === l.id, do: () => { filterLabel = filterLabel === l.id ? null : l.id; renderList(); } })),
    (labels.length || !solo()) && "-", { label: "Select several", icon: "check", do: () => { picking = new Set(); renderList(); } }]),
  wsMenu: (el) => menu(el, [...memberships.map((m) => ({ label: `${flagOf(m.workspace_id)} ${m.workspaces?.name || m.workspace_id}`, on: m.workspace_id === ws.id, do: async () => { if (m.workspace_id === ws.id) return; await flush(); remember("planner.ws", m.workspace_id); location.assign("/postbox"); } })),
    memberships.length && "-", { label: "Settings", icon: "settings", do: () => go("settings") }, TEAM && { label: "Sign out", icon: "out", do: A.signOut }]),
  signOut: async () => { await flush(); await store.signOut(); location.assign("/postbox"); },
  pickOff: () => { picking = null; renderList(); }, bulkShare: () => reviewSheet([...picking]),
  bulkDelete: async () => {
    const ids = [...picking].filter((id) => !drafts.find((d) => d.id === id)?.locked), held = picking.size - ids.length;
    if (!ids.length) return toast("Those posts are locked");
    if (!confirm(`Delete ${plural(ids.length, "post")}? This can't be undone.${held ? ` ${plural(held, "locked post")} will be kept.` : ""}`)) return;
    if (ids.includes(cur?.id)) { clearTimeout(saveTimer); await saving; load({ id: null }); }
    let n = 0; try { for (const id of ids) { await store.deleteDraft(id); n++; } } catch (e) { fail("Stopped")(e); }
    picking = null; await refresh(); toast(`Deleted ${plural(n, "post")}`);
  },
  // editor
  addPost: () => { const f = focused(), b = newBlock(); if (!f.text.trim() && !f.media.length) return focusBlock(f.key); blocks.splice(blocks.indexOf(f) + 1, 0, b); renderBlocks(); focusBlock(b.key, 0); elOf(b.key).scrollIntoView({ block: "center" }); },
  addMedia: () => $("mediaFile").click(), split: (el) => splitLong(block(el.closest(".blk").dataset.k)),
  aiFit: (el) => { ai.scope = blocks.length > 1 ? el.closest(".blk").dataset.k : "all"; runAi("tighten"); },
  blockMenu: (el) => { const k = el.closest(".blk").dataset.k, i = blocks.findIndex((b) => b.key === k), move = (n) => { snapshot(); const [b] = blocks.splice(i, 1); blocks.splice(i + n, 0, b); renderBlocks(); touch(); };
    menu(el, [i > 0 && { label: "Move up", icon: "up", do: () => move(-1) }, i < blocks.length - 1 && { label: "Move down", icon: "dn", do: () => move(1) }, { label: "Copy text", icon: "copy", do: () => copy(blocks[i].text, "Copied") }, "-",
      { label: "Remove", icon: "trash", bad: true, off: !!blocks[i].uploads.length, do: () => { snapshot(); blocks.splice(i, 1); focusKey = null; renderBlocks(); touch(); toast("Post removed", "Undo", undo); } }]); },
  mediaMenu: (el) => { const b = block(el.closest(".blk").dataset.k), id = el.closest("[data-media]").dataset.media, m = b.media.find((x) => x.id === id), i = b.media.indexOf(m), n = blocks.indexOf(b);
    menu(el, [m.type !== "video" && { label: m.alt ? "Edit alt text" : "Add alt text", icon: "edit", do: () => altSheet(b, m) },
      i > 0 && { label: "Move earlier", icon: "back", do: () => moveMedia(id, b.key, b.key, b.media[i - 1].id) }, i < b.media.length - 1 && { label: "Move later", icon: "right", do: () => moveMedia(b.media[i + 1].id, b.key, b.key, id) },
      n > 0 && { label: `Move to post ${n}`, icon: "up", do: () => moveMedia(id, b.key, blocks[n - 1].key) }, n < blocks.length - 1 && { label: `Move to post ${n + 2}`, icon: "dn", do: () => moveMedia(id, b.key, blocks[n + 1].key) },
      // the file itself stays in storage, so Undo works and duplicates of this post keep their picture
      "-", { label: "Remove", icon: "trash", bad: true, do: () => { snapshot(); b.media = b.media.filter((x) => x.id !== id); drawMedia(b); cards(); touch(); toast("Removed", "Undo", undo); } }]); },
  when: () => whenSheet(cur, (v) => { cur.planned_at = v; renderHead(); save(); if (v) toast(`Planned for ${fmtWhen(v)}`); }),
  stageMenu: (el) => menu(el, Object.entries(STAGES).map(([k, t]) => ({ label: t, dot: k, on: cur.status === k, do: () => setStage(k) }))),
  toReview: () => setStage("review"), approve: () => setStage("approved"),
  viewOnX: () => window.open(`https://x.com/i/status/${cur.x_tweet_id}`, "_blank", "noopener"),
  duplicate: () => { const s = serialise(); compose({ content: s.content, media: s.media, labels: cur.labels, title: cur.title }); touch(); toast("Copied to a new draft"); },
  moreMenu: (el) => menu(el, [{ label: "Details", icon: "tag", do: detailsSheet }, phone.matches && { label: "Share", icon: "share", off: isEmpty(), do: shareSheet }, { label: "Copy all text", icon: "copy", off: isEmpty(), do: () => copy(blocks.map((b) => b.text.trim()).filter(Boolean).join("\n\n"), "Copied") },
    { label: "Duplicate", icon: "plus", off: isEmpty(), do: A.duplicate }, cur.status !== "posted" && nextStep()[0] !== "publish" && { label: "Publish now", icon: "send", off: isEmpty(), do: publishSheet }, undoStack.length && { label: "Undo last change", icon: "undo", do: undo },
    { label: cur.locked ? "Unlock" : "Lock", icon: "lock", off: !cur.id, do: () => setLock(!cur.locked) }, "-", { label: "Delete", icon: "trash", bad: true, off: !cur.id, do: removeDraft }]),
  unlock: () => setLock(false),
  templates: (el) => menu(el, TEMPLATES.map((t) => ({ label: t.name, do: () => { cur.title = t.name; setThread(t.content); renderMeta(); } }))),
  // panel
  notes: () => (panel === "notes" ? closePanel() : openPanel("notes")), resolve: async (el) => { await store.resolveComments([el.dataset.id]).catch(fail("Not resolved")); loadNotes(); }, mention: (el) => pickMention(+el.dataset.i),
  ai: () => { if (panel === "ai") return closePanel(); if (!ai.busy) Object.assign(ai, { scope: "all", out: null, err: "", ask: "" }); openPanel("ai"); if (isEmpty() || !phone.matches) $("aiAsk")?.focus(); },
  aiScope: (el) => { ai.scope = el.dataset.s; renderAi(); }, aiDo: (el) => runAi(el.dataset.do), aiNotes: () => { ai.scope = "all"; runAi("comments"); },
  aiAgain: () => runAi(ai.action, ai.instruction, true), aiDiscard: () => { ai.out = null; renderAi(); }, aiUse: useAi,
  aiHook: (el) => { const b = ai.scope === "all" ? blocks[0] : block(ai.scope); snapshot(); const ls = b.text.split("\n"), i = Math.max(0, ls.findIndex((l) => l.trim())); ls[i] = ai.out[+el.dataset.i]; b.text = ls.join("\n"); ai.out = null; renderBlocks(); touch(); closePanel(); toast("Updated", "Undo", undo); },
  // calendar
  calPrev: () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); }, calNext: () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); },
  calToday: () => { calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1); renderCalendar(); }, calAdd: (el) => compose({ planned_at: onDay(el.closest(".day").dataset.day) }),
  calOpen: (el) => { const d = byId(el); menu(el, [{ head: d.planned_at ? fmtWhen(d.planned_at) : "No date yet" }, { label: "Open", icon: "edit", do: () => open(d) }, { label: d.planned_at ? "Change time" : "Pick a time", icon: "clock", do: () => whenSheet(d, (v) => reschedule(d, v)) }, d.planned_at && { label: "Remove date", icon: "x", do: () => reschedule(d, null) }]); },
  // settings
  install: async () => { const e = installEvent; installEvent = null; await e.prompt(); renderSettings(); }, logo: () => $("logoFile").click(),
  saveProfile: () => { const name = $("pName").value.trim(); if (!name) return toast("Give it a name"); saveWs({ name, handle: $("pHandle").value.trim() || null, theme: $("pTheme").value }, "Saved"); },
  saveVoice: () => saveWs({ ai_context: $("pVoice").value.trim() || null, ai_handles: $("pHandles").value.trim() || null }, "Saved"),
  addTime: () => { const t = $("newTime").value; if (t && !slots.times.includes(t)) saveSlots({ ...slots, times: [...slots.times, t].sort() }); }, rmTime: (el) => saveSlots({ ...slots, times: slots.times.filter((t) => t !== el.dataset.t) }),
  xOn: async () => { const { ok, data } = await store.call("x-connect", { workspace: ws.id }); ok && data.url ? location.assign(data.url) : toast(data.error || "Couldn't reach X"); },
  xOff: async () => { if (!confirm(`Disconnect ${xAcc.handle}?`)) return; try { await store.xDisconnect(); } catch (e) { return fail("Still connected")(e); } xAcc = null; renderSettings(); toast("Disconnected"); },
  memberMenu: (el) => { const m = members.find((x) => x.email === el.dataset.e), up = async (p) => { try { await store.updateMember(m.email, p); } catch (e) { return fail("Not changed")(e); } await loadMembers(); renderSettings(); }, self = m.email === me;
    menu(el, [!self && { label: m.role === "admin" ? "Make member" : "Make admin", icon: "user", do: () => up({ role: m.role === "admin" ? "member" : "admin" }) }, { label: m.hidden ? "Show in the team list" : "Hide from the team list", icon: "filter", do: () => up({ hidden: !m.hidden }) },
      !self && { label: "Remove", icon: "trash", bad: true, do: async () => { if (!confirm(`Remove ${m.email}?`)) return; try { await store.removeMember(m.email); } catch (e) { return fail("Not removed")(e); } await loadMembers(); renderSettings(); } }]); },
  labelColor: (el) => menu(el, Object.entries(COLORS).map(([k, c]) => ({ label: k[0].toUpperCase() + k.slice(1), color: c, do: async () => { await store.updateLabel(el.dataset.id, { color: k }).then(() => { label(el.dataset.id).color = k; }, fail("Not changed")); renderSettings(); renderList(); } }))),
  labelMenu: (el) => { const l = label(el.dataset.id); menu(el, [{ label: l.locked ? "Unlock" : "Lock", icon: "lock", do: async () => { await store.updateLabel(l.id, { locked: !l.locked }).then(() => { l.locked = !l.locked; }, fail("Not changed")); renderSettings(); } },
    { label: "Delete", icon: "trash", bad: true, off: l.locked, do: async () => { if (!confirm(`Delete “${l.name}”? It comes off every post.`)) return; try { await store.deleteLabel(l.id); } catch (e) { return fail("Not deleted")(e); } labels = labels.filter((x) => x !== l); if (filterLabel === l.id) filterLabel = null; if (cur) cur.labels = cur.labels.filter((x) => x !== l.id); await refresh(); renderSettings(); } }]); },
  newSet: () => { sets = null; reviewSheet([]); }, setCopy: (el) => copy(reviewUrl(sets.find((s) => s.id === el.dataset.id).token), "Link copied"),
  setMenu: (el) => { const s = sets.find((x) => x.id === el.dataset.id), up = async (p) => { try { await store.updateReviewSet(s.id, p); Object.assign(s, p); } catch (e) { return fail("Not changed")(e); } renderSettings(); toast("Updated"); };
    menu(el, [{ label: "Choose posts", icon: "posts", do: () => { sheet(s.name, pickerHtml(s.draft_ids || []), { wide: true, foot: `<button class="btn primary" id="setGo">Save</button>` }); $("setGo").onclick = () => { const p = picked(); closeSheet(); up({ draft_ids: p }); }; } },
      { head: "Works for" }, ...[[7, "7 more days"], [30, "30 more days"], [0, "No expiry"]].map(([n, t]) => ({ label: t, icon: "clock", do: () => up({ expires_at: n ? addDays(new Date(), n).toISOString() : null }) })), "-",
      { label: "Turn off", icon: "trash", bad: true, do: async () => { if (!confirm(`Turn off “${s.name}”? The link stops working for good.`)) return; try { await store.deleteReviewSet(s.id); } catch (e) { return fail("Still on")(e); } sets = sets.filter((x) => x !== s); renderSettings(); } }]); },
};
document.addEventListener("click", (e) => { const el = e.target.closest("[data-a]"); if (el && !el.disabled) { if (el.matches("summary *")) e.preventDefault(); A[el.dataset.a]?.(el, e); } });
document.addEventListener("keydown", (e) => {
  if (app.hidden || $("sheet").open) return;
  if (e.key === "Escape" && panel) return closePanel();
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "n") { e.preventDefault(); compose(); } if (e.key === "/") { e.preventDefault(); go("posts"); $("q").focus(); }
});

// ---------------------------------------------------------------- sign in
const gate = (html) => { app.hidden = true; $("gate").hidden = false; $("gate").innerHTML = `<div>${html}</div>`; };
function signInScreen(sb) {
  gate(`<h1>Postbox</h1><p>Write posts with your team, get them approved, and publish.</p><form id="f1"><input type="email" id="email" required autocomplete="email" placeholder="you@email.com" aria-label="Email"><button class="btn primary">Continue</button></form><p class="small" id="msg">We'll email you a 6-digit code. No password.</p>`);
  $("f1").onsubmit = async (e) => {
    e.preventDefault(); const email = $("email").value.trim().toLowerCase(); $("msg").textContent = "Sending…";
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    if (error) { $("msg").textContent = error.message; return; }
    gate(`<h1>Check your email</h1><p>We sent a code to ${esc(email)}.</p><form id="f2"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6-digit code" placeholder="000000"><button class="btn primary">Sign in</button></form><p class="small" id="msg"></p><button class="btn quiet" id="again">Use another email</button>`);
    $("code").focus(); $("again").onclick = () => signInScreen(sb);
    $("code").oninput = () => { if (/^\d{6}$/.test($("code").value)) $("f2").requestSubmit(); };
    $("f2").onsubmit = async (ev) => {
      ev.preventDefault(); const token = $("code").value.trim(); if (!token) return; $("msg").textContent = "Checking…";
      let r = await sb.auth.verifyOtp({ email, token, type: "email" }); if (r.error) r = await sb.auth.verifyOtp({ email, token, type: "signup" });
      if (r.error && $("msg")) $("msg").textContent = "That code didn't work. Check it, or go back and get a new one.";
    };
  };
}
async function join(slug) {
  const role = claimable.has(slug) && me.toLowerCase().endsWith("@team1.network") ? "admin" : "member";
  const { error } = await store.sb.from("members").insert({ workspace_id: slug, email: me, name: me.split("@")[0], role });
  if (!error) remember("planner.ws", slug);
  return error;
}
async function loadJoinable() {
  const [a, b] = await Promise.all([store.sb.rpc("joinable_workspaces"), store.sb.rpc("claimable_workspaces")]);
  joinable = a.data || []; claimable = new Set((b.data || []).map((w) => w.id));
}
async function joinScreen() {
  await loadJoinable();
  if (!joinable.length) { gate(`<h1>You're not on a team yet</h1><p>${esc(me)} isn't on any chapter's list. Ask your chapter lead to add you in Settings, then reload.</p><button class="btn" id="so">Sign out</button>`); $("so").onclick = () => store.sb.auth.signOut(); return; }
  gate(`<h1>Pick your chapter</h1><p>Leading a new one? Choose it here and you'll be its admin.</p><form id="f3"><select id="slug" aria-label="Chapter">${joinable.map((w) => `<option value="${esc(w.id)}">${flagOf(w.id)} ${esc(w.name)}</option>`).join("")}</select><button class="btn primary">Join</button></form><p class="small" id="msg"></p>`);
  $("f3").onsubmit = async (e) => { e.preventDefault(); const err = await join($("slug").value); err ? ($("msg").textContent = err.message) : location.reload(); };
}
const signedIn = () => new Promise((resolve) => {
  let done = false; const sb = store.sb;
  const boot = async (session) => {
    if (!session) { if (done) location.reload(); else if (!$("gate").innerHTML) signInScreen(sb); return; }
    if (done || me === session.user.email) return;
    me = session.user.email;
    const { data, error } = await sb.from("members").select("workspace_id,name,role,workspaces(name,handle,avatar_url,theme,ai_context,ai_handles)").eq("email", me);
    if (error) { me = null; gate(`<h1>Can't reach Postbox</h1><p>${esc(navigator.onLine ? error.message : "You're offline. Reconnect and try again.")}</p><button class="btn primary" onclick="location.reload()">Try again</button>`); return; }
    if (!data.length) return joinScreen();
    done = true; resolve(data);
  };
  sb.auth.onAuthStateChange((_e, s) => { setTimeout(() => boot(s), 0); }); // supabase-js deadlocks if called back inside this handler
  sb.auth.getSession().then(({ data }) => boot(data.session));
});
async function loadMembers() { members = await store.listMembers().catch(() => []); }

// Files or text shared to the installed app from another one; sw.js parks them in a cache.
async function takeShared() {
  if (!params.has("shared") || !("caches" in window)) return false;
  const c = await caches.open("postbox-share"), meta = await c.match("/postbox/shared/meta"); if (!meta) return false;
  const { text, files } = await meta.json(), got = [];
  for (let i = 0; i < files.length; i++) { const r = await c.match(`/postbox/shared/${i}`); if (r) got.push(new File([await r.blob()], files[i].name, { type: files[i].type })); }
  await caches.delete("postbox-share");
  compose(); if (text) { blocks[0].text = text; renderBlocks(); touch(); } if (got.length) addFiles(got, blocks[0].key);
  return true;
}
async function importLocal() {
  const mine = JSON.parse(localStorage.getItem("planner.drafts") || "[]"); if (!mine.length || localStorage.getItem("planner.importDeclined")) return;
  if (!confirm(`Bring ${plural(mine.length, "post")} from this browser into ${ws.name}?`)) return remember("planner.importDeclined", "1");
  for (const d of mine) await store.createDraft({ title: d.title, content: d.content, status: d.status, planned_at: d.planned_at });
  localStorage.removeItem("planner.drafts"); localStorage.removeItem("planner.comments"); toast(`${plural(mine.length, "post")} added`);
}

// ---------------------------------------------------------------- start
const vv = window.visualViewport; // iOS slides the keyboard over the page; this keeps the toolbar above it
if (vv) { const f = () => { document.documentElement.style.setProperty("--h", vv.height + "px"); if (phone.matches) scrollTo(0, 0); }; vv.addEventListener("resize", f); f(); }
phone.addEventListener("change", () => { if (cur) renderEditor(); renderList(); if (app.dataset.view === "calendar") renderCalendar(); });
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("/postbox/sw.js", { scope: "/postbox" }).catch((e) => console.warn("offline mode unavailable:", e.message));

store = TEAM ? await teamStore(cfg).catch((e) => { gate(`<h1>Can't start Postbox</h1><p>${esc(e.message)}</p>`); throw e; }) : localStore();
if (TEAM) {
  memberships = await signedIn();
  const ids = memberships.map((m) => m.workspace_id), want = params.get("ws"), last = localStorage.getItem("planner.ws");
  const id = [want, last, cfg.workspace].find((x) => ids.includes(x)) || ids[0], m = memberships.find((x) => x.workspace_id === id);
  store.ws = id; store.me = me; myRole = m.role || "member"; myName = m.name || me;
  ws = { ...ws, ...m.workspaces, id, name: m.workspaces?.name || id }; theme(ws.theme);
  if (want && !ids.includes(want)) setTimeout(() => toast("That post is in a chapter you're not a member of"), 300);
  document.title = `${ws.name} · Postbox`;
} else ws.name = myName;
$("gate").hidden = true; app.hidden = false;
if (TEAM) await importLocal().catch(fail("Import stopped"));
await Promise.all([loadMembers(), store.listLabels().then((l) => { labels = l; }, () => {}), store.getSlots().then((s) => { if (s?.times) slots = { weekends: true, ...s }; }, () => {}), TEAM && store.xAccount().then((x) => { xAcc = x; }, () => {})]);
load({ id: null });
await refresh();
const linked = drafts.find((d) => d.id === params.get("d"));
if (params.has("d") && !linked) toast("That post no longer exists");
if (params.has("x")) toast(params.get("m") || (params.get("x") === "ok" ? "X connected" : "X didn't connect"));
if (location.search && TEAM) history.replaceState(null, "", "/postbox");
if (linked) open(linked); else if (!(await takeShared()) && !phone.matches) focusBlock(blocks[0].key, 0);
if (params.get("new")) compose();
recover();
const seeMentions = () => store.myMentions().then((m) => { mentioned = new Set(m); renderList(); }, () => {});
seeMentions(); if (TEAM) loadJoinable().catch(() => {});
let ping; store.onChange(() => { clearTimeout(ping); ping = setTimeout(() => { refresh(); seeMentions(); loadNotes(); }, 250); });
