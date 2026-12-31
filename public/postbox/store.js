// Two backends behind one interface: this browser (local) or a shared Supabase workspace (team).
const LS = { drafts: "planner.drafts", comments: "planner.comments", labels: "planner.labels" };
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const writeLS = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const now = () => new Date().toISOString();

export function localStore() {
  const drafts = () => readLS(LS.drafts, []), labels = () => readLS(LS.labels, []);
  return {
    mode: "local",
    async listDrafts() { return drafts(); },
    async createDraft(fields) {
      const d = { id: uuid(), title: "", content: "", status: "draft", planned_at: null, media: [], labels: [],
        author: "you", updated_by: "you", created_at: now(), updated_at: now(), ...fields };
      writeLS(LS.drafts, [d, ...drafts()]);
      return d;
    },
    async updateDraft(id, patch) {
      const all = drafts(), i = all.findIndex((x) => x.id === id);
      if (i < 0) throw new Error("draft not found");
      all[i] = { ...all[i], ...patch, updated_at: now() };
      writeLS(LS.drafts, all);
      return all[i];
    },
    async deleteDraft(id) {
      writeLS(LS.drafts, drafts().filter((x) => x.id !== id));
      const c = readLS(LS.comments, {}); delete c[id]; writeLS(LS.comments, c);
    },
    async listMembers() { return [{ email: "you", name: "You", role: "admin", hidden: false }]; },
    async listLabels() { return labels(); },
    async createLabel(name, color) { const l = { id: uuid(), name, color, locked: false }; writeLS(LS.labels, [...labels(), l]); return l; },
    async updateLabel(id, patch) { writeLS(LS.labels, labels().map((l) => (l.id === id ? { ...l, ...patch } : l))); },
    async deleteLabel(id) {
      writeLS(LS.labels, labels().filter((l) => l.id !== id));
      writeLS(LS.drafts, drafts().map((d) => ({ ...d, labels: (d.labels || []).filter((x) => x !== id) })));
    },
    async listComments(id) { return readLS(LS.comments, {})[id] || []; },
    async addComment(id, body) {
      const c = readLS(LS.comments, {});
      (c[id] = c[id] || []).push({ id: uuid(), author: "you", body, created_at: now(), resolved_at: null });
      writeLS(LS.comments, c);
    },
    async resolveComments(ids) {
      const c = readLS(LS.comments, {});
      for (const k in c) c[k] = c[k].map((x) => (ids.includes(x.id) ? { ...x, resolved_at: now() } : x));
      writeLS(LS.comments, c);
    },
    async getSlots() { return readLS("postbox.slots", null); },
    async saveSlots(s) { writeLS("postbox.slots", s); },
    async markRead() {},
    async myMentions() { return []; },
    onChange(cb) { addEventListener("storage", (e) => { if (e.key === LS.drafts || e.key === LS.comments) cb(); }); },
    async signOut() {},
  };
}

const loadScript = (src) => new Promise((ok, no) => {
  const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = () => no(new Error("could not load " + src));
  document.head.appendChild(el);
});
const must = ({ data, error }) => { if (error) throw error; return data; };

