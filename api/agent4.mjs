// Project submissions for shamwise.com/agent4.
// GET  → the public gallery (no wallet addresses).
// POST → a team submits its deployed project. We check the contract exists on Avalanche C-Chain,
//        note whether the submitted wallet deployed it, then save through Supabase.
// Storage: table public.agent4_submissions in the Postbox Supabase project, set up by public/agent4/setup.sql.
// The browser key can only call the two functions that file creates; wallets never leave the table.
import { createPublicClient, http, isAddress } from "viem";
import { avalanche } from "viem/chains";

const SB_URL = process.env.SUPABASE_URL?.trim() || "https://sepomduzcpuwmarjvqth.supabase.co";
const SB_KEY = process.env.SUPABASE_ANON_KEY?.trim() || "sb_publishable_4KO7yLJE3bX-CisShQbokw_3Ny0cS5a";
const RPC = process.env.GAS_RPC_URL?.trim() || "https://api.avax.network/ext/bc/C/rpc";
const HISTORY = process.env.GAS_HISTORY_URL?.trim() || "https://api.routescan.io/v2/network/mainnet/evm/43114/etherscan/api";
const EVENTS = ["KU", "CMU", "Other"];

const send = (res, code, body) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(body)); };
const str = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function rpc(fn, body) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(6000),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error(`${r.status} ${data?.code || ""} ${data?.message || (data ? "" : "not JSON")}`.trim());
    // The function isn't there yet (setup.sql not run), or the Supabase project is paused (5xx, HTML instead of JSON).
    e.notReady = r.status === 404 || r.status >= 500 || !data || data?.code === "PGRST202" || data?.code === "42883" || data?.code === "42P01";
    throw e;
  }
  return data;
}

// Who sent the transaction that created this contract. null when the explorer doesn't know (yet).
async function creatorOf(contract) {
  try {
    const r = await fetch(`${HISTORY}?module=contract&action=getcontractcreation&contractaddresses=${contract}`, { signal: AbortSignal.timeout(5000) });
    const d = await r.json();
    const c = Array.isArray(d.result) ? d.result[0]?.contractCreator : null;
    return c ? String(c).toLowerCase() : null;
  } catch { return null; }
}

// Corrected card fields, keyed by contract (lowercase), for teams that submitted a wrong link
const FIX = {
  "0xb4209482f07e029ca62ab38d2de0a0211e57e980": { link: "https://nisit-map.a4w3.app" }, // NisitKUmap
  "0xe24f9523e6e9017dc23e658bd9a5ccd1a0fe9016": { link: "https://bahtbridge.a4w3.app" }, // Bahtbridge (was a sandbox preview link)
  // Submitted as "Bitvident fund", but this contract is the project's earlier bill splitter
  "0xb4793d452efb5f50acfcab183d6a13b95c79bec1": {
    project: "Evenly",
    link: "https://evenly.a4w3.app",
    pitch: "Split a bill with friends on Avalanche. Each pays an equal share in AVAX; see who has paid.",
  },
};

export default async function handler(req, res) {
  if (req.method === "GET") {
    try {
      const rows = await rpc("agent4_gallery");
      const items = (Array.isArray(rows) ? rows : [])
        .filter(i => i.team !== "TEST delete me")
        .map(i => (FIX[i.contract] ? { ...i, ...FIX[i.contract] } : i))
        // Workshop teams first, team1's own examples last
        .sort((a, b) => (a.event === "Other") - (b.event === "Other"));
      return send(res, 200, { open: true, items });
    } catch (e) {
      console.error("agent4 gallery failed", e.message);
      return send(res, 200, { open: false, items: [], detail: String(e.message).slice(0, 160) });
    }
  }
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const s = {
    event: EVENTS.includes(b.event) ? b.event : "",
    team: str(b.team, 80),
    members: str(b.members, 300),
    project: str(b.project, 80),
    pitch: str(b.pitch, 280),
    link: str(b.link, 300),
    contract: str(b.contract, 60).toLowerCase(),
    wallet: str(b.wallet, 60).toLowerCase(),
  };
  if (!s.event) return send(res, 400, { error: "Pick your workshop." });
  if (!s.team) return send(res, 400, { error: "Add your team name." });
  if (!s.project) return send(res, 400, { error: "Add your project name." });
  if (!isAddress(s.contract, { strict: false })) return send(res, 400, { error: "The contract address doesn't look right. It starts with 0x and has 42 characters." });
  if (!isAddress(s.wallet, { strict: false })) return send(res, 400, { error: "The wallet address doesn't look right. It starts with 0x and has 42 characters." });
  if (s.contract === s.wallet) return send(res, 400, { error: "The contract and the wallet are the same address. The contract address is in Agent4's Deploy panel after you sign." });
  if (s.link && !/^https:\/\/[^\s]+\.[^\s]+/i.test(s.link)) {
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s.link)) s.link = "https://" + s.link;
    else return send(res, 400, { error: "The live link should be a web address, like https://your-app.a4w3.app" });
  }

  try {
    const code = await createPublicClient({ chain: avalanche, transport: http(RPC, { timeout: 6000 }) }).getCode({ address: s.contract });
    if (!code || code === "0x") return send(res, 400, { error: "No contract found at that address on Avalanche C-Chain. Copy the contract address from Agent4's Deploy panel, not your wallet address." });
  } catch {
    return send(res, 503, { error: "Could not reach Avalanche to check the contract. Try again in a moment." });
  }
  const creator = await creatorOf(s.contract);
  const creator_match = creator ? creator === s.wallet : null;

  try {
    const r = await rpc("agent4_submit", { p: { ...s, creator_match } });
    if (r?.error === "duplicate") return send(res, 409, { error: "This contract is already submitted." });
    if (!r?.ok) throw new Error("not saved");
    console.log("agent4 submission", s.event, s.team, s.project, s.contract, "creator_match", creator_match);
    return send(res, 200, { ok: true, creator_match });
  } catch (e) {
    if (e.notReady) return send(res, 503, { error: "Submissions aren't open yet. Ask a mentor." });
    console.error("agent4 submit failed", e.message);
    return send(res, 500, { error: "Could not save. Try again, or ask a mentor." });
  }
}
