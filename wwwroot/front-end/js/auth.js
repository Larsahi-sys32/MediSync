
const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");
const form = document.getElementById("auth-form");
const submitButton = document.getElementById("submit-button");
const terms = document.getElementById("terms");
const error = document.getElementById("form-error");

function setMode(mode) {
  const login = mode === "login";

  document.body.classList.toggle("login-mode", login);
  loginTab.classList.toggle("active", login);
  signupTab.classList.toggle("active", !login);

  loginTab.setAttribute("aria-selected", String(login));
  signupTab.setAttribute("aria-selected", String(!login));

  submitButton.textContent = login ? "Login" : "Sign Up";

  document.getElementById("password").autocomplete =
    login ? "current-password" : "new-password";

  error.textContent = "";
  updateSignupButton();
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));

document.getElementById("forgot-password-link").addEventListener("click", event => {
  event.preventDefault();
  error.textContent = "Password recovery is not available yet.";
});

document.querySelectorAll(".eye-toggle").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.target);
    const icon = button.querySelector("i");
    const reveal = input.type === "password";

    input.type = reveal ? "text" : "password";
    icon.classList.toggle("fa-eye", !reveal);
    icon.classList.toggle("fa-eye-slash", reveal);

    button.setAttribute(
      "aria-label",
      reveal ? "Hide password" : "Show password"
    );
  });
});

function updateSignupButton() {
  const login = document.body.classList.contains("login-mode");
  submitButton.disabled = !login && !terms.checked;
}

terms.addEventListener("change", updateSignupButton);

// Turns an error response into one short sentence for the person
function friendlyError(status, result, login) {
  const fromServer = typeof result === "string" ? result : result?.message;

  if (fromServer) return fromServer;

  if (status === 401) return "Incorrect email or password.";
  if (status === 403) return "You don't have access to this account.";
  if (status === 429) return "Too many attempts. Please wait a moment and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";

  return login
    ? "Could not log you in. Please check your details and try again."
    : "Could not create your account. Please check your details and try again.";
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

  if (!login && !confirmPassword) {
    error.textContent = "Please confirm your password.";
    return;
  }

  if (!login && password !== confirmPassword) {
    error.textContent = "Passwords do not match.";
    return;
  }

  if (!login && !terms.checked) {
    error.textContent = "You must agree to the Terms and Services.";
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    error.textContent = "Enter a valid email address.";
    return;
  }

  if (!login && password.length < 8) {
    error.textContent = "Password must be at least 8 characters.";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = login ? "Logging in..." : "Signing up...";

  try {
    const response = await fetch(
      login ? "/api/Auth/login" : "/api/Auth/register",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify({ email, password })
      }
    );

    // The API answers with JSON ({ message }) or, rarely, plain text
    const rawBody = await response.text();
    let result = null;
    try { result = JSON.parse(rawBody); } catch { result = rawBody || null; }

    if (!response.ok) {
      throw new Error(friendlyError(response.status, result, login));
    }

    if (login) {
      window.location.href = "/front-end/html/dashboard.html";
    } else {
      window.location.href = "/front-end/html/accountsetup.html";
    }

  } catch (err) {
    // fetch() itself throws a TypeError when the server cannot be reached
    error.textContent = err instanceof TypeError
      ? "Can't reach the server. Check your connection and try again."
      : (err.message || "Something went wrong. Please try again.");
  } finally {
    submitButton.textContent = login ? "Login" : "Sign Up";
    updateSignupButton();
  }
});

updateSignupButton();