export async function teamStore(cfg) {
  if (!window.supabase) await loadScript("/postbox/vendor/supabase.js");
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    db: { schema: "postbox" },
    auth: { flowType: "implicit", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
  const token = async () => (await sb.auth.getSession()).data.session?.access_token || "";
  const s = {
    mode: "team", sb, ws: null, me: null,
    async listDrafts() { return must(await sb.from("drafts").select("*").eq("workspace_id", s.ws).order("updated_at", { ascending: false })); },
    async createDraft(fields) {
      return must(await sb.from("drafts").insert({ status: "draft", ...fields, workspace_id: s.ws, author: s.me, updated_by: s.me }).select().single());
    },
    async updateDraft(id, patch) {
      return must(await sb.from("drafts").update({ ...patch, updated_by: s.me, updated_at: now() }).eq("id", id).select().single());
    },
    async deleteDraft(id) { must(await sb.from("drafts").delete().eq("id", id)); },
    async listMembers() { return must(await sb.from("members").select("email,name,role,hidden").eq("workspace_id", s.ws).order("name")); },
    async addMember(m) { must(await sb.from("members").insert({ workspace_id: s.ws, ...m })); },
    async updateMember(email, patch) { must(await sb.from("members").update(patch).eq("workspace_id", s.ws).eq("email", email)); },
    async removeMember(email) { must(await sb.from("members").delete().eq("workspace_id", s.ws).eq("email", email)); },
    async updateWorkspace(patch) { must(await sb.from("workspaces").update(patch).eq("id", s.ws)); },
    async listLabels() { return must(await sb.from("labels").select("id,name,color,locked").eq("workspace_id", s.ws).order("name")); },
    async createLabel(name, color) { return must(await sb.from("labels").insert({ workspace_id: s.ws, name, color }).select().single()); },
    async updateLabel(id, patch) { must(await sb.from("labels").update(patch).eq("id", id)); },
    async deleteLabel(id) { must(await sb.from("labels").delete().eq("id", id)); },
    async listComments(id) { return must(await sb.from("comments").select("*").eq("draft_id", id).order("created_at")); },
    async addComment(id, body, mentions = []) { must(await sb.from("comments").insert({ workspace_id: s.ws, draft_id: id, author: s.me, body, mentions })); },
    async resolveComments(ids) { must(await sb.from("comments").update({ resolved_at: now() }).in("id", ids)); },
    // Posting times arrived with migrate-v2.sql. Until that has run, reads give null and the app uses its defaults.
    async getSlots() { const { data, error } = await sb.from("workspaces").select("slots").eq("id", s.ws).maybeSingle(); return error ? null : data?.slots || null; },
    async saveSlots(slots) { await s.updateWorkspace({ slots }); },
    async listReviewSets() {
      return must(await sb.from("review_sets").select("id,name,token,draft_ids,created_at,expires_at").eq("workspace_id", s.ws).order("created_at", { ascending: false }));
    },
    async createReviewSet(nm, key, ids, ttl_days) { return must(await sb.rpc("create_review_set", { ws: s.ws, nm, key, ids, ttl_days })); },
    async updateReviewSet(id, patch) { must(await sb.from("review_sets").update(patch).eq("id", id)); },
    async deleteReviewSet(id) { must(await sb.from("review_sets").delete().eq("id", id)); },
    async markRead(id) { await sb.from("comment_reads").upsert({ draft_id: id, email: s.me, read_at: now() }); },
    async myMentions() {
      const { data: cs } = await sb.from("comments").select("draft_id, created_at").eq("workspace_id", s.ws).contains("mentions", [s.me]);
      if (!cs?.length) return [];
      const { data: rs } = await sb.from("comment_reads").select("draft_id, read_at").eq("email", s.me);
      const seen = Object.fromEntries((rs || []).map((r) => [r.draft_id, r.read_at]));
      return [...new Set(cs.filter((c) => !seen[c.draft_id] || c.created_at > seen[c.draft_id]).map((c) => c.draft_id))];
    },
    async xAccount() { const { data } = await sb.rpc("x_connection", { ws: s.ws }); return data || null; },
    async xDisconnect() { must(await sb.rpc("x_disconnect", { ws: s.ws })); },
    async call(name, body) {
      const r = await fetch(`${cfg.supabaseUrl}/functions/v1/${name}`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify(body),
      });
      return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
    },
    // XHR rather than supabase-js because only XHR reports upload progress, and phone videos are slow.
    async upload(path, file, onPct) {
      const auth = await token();
      await new Promise((ok, no) => {
        const x = new XMLHttpRequest();
        x.open("POST", `${cfg.supabaseUrl}/storage/v1/object/postbox-media/${path.split("/").map(encodeURIComponent).join("/")}`);
        x.setRequestHeader("Authorization", `Bearer ${auth}`);
        x.setRequestHeader("apikey", cfg.supabaseAnonKey);
        x.setRequestHeader("cache-control", "max-age=31536000");
        x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        x.upload.onprogress = (e) => { if (e.lengthComputable && onPct) onPct(Math.round((e.loaded / e.total) * 100)); };
        x.onload = () => {
          if (x.status < 300) return ok();
          let m = ""; try { m = JSON.parse(x.responseText).message; } catch { /* not JSON */ }
          no(new Error(m || `upload failed (${x.status})`));
        };
        x.onerror = () => no(new Error("the connection dropped"));
        x.send(file);
      });
      return sb.storage.from("postbox-media").getPublicUrl(path).data.publicUrl;
    },
    async removeFiles(paths) { await sb.storage.from("postbox-media").remove(paths); },
    onChange(cb) {
      const f = `workspace_id=eq.${s.ws}`;
      sb.channel("postbox")
        .on("postgres_changes", { event: "*", schema: "postbox", table: "drafts", filter: f }, cb)
        .on("postgres_changes", { event: "*", schema: "postbox", table: "comments", filter: f }, cb).subscribe();
    },
    async signOut() { await sb.auth.signOut(); },
  };
  return s;
}
