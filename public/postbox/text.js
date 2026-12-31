/* eslint-disable no-useless-escape -- the parsing patterns are kept exactly as they were tested */
// Pure text rules, shared by the editor, the previews and the tests. No DOM here.
// A post thread is stored as one string; posts are separated by a line holding only ---.
export const LIMIT = 280;
// Stands in for a post that has media but no words, so the thread keeps its shape when split.
export const BLANK = "\u200B";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const firstLine = (s) => (s || "").split("\n").map((l) => l.replaceAll(BLANK, "").trim()).find((l) => l && l !== "---") || "";

const URL_RE = /https?:\/\/\S+|(?:^|\s)(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi;
export function tweetLen(text) {
  text = text.replaceAll(BLANK, "");
  let len = 0;
  const rest = text.replace(URL_RE, (m) => { len += 23 + (m.startsWith(" ") ? 1 : 0); return m.startsWith(" ") ? " " : ""; });
  for (const ch of rest) len += /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯\u{1f000}-\u{1ffff}]/u.test(ch) ? 2 : 1;
  return len;
}
export const segments = (text) => text.split(/\n\s*---\s*\n|\n[ \t]*\n[ \t]*\n+/).map((s) => s.trim()).filter(Boolean);

// @handles, #hashtags and URLs render the way X shows them: blue and clickable.
export function linkify(text) {
  // Same shape as the character counter's URL rule, so what counts as a link and
  // what renders as one cannot drift apart.
  const re = /(https?:\/\/[^\s<]+)|(^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<]*)?)|(^|[^\w@#\/])([@#])([A-Za-z0-9_]{1,30})/gi;
  const a = (href, label) =>
    `<a class="tl" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  let out = "", last = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(text))) {
    const [full, url, pre1, bare, pre2, sigil, word] = m;
    out += esc(text.slice(last, m.index));
    if (url) {
      const c = url.replace(/[.,;:!?)\]]+$/, "");
      out += a(c, c) + esc(url.slice(c.length));
    } else if (bare) {
      const c = bare.replace(/[.,;:!?)\]]+$/, "");
      out += esc(pre1) + a("https://" + c, c) + esc(bare.slice(c.length));
    } else {
      out += esc(pre2) + a(sigil === "@" ? `https://x.com/${word}` : `https://x.com/hashtag/${word}`, sigil + word);
    }
    last = m.index + full.length;
  }
  return out + esc(text.slice(last));
}
// Same link rule as linkify and the counter, so a bare domain gets a card too.
export const lastLink = (text) => {
  const re = /(https?:\/\/[^\s<>"']+)|(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"']*)?)/gi;
  let found = null, m;
  while ((m = re.exec(String(text || "")))) {
    const raw = (m[1] || m[2] || "").replace(/[.,;:!?)\]]+$/, "");
    if (raw) found = m[1] ? raw : "https://" + raw;
  }
  return found;
};

