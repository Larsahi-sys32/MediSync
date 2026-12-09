/* ========================================
   MEDISYNC - LOGIN / SIGN UP (FRONTEND DEMO)

   Real client-side flow, no backend:
   - accounts are kept in this browser only; passwords are
     never stored, only a salted PBKDF2 hash (see store.js)
   - "Remember me" keeps the demo session in localStorage
     (survives closing the browser); otherwise it lives in
     sessionStorage and ends with the tab/window
   - "Forgot password" is a SIMULATED recovery: no email is
     sent, the verification code is shown on screen

   A production version needs server-side authentication,
   real email delivery, rate limiting and secure sessions.
======================================== */

const Store = window.MediSync;
const Auth = Store.auth;

const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");
const form = document.getElementById("auth-form");
const submitButton = document.getElementById("submit-button");
const terms = document.getElementById("terms");
const error = document.getElementById("form-error");
const rememberInput = document.getElementById("rem");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Already signed in (e.g. "Remember me")? Go straight to the app.
if (Store.getSession()) {
  window.location.replace("dashboard.html");
}

Auth.ensureDemoAccount();

// Small hint with the demo credentials (login mode only).
const demoHint = document.createElement("p");

demoHint.className = "auth-demo-hint";
demoHint.id = "auth-demo-hint";

error.after(demoHint);

function setMode(mode) {
  const login = mode === "login";
  document.body.classList.toggle("login-mode", login);
  loginTab.classList.toggle("active", login);
  signupTab.classList.toggle("active", !login);
  loginTab.setAttribute("aria-selected", String(login));
  signupTab.setAttribute("aria-selected", String(!login));
  submitButton.textContent = login ? "Login" : "Sign Up";
  document.getElementById("password").autocomplete = login ? "current-password" : "new-password";
  demoHint.hidden = !login;
  error.textContent = "";
  updateSignupButton();
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));

document.querySelectorAll(".eye-toggle").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.target);
    const icon = button.querySelector("i");
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    icon.classList.toggle("fa-eye", !reveal);
    icon.classList.toggle("fa-eye-slash", reveal);
    button.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  });
});

function updateSignupButton() {
  const login = document.body.classList.contains("login-mode");
  submitButton.disabled = !login && !terms.checked;
}
terms.addEventListener("change", updateSignupButton);

function passwordProblem(password) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Include at least one letter and one number.";

  return "";
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const login = document.body.classList.contains("login-mode");
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirm-password").value;

  error.textContent = "";

  if (!email || !password) {
    error.textContent = "Please complete all required fields.";
    return;
  }

  if (!EMAIL_PATTERN.test(email)) {
    error.textContent = "Enter a valid email address.";
    return;
  }

  if (!login) {
    if (!confirmPassword) {
      error.textContent = "Please confirm your password.";
      return;
    }

    if (password !== confirmPassword) {
      error.textContent = "Passwords do not match.";
      return;
    }

    const problem = passwordProblem(password);

    if (problem) {
      error.textContent = problem;
      return;
    }

    if (!terms.checked) {
      error.textContent = "You must agree to the Terms and Services.";
      return;
    }
  }

  submitButton.disabled = true;

  try {
    const result = login ? await Auth.login(email, password) : await Auth.register(email, password);

    if (!result.ok) {
      error.textContent = result.error;
      return;
    }

    Store.startSession(result.account.email, { remember: rememberInput.checked });

    window.location.href = login ? "dashboard.html" : "accountsetup.html";
  } finally {
    updateSignupButton();
  }
});

updateSignupButton();

/* ========================================
   FORGOT PASSWORD (SIMULATED)
======================================== */

const CODE_LIFETIME_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

let overlay = null;
let recovery = null;

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function buildOverlay() {
  overlay = document.createElement("div");

  overlay.className = "fp-overlay";
  overlay.hidden = true;

  overlay.innerHTML = `
    <section class="fp-dialog" role="dialog" aria-modal="true" aria-labelledby="fp-title">
      <button type="button" class="fp-close" aria-label="Close password recovery">
        <i class="fa-solid fa-xmark"></i>
      </button>
      <div id="fp-body"></div>
    </section>
  `;

  document.body.appendChild(overlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.closest(".fp-close")) closeRecovery();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !overlay.hidden) closeRecovery();
  });
}

function closeRecovery() {
  overlay.hidden = true;
  recovery = null;
  document.getElementById("forgot-password-link").focus();
}

function setBody(html, focusSelector) {
  overlay.querySelector("#fp-body").innerHTML = html;

  if (focusSelector) overlay.querySelector(focusSelector)?.focus();
}

function newCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function stepEmail(prefill = "", message = "") {
  setBody(`
    <h2 id="fp-title">Reset your password</h2>
    <p>Enter the email address you registered with.</p>

    <form id="fp-form" novalidate>
      <div class="fp-field">
        <label for="fp-email">Email Address</label>
        <input id="fp-email" type="email" autocomplete="email" value="${escapeText(prefill)}">
      </div>
      <p class="fp-error" id="fp-error" role="alert">${escapeText(message)}</p>
      <div class="fp-actions">
        <button type="button" class="ms-btn ms-btn-secondary fp-cancel">Cancel</button>
        <button type="submit" class="ms-btn ms-btn-primary">Send reset code</button>
      </div>
    </form>
  `, "#fp-email");

  overlay.querySelector(".fp-cancel").addEventListener("click", closeRecovery);

  overlay.querySelector("#fp-form").addEventListener("submit", event => {
    event.preventDefault();

    const email = overlay.querySelector("#fp-email").value.trim();
    const errorBox = overlay.querySelector("#fp-error");

    if (!email) {
      errorBox.textContent = "Please enter your email address.";
      return;
    }

    if (!EMAIL_PATTERN.test(email)) {
      errorBox.textContent = "Enter a valid email address.";
      return;
    }

    if (!Auth.findAccount(email)) {
      // A real service would give the same answer for every email to avoid
      // revealing which accounts exist. The demo is explicit so it is testable.
      errorBox.textContent = "No MediSync demo account was found for that email.";
      return;
    }

    recovery = { email, code: newCode(), expiresAt: Date.now() + CODE_LIFETIME_MS, attempts: 0 };

    stepCode();
  });
}

function stepCode(message = "") {
  setBody(`
    <h2 id="fp-title">Enter the verification code</h2>
    <p>An email has been sent to <strong>${escapeText(recovery.email)}</strong>.</p>

    <div class="fp-demo-box">
      Demo mode — no email was sent. Your simulated code is:
      <strong>${escapeText(recovery.code)}</strong>
    </div>

    <form id="fp-form" novalidate>
      <div class="fp-field">
        <label for="fp-code">6-digit code</label>
        <input id="fp-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code">
      </div>
      <p class="fp-error" id="fp-error" role="alert">${escapeText(message)}</p>
      <div class="fp-actions">
        <button type="button" class="fp-link-button" id="fp-resend">Send a new code</button>
        <button type="submit" class="ms-btn ms-btn-primary">Verify</button>
      </div>
    </form>
  `, "#fp-code");

  overlay.querySelector("#fp-resend").addEventListener("click", () => {
    recovery.code = newCode();
    recovery.expiresAt = Date.now() + CODE_LIFETIME_MS;
    recovery.attempts = 0;

    stepCode("A new code was generated.");
  });

  overlay.querySelector("#fp-form").addEventListener("submit", event => {
    event.preventDefault();

    const entered = overlay.querySelector("#fp-code").value.trim();
    const errorBox = overlay.querySelector("#fp-error");

    if (Date.now() > recovery.expiresAt) {
      errorBox.textContent = "That code has expired. Send a new code.";
      return;
    }

    if (recovery.attempts >= MAX_CODE_ATTEMPTS) {
      errorBox.textContent = "Too many attempts. Send a new code.";
      return;
    }

    if (!/^\d{6}$/.test(entered)) {
      errorBox.textContent = "Enter the 6-digit code.";
      return;
    }

    if (entered !== recovery.code) {
      recovery.attempts += 1;
      errorBox.textContent = `Incorrect code. ${MAX_CODE_ATTEMPTS - recovery.attempts} attempts left.`;
      return;
    }

    recovery.verified = true;

    stepPassword();
  });
}

function stepPassword() {
  setBody(`
    <h2 id="fp-title">Choose a new password</h2>
    <p>Use at least 8 characters with a letter and a number.</p>

    <form id="fp-form" novalidate>
      <div class="fp-field">
        <label for="fp-new">New password</label>
        <input id="fp-new" type="password" autocomplete="new-password">
      </div>
      <div class="fp-field">
        <label for="fp-confirm">Confirm new password</label>
        <input id="fp-confirm" type="password" autocomplete="new-password">
      </div>
      <p class="fp-error" id="fp-error" role="alert"></p>
      <div class="fp-actions">
        <button type="submit" class="ms-btn ms-btn-primary">Reset password</button>
      </div>
    </form>
  `, "#fp-new");

  overlay.querySelector("#fp-form").addEventListener("submit", async event => {
    event.preventDefault();

    const first = overlay.querySelector("#fp-new").value;
    const second = overlay.querySelector("#fp-confirm").value;
    const errorBox = overlay.querySelector("#fp-error");

    if (!recovery || !recovery.verified) return;

    const problem = passwordProblem(first);

    if (problem) {
      errorBox.textContent = problem;
      return;
    }

    if (first !== second) {
      errorBox.textContent = "Passwords do not match.";
      return;
    }

    const result = await Auth.resetPassword(recovery.email, first);

    if (!result.ok) {
      errorBox.textContent = result.error;
      return;
    }

    stepDone(recovery.email);
  });
}

function stepDone(email) {
  setBody(`
    <div class="fp-success">
      <div class="ms-modal-icon"><i class="fa-solid fa-check"></i></div>
      <h2 id="fp-title">Password updated</h2>
      <p>You can now log in to MediSync with your new password.</p>
      <div class="fp-actions" style="justify-content:center">
        <button type="button" class="ms-btn ms-btn-primary" id="fp-login">Back to login</button>
      </div>
    </div>
  `, "#fp-login");

  overlay.querySelector("#fp-login").addEventListener("click", () => {
    closeRecovery();
    setMode("login");

    document.getElementById("email").value = email;
    document.getElementById("password").value = "";
    document.getElementById("password").focus();

    error.textContent = "Password reset. Please log in.";
  });
}

document.getElementById("forgot-password-link").addEventListener("click", event => {
  event.preventDefault();

  if (!overlay) buildOverlay();

  overlay.hidden = false;
  recovery = null;

  stepEmail(document.getElementById("email").value.trim());
});
