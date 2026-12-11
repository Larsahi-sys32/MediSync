/* ========================================
   MEDISYNC - APP SHELL (ALL SIGNED-IN PAGES)

   Shared behaviour that every page needs:
   - session guard
   - sidebar user name
   - logout confirmation modal
   - toast + confirm dialog helpers
   - permission banners / no-access state

   Load after schedule.js and store.js.
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;

  /* ----------------------------------------
     SESSION GUARD
  ---------------------------------------- */

  const isAppPage = Boolean(document.querySelector(".sidebar"));

  if (isAppPage && !Store.getSession()) {
    // Not signed in (or the session ended): back to the login page.
    global.location.replace("index.html");
  }

  /* ----------------------------------------
     HELPERS
  ---------------------------------------- */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  /* ----------------------------------------
     TOASTS
  ---------------------------------------- */

  function toast(message, options = {}) {
    const type = options.type || "info";

    let region = document.getElementById("ms-toast-region");

    if (!region) {
      region = document.createElement("div");
      region.id = "ms-toast-region";
      region.className = "ms-toast-region";
      region.setAttribute("aria-live", "polite");
      document.body.appendChild(region);
    }

    const icons = {
      success: "fa-circle-check",
      error: "fa-circle-exclamation",
      info: "fa-circle-info"
    };

    const item = document.createElement("div");

    item.className = `ms-toast ms-toast-${type}`;
    item.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.info}" aria-hidden="true"></i>
      <span>${escapeHTML(message)}</span>
    `;

    region.appendChild(item);

    requestAnimationFrame(() => item.classList.add("visible"));

    setTimeout(() => {
      item.classList.remove("visible");
      setTimeout(() => item.remove(), 250);
    }, options.duration || 3800);
  }

  /* ----------------------------------------
     CONFIRM DIALOG
  ---------------------------------------- */

  function confirmDialog(options) {
    return new Promise(resolve => {
      const previousFocus = document.activeElement;

      const overlay = document.createElement("div");

      overlay.className = "ms-modal-overlay";

      overlay.innerHTML = `
        <section class="ms-modal" role="alertdialog" aria-modal="true"
                 aria-labelledby="ms-modal-title" aria-describedby="ms-modal-message">
          <div class="ms-modal-icon ${options.danger ? "danger" : ""}">
            <i class="fa-solid ${escapeHTML(options.icon || "fa-circle-question")}" aria-hidden="true"></i>
          </div>
          <h2 id="ms-modal-title">${escapeHTML(options.title)}</h2>
          <p id="ms-modal-message">${escapeHTML(options.message || "")}</p>
          <div class="ms-modal-actions">
            <button type="button" class="ms-btn ms-btn-secondary" data-ms-cancel>
              ${escapeHTML(options.cancelText || "Cancel")}
            </button>
            <button type="button" class="ms-btn ${options.danger ? "ms-btn-danger" : "ms-btn-primary"}" data-ms-confirm>
              ${escapeHTML(options.confirmText || "Confirm")}
            </button>
          </div>
        </section>
      `;

      document.body.appendChild(overlay);
      document.body.classList.add("modal-open");

      requestAnimationFrame(() => overlay.classList.add("open"));

      const confirmButton = overlay.querySelector("[data-ms-confirm]");
      const cancelButton = overlay.querySelector("[data-ms-cancel]");

      function close(result) {
        document.removeEventListener("keydown", onKeydown, true);
        overlay.classList.remove("open");
        document.body.classList.remove("modal-open");

        setTimeout(() => overlay.remove(), 200);

        if (previousFocus && previousFocus.focus) previousFocus.focus();

        resolve(result);
      }

      function onKeydown(event) {
        if (event.key === "Escape") {
          event.stopPropagation();
          close(false);
          return;
        }

        if (event.key === "Tab") {
          const buttons = [cancelButton, confirmButton];
          const index = buttons.indexOf(document.activeElement);

          event.preventDefault();

          const next = event.shiftKey
            ? buttons[(index - 1 + buttons.length) % buttons.length]
            : buttons[(index + 1) % buttons.length];

          next.focus();
        }
      }

      document.addEventListener("keydown", onKeydown, true);

      cancelButton.addEventListener("click", () => close(false));
      confirmButton.addEventListener("click", () => close(true));

      overlay.addEventListener("click", event => {
        if (event.target === overlay) close(false);
      });

      cancelButton.focus();
    });
  }

  /* ----------------------------------------
     LOGOUT CONFIRMATION
  ---------------------------------------- */

  async function logout() {
    // Wait for the server to end the session, otherwise the login page
    // would still see the cookie and send the person straight back in.
    await Store.endSession();
    global.location.replace("index.html");
  }

  async function requestLogout() {
    const confirmed = await confirmDialog({
      title: "Log out of MediSync?",
      message: "You will be signed out of MediSync and returned to the login page.",
      confirmText: "Confirm Logout",
      cancelText: "Cancel",
      icon: "fa-arrow-right-from-bracket"
    });

    if (confirmed) logout();
  }

  /* ----------------------------------------
     ACCESS STATES (view-only / no-access)
  ---------------------------------------- */

  const AREA_COPY = {
    medication: {
      label: "Medications",
      viewOnly: "add, edit, delete, or refill medications",
      none: "medication information"
    },
    schedule: {
      label: "Schedule",
      viewOnly: "record doses or change reminders",
      none: "the medication schedule"
    },
    reports: {
      label: "Adherence reports",
      viewOnly: "change dose records",
      none: "adherence reports"
    }
  };

  function clearAccessState() {
    document.querySelectorAll(".no-access-state, .access-banner").forEach(element => element.remove());

    const workspace = document.querySelector(".workspace");

    if (workspace) workspace.classList.remove("is-no-access");
  }

  /*
    Evaluates the selected profile's permission for a page area,
    draws the matching banner / no-access screen, and returns the
    level ("manage" | "view" | "disabled") so the page can decide
    what to render.
  */
  function applyAccess(area, options = {}) {
    clearAccessState();

    const profileId = Store.getCurrentProfileId();
    const profile = Store.getProfile(profileId);
    const level = Store.getAccess(profileId, area);
    const workspace = document.querySelector(".workspace");
    const copy = AREA_COPY[area] || AREA_COPY.medication;

    if (!workspace || profileId === "self") return level;

    if (level === "disabled") {
      const state = document.createElement("section");

      state.className = "no-access-state";
      state.setAttribute("role", "alert");

      state.innerHTML = `
        <div class="no-access-icon"><i class="fa-solid fa-lock" aria-hidden="true"></i></div>
        <h2>No access to ${escapeHTML(copy.none)}</h2>
        <p>
          ${escapeHTML(profile?.name || "This person")} has not given you permission to
          view ${escapeHTML(copy.none)}. Ask them to update your access in their
          Settings &rarr; Access Permissions.
        </p>
        <button type="button" class="ms-btn ms-btn-primary" data-switch-self>
          <i class="fa-solid fa-circle-user" aria-hidden="true"></i> Back to My Medications
        </button>
      `;

      state.querySelector("[data-switch-self]").addEventListener("click", () => {
        Store.setCurrentProfileId("self");
      });

      workspace.classList.add("is-no-access");
      workspace.appendChild(state);

      return level;
    }

    if (level === "view" && !options.hideBanner) {
      const banner = document.createElement("div");

      banner.className = "access-banner";
      banner.setAttribute("role", "status");

      banner.innerHTML = `
        <i class="fa-solid fa-eye" aria-hidden="true"></i>
        <p>
          <strong>View-only mode.</strong>
          You are viewing ${escapeHTML(profile?.name || "this profile")}. You can see the information
          on this page but cannot ${escapeHTML(copy.viewOnly)}.
        </p>
      `;

      workspace.prepend(banner);
    }

    return level;
  }

  /* ----------------------------------------
     DOM READY
  ---------------------------------------- */

  function initShell() {
    if (!isAppPage) return;

    document.querySelectorAll(".sidebar-user-name").forEach(element => {
      element.textContent = Store.getUserName();
    });

    // Logout confirmation (replaces the plain link).
    document.querySelectorAll(".logout-button").forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        requestLogout();
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initShell);
  } else {
    initShell();
  }

  /* ----------------------------------------
     PUBLIC API
  ---------------------------------------- */

  Store.ui = { escapeHTML, toast, confirm: confirmDialog };
  Store.shell = { applyAccess, clearAccessState, requestLogout, logout };
})(window);