// ---------- a dated plan -> one draft per day ----------
const CM_MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11 };
const CM_HEADERS = [
  /^\s*\d+\s*[.)]\s*(D-?Day|D\s*[+\-]\s*\d+)\s*[·\-–—|]*\s*(.*)$/i,
  /^\s*(D-?Day|D\s*[+\-]\s*\d+)\s*[·:\-–—|]+\s*(.*)$/i,
  /^\s*(Day\s*\d+)\s*[·:\-–—|]*\s*(.*)$/i,
  /^\s*\d+\s*[.)]\s*((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+\d{1,2}\s+[a-z]{3,9}.*)$/i,
  /^\s*(S\d{1,2})\s*[·:\-–—|]+\s*(.*)$/,
];
const CM_NOTE = /^(pin[.,]|ask @|reconfirm|pending|do not|don't|confirm |global only|no reply-bait|no cta|links only|producer|note:|photo if|short\.|mid\.|mid length|longest post|five or six lines|length:)/i;
const CM_EN = /^\s*ENGLISH\s*$/i, CM_TH = /^\s*THAI\b/i;

function cmParseDate(text, startDate) {
  if (!text) return null;
  const t = String(text).trim();
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0, 0);
  const yr = startDate ? startDate.getFullYear() : new Date().getFullYear();
  m = t.match(/(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+(\d{1,2})\s+([a-z]{3,9})/i) || t.match(/\b(\d{1,2})\s+([a-z]{3,9})\b/i);
  if (m) {
    const mon = CM_MONTHS[m[2].toLowerCase().slice(0,4)] ?? CM_MONTHS[m[2].toLowerCase().slice(0,3)];
    if (mon !== undefined) return new Date(yr, mon, +m[1], 12, 0, 0, 0);
  }
  m = t.match(/\b([a-z]{3,9})\s+(\d{1,2})\b/i);
  if (m) {
    const mon = CM_MONTHS[m[1].toLowerCase().slice(0,4)] ?? CM_MONTHS[m[1].toLowerCase().slice(0,3)];
    if (mon !== undefined) return new Date(yr, mon, +m[2], 12, 0, 0, 0);
  }
  return null;
}
function cmMatchHeader(line) {
  for (const re of CM_HEADERS) { const m = line.match(re); if (m) return { day: (m[1]||"").replace(/\s+/g,""), rest: (m[2]||"").trim() }; }
  return null;
}
export function parseCampaign(raw, opts = {}) {
  const startDate = opts.startDate ? new Date(opts.startDate + "T12:00:00") : null;
  const lines = raw.replace(/\r\n/g,"\n").split("\n").map((l) => l.replace(/\u00a0/g," ").trimEnd());
  const marks = [];
  lines.forEach((l, i) => { const h = cmMatchHeader(l); if (h) marks.push({ i, ...h }); });
  if (!marks.length) return [];
  const posts = [];
  marks.forEach((mk, idx) => {
    const end = idx + 1 < marks.length ? marks[idx+1].i : lines.length;
    const block = lines.slice(mk.i + 1, end);
    let category = "", title = "";
    const marked = block.some((l) => CM_EN.test(l) || CM_TH.test(l));
    // "Day 1 — Announcement" carries its own title, so everything under it is the post
    const headed = !!mk.rest && !marked && !cmParseDate(mk.rest, startDate);
    if (headed || (/^S\d{1,2}$/.test(mk.day) && mk.rest)) title = mk.rest.trim();
    const firstReal = block.find((l) => l.trim());
    if (firstReal && !headed) {
      const t = firstReal.trim();
      const cm = t.match(/^(.{2,40}?)\s*[—–-]\s*(.+)$/);
      if (cm) { category = cm[1].trim(); if (!title) title = cm[2].trim(); }
      else if (!title) title = t;
    }
    const enStart = block.findIndex((l) => CM_EN.test(l));
    const thStart = block.findIndex((l) => CM_TH.test(l));
    let en = [], th = [];
    if (enStart > -1) { en = block.slice(enStart+1, thStart > enStart ? thStart : block.length); if (thStart > -1) th = block.slice(thStart+1); }
    else if (thStart > -1) { th = block.slice(thStart+1); en = block.slice(0, thStart); }
    else { en = block.filter((l, i2) => (headed || i2 !== block.indexOf(firstReal)) && !CM_NOTE.test(l.trim())); }
    const clean = (arr) => arr.map((l) => l.trim()).filter((l) => l && !CM_NOTE.test(l)).join("\n").trim();
    const isSpare = /^S\d{1,2}$/.test(mk.day);
    posts.push({ day: mk.day, spare: isSpare, date: isSpare ? null : cmParseDate(mk.rest, startDate), category, title, en: clean(en), th: clean(th) });
  });
  let anchorDate = posts.find((p) => p.date)?.date || startDate || new Date();
  const ai = Math.max(0, posts.findIndex((p) => p.date));
  posts.forEach((p, i) => { if (!p.date && !p.spare) { const d = new Date(anchorDate); d.setDate(d.getDate() + (i - ai)); p.date = d; } });
  const dated = posts.filter((p) => p.date);
  for (let i = 1; i < dated.length; i++) if (dated[i].date < dated[i-1].date) { const d = new Date(dated[i].date); d.setFullYear(d.getFullYear()+1); dated[i].date = d; }
  return posts;
}

// ---------- long text -> a thread ----------
export function parseImport(raw) {
  let t = raw.replace(/\r\n/g, "\n").trim();
  if (!t) return [];
  let segs;
  const SEP = /\n\s*(?:-{3,}|\*{3,}|—{3,}|={3,})\s*\n/;
  const NUM = /(?:^|\n)(?=\s*(?:\(?\d{1,2}\/\d{0,2}\)?|(?:tweet|post)\s*\d{1,2})\s*[:.\)\-–—]?\s)/i;
  if (SEP.test(t)) segs = t.split(SEP);
  else if ((t.match(NUM) || []).length >= 1 && t.split(NUM).filter((x) => x.trim()).length > 1) segs = t.split(NUM);
  else {
    // paragraphs → pack greedily under 275 chars, split long paragraphs on sentences
    const paras = t.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const units = [];
    for (const p of paras) {
      if (tweetLen(p) <= 275) { units.push(p); continue; }
      let buf = "";
      // a sentence too long for one post is cut between words
      const parts = p.split(/(?<=[.!?…])\s+/).flatMap((x) => (tweetLen(x) <= 275 ? [x] : x.split(/\s+/)));
      for (const sent of parts) {
        if (buf && tweetLen(buf + " " + sent) > 275) { units.push(buf); buf = sent; }
        else buf = buf ? buf + " " + sent : sent;
      }
      if (buf) units.push(buf);
    }
    segs = [];
    let buf = "";
    for (const u of units) {
      if (buf && tweetLen(buf + "\n\n" + u) > 275) { segs.push(buf); buf = u; }
      else buf = buf ? buf + "\n\n" + u : u;
    }
    if (buf) segs.push(buf);
  }
  return segs
    .map((x) => x.trim().replace(/^\(?\d{1,2}\/\d{0,2}\)?\s*[:.\)\-–—]?\s+/, "").replace(/^(?:tweet|post)\s*\d{1,2}\s*[:.\)\-–—]?\s+/i, "").trim())
    .filter(Boolean);
}

