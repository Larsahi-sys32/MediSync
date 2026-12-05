const form = document.getElementById("admin-form");
const userIdInput = document.getElementById("user-id");
const password = document.getElementById("password");
const errorEl = document.getElementById("form-error");
const submitButton = document.getElementById("submit-button");

const { apiFetch } = window.MediSyncAdmin;

const DASHBOARD_PAGE = window.MediSyncAdmin.ADMIN_ROOT + "/html/dashboard.html";

// Show / hide password
document.querySelectorAll(".eye-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    const icon = btn.querySelector("i");
    const show = input.type === "password";

    input.type = show ? "text" : "password";
    icon.classList.toggle("fa-eye", show);
    icon.classList.toggle("fa-eye-slash", !show);
    btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
});

// Already signed in as an admin? Go straight to the dashboard.
(async function skipLoginIfSignedIn() {
  try {
    const me = await apiFetch("/api/Auth/me", { allowUnauthorized: true });

    if (me && me.role === "Admin") {
      window.location.href = DASHBOARD_PAGE;
    }
  } catch (error) {
    // Not signed in. Stay on the login page.
  }
})();

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.textContent = "";

  const userId = userIdInput.value.trim();

  if (!userId || !password.value) {
    errorEl.textContent = "Please enter your User ID and password.";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";

  try {
    await apiFetch("/api/Admin/login", {
      method: "POST",
      allowUnauthorized: true,
      body: JSON.stringify({ userId, password: password.value })
    });

    window.location.href = DASHBOARD_PAGE;

  } catch (error) {
    errorEl.textContent = error.message || "Unable to connect to the server.";
    submitButton.disabled = false;
    submitButton.textContent = "Login";
  }
});

// The user site has no password recovery yet either
// (its Forgot Password link says the same thing).
document.getElementById("forgot-password-link").addEventListener("click", (e) => {
  e.preventDefault();
  errorEl.textContent = "Password recovery is not available yet.";
});
