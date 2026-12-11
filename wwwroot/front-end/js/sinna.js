/* ========================================
   SINNA - OTC medicine chat assistant

   - The "Ask SINNA" button is added to the topbar, beside the profile
     switcher (.topbar-actions), so it never covers page content.
   - The chat panel opens right under the topbar (full screen on phones).
   - Calls POST /api/Sinna on the MediSync API. Gemini runs on the server,
     so the API key never reaches the browser.
   - If the AI is unavailable (no key, quota, offline) it falls back to the
     built-in rules in sinna-rules.js.

   Wrapped in an IIFE so it can't clash with page scripts.
======================================== */
(function () {
  const NAME = "SINNA";
  const USE_AI = true;                        // false = built-in rules only
  const API_URL = "/api/Sinna";
  const PROFILE_URL = "/api/Sinna/profile";   // age, sex and current medicines, read from the database
  const PROFILE_KEY = "medisync_profile";     // {name, age, allergies, medicines, pregnantOrBreastfeeding}
  const MEDS_KEY = "medisync_medications";    // saved by the Medications page

  const RED = /(hirap\s*(huminga|sa paghinga)|difficult\w*\s*breath|can'?t breathe|cannot breathe|short(ness)? of breath|chest\s*(pain|tight)|blood\w*\s*(in|when|with)?\s*(my\s*)?(vomit|stool|poop|feces|cough)|vomit\w*\s*blood|bloody\s*(stool|vomit|poop)|black\s*(stool|poop)|confus|faint|unconscious|seizure|convuls|severe dehydrat|stiff neck|cough\w*\s*(up\s*)?blood)/i;

  const SYMPTOMS = [
    ["fa-temperature-high", "Fever / Headache / Body aches", "I have a mild fever, headache, and body aches"],
    ["fa-head-side-cough", "Cough", "I have a cough"],
    ["fa-hand-holding-droplet", "Runny nose / Sneezing", "I have a runny nose and sneezing"],
    ["fa-wind", "Nasal congestion", "I have nasal congestion"],
    ["fa-comment-medical", "Sore throat", "I have a sore throat"],
    ["fa-fire", "Heartburn", "I have heartburn"],
    ["fa-toilet", "Diarrhea", "I have diarrhea"],
    ["fa-car-side", "Motion sickness", "I have motion sickness"]
  ];

  const EMERGENCY =
    "⚠️ **Please get medical attention right away.**\n- Your symptoms may be serious.\n- Go to the nearest hospital or emergency room, or ask someone to take you.\n- In the Philippines you can call **911** for emergencies.\n- I can’t recommend medicine for these symptoms.";

  const readJSON = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };

  let serverProfile = {};                     // {name, age, medicines, sex} from GET /api/Sinna/profile

  function getProfile() {
    const p = readJSON(PROFILE_KEY, {});
    const meds = readJSON(MEDS_KEY, []).map(m => m && m.name).filter(Boolean);
    return {
      name: serverProfile.name || p.name || "",
      age: serverProfile.age ?? p.age ?? null,
      allergies: p.allergies ?? null,
      medicines: serverProfile.medicines || (meds.length ? meds.join(", ") : (p.medicines ?? null)),
      sex: serverProfile.sex || null,
      // males are never asked about pregnancy
      pregnantOrBreastfeeding: serverProfile.sex === "Male" ? "not applicable" : (p.pregnantOrBreastfeeding ?? null)
    };
  }

  async function loadServerProfile() {
    try {
      const res = await fetch(PROFILE_URL, { credentials: "same-origin" });
      if (res.ok) serverProfile = await res.json();
    } catch { /* not signed in or offline: use what is saved in the browser */ }
  }

  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Small markdown subset: **bold**, bullet / numbered lists, paragraphs
  function md(t) {
    const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    let out = "", list = false;
    for (const raw of t.split("\n")) {
      const line = raw.trim(), m = line.match(/^([-*•]|\d+\.)\s+(.*)/);
      if (m) { if (!list) { out += "<ul>"; list = true; } out += "<li>" + inl(m[2]) + "</li>"; }
      else { if (list) { out += "</ul>"; list = false; } if (line) out += "<p>" + inl(line) + "</p>"; }
    }
    return out + (list ? "</ul>" : "");
  }

  // ---------- UI ----------
  const root = document.createElement("div");
  root.className = "sinna-root";
  root.innerHTML = `
    <div class="sinna-backdrop" hidden></div>
    <section class="sinna-panel" role="dialog" aria-label="${NAME} chat" aria-hidden="true">
      <header class="sinna-head">
        <span class="sinna-avatar" aria-hidden="true"><i class="fa-solid fa-comment-medical"></i></span>
        <div class="sinna-title">
          <strong>${NAME}</strong>
          <span><i class="sinna-status-dot" aria-hidden="true"></i>OTC medicine assistant</span>
        </div>
        <button class="sinna-icon-btn sinna-reset" type="button" aria-label="Start a new chat" title="New chat">
          <i class="fa-solid fa-rotate-right"></i>
        </button>
        <button class="sinna-icon-btn sinna-close" type="button" aria-label="Close chat" title="Close">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </header>

      <div class="sinna-context" hidden></div>

      <div class="sinna-log" aria-live="polite"></div>

      <form class="sinna-form">
        <div class="sinna-input-wrap">
          <textarea rows="1" maxlength="1000" autocomplete="off" placeholder="Describe your symptoms…" aria-label="Message to ${NAME}"></textarea>
          <button class="sinna-send" type="submit" aria-label="Send message">
            <i class="fa-solid fa-paper-plane"></i>
          </button>
        </div>
        <p class="sinna-disclaimer">
          ${NAME} is an AI assistant, not a licensed pharmacist. Always confirm medicine and dosage with a pharmacist.
        </p>
      </form>
    </section>`;
  document.body.appendChild(root);

  const $ = s => root.querySelector(s);
  const panel = $(".sinna-panel"), backdrop = $(".sinna-backdrop"), log = $(".sinna-log"),
        form = $(".sinna-form"), input = form.querySelector("textarea"), send = $(".sinna-send"),
        context = $(".sinna-context");

  // The topbar button. If a page has no topbar, SINNA can still be opened with window.Sinna.open().
  let fab = null;
  const topbarActions = document.querySelector(".topbar-actions");

  if (topbarActions) {
    fab = document.createElement("button");
    fab.type = "button";
    fab.className = "sinna-fab";
    fab.setAttribute("aria-label", `Ask ${NAME}`);
    fab.setAttribute("aria-haspopup", "dialog");
    fab.setAttribute("aria-expanded", "false");
    fab.title = `Ask ${NAME}`;
    fab.innerHTML = `<i class="fa-solid fa-comment-medical"></i><span>Ask ${NAME}</span>`;

    const profileSelector = topbarActions.querySelector(".profile-selector");

    if (profileSelector) topbarActions.insertBefore(fab, profileSelector);
    else topbarActions.prepend(fab);
  }

  const history = [];
  const rules = window.SinnaRules ? window.SinnaRules.create(getProfile) : null;
  const engine = USE_AI ? null : rules;
  let busy = false, started = false, chips = null;

  const isOpen = () => panel.classList.contains("open");

  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function add(role, text, extra) {
    const row = document.createElement("div");
    row.className = "sinna-row " + role;

    if (role === "bot") {
      row.innerHTML = '<span class="sinna-mini-avatar" aria-hidden="true"><i class="fa-solid fa-comment-medical"></i></span>';
    }

    const bubble = document.createElement("div");
    bubble.className = "sinna-msg " + role + (extra ? " " + extra : "");
    bubble.innerHTML = md(text);
    row.appendChild(bubble);

    log.appendChild(row);
    scrollDown();

    return bubble;
  }

  function typingBubble() {
    const bubble = add("bot", "…");
    bubble.innerHTML = '<span class="sinna-dots" aria-label="SINNA is typing"><span></span><span></span><span></span></span>';
    return bubble;
  }

  function setBusy(b) {
    busy = input.disabled = b;
    if (!b && isOpen()) input.focus();
    autosize();
  }

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 110) + "px";
    send.disabled = busy || !input.value.trim();
  }

  // "Using your profile: Age 28 · Female · 2 current medicines"
  function renderContext() {
    const p = getProfile();
    const bits = [];

    if (p.age != null) bits.push(`<span><i class="fa-solid fa-cake-candles"></i>${esc(String(p.age))} yrs</span>`);
    if (p.sex) bits.push(`<span><i class="fa-solid fa-venus-mars"></i>${esc(p.sex)}</span>`);

    if (p.medicines) {
      const count = p.medicines.split(",").filter(x => x.trim()).length;
      bits.push(`<span><i class="fa-solid fa-pills"></i>${count} current medicine${count === 1 ? "" : "s"}</span>`);
    }

    if (!bits.length) { context.hidden = true; return; }

    context.hidden = false;
    context.innerHTML = `<em>Using your profile</em>${bits.join("")}`;
  }

  function showWelcome() {
    log.innerHTML = "";
    history.length = 0;

    const p = getProfile();
    const first = (p.name || "").trim().split(/\s+/)[0];

    add("bot", "Hi" + (first ? ", " + first : "") + "! I’m SINNA\nI can help with mild symptoms that over-the-counter medicines can ease.\nTap a symptom below or tell me what you’re feeling.");

    chips = document.createElement("div");
    chips.className = "sinna-chips";

    SYMPTOMS.forEach(([icon, label, text]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sinna-chip";
      b.dataset.t = text;
      b.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${esc(label)}</span>`;
      chips.appendChild(b);
    });

    log.appendChild(chips);
  }

  async function open() {
    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
    backdrop.hidden = false;
    if (fab) fab.setAttribute("aria-expanded", "true");

    if (!started) {
      started = true;
      await loadServerProfile();
      renderContext();
      showWelcome();
    }

    autosize();
    input.focus();
  }

  function close() {
    if (!isOpen()) return;

    panel.classList.remove("open");
    panel.setAttribute("aria-hidden", "true");
    backdrop.hidden = true;

    if (fab) {
      fab.setAttribute("aria-expanded", "false");
      fab.focus();
    }
  }

  function reset() {
    if (busy) return;
    showWelcome();
    input.value = "";
    autosize();
    input.focus();
  }

  async function ask(text) {
    text = text.trim();
    if (busy || !text) return;

    if (chips) chips.style.display = "none";

    add("me", text);
    history.push({ role: "user", content: text });

    if (RED.test(text)) {
      add("bot", EMERGENCY, "alert");
      history.push({ role: "assistant", content: EMERGENCY });
      return;
    }

    setBusy(true);
    const typing = typingBubble();

    // Rules-only mode
    if (engine) {
      await new Promise(r => setTimeout(r, 500));
      const reply = engine.respond(text);
      typing.innerHTML = md(reply);
      if (/^⚠️/.test(reply)) typing.classList.add("alert");
      history.push({ role: "assistant", content: reply });
      scrollDown();
      setBusy(false);
      return;
    }

    try {
      const p = getProfile();
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          messages: history.slice(-20),
          allergies: p.allergies,
          pregnantOrBreastfeeding: p.pregnantOrBreastfeeding
        })
      });

      if (!res.ok) throw new Error("http " + res.status);

      const data = await res.json();
      const reply = (data.reply || "").trim() || "Sorry, I couldn’t answer that. Please ask a pharmacist.";

      typing.innerHTML = md(reply);
      if (data.emergency) typing.classList.add("alert");
      history.push({ role: "assistant", content: reply });
    } catch (e) {
      if (rules) {
        // AI unavailable (no key, quota, offline): answer with the built-in rules instead
        const reply = rules.respond(text);
        typing.innerHTML = md(reply);
        if (/^⚠️/.test(reply)) typing.classList.add("alert");
        history.push({ role: "assistant", content: reply });
      } else {
        typing.innerHTML = md("Sorry, I’m not available right now. Please ask a pharmacist at Mercury Drug, Watsons, or Southstar Drug.");
        history.pop();
      }
    }

    scrollDown();
    setBusy(false);
  }

  // ---------- events ----------
  if (fab) fab.addEventListener("click", () => (isOpen() ? close() : open()));

  $(".sinna-close").addEventListener("click", close);
  $(".sinna-reset").addEventListener("click", reset);
  backdrop.addEventListener("click", close);

  form.addEventListener("submit", e => {
    e.preventDefault();
    const t = input.value;
    input.value = "";
    autosize();
    ask(t);
  });

  // Enter sends, Shift+Enter adds a new line
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  input.addEventListener("input", autosize);

  // Tapping a symptom adds it to the message box so several can be combined
  log.addEventListener("click", e => {
    const b = e.target.closest(".sinna-chip");
    if (!b || busy) return;

    const t = b.dataset.t, v = input.value.trim();
    input.value = v ? v.replace(/[.,]$/, "") + ", " + t.replace(/^I (have|think I have) (an? )?/, "") : t;
    b.classList.add("used");
    autosize();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  document.addEventListener("keydown", e => { if (e.key === "Escape" && isOpen()) close(); });

  // Clicking anywhere else on the page closes the panel (desktop)
  document.addEventListener("pointerdown", e => {
    if (!isOpen()) return;
    if (panel.contains(e.target) || (fab && fab.contains(e.target))) return;
    close();
  });

  // Optional hook so other pages can open the chat or push profile data
  window.Sinna = {
    open,
    close,
    setProfile: p => { localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...readJSON(PROFILE_KEY, {}), ...p })); }
  };
})();
