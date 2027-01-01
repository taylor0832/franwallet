/* The way into labor planning. Every planning button and link in the wallet opens the one plan in fran-sunday-review.js:
   on one store's page it opens that store, on the all-stores view it opens the list. This file also holds the server call both use. */
(() => {
  "use strict";
  const walletId = () => String(typeof WALLET_ID !== "undefined" ? WALLET_ID : window.WALLET_ID || ""), scope = () => String((typeof ME !== "undefined" ? ME : window.ME)?.id || "") + ":" + walletId();
  async function api(action, body = {}) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw Error("Sign in again to plan labor.");
    const response = await fetch(SUPABASE_URL + "/functions/v1/labor-agent", { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + session.access_token }, body: JSON.stringify({ action, ...body }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || "Labor planning could not load.");
    return data;
  }
  const review = () => window.FranSundayReview, here = () => (walletId() === "all" ? "" : walletId());
  const open = (week = null, store = here()) => review().open(week, "plan", store);
  window.FranLaborAgent = { open: () => open(), api, scope };
  document.addEventListener("click", (event) => { if (event.target.closest("[data-la-open]")) open(); });
  // The button on every Payroll page, including one store reached through team access. The shell redraws that header, so it is put back when it goes.
  function ensureEntry() {
    const heading = document.querySelector("#page-payroll .main-hdr"); if (!heading || heading.querySelector("[data-la-open]") || document.querySelector("#page-payroll :is(.fsf-card,.fsf-foot) [data-la-open], #wallet-payroll:is([data-view=months],[data-view=books])")) return;
    const button = document.createElement("button"); button.className = "btn btn-primary"; button.dataset.laOpen = ""; button.textContent = "Plan next week"; heading.append(button);
  }
  ensureEntry(); window.addEventListener("fran:location", ensureEntry);
  const payroll = document.querySelector("#page-payroll"); if (payroll && typeof MutationObserver !== "undefined") new MutationObserver(ensureEntry).observe(payroll, { childList: true, subtree: true });

  // Signed out when the emailed link was opened: the code keeps this page, but the sign-in link comes back to the plain wallet.
  const LATER = "fran_review_after_signin", later = (fn) => { try { return fn(localStorage); } catch { return null; } };
  const landing = window.FranSundayReviewCore?.afterSignIn(later((s) => s.getItem(LATER)), { search: location.search, hash: location.hash, now: Date.now() });
  if (landing) history.replaceState(history.state, "", location.pathname + landing + location.hash);
  const params = new URLSearchParams(location.search), asked = params.get("week"), week = /^\d{4}-\d{2}-\d{2}$/.test(asked || "") ? asked : null;
  if (params.get("labor") !== "1") return;
  const keep = () => later((s) => s.setItem(LATER, JSON.stringify({ week, at: Date.now() }))), again = () => window.addEventListener("fran:location", () => setTimeout(openAfterBoot, 0), { once: true });
  // Signing out from the review link keeps the link, so the next login lands on the review.
  const leave = () => { keep(); again(); document.getElementById("signout").click(); };
  async function openAfterBoot() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { if (params.get("review") === "1" && !landing) keep(); return again(); }
    // The wallet starts opening once every script is in. Its own landing page comes first, so the plan is opened after it, not under it.
    if (typeof scriptsReady !== "undefined") { await scriptsReady; await new Promise((done) => setTimeout(done, 0)); }
    if (typeof bootInFlight !== "undefined" && bootInFlight) await bootInFlight;
    later((s) => s.removeItem(LATER));
    if (params.get("review") === "1") await review().openLink(week, leave); else await open(week, params.get("wallet") || here());
  }
  setTimeout(openAfterBoot, 0);
})();
