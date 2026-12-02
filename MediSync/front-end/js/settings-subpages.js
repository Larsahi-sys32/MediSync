/* ========================================
   MEDISYNC SETTINGS SUBPAGES
   Load after settings.js
======================================== */

document.addEventListener("DOMContentLoaded", () => {
  const workspace = document.querySelector(".workspace");
  const settingsContent = document.querySelector(".settings-content");
  const privacySection = document.querySelector("#priv-sec");
  const careSection = document.querySelector("#picf");

  if (!workspace || !settingsContent) return;

  /* ----------------------------------------
     FRONTEND DEMO DATA
  ---------------------------------------- */

  const state = {
    twoFactorEnabled: false,
    permissions: {
    notifications: true,
    photos: false
    },
    people: [
      { id: "p1", name: "Maria Florendo", relation: "Mother", access: "manage" },
      { id: "p2", name: "Lito Florendo", relation: "Father", access: "view" }
    ],
    requests: [
      { id: "r1", name: "Ana Reyes", detail: "Wants to connect as caregiver" },
      { id: "r2", name: "Dr. Santos", detail: "Wants to view your medication records" }
    ]
  };

  const escapeHtml = value => {
    const element = document.createElement("span");
    element.textContent = String(value);
    return element.innerHTML;
  };

  /* ----------------------------------------
     SUBPAGE ELEMENT
  ---------------------------------------- */

  const subpage = document.createElement("section");
  subpage.className = "settings-subpage";
  subpage.hidden = true;

  subpage.innerHTML = `
    <div class="settings-subpage-top">
      <button type="button" class="settings-subpage-back">
        <i class="fa-solid fa-arrow-left"></i>
        <span>Go Back</span>
      </button>
    </div>

    <div class="settings-subpage-heading">
      <h1 class="settings-subpage-title"></h1>
      <p class="settings-subpage-description"></p>
    </div>

    <div class="settings-subpage-body"></div>
  `;

  settingsContent.appendChild(subpage);

  const titleElement = subpage.querySelector(".settings-subpage-title");
  const descriptionElement = subpage.querySelector(".settings-subpage-description");
  const bodyElement = subpage.querySelector(".settings-subpage-body");
  const backButton = subpage.querySelector(".settings-subpage-back");

  const originalSections = [
    ...settingsContent.querySelectorAll(":scope > section:not(.settings-subpage)")
  ];

  let currentPage = null;
  const pageHistory = [];
  let lastTrigger = null;

  function showPage(config, trigger = null, saveHistory = true) {
    if (currentPage && saveHistory) {
      pageHistory.push(currentPage);
    }

    if (trigger) lastTrigger = trigger;

    currentPage = config;

    originalSections.forEach(section => {
      section.hidden = true;
    });

    subpage.hidden = false;

    titleElement.textContent = config.title;
    descriptionElement.textContent = config.description || "";
    bodyElement.innerHTML = "";

    config.build(bodyElement);

    backButton.focus();
  }

  function goBack() {
    const previousPage = pageHistory.pop();

    if (previousPage) {
      showPage(previousPage, null, false);
      return;
    }

    closeSubpage();
  }

  function closeSubpage() {
    subpage.hidden = true;

    originalSections.forEach(section => {
      section.hidden = false;
    });

    currentPage = null;
    pageHistory.length = 0;

    if (lastTrigger) {
      lastTrigger.focus();
    }
  }

  backButton.addEventListener("click", goBack);

  function makeRow(title, description, action, icon = "fa-chevron-right") {
    const row = document.createElement("div");
    row.className = "settings-row";

    row.innerHTML = `
      <div class="settings-text-group">
        <h2 class="title">${escapeHtml(title)}</h2>
        <p class="subtitle">${escapeHtml(description)}</p>
      </div>

      <button type="button" class="rs-action-button"
        aria-label="Open ${escapeHtml(title)}">
        <i class="fa-solid ${icon}"></i>
      </button>
    `;

    row.querySelector("button").addEventListener("click", action);
    return row;
  }

  function makeFooterButton(label, className, action, disabled = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener("click", action);
    return button;
  }

  function switchHtml(id, checked, label) {
    return `
      <label class="switch">
        <input type="checkbox" id="${id}" role="switch"
          aria-label="${escapeHtml(label)}" ${checked ? "checked" : ""}>
        <span class="slider"></span>
      </label>
    `;
  }

  /* ----------------------------------------
     POPUP MODAL
     Used for Deactivate and Delete Account
  ---------------------------------------- */

  const modalOverlay = document.createElement("div");
  modalOverlay.className = "settings-modal-overlay";
  modalOverlay.setAttribute("aria-hidden", "true");

  modalOverlay.innerHTML = `
    <div class="settings-modal" role="dialog" aria-modal="true"
      aria-labelledby="settings-modal-title">

      <div class="settings-modal-header">
        <div>
          <h2 id="settings-modal-title"></h2>
          <p id="settings-modal-description"></p>
        </div>

        <button type="button" class="settings-modal-close"
          aria-label="Close">&times;</button>
      </div>

      <div class="settings-modal-body"></div>
      <div class="settings-modal-footer"></div>
    </div>
  `;

  workspace.appendChild(modalOverlay);

  const modalTitle = modalOverlay.querySelector("#settings-modal-title");
  const modalDescription = modalOverlay.querySelector("#settings-modal-description");
  const modalBody = modalOverlay.querySelector(".settings-modal-body");
  const modalFooter = modalOverlay.querySelector(".settings-modal-footer");
  const modalClose = modalOverlay.querySelector(".settings-modal-close");

  let modalTrigger = null;

  function openModal(trigger, config) {
    modalTrigger = trigger;

    modalTitle.textContent = config.title;
    modalDescription.textContent = config.description || "";
    modalBody.innerHTML = "";
    modalFooter.innerHTML = "";

    config.build(modalBody, modalFooter);

    modalOverlay.classList.add("is-open");
    modalOverlay.setAttribute("aria-hidden", "false");

    const firstControl = modalBody.querySelector("input, select, button");
    (firstControl || modalClose).focus();
  }

  function closeModal() {
    modalOverlay.classList.remove("is-open");
    modalOverlay.setAttribute("aria-hidden", "true");

    if (modalTrigger) modalTrigger.focus();
  }

  modalClose.addEventListener("click", closeModal);

  modalOverlay.addEventListener("click", event => {
    if (event.target === modalOverlay) closeModal();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      if (modalOverlay.classList.contains("is-open")) {
        closeModal();
      } else if (!subpage.hidden) {
        closeSubpage();
      }
    }
  });

  function addModalButton(label, className, action, disabled = false) {
    const button = makeFooterButton(label, className, action, disabled);
    modalFooter.appendChild(button);
    return button;
  }

  /* ----------------------------------------
     ACCOUNT ACTION POPUPS
  ---------------------------------------- */

  const accountModals = {
    deactivate: {
    title: "Deactivate Account",
    build(body, footer) {
        body.innerHTML = `
        <p class="settings-modal-note">
            Your account will be temporarily deactivated.
            You won't be able to access your MediSync account
            until you reactivate it.
        </p>

        <div class="settings-field">
            <label for="deactivate-password">
            Confirm your password
            </label>

            <input
            type="password"
            id="deactivate-password"
            autocomplete="current-password"
            placeholder="Enter your current password"
            >

            <p class="settings-field-error" id="deactivate-error"></p>
        </div>
        `;

        addModalButton(
        "Cancel",
        "settings-modal-secondary",
        closeModal
        );

        addModalButton(
        "Deactivate Account",
        "settings-modal-primary is-danger",
        () => {
            const password = body.querySelector("#deactivate-password");
            const error = body.querySelector("#deactivate-error");

            if (!password.value.trim()) {
            error.textContent = "Please enter your password.";
            password.focus();
            return;
            }

            body.innerHTML = `
            <p class="settings-modal-success">
                Account deactivation has been simulated successfully.
            </p>

            <p class="settings-modal-note">
                This is currently a frontend demonstration.
                No account information has actually been changed.
            </p>
            `;

            footer.innerHTML = "";

            addModalButton(
            "Done",
            "settings-modal-primary",
            closeModal
            );
        }
        );
    }
    },

    delete: {
    title: "Delete Account",
    build(body, footer) {
        body.innerHTML = `
        <p class="settings-modal-note">
            This action is permanent and cannot be undone.
            Your account and associated information,
            including medication records, will be deleted.
        </p>

        <div class="settings-field">
            <label for="delete-confirmation">
            Type DELETE to confirm
            </label>

            <input
            type="text"
            id="delete-confirmation"
            autocomplete="off"
            placeholder="Type DELETE"
            >

            <p class="settings-field-error" id="delete-error"></p>
        </div>
        `;

        addModalButton(
        "Cancel",
        "settings-modal-secondary",
        closeModal
        );

        const deleteButton = addModalButton(
        "Delete Account",
        "settings-modal-primary is-danger",
        () => {
            body.innerHTML = `
            <p class="settings-modal-success">
                Account deletion has been simulated successfully.
            </p>

            <p class="settings-modal-note">
                This is currently a frontend demonstration.
                No account information has actually been deleted.
            </p>
            `;

            footer.innerHTML = "";

            addModalButton(
            "Done",
            "settings-modal-primary",
            closeModal
            );
        },
        true
        );

        const confirmation = body.querySelector("#delete-confirmation");
        const error = body.querySelector("#delete-error");

        confirmation.addEventListener("input", () => {
        const valid = confirmation.value === "DELETE";

        deleteButton.disabled = !valid;
        error.textContent = "";
        });
    }
    }
  };

  /* ----------------------------------------
     PRIVACY & SECURITY SUBPAGES
  ---------------------------------------- */

  const privacyPages = {
    "Change Password": {
      title: "Change Password",
      description: "Choose a strong password you don't use elsewhere.",
      build(body) {
        body.innerHTML = `
          <div class="settings-field">
            <label for="pw-current">Current password</label>
            <input type="password" id="pw-current" autocomplete="current-password">
            <p class="settings-field-error" data-error="pw-current"></p>
          </div>

          <div class="settings-field">
            <label for="pw-new">New password</label>
            <input type="password" id="pw-new" autocomplete="new-password">
            <p class="settings-field-error" data-error="pw-new"></p>
          </div>

          <div class="settings-field">
            <label for="pw-confirm">Confirm new password</label>
            <input type="password" id="pw-confirm" autocomplete="new-password">
            <p class="settings-field-error" data-error="pw-confirm"></p>
          </div>

          <div class="settings-subpage-actions"></div>
        `;

        const setError = (id, message) => {
          body.querySelector(`[data-error="${id}"]`).textContent = message;
          body.querySelector(`#${id}`).closest(".settings-field")
            .classList.toggle("has-error", Boolean(message));
        };

        const actions = body.querySelector(".settings-subpage-actions");

        actions.append(
            makeFooterButton("Update Password", "settings-modal-primary", () => {
            const current = body.querySelector("#pw-current").value;
            const next = body.querySelector("#pw-new").value;
            const confirm = body.querySelector("#pw-confirm").value;

            setError("pw-current", current ? "" : "Enter your current password.");
            setError("pw-new", next.length >= 8 ? "" : "Use at least 8 characters.");
            setError("pw-confirm",
              confirm && confirm === next ? "" : "Passwords do not match.");

            if (!current || next.length < 8 || confirm !== next) return;

            body.innerHTML = `
              <p class="settings-modal-success">
                Your password has been updated.
              </p>
            `;
          })
        );
      }
    },

    "Two-Factor Authentication": {
    title: "Two-Factor Authentication",
    description: "Add an extra layer of security to your account.",
    build(body) {
        body.innerHTML = `
        <div class="settings-row">
            <div class="settings-text-group">
            <h2 class="title">Enable email verification</h2>
            <p class="subtitle">Receive a verification code by email when signing in.</p>
            </div>

            <button type="button" class="rs-action-button"
            aria-label="Enable email verification">
            ${switchHtml(
                "tfa-toggle",
                state.twoFactorEnabled,
                "Enable email verification"
            )}
            </button>
        </div>
        `;

        const toggle = body.querySelector("#tfa-toggle");
        const actionButton = body.querySelector(".rs-action-button");

        // Prevent the button from interfering with the switch.
        actionButton.addEventListener("click", event => {
        if (event.target.closest(".switch")) {
            event.stopPropagation();
        }
        });

        toggle.addEventListener("change", () => {
        state.twoFactorEnabled = toggle.checked;
        });
    }
    },

    "Permissions": {
    title: "Permissions",
    description: "Manage what MediSync can access on your device.",
    build(body) {
        const items = [
        {
            key: "notifications",
            title: "Notifications",
            description: "Receive dose reminders and important alerts."
        },
        {
            key: "photos",
            title: "Photos & Files",
            description: "Allow image attachments and file uploads."
        }
        ];

        body.innerHTML = items.map(item => `
        <div class="settings-row">
            <div class="settings-text-group">
            <h2 class="title">${item.title}</h2>
            <p class="subtitle">${item.description}</p>
            </div>

            <button type="button"
            class="rs-action-button"
            aria-label="Toggle ${item.title}">
            <label class="switch">
                <input
                type="checkbox"
                role="switch"
                aria-label="${item.title}"
                ${state.permissions[item.key] ? "checked" : ""}
                >
                <span class="slider"></span>
            </label>
            </button>
        </div>
        `).join("");

        items.forEach(item => {
        const toggle = body.querySelector(
            `.settings-row input[aria-label="${item.title}"]`
        );

        toggle.addEventListener("change", () => {
            state.permissions[item.key] = toggle.checked;
        });
        });
    }
    },

    "Account Management": {
    title: "Account Management",
    description: "Manage the status of your MediSync account.",
    build(body) {
        const deactivateRow = makeRow(
        "Deactivate Account",
        "Temporarily deactivate your account",
        event => openModal(event.currentTarget, accountModals.deactivate),
        "fa-user-slash"
        );

        const deleteRow = makeRow(
        "Delete Account",
        "Permanently delete your account and associated information",
        event => openModal(event.currentTarget, accountModals.delete),
        "fa-trash-can"
        );

        const deactivateButton = deactivateRow.querySelector(".rs-action-button");
        const deleteButton = deleteRow.querySelector(".rs-action-button");

        deactivateButton.innerHTML = `
        <span>Deactivate</span>
        `;

        deleteButton.innerHTML = `
        <span>Delete</span>
        `;

        deleteButton.classList.add("is-danger");

        deleteRow.classList.add("settings-account-delete-row");

        body.append(deactivateRow, deleteRow);
    }
    },
  };

  /* ----------------------------------------
     PEOPLE I CARE FOR SUBPAGES
  ---------------------------------------- */

  const carePages = {
    "Manage profiles": {
      title: "Manage Profiles",
      description: "View and manage the people you care for.",
      build(body) {
        const render = () => {
          if (!state.people.length) {
            body.innerHTML = `<p class="settings-modal-empty">You are not caring for anyone yet.</p>`;
            return;
          }

          body.innerHTML = `
            <ul class="settings-modal-list">
              ${state.people.map(person => `
                <li class="settings-modal-list-item">
                  <div class="settings-modal-person">
                    <i class="fa-solid fa-circle-user"></i>
                    <div>
                      <strong>${escapeHtml(person.name)}</strong>
                      <span>${escapeHtml(person.relation)}</span>
                    </div>
                  </div>

                  <button type="button" class="settings-modal-link-button"
                    data-remove="${person.id}">Remove</button>
                </li>
              `).join("")}
            </ul>
          `;

          body.querySelectorAll("[data-remove]").forEach(button => {
            button.addEventListener("click", () => {
              state.people = state.people.filter(person =>
                person.id !== button.dataset.remove);
              render();
            });
          });
        };

        render();
      }
    },

    "Connection requests": {
      title: "Connection Requests",
      description: "Manage requests to connect with other users.",
      build(body) {
        const render = () => {
          if (!state.requests.length) {
            body.innerHTML = `<p class="settings-modal-empty">No pending requests.</p>`;
            return;
          }

          body.innerHTML = `
            <ul class="settings-modal-list">
              ${state.requests.map(request => `
                <li class="settings-modal-list-item">
                  <div class="settings-modal-person">
                    <i class="fa-solid fa-circle-user"></i>
                    <div>
                      <strong>${escapeHtml(request.name)}</strong>
                      <span>${escapeHtml(request.detail)}</span>
                    </div>
                  </div>

                  <div class="settings-modal-inline-actions">
                    <button type="button" data-decline="${request.id}">Decline</button>
                    <button type="button" class="is-accept"
                      data-accept="${request.id}">Accept</button>
                  </div>
                </li>
              `).join("")}
            </ul>
          `;

          body.querySelectorAll("[data-decline]").forEach(button => {
            button.addEventListener("click", () => {
              state.requests = state.requests.filter(request =>
                request.id !== button.dataset.decline);
              render();
            });
          });

          body.querySelectorAll("[data-accept]").forEach(button => {
            button.addEventListener("click", () => {
              const request = state.requests.find(item =>
                item.id === button.dataset.accept);

              if (request) {
                state.people.push({
                  id: `p-${request.id}`,
                  name: request.name,
                  relation: "Connected user",
                  access: "view"
                });
              }

              state.requests = state.requests.filter(request =>
                request.id !== button.dataset.accept);
              render();
            });
          });
        };

        render();
      }
    },

    "Access permissions": {
      title: "Access Permissions",
      description: "Choose who can view and manage medication records.",
      build(body) {
        if (!state.people.length) {
          body.innerHTML = `<p class="settings-modal-empty">No connected people yet.</p>`;
          return;
        }

        body.innerHTML = `
          <ul class="settings-modal-list">
            ${state.people.map(person => `
              <li class="settings-modal-list-item">
                <div class="settings-modal-person">
                  <i class="fa-solid fa-circle-user"></i>
                  <div>
                    <strong>${escapeHtml(person.name)}</strong>
                    <span>${escapeHtml(person.relation)}</span>
                  </div>
                </div>

                <select class="settings-modal-select"
                  data-access="${person.id}"
                  aria-label="Access level for ${escapeHtml(person.name)}">
                  <option value="none" ${person.access === "none" ? "selected" : ""}>No access</option>
                  <option value="view" ${person.access === "view" ? "selected" : ""}>View only</option>
                  <option value="manage" ${person.access === "manage" ? "selected" : ""}>View &amp; manage</option>
                </select>
              </li>
            `).join("")}
          </ul>
        `;

        body.querySelectorAll("[data-access]").forEach(select => {
          select.addEventListener("change", () => {
            const person = state.people.find(item =>
              item.id === select.dataset.access);

            if (person) person.access = select.value;
          });
        });
      }
    }
  };

  /* ----------------------------------------
     CONNECT SETTINGS ROWS TO SUBPAGES
  ---------------------------------------- */

  function bindSection(section, pageMap) {
    if (!section) return;

    section.querySelectorAll(":scope > .settings-row").forEach(row => {
      const label = row.querySelector(".settings-text-group .title")
        ?.textContent.trim();

      const button = row.querySelector(".rs-action-button");
      const config = pageMap[label];

      if (!button || !config) return;

      button.type = "button";
      button.setAttribute("aria-label", `Open ${label}`);

      button.addEventListener("click", () => {
        showPage(config, button);
      });
    });
  }

  bindSection(privacySection, privacyPages);
  bindSection(careSection, carePages);
});