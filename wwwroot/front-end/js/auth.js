/* ========================================
   MEDISYNC - LOGIN / SIGN UP

   Talks to the MediSync API (api/Auth/login and api/Auth/register).
   The sign-in cookie is set by the server; "Remember me" decides
   whether it lasts 30 days or ends when the browser closes.

   "Forgot password" is not available yet: it needs email delivery,
   which the backend does not have.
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

function setMode(mode) {
  const login = mode === "login";
  document.body.classList.toggle("login-mode", login);
  loginTab.classList.toggle("active", login);
  signupTab.classList.toggle("active", !login);
  loginTab.setAttribute("aria-selected", String(login));
  signupTab.setAttribute("aria-selected", String(!login));
  submitButton.textContent = login ? "Login" : "Sign Up";
  document.getElementById("password").autocomplete = login ? "current-password" : "new-password";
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
    const remember = rememberInput.checked;

    const result = login
      ? await Auth.login(email, password, remember)
      : await Auth.register(email, password, remember);

    if (!result.ok) {
      error.textContent = result.error;
      return;
    }

    // A new account (or one that never finished setup) has no name yet.
    const needsSetup = !login || !(result.account.fullName || "").trim();

    window.location.href = needsSetup ? "accountsetup.html" : "dashboard.html";
  } finally {
    updateSignupButton();
  }
});

updateSignupButton();

/* ========================================
   FORGOT PASSWORD
   Not available yet (needs email delivery on the server).
   The dialog says so instead of pretending to send a code.
======================================== */

let overlay = null;

function closeRecovery() {
  overlay.hidden = true;
  document.getElementById("forgot-password-link").focus();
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
      <div id="fp-body">
        <h2 id="fp-title">Reset your password</h2>
        <p>
          Password reset by email is not available yet.
          Please contact the MediSync administrator to regain access to your account.
        </p>
        <div class="fp-actions">
          <button type="button" class="ms-btn ms-btn-primary fp-cancel">Close</button>
        </div>
      </div>
    </section>
  `;

  document.body.appendChild(overlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.closest(".fp-close") || event.target.closest(".fp-cancel")) {
      closeRecovery();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !overlay.hidden) closeRecovery();
  });
}

document.getElementById("forgot-password-link").addEventListener("click", event => {
  event.preventDefault();

  if (!overlay) buildOverlay();

  overlay.hidden = false;
  overlay.querySelector(".fp-cancel").focus();
});
