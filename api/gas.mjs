// Gas faucet for team1 Thailand build workshops: shamwise.com/gas
// A student pastes their wallet address and the code shown in the room; this function sends them a little AVAX
// on Avalanche C-Chain from a faucet wallet that holds only the workshop's gas budget.
//
// Rules:
//   - one claim per wallet, ever: the faucet's own on-chain history (read through Routescan) is the record,
//     so there is no database. A short in-memory list also stops double clicks between the send and the indexer.
//   - the code must match GAS_CLAIM_CODE (case and spaces ignored)
//   - the faucet's balance is the total cap: when it runs out, claims stop
//
// Env (Vercel project settings):
//   GAS_FAUCET_KEY    optional. Private key of the faucet wallet. Without it, the key is derived from X_CLIENT_SECRET
//                     (already in Vercel), so the faucet works with no setup: fund the address the page shows.
//                     Sam chose this for convenience; the budget is under 1 AVAX. Rotating X_CLIENT_SECRET moves the faucet
//                     to a new address, so empty it first.
//   GAS_CLAIM_CODE    optional, default TEAM1. The code announced in the room. Change it to close or reopen claims.
//   GAS_AMOUNT        optional, AVAX per claim, default 0.05
//   GAS_OPEN          optional, set to 0 to close the faucet without removing the key
//   GAS_RPC_URL       optional, default https://api.avax.network/ext/bc/C/rpc
//   GAS_HISTORY_URL   optional, Etherscan-style API base, default Routescan for C-Chain
import { createPublicClient, createWalletClient, http, isAddress, getAddress, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalanche } from "viem/chains";
import { createHash } from "node:crypto";

const env = (k, d = "") => (process.env[k] ?? d).trim();
const RPC = () => env("GAS_RPC_URL", "https://api.avax.network/ext/bc/C/rpc");
const HISTORY = () => env("GAS_HISTORY_URL", "https://api.routescan.io/v2/network/mainnet/evm/43114/etherscan/api");
const AMOUNT = () => parseEther(env("GAS_AMOUNT", "0.05") || "0.05");
const FEE_RESERVE = parseEther("0.001"); // keep enough for the transfer's own gas
const EXPLORER = "https://snowtrace.io/tx/";

const recent = new Map(); // address -> time, per warm instance: covers the seconds before the indexer catches up
const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, "");

function account() {
  let k = env("GAS_FAUCET_KEY");
  if (!k && env("X_CLIENT_SECRET")) k = createHash("sha256").update("shamwise-gas-faucet:" + env("X_CLIENT_SECRET")).digest("hex");
  if (!k) return null;
  if (!k.startsWith("0x")) k = "0x" + k;
  try { return privateKeyToAccount(k); } catch { return null; }
}
const chain = () => ({ ...avalanche, rpcUrls: { default: { http: [RPC()] } } });
const reader = () => createPublicClient({ chain: chain(), transport: http(RPC(), { timeout: 6000 }) });

// Every address the faucet has ever sent to (successful or still pending), from its own transaction list.
async function alreadyClaimed(faucet, to) {
  const url = `${HISTORY()}?module=account&action=txlist&address=${faucet}&startblock=0&endblock=99999999&page=1&offset=10000&sort=desc`;
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error("history " + r.status);
  const data = await r.json();
  const list = Array.isArray(data.result) ? data.result : [];
  if (data.status !== "1" && list.length === 0 && !/no transactions/i.test(String(data.message))) throw new Error("history: " + data.message);
  const f = faucet.toLowerCase(), t = to.toLowerCase();
  return list.some((tx) => String(tx.from).toLowerCase() === f && String(tx.to).toLowerCase() === t && tx.isError !== "1");
}

const send = (res, code, body) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(body)); };

export default async function handler(req, res) {
  const acct = account();
  const amount = AMOUNT();
  const CODE = env("GAS_CLAIM_CODE", "TEAM1") || "TEAM1";
  const open = !!acct && env("GAS_OPEN", "1") !== "0";

  if (req.method === "GET") {
    if (!acct) return send(res, 200, { open: false, reason: "The faucet is not set up yet." });
    try {
      const bal = await reader().getBalance({ address: acct.address });
      const left = bal > FEE_RESERVE ? Number((bal - FEE_RESERVE) / amount) : 0;
      const reason = !open ? "The faucet is closed right now." : left > 0 ? undefined : "The faucet is empty. Ask a mentor.";
      return send(res, 200, { open: open && left > 0, reason, amount: formatEther(amount), claimsLeft: left, balance: formatEther(bal), faucet: acct.address });
    } catch { return send(res, 200, { open, amount: formatEther(amount), claimsLeft: null, faucet: acct.address }); }
  }
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  if (!open) return send(res, 403, { error: "The faucet is closed right now. Ask a mentor." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const code = norm(body?.code), raw = String(body?.address ?? "").trim();
  if (!code || code !== norm(CODE)) return send(res, 403, { error: "That code is not right. Check the screen." });
  if (!isAddress(raw, { strict: false })) return send(res, 400, { error: "That is not a wallet address. It starts with 0x and has 42 characters." });
  const to = getAddress(raw.toLowerCase());
  if (to === acct.address) return send(res, 400, { error: "That is the faucet's own address." });

  const t0 = recent.get(to);
  if (t0 && Date.now() - t0 < 10 * 60 * 1000) return send(res, 409, { error: "This wallet has already claimed." });
  try {
    if (await alreadyClaimed(acct.address, to)) return send(res, 409, { error: "This wallet has already claimed." });
  } catch (e) {
    console.error("gas: history check failed", e?.message);
    return send(res, 503, { error: "Could not check past claims. Try again in a minute." });
  }
  recent.set(to, Date.now());

  const pub = reader();
  const wallet = createWalletClient({ account: acct, chain: chain(), transport: http(RPC(), { timeout: 6000 }) });
  try {
    const bal = await pub.getBalance({ address: acct.address });
    if (bal < amount + FEE_RESERVE) { recent.delete(to); return send(res, 410, { error: "The faucet is empty. Ask a mentor." }); }

    // Several claims can land at once on different instances and pick the same nonce: retry with a fresh one.
    let hash, lastErr;
    for (let i = 0; i < 4 && !hash; i++) {
      try {
        const nonce = await pub.getTransactionCount({ address: acct.address, blockTag: "pending" });
        hash = await wallet.sendTransaction({ to, value: amount, nonce });
      } catch (e) {
        lastErr = e;
        if (!/nonce|already known|replacement|underpriced/i.test(String(e?.message))) break;
        await new Promise((r) => setTimeout(r, 300 + Math.random() * 700));
      }
    }
    if (!hash) throw lastErr;
    console.log("gas: sent", formatEther(amount), "AVAX to", to, hash);

    let status = "pending";
    try { const rc = await pub.waitForTransactionReceipt({ hash, timeout: 5000 }); status = rc.status === "success" ? "confirmed" : "failed"; } catch {}
    if (status === "failed") recent.delete(to);
    return send(res, status === "failed" ? 500 : 200, { ok: status !== "failed", status, amount: formatEther(amount), hash, link: EXPLORER + hash });
  } catch (e) {
    recent.delete(to);
    console.error("gas: send failed", to, e?.shortMessage || e?.message);
    if (/exceeds the balance|insufficient funds/i.test(String(e?.message))) return send(res, 410, { error: "The faucet is empty. Ask a mentor." });
    return send(res, 500, { error: "Sending failed. Try again, or ask a mentor." });
  }
}