// Pasting a numbered thread (1/ 2/ 3/) should just work — LLMs and shared docs
// use those markers, and the blank lines inside a section make the usual
// two-blank-line rule split in the wrong places.
const NUM_MARKER = /^[ \t]*\(?(\d{1,2})[ \t]*\/[ \t]*(\d{1,2})?\)?[.:]?[ \t]*(.*)$/;
const SECTION_HEADER = /^[ \t]*(english|thai|th|en|ภาษาไทย|ไทย|อังกฤษ)([ \t]+(thread|version|post))?[ \t]*:?[ \t]*$/i;

export function normalizeNumberedThread(raw) {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const marks = lines.reduce((n, l) => n + (NUM_MARKER.test(l) && /^[ \t]*\(?\d{1,2}[ \t]*\//.test(l) ? 1 : 0), 0);
  if (marks < 2) return null;

  const out = [];
  let cur = null;
  for (const line of lines) {
    const m = line.match(NUM_MARKER);
    if (m && /^[ \t]*\(?\d{1,2}[ \t]*\//.test(line)) {
      if (cur !== null) out.push(cur.join("\n").trim());
      cur = m[3].trim() ? [m[3].trim()] : [];      // text may sit on the marker line
      continue;
    }
    if (SECTION_HEADER.test(line)) continue;       // "English thread" / "Thai thread" labels
    if (cur === null) { if (line.trim()) cur = [line]; continue; }
    cur.push(line);
  }
  if (cur !== null) out.push(cur.join("\n").trim());
  const tweets = out.filter(Boolean);
  return tweets.length >= 2 ? tweets.join("\n---\n") : null;
}

// ---------- templates: [BRACKETS] are placeholders, and publishing is blocked while any remain ----------
export const TEMPLATES = [
  { name: "Event announcement", desc: "Thread: image+details → RSVP link → extras",
    title: "[EVENT NAME] announcement",
    content:
`[EVENT NAME] is coming to [CITY] 🔺

📅 [DAY], [DATE] · [TIME]
📍 [VENUE]
🎟 [SPOTS] spots · invite-only

[One line on why this event matters.]

[← ATTACH EVENT GRAPHIC — details + visual first, no link in this post]
---
RSVP → [LUMA LINK]

Spots are limited — approvals go out daily.
---
[OPTIONAL] What’s happening:

· [AGENDA ITEM 1]
· [AGENDA ITEM 2]
· [AGENDA ITEM 3]

Food & drinks covered by Team1 🤝
---
[OPTIONAL] Big thanks to our partners: [PARTNER 1] · [PARTNER 2]

See you there 🔺` },
  { name: "Event recap", desc: "3-tweet thread: numbers, moment, thanks",
    title: "[EVENT NAME] recap",
    content:
`That’s a wrap on [EVENT NAME] 🔺

[ATTENDEES]+ builders, creators and operators in one room.

Quick recap 🧵
---
The numbers:

· [ATTENDEES]+ attendees
· [RATING]/5 feedback
· [N] new community members

“[MEMORABLE QUOTE FROM AN ATTENDEE]”
---
Thank you [PARTNERS] for making it happen — and everyone who showed up.

Next up: [NEXT EVENT]. Follow [CALENDAR LINK] so you don’t miss it 🔺` },
  { name: "Sponsor thank-you", desc: "Single post tagging a partner",
    title: "Thank you [SPONSOR]",
    content:
`Huge thanks to [SPONSOR HANDLE] for backing [EVENT NAME] 🔺

[One line on what they made possible — the venue, the courts, the drinks.]

Partners like this are why [CITY]’s builder scene keeps growing.

📸 [PHOTO OF THEIR BRANDING AT THE EVENT]` },
  { name: "Applications reminder", desc: "Single post: Team1 apply push",
    title: "Team1 applications reminder",
    content:
`Team1 applications are open 🔺

Grants, bounties and funding for builders, creators and operators — 600+ members and collaborators in 60 countries.

Apply → go.team1.network/apply
Deadline: [DATE]

[CITY] builders: DM me, happy to help with your application.` },
  { name: "Builder spotlight", desc: "Single post featuring a member",
    title: "Spotlight: [BUILDER NAME]",
    content:
`Builder spotlight: [BUILDER NAME] 🔺

[What they’re building, in one plain sentence.]

[Why it matters / traction — one number if you have it.]

Follow them → [HANDLE]

[CITY]’s got talent. More spotlights coming 👀` },
];
export const placeholders = (text) => String(text || "").match(/\[[^\]\n]*[A-Z]{3,}[^\]\n]*\]/g) || [];
