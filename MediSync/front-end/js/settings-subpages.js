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

    accessDefaults: {
      medication: "manage",
      schedule: "view",
      reports: "view",
      exportReports: false
    },

    permissions: {
      notifications: true,
      photos: false
    },

    people: [
      {
        id: "p1",
        name: "Maria Florendo",
        nickname: "",
        relation: "Mother",
        email: "maria@example.com",
        access: "manage",
        status: "connected",
        source: "request"
      },
      {
        id: "p2",
        name: "Lito Florendo",
        nickname: "",
        relation: "Father",
        email: "lito@example.com",
        access: "view",
        status: "connected",
        source: "request"
      }
    ],

    incomingRequests: [
      {
        id: "r1",
        name: "Ana Reyes",
        email: "ana@example.com",
        relation: "Patient",
        detail: "Wants to be looked after by you"
      },
      {
        id: "r2",
        name: "Dr. Santos",
        email: "santos@example.com",
        relation: "Healthcare provider",
        detail: "Wants to look after your medication"
      }
    ],

    outgoingRequests: []
  };

  /* ----------------------------------------
     SHARED CONNECTIONS + PERMISSIONS

     The demo arrays above are replaced with the shared store data
     so the profile switcher, notifications and every permission
     check on the other pages use exactly what is configured here.
  ---------------------------------------- */

  const Store = window.MediSync;
  const care = Store.getCare();

  state.accessDefaults = care.accessDefaults;
  state.people = care.people;
  state.incomingRequests = care.incomingRequests;
  state.outgoingRequests = care.outgoingRequests;

  const careSnapshot = () => JSON.stringify([
    state.accessDefaults, state.people, state.incomingRequests, state.outgoingRequests
  ]);

  let lastCareSnapshot = careSnapshot();

  // The settings screens reassign these arrays in many places, so changes are
  // detected after each interaction and saved once (instead of at every site).
  function persistCareIfChanged() {
    const snapshot = careSnapshot();

    if (snapshot === lastCareSnapshot) return;

    lastCareSnapshot = snapshot;

    care.accessDefaults = state.accessDefaults;
    care.people = state.people;
    care.incomingRequests = state.incomingRequests;
    care.outgoingRequests = state.outgoingRequests;

    Store.save();
    Store.emit("medisync:datachange", { reason: "care" });
  }

  ["click", "change", "input", "keyup"].forEach(type => {
    document.addEventListener(type, () => setTimeout(persistCareIfChanged, 0), true);
  });

  const escapeHtml = value => {
    const element = document.createElement("span");
    element.textContent = String(value);
    return element.innerHTML;
  };

  /* ----------------------------------------
     PROFILE DISPLAY NAME
  ---------------------------------------- */

  function getDisplayName(person) {
    return person.nickname?.trim() || person.name;
  }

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

    accountAccessVerified = false;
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
     Used for account and profile actions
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

    // Reset any previous processing state.
    modalClose.hidden = false;
    modalOverlay.classList.remove("is-processing");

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
  if (modalOverlay.classList.contains("is-processing")) return;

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

  let accountAccessVerified = false;

function finishAccountRequest(body, footer, requestType) {
  // Frontend placeholder for the future admin request API.
  console.log(`Account ${requestType} request submitted.`);

  // Update the modal header.
  modalTitle.textContent = "Request Submitted";
  modalDescription.textContent = "";

  // Display the request confirmation screen.
  body.innerHTML = `
    <div class="account-request-processing" role="status" aria-live="polite">

      <div class="account-request-processing-icon">
        <i class="fa-solid fa-check"></i>
      </div>

      <h3>Your account request is now being processed.</h3>

      <p>Thank you for using MediSync.</p>

      <div class="account-request-logout-note">
        <i class="fa-solid fa-circle-info"></i>
        <span>You will be redirected to the login page shortly.</span>
      </div>

    </div>
  `;

  footer.innerHTML = "";

  // Hide the close button and prevent accidental dismissal.
  modalClose.hidden = true;
  modalOverlay.classList.add("is-processing");

  // Frontend demonstration of automatic logout.
  // Replace this with actual session clearing and logout API later.
  setTimeout(() => {
    Store.endSession();
    window.location.replace("index.html");
  }, 5000);
}

  const accountModals = {
    deactivate: {
      title: "Deactivate Account",
      description: "Request temporary account deactivation.",

      build(body, footer) {
        body.innerHTML = `
          <p class="settings-modal-note">
            Your account will be temporarily deactivated once
            your request has been reviewed and approved by
            the MediSync administrator.
          </p>

          <p class="settings-modal-note">
            You may not be able to access your account
            while the request is being processed.
          </p>
        `;

        addModalButton(
          "Cancel",
          "settings-modal-secondary",
          closeModal
        );

        addModalButton(
          "Submit Request",
          "settings-modal-primary is-danger",
          () => finishAccountRequest(body, footer, "deactivation")
        );
      }
    },

    delete: {
      title: "Delete Account",
      description: "Request permanent account deletion.",

      build(body, footer) {
        body.innerHTML = `
          <p class="settings-modal-note">
            Your account and associated information may be
            permanently deleted once your request has been
            reviewed and approved by the MediSync administrator.
          </p>

          <div class="settings-field delete-reason-field">
            <label for="delete-reason">
              Why are you deleting your account?
            </label>

            <select id="delete-reason">
              
              <option value="I no longer need MediSync.">
                I no longer need MediSync.
              </option>
              <option value="I found another application.">
                I found another application.
              </option>
              <option value="The application is difficult to use.">
                The application is difficult to use.
              </option>
              <option value="Technical issues or bugs.">
                I'm experiencing technical issues or bugs.
              </option>
              <option value="Privacy or data security concerns.">
                Privacy or data security concerns.
              </option>
              <option value="I don't use the application frequently.">
                I don't use the application frequently.
              </option>
              <option value="Other">Other</option>
            </select>

            <div class="delete-other-reason" hidden>
              <label for="delete-other-text">
                Tell us your reason
                <span>(Optional)</span>
              </label>

              <textarea
                id="delete-other-text"
                rows="3"
                placeholder="Write your reason here..."
              ></textarea>
            </div>
          </div>

          <div class="settings-field delete-confirmation-field">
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

        const reasonSelect = body.querySelector("#delete-reason");
        const otherReason = body.querySelector(".delete-other-reason");
        const confirmation = body.querySelector("#delete-confirmation");
        const error = body.querySelector("#delete-error");

        reasonSelect.addEventListener("change", () => {
          otherReason.hidden = reasonSelect.value !== "Other";
        });

        addModalButton(
          "Cancel",
          "settings-modal-secondary",
          closeModal
        );

        const deleteButton = addModalButton(
          "Submit Request",
          "settings-modal-primary is-danger",
          () => {
            const selectedReason = reasonSelect.value;
            const customReason = body.querySelector("#delete-other-text").value.trim();

            // A reason is optional, even when "Other" is selected.
            const deletionReason = selectedReason === "Other"
              ? customReason
              : selectedReason;

            // Placeholder for future backend submission.
            console.log("Deletion request reason:", deletionReason);

            finishAccountRequest(body, footer, "deletion");
          },
          true
        );

        confirmation.addEventListener("input", () => {
          const isConfirmed = confirmation.value === "DELETE";

          deleteButton.disabled = !isConfirmed;
          error.textContent = isConfirmed
            ? ""
            : "Please type DELETE exactly as shown.";
        });
      }
    }
  };

  /* ----------------------------------------
     ACCOUNT ACCESS VERIFICATION
  ---------------------------------------- */

  const accountAccessModal = {
    title: "Verify Your Identity",
    description: "Enter your current password to access Account Management.",

    build(body, footer) {
      body.innerHTML = `
        <form class="account-password-form" id="account-access-form">
          <div class="settings-field">
            <label for="account-access-password">
              Current Password
            </label>

            <div class="account-password-field">
              <input
                type="password"
                id="account-access-password"
                name="currentPassword"
                autocomplete="current-password"
                placeholder="Enter your current password"
                required
              >

              <button type="button"
                class="account-password-toggle"
                aria-label="Show password">
                <i class="fa-solid fa-eye"></i>
              </button>
            </div>

            <p class="settings-field-error" id="account-access-error"></p>
          </div>
        </form>
      `;

      const form = body.querySelector("#account-access-form");
      const password = body.querySelector("#account-access-password");
      const error = body.querySelector("#account-access-error");
      const toggle = body.querySelector(".account-password-toggle");
      const icon = toggle.querySelector("i");

      toggle.addEventListener("click", () => {
        const isPassword = password.type === "password";

        password.type = isPassword ? "text" : "password";
        icon.className = isPassword
          ? "fa-solid fa-eye-slash"
          : "fa-solid fa-eye";

        toggle.setAttribute(
          "aria-label",
          isPassword ? "Hide password" : "Show password"
        );

        password.focus();
      });

      form.addEventListener("submit", event => {
        event.preventDefault();

        error.textContent = "";

        if (!form.reportValidity()) return;

        // Frontend placeholder: any non-empty password passes.
        // Replace this with backend password verification later.
        accountAccessVerified = true;

        closeModal();

        showPage(
          privacyPages["Account Management"],
          modalTrigger
        );
      });

      addModalButton(
        "Cancel",
        "settings-modal-secondary",
        closeModal
      );

      addModalButton(
        "Continue",
        "settings-modal-primary",
        () => {
          // Uses native form validation and also supports Enter.
          form.requestSubmit();
        }
      );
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
            <div class="account-password-field">
              <input type="password" id="pw-current" autocomplete="current-password">

              <button type="button" class="account-password-toggle"
                aria-label="Show password">
                <i class="fa-solid fa-eye"></i>
              </button>
            </div>
            <p class="settings-field-error" data-error="pw-current"></p>
          </div>

          <div class="settings-field">
            <label for="pw-new">New password</label>
            <div class="account-password-field">
              <input type="password" id="pw-new" autocomplete="new-password">

              <button type="button" class="account-password-toggle"
                aria-label="Show password">
                <i class="fa-solid fa-eye"></i>
              </button>
            </div>
            <p class="settings-field-error" data-error="pw-new"></p>
          </div>

          <div class="settings-field">
            <label for="pw-confirm">Confirm new password</label>
            <div class="account-password-field">
              <input type="password" id="pw-confirm" autocomplete="new-password">

              <button type="button" class="account-password-toggle"
                aria-label="Show password">
                <i class="fa-solid fa-eye"></i>
              </button>
            </div>
            <p class="settings-field-error" data-error="pw-confirm"></p>
          </div>

          <div class="settings-subpage-actions"></div>
        `;

        // Show / hide each password field.
        body.querySelectorAll(".account-password-toggle").forEach(toggle => {
          const input = toggle.parentElement.querySelector("input");

          toggle.addEventListener("click", () => {
            const hidden = input.type === "password";

            input.type = hidden ? "text" : "password";
            toggle.querySelector("i").className = hidden
              ? "fa-solid fa-eye-slash"
              : "fa-solid fa-eye";
            toggle.setAttribute("aria-label", hidden ? "Hide password" : "Show password");

            input.focus();
          });
        });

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

            setError(
              "pw-current",
              current ? "" : "Enter your current password."
            );

            setError(
              "pw-new",
              next.length >= 8 ? "" : "Use at least 8 characters."
            );

            setError(
              "pw-confirm",
              confirm && confirm === next ? "" : "Passwords do not match."
            );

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
              <p class="subtitle">
                Receive a verification code by email when signing in.
              </p>
            </div>

            <button type="button"
              class="rs-action-button rs-action-button--switch"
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
              class="rs-action-button rs-action-button--switch"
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
          "Request temporary deactivation of your account",
          event => openModal(event.currentTarget, accountModals.deactivate),
          "fa-user-slash"
        );

        const deleteRow = makeRow(
          "Delete Account",
          "Request permanent deletion of your account and associated information",
          event => openModal(event.currentTarget, accountModals.delete),
          "fa-trash-can"
        );

        const deactivateButton = deactivateRow.querySelector(".rs-action-button");
        const deleteButton = deleteRow.querySelector(".rs-action-button");

        deactivateButton.classList.add("rs-action-button--account");
        deactivateButton.innerHTML = `<span>Deactivate</span>`;

        deleteButton.classList.add("rs-action-button--account", "is-danger");
        deleteButton.innerHTML = `<span>Delete</span>`;

        deleteRow.classList.add("settings-account-delete-row");

        body.append(deactivateRow, deleteRow);
      }
    }
  };

  /* ----------------------------------------
     PEOPLE I CARE FOR SUBPAGES
  ---------------------------------------- */

  function profileBodyBuilder(person) {
    return profileBody => {
      profileBody.innerHTML = `
        <div class="settings-profile-detail">

          <div class="settings-profile-detail-header">
            <div class="settings-profile-large-avatar">
              <i class="fa-solid fa-circle-user"></i>
            </div>

            <div>
              <h2>${escapeHtml(person.name)}</h2>
              <p>${escapeHtml(person.relation)}</p>
              <span class="settings-profile-status">
                ● Connected
              </span>
            </div>
          </div>

          <div class="settings-profile-information-box">
            <h3>Personal Information</h3>

            <div class="settings-profile-info-row">
              <span>Full Name</span>
              <strong>${escapeHtml(person.name)}</strong>
            </div>

            <div class="settings-profile-info-row">
              <span>Relationship</span>
              <strong>${escapeHtml(person.relation)}</strong>
            </div>

            <div class="settings-profile-info-row">
              <span>Email Address</span>
              <strong>${escapeHtml(person.email || "Not provided")}</strong>
            </div>
          </div>
        </div>
      `;
    };
  }

  /* ----------------------------------------
     PROFILE DETAILS BUILDER
  ---------------------------------------- */

  function buildProfileDetails(profileBody, person) {
    const isDisconnected = person.status === "disconnected";
    const isNotConnected = person.status === "not-connected";

    const displayName = getDisplayName(person);

    profileBody.innerHTML = `
      <div class="settings-profile-detail">

        <div class="settings-profile-detail-header">

          <div class="settings-profile-large-avatar">
            <i class="fa-solid fa-circle-user"></i>
          </div>

          <div>
            <h2>${escapeHtml(displayName)}</h2>

            <p>${escapeHtml(person.relation || "No relationship specified")}</p>

            <span class="settings-profile-status
              ${isDisconnected ? "is-disconnected" :
                isNotConnected ? "is-not-connected" : ""}">

              ${isDisconnected ? "● Disconnected" :
                isNotConnected ? "Not Connected" : "● Connected"}

            </span>
          </div>

        </div>

        <div class="settings-profile-information-box">

          <h3>Personal Information</h3>

          <div class="settings-profile-info-row">
            <span>Full Name</span>
            <strong>${escapeHtml(person.name)}</strong>
          </div>

          <div class="settings-profile-info-row">
            <span>Email Address</span>
            <strong>${escapeHtml(person.email || "Not provided")}</strong>
          </div>

          <div class="settings-profile-info-row">
            <span>Relationship</span>
            <strong>${escapeHtml(person.relation || "Not specified")}</strong>
          </div>

          <div class="settings-profile-info-row">
            <span>Nickname</span>
            <strong>${escapeHtml(person.nickname || "Not set")}</strong>
          </div>

        </div>

        <div class="settings-profile-detail-actions">

          ${!isDisconnected ? `
            <button
              type="button"
              class="settings-modal-primary"
              id="edit-profile">

              <i class="fa-solid fa-pen"></i>
              Edit Profile

            </button>
          ` : ""}

          <button
            type="button"
            class="settings-modal-secondary"
            id="${isNotConnected ? "remove-profile" :
                  isDisconnected ? "remove-profile" : "disconnect-profile"}">

            <i class="fa-solid fa-${isNotConnected || isDisconnected
              ? "trash-can" : "link-slash"}"></i>

            ${isNotConnected || isDisconnected
              ? "Remove Profile" : "Disconnect Profile"}

          </button>

        </div>

      </div>
    `;

    // EDIT PROFILE
    const editButton = profileBody.querySelector("#edit-profile");

    if (editButton) {
      editButton.addEventListener("click", () => {
        showPage({

          title: "Edit Profile",
          description: "Customize how this person appears in your profiles.",

          build(editBody) {
            editBody.innerHTML = `
              <div class="settings-field">
                <label>Full Name</label>
                <input type="text"
                  value="${escapeHtml(person.name)}"
                  disabled>
              </div>

              <div class="settings-field">
                <label>Email Address</label>
                <input type="email"
                  value="${escapeHtml(person.email || "")}"
                  disabled>
              </div>

              <div class="settings-field">
                <label for="edit-profile-relation">Relationship</label>
                <input
                  type="text"
                  id="edit-profile-relation"
                  value="${escapeHtml(person.relation || "")}"
                  placeholder="e.g. Mother, Father">
              </div>

              <div class="settings-field">
                <label for="edit-profile-nickname">Nickname</label>
                <input
                  type="text"
                  id="edit-profile-nickname"
                  value="${escapeHtml(person.nickname || "")}"
                  placeholder="Enter a nickname">
              </div>

              <div class="settings-subpage-actions"></div>
            `;

            const actions = editBody.querySelector(
              ".settings-subpage-actions"
            );

            actions.append(
              makeFooterButton(
                "Save Changes",
                "settings-modal-primary",
                () => {
                  const relation = editBody.querySelector(
                    "#edit-profile-relation"
                  ).value.trim();

                  const nickname = editBody.querySelector(
                    "#edit-profile-nickname"
                  ).value.trim();

                  if (!relation) {
                    editBody.querySelector(
                      "#edit-profile-relation"
                    ).focus();

                    return;
                  }

                  person.relation = relation;
                  person.nickname = nickname;

                  pageHistory.pop();

                  showPage({
                    title: getDisplayName(person),
                    description: "Profile information and details.",
                    build: profileBody => {
                      buildProfileDetails(profileBody, person);
                    }
                  }, null, false);
                }
              )
            );
          }

        }, null);
      });
    }

    // DISCONNECT PROFILE
    const disconnectButton = profileBody.querySelector(
      "#disconnect-profile"
    );

    if (disconnectButton) {
      disconnectButton.addEventListener("click", event => {
        openModal(event.currentTarget, {

          title: "Disconnect Profile",
          description: "Are you sure you want to disconnect this profile?",

          build(modalBody) {
            modalBody.innerHTML = `
              <p class="settings-modal-note">
                Disconnecting will end the connection between you
                and ${escapeHtml(person.name)}.

                The profile will remain in your Manage Profiles
                as an archived record.
              </p>
            `;

            addModalButton(
              "Cancel",
              "settings-modal-secondary",
              closeModal
            );

            addModalButton(
              "Disconnect Profile",
              "settings-modal-primary is-danger",
              () => {
                person.status = "disconnected";

                closeModal();

                pageHistory.length = 0;

                showPage(carePages["Manage profiles"], null, false);
              }
            );
          }

        });
      });
    }

    // REMOVE PROFILE
    const removeButton = profileBody.querySelector("#remove-profile");

    if (removeButton) {
      removeButton.addEventListener("click", event => {
        openModal(event.currentTarget, {

          title: "Remove Profile",
          description: "Permanently remove this profile from your list.",

          build(modalBody) {
            modalBody.innerHTML = `
              <p class="settings-modal-note">
                Are you sure you want to permanently remove
                ${escapeHtml(person.name)} from your Manage Profiles list?
              </p>
            `;

            addModalButton(
              "Cancel",
              "settings-modal-secondary",
              closeModal
            );

            addModalButton(
              "Remove Profile",
              "settings-modal-primary is-danger",
              () => {
                state.people = state.people.filter(item =>
                  item.id !== person.id
                );

                closeModal();

                pageHistory.length = 0;

                showPage(carePages["Manage profiles"], null, false);
              }
            );
          }

        });
      });
    }
  }

  /* ----------------------------------------
     PEOPLE I CARE FOR PAGE CONFIGURATIONS
  ---------------------------------------- */

  const carePages = {
    "Manage profiles": {
      title: "Manage Profiles",
      description: "View and manage the people you care for.",

      build(body) {
        const render = () => {
          const connectedPeople = state.people.filter(
            person => person.status === "connected"
          );

          const disconnectedPeople = state.people.filter(
            person => person.status === "disconnected"
          );

          if (!state.people.length) {
            body.innerHTML = `
              <div class="settings-empty-state">
                <i class="fa-solid fa-users"></i>
                <h2>No Profiles Yet</h2>
                <p>
                  Add someone you care for or connect with another
                  MediSync user to get started.
                </p>

                <div class="settings-empty-actions">
                  <button type="button"
                    class="settings-modal-primary"
                    id="make-connection">
                    <i class="fa-solid fa-user-plus"></i>
                    Make a Connection
                  </button>

                  <button type="button"
                    class="settings-modal-secondary"
                    id="create-profile">
                    <i class="fa-solid fa-user-plus"></i>
                    Create a Profile
                  </button>
                </div>
              </div>
            `;

            body.querySelector("#make-connection")
              .addEventListener("click", () => {
                showPage(carePages["Send Connection Request"]);
              });

            body.querySelector("#create-profile")
              .addEventListener("click", () => {
                showPage(carePages["Create Profile"]);
              });

            return;
          }

          body.innerHTML = `
            <div class="settings-profile-list">

              ${state.people.map(person => `
                <article class="settings-profile-card">

                  <div class="settings-profile-information">

                    <div class="settings-profile-avatar">
                      <i class="fa-solid fa-circle-user"></i>
                    </div>

                    <div class="settings-profile-details">
                      <h2>
                        ${escapeHtml(getDisplayName(person))}
                      </h2>

                      <p class="settings-profile-status
                        ${person.status === "disconnected"
                          ? "is-disconnected"
                          : person.status === "not-connected"
                            ? "is-not-connected" : ""}">

                        <span>●</span>

                        ${person.status === "disconnected"
                          ? "Disconnected"
                          : person.status === "not-connected"
                            ? "Not Connected"
                            : "Connected"}
                      </p>
                    </div>

                  </div>

                  <div class="settings-profile-actions">

                    <button
                      type="button"
                      class="settings-profile-view"
                      data-view="${person.id}">

                      View Profile
                      <i class="fa-solid fa-chevron-right"></i>

                    </button>

                  </div>

                </article>
              `).join("")}

            </div>

            <div class="settings-profile-list-actions">

              <button type="button"
                class="settings-modal-primary"
                id="make-connection">

                <i class="fa-solid fa-user-plus"></i>
                Make a Connection

              </button>

              <button type="button"
                class="settings-modal-secondary"
                id="create-profile">

                <i class="fa-solid fa-user-plus"></i>
                Create a Profile

              </button>

            </div>
          `;

          body.querySelector("#make-connection")
            .addEventListener("click", () => {
              showPage(carePages["Send Connection Request"]);
            });

          body.querySelector("#create-profile")
            .addEventListener("click", () => {
              showPage(carePages["Create Profile"]);
            });

          body.querySelectorAll("[data-view]").forEach(button => {
            button.addEventListener("click", () => {
              const person = state.people.find(item =>
                item.id === button.dataset.view
              );

              if (!person) return;

              showPage({
                title: getDisplayName(person),
                description: "Profile information and details.",

                build(profileBody) {
                  buildProfileDetails(profileBody, person);
                }

              }, button);
            });
          });
        };

        render();
      }
    },

    "Create Profile": {
      title: "Create Profile",
      description: "Create a profile for someone you care for who doesn't have a MediSync account.",

      build(body) {
        body.innerHTML = `
          <div class="settings-field">
            <label for="create-profile-name">Full Name</label>
            <input
              type="text"
              id="create-profile-name"
              placeholder="Enter their full name"
            >
            <p class="settings-field-error" id="create-profile-name-error"></p>
          </div>

          <div class="settings-field">
            <label for="create-profile-relation">Relationship</label>
            <input
              type="text"
              id="create-profile-relation"
              placeholder="e.g. Mother, Father, Grandparent"
            >
            <p class="settings-field-error" id="create-profile-relation-error"></p>
          </div>

          <div class="settings-field">
            <label for="create-profile-nickname">
              Nickname <span>(Optional)</span>
            </label>
            <input
              type="text"
              id="create-profile-nickname"
              placeholder="Enter a nickname"
            >
          </div>

          <div class="settings-field">
            <label for="create-profile-email">
              Email Address <span>(Optional)</span>
            </label>
            <input
              type="email"
              id="create-profile-email"
              placeholder="Enter their email address"
            >
          </div>

          <div class="settings-subpage-actions"></div>
        `;

        const actions = body.querySelector(".settings-subpage-actions");

        actions.append(
          makeFooterButton(
            "Create Profile",
            "settings-modal-primary",
            () => {
              const name = body.querySelector("#create-profile-name").value.trim();
              const relation = body.querySelector("#create-profile-relation").value.trim();
              const nickname = body.querySelector("#create-profile-nickname").value.trim();
              const email = body.querySelector("#create-profile-email").value.trim();

              const nameError = body.querySelector("#create-profile-name-error");
              const relationError = body.querySelector("#create-profile-relation-error");

              nameError.textContent = "";
              relationError.textContent = "";

              if (!name) {
                nameError.textContent = "Please enter their full name.";
                return;
              }

              if (!relation) {
                relationError.textContent = "Please specify your relationship.";
                return;
              }

              if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                body.querySelector("#create-profile-email").focus();
                return;
              }

              const newPerson = {
                id: `p-${Date.now()}`,
                name,
                nickname,
                relation,
                email,
                access: "none",
                status: "not-connected",
                source: "created"
              };

              state.people.push(newPerson);

              const manageProfiles = carePages["Manage profiles"];

              showPage(manageProfiles, null, false);
              pageHistory.length = 0;
            }
          )
        );
      }
    },

    "Send Connection Request": {
      title: "Make a Connection",
      description: "Send an invitation to another MediSync user.",

      build(body) {
        body.innerHTML = `
          <div class="settings-field">
            <label for="connection-email">Email Address</label>

            <input
              type="email"
              id="connection-email"
              placeholder="Enter their registered email"
            >

            <p class="settings-field-error" id="connection-email-error"></p>
          </div>

          <div class="settings-field">
            <label for="connection-direction">Connection Type</label>

            <select id="connection-direction">
              <option value="caregiver">
                I want to look after this person
              </option>
              <option value="patient">
                I want this person to look after me
              </option>
            </select>

            <p class="settings-field-error" id="connection-direction-error"></p>
          </div>

          <div class="settings-field">
            <label for="connection-relation">Relationship</label>

            <input
              type="text"
              id="connection-relation"
              placeholder="e.g. Mother, Father, Child"
            >

            <p class="settings-field-error" id="connection-relation-error"></p>
          </div>

          <div class="settings-subpage-actions"></div>
        `;

        const actions = body.querySelector(".settings-subpage-actions");

        actions.append(
          makeFooterButton(
            "Send Request",
            "settings-modal-primary",
            () => {
              const email = body.querySelector("#connection-email")
                .value.trim().toLowerCase();

              const direction = body.querySelector("#connection-direction")
                .value;

              const relation = body.querySelector("#connection-relation")
                .value.trim();

              const emailError = body.querySelector("#connection-email-error");
              const directionError = body.querySelector("#connection-direction-error");
              const relationError = body.querySelector("#connection-relation-error");

              emailError.textContent = "";
              directionError.textContent = "";
              relationError.textContent = "";

              let valid = true;

              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                emailError.textContent = "Enter a valid email address.";
                valid = false;
              }

              if (!direction) {
                directionError.textContent = "Select a connection type.";
                valid = false;
              }

              if (!relation) {
                relationError.textContent = "Enter your relationship.";
                valid = false;
              }

              if (!valid) return;

              const duplicate = state.outgoingRequests.some(request =>
                request.email.toLowerCase() === email
              );

              if (duplicate) {
                emailError.textContent = "You already sent a request to this email.";
                return;
              }

              state.outgoingRequests.push({
                id: `out-${Date.now()}`,
                email,
                direction,
                relation,
                status: "pending",
                detail: direction === "caregiver"
                  ? "You want to look after this person"
                  : "You want this person to look after you"
              });

              showPage(carePages["Connection requests"], null, false);
              pageHistory.length = 0;
            }
          )
        );
      }
    },

    "Connection requests": {
      title: "Connection Requests",
      description: "Manage invitations and connection requests.",

      build(body) {
        const render = () => {
          body.innerHTML = `
            <div class="settings-request-section">

              <div class="settings-request-heading">
                <h2>Incoming Requests</h2>
              </div>

              ${
                state.incomingRequests.length
                  ? `
                    <ul class="settings-modal-list">

                      ${state.incomingRequests.map(request => `
                        <li class="settings-modal-list-item">

                          <div class="settings-modal-person">
                            <i class="fa-solid fa-circle-user"></i>

                            <div>
                              <strong>${escapeHtml(request.name)}</strong>
                              <span>${escapeHtml(request.email || "")}</span>
                              <span>${escapeHtml(request.detail || request.relation || "")}</span>
                            </div>
                          </div>

                          <div class="settings-modal-inline-actions">

                            <button
                              type="button"
                              data-decline="${request.id}">
                              Decline
                            </button>

                            <button
                              type="button"
                              class="is-accept"
                              data-accept="${request.id}">
                              Accept
                            </button>

                          </div>

                        </li>
                      `).join("")}

                    </ul>
                  `
                  : `<p class="settings-modal-empty">
                      <i class="fa-solid fa-circle-info"></i>
                      No incoming requests.
                    </p>`
              }

            </div>

            <div class="settings-request-section">

              <div class="settings-request-heading">
                <h2>Outgoing Requests</h2>
              </div>

              ${
                state.outgoingRequests.length
                  ? `
                    <ul class="settings-modal-list">

                      ${state.outgoingRequests.map(request => `
                        <li class="settings-modal-list-item">

                          <div class="settings-modal-person">
                            <i class="fa-solid fa-circle-user"></i>

                            <div>
                              <strong>${escapeHtml(request.email)}</strong>
                              <span>${escapeHtml(request.detail)}</span>
                              <span class="settings-request-pending">
                                Pending
                              </span>
                            </div>
                          </div>

                          <div class="settings-modal-inline-actions">

                            <button
                              type="button"
                              data-cancel="${request.id}">
                              Cancel Request
                            </button>

                          </div>

                        </li>
                      `).join("")}

                    </ul>
                  `
                  : `<p class="settings-modal-empty">
                      <i class="fa-solid fa-circle-info"></i>
                      You haven't sent any requests yet.
                    </p>`
              }

            </div>

            <div class="settings-subpage-actions">

              <button
                type="button"
                class="settings-modal-primary"
                id="new-connection-request">

                <i class="fa-solid fa-user-plus"></i>
                Make a Connection

              </button>

            </div>
          `;

          // ACCEPT INCOMING REQUEST
          body.querySelectorAll("[data-accept]").forEach(button => {
            button.addEventListener("click", () => {
              const request = state.incomingRequests.find(item =>
                item.id === button.dataset.accept
              );

              if (!request) return;

              state.people.push({
                id: `p-${request.id}`,
                name: request.name,
                nickname: "",
                relation: request.relation || "Connected user",
                email: request.email || "",
                access: "view",
                status: "connected",
                source: "request"
              });

              state.incomingRequests = state.incomingRequests.filter(item =>
                item.id !== request.id
              );

              render();
            });
          });

          // DECLINE INCOMING REQUEST
          body.querySelectorAll("[data-decline]").forEach(button => {
            button.addEventListener("click", () => {
              state.incomingRequests = state.incomingRequests.filter(item =>
                item.id !== button.dataset.decline
              );

              render();
            });
          });

          // CANCEL OUTGOING REQUEST
          body.querySelectorAll("[data-cancel]").forEach(button => {
            button.addEventListener("click", () => {
              state.outgoingRequests = state.outgoingRequests.filter(item =>
                item.id !== button.dataset.cancel
              );

              render();
            });
          });

          // CREATE NEW REQUEST
          body.querySelector("#new-connection-request")
            .addEventListener("click", () => {
              showPage(carePages["Send Connection Request"]);
            });
        };

        render();
      }
    },

    "Access permissions": {
      title: "Access Permissions",
      description: "Set default access for everyone connected and customize permissions for individual people.",

      build(body) {
        const permissionGroups = [
          {
            key: "medication",
            title: "Medication Management",
            description: "Add or edit medications, manage stock, and activate or deactivate medications."
          },
          {
            key: "schedule",
            title: "Schedule & Dose Tracking",
            description: "View schedules and record doses as taken, skipped, or missed."
          },
          {
            key: "reports",
            title: "Reports & Analytics",
            description: "View adherence reports, summaries, and medication analytics."
          }
        ];

        const connectedPeople = () => state.people.filter(person =>
          person.status === "connected"
        );

        const permissionLabel = value => ({
          manage: "Manage",
          view: "View only",
          disabled: "No access",
          inherit: "Use default"
        }[value] || "View only");

        const permissionOptions = (value, includeInherit = false) => `
          ${includeInherit ? `<option value="inherit" ${value === "inherit" ? "selected" : ""}>Use default</option>` : ""}
          <option value="manage" ${value === "manage" ? "selected" : ""}>Manage</option>
          <option value="view" ${value === "view" ? "selected" : ""}>View only</option>
          <option value="disabled" ${value === "disabled" ? "selected" : ""}>No access</option>
        `;

        const ensureOverrides = person => {
          if (!person.permissionOverrides) person.permissionOverrides = {};
          return person.permissionOverrides;
        };

        const renderOverview = () => {
          body.innerHTML = `
            <div class="settings-access-page">
              <section class="settings-access-section">
                <div class="settings-access-section-heading">
                  <div>
                    <h2>Default Permissions</h2>
                  </div>
                </div>

                <div class="settings-access-permission-list">
                  ${permissionGroups.map(group => `
                    <div class="settings-access-permission-row">
                      <div class="settings-access-permission-copy">
                        <h3>${group.title}</h3>
                        <p>${group.description}</p>
                      </div>

                      <label class="settings-access-control-label" for="default-${group.key}">
                        Permission
                      </label>

                      <select class="settings-access-select"
                        id="default-${group.key}"
                        data-default-permission="${group.key}">
                        ${permissionOptions(state.accessDefaults[group.key])}
                      </select>
                    </div>
                  `).join("")}

                  <div class="settings-access-permission-row settings-access-export-row">
                    <div class="settings-access-permission-copy">
                      <h3>Export Reports</h3>
                      <p>Allow connected people to download reports and analytical summaries.</p>
                    </div>

                    <label class="settings-access-toggle-label" for="default-export-reports">
                      Allow exporting
                    </label>

                    <label class="switch settings-access-switch">
                      <input type="checkbox" id="default-export-reports"
                        ${state.accessDefaults.exportReports ? "checked" : ""}>
                      <span class="slider"></span>
                    </label>
                  </div>
                </div>
              </section>

              <section class="settings-access-section settings-access-people-section">
                <div class="settings-access-section-heading">
                  <div>
                    <h2>Individual Permissions</h2>
                  </div>
                </div>

                ${connectedPeople().length ? `
                  <div class="settings-access-people-list">
                    ${connectedPeople().map(person => {
                      const overrides = ensureOverrides(person);

                      const customized = permissionGroups.some(group =>
                        overrides[group.key] && overrides[group.key] !== "inherit"
                      ) || typeof overrides.exportReports === "boolean";

                      return `
                        <button type="button"
                          class="settings-access-person-card"
                          data-person-permissions="${person.id}">

                          <span class="settings-access-person-avatar">
                            <i class="fa-solid fa-circle-user"></i>
                          </span>

                          <span class="settings-access-person-info">
                            <strong>${escapeHtml(getDisplayName(person))}</strong>
                            <small>${escapeHtml(person.relation || "Connected person")}</small>
                            <small class="settings-access-person-status">
                              ${customized
                                ? "Customized permissions"
                                : "Using default permissions"}
                            </small>
                          </span>

                          <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
                        </button>
                      `;
                    }).join("")}
                  </div>
                ` : `
                  <div class="settings-access-empty">
                    <i class="fa-solid fa-user-shield"></i>
                    <h3>No connected people yet</h3>
                    <p>
                      When someone connects with you, their individual
                      permissions will appear here.
                    </p>
                  </div>
                `}
              </section>
            </div>
          `;

          body.querySelectorAll("[data-default-permission]").forEach(select => {
            select.addEventListener("change", () => {
              state.accessDefaults[select.dataset.defaultPermission] = select.value;
            });
          });

          body.querySelector("#default-export-reports")
            ?.addEventListener("change", event => {
              state.accessDefaults.exportReports = event.target.checked;
            });

          body.querySelectorAll("[data-person-permissions]").forEach(button => {
            button.addEventListener("click", () => {
              const person = connectedPeople().find(item =>
                item.id === button.dataset.personPermissions
              );

              if (person) showPersonPermissions(person, button);
            });
          });
        };

        const showPersonPermissions = (person, trigger, saveHistory = true) => {
          const overrides = ensureOverrides(person);

          showPage({
            title: `${getDisplayName(person)}'s Permissions`,
            description: "Customize what this person can view and manage in your MediSync account.",

            build(permissionBody) {
              const effectiveValue = key => overrides[key] || "inherit";

              permissionBody.innerHTML = `
                <div class="settings-access-person-page">

                  <div class="settings-access-person-summary">
                    <span class="settings-access-person-avatar">
                      <i class="fa-solid fa-circle-user"></i>
                    </span>

                    <div>
                      <h2>${escapeHtml(getDisplayName(person))}</h2>
                      <p>${escapeHtml(person.relation || "Connected person")} · Connected</p>
                    </div>
                  </div>

                  <div class="settings-access-section">
                    <div class="settings-access-section-heading">
                      <div>
                        <h2>Section Permissions</h2>
                      </div>
                    </div>

                    <div class="settings-access-permission-list">
                      ${permissionGroups.map(group => `
                        <div class="settings-access-permission-row">
                          <div class="settings-access-permission-copy">
                            <h3>${group.title}</h3>
                            <p>${group.description}</p>
                            <span class="settings-access-inherited">
                              Default: ${permissionLabel(state.accessDefaults[group.key])}
                            </span>
                          </div>

                          <label class="settings-access-control-label"
                            for="person-${group.key}">
                            Permission
                          </label>

                          <select class="settings-access-select"
                            id="person-${group.key}"
                            data-person-permission="${group.key}">
                            ${permissionOptions(effectiveValue(group.key), true)}
                          </select>
                        </div>
                      `).join("")}

                      <div class="settings-access-permission-row settings-access-export-row">
                        <div class="settings-access-permission-copy">
                          <h3>Export Reports</h3>
                          <p>
                            Allow this person to download reports and analytical summaries.
                          </p>
                          <span class="settings-access-inherited">
                            Default: ${state.accessDefaults.exportReports
                              ? "Allowed" : "Not allowed"}
                          </span>
                        </div>

                        <label class="settings-access-toggle-label"
                          for="person-export-reports">
                          Allow exporting
                        </label>

                        <label class="switch settings-access-switch">
                          <input type="checkbox" id="person-export-reports"
                            ${overrides.exportReports === undefined
                              ? state.accessDefaults.exportReports
                              : overrides.exportReports ? "checked" : ""}>
                          <span class="slider"></span>
                        </label>

                        <button type="button"
                          class="settings-access-inherit-button"
                          id="inherit-export"
                          aria-label="Use default export permission"
                          title="Use default">
                          Use default
                        </button>
                      </div>
                    </div>
                  </div>

                  <div class="settings-access-actions">
                    <button type="button"
                      class="settings-modal-secondary"
                      id="reset-person-permissions">
                      Reset all to default
                    </button>
                  </div>

                </div>
              `;

              permissionBody.querySelectorAll("[data-person-permission]")
                .forEach(select => {
                  select.addEventListener("change", () => {
                    const key = select.dataset.personPermission;

                    if (select.value === "inherit") {
                      delete overrides[key];
                    } else {
                      overrides[key] = select.value;
                    }
                  });
                });

              const exportToggle = permissionBody.querySelector(
                "#person-export-reports"
              );

              exportToggle.addEventListener("change", () => {
                overrides.exportReports = exportToggle.checked;
              });

              permissionBody.querySelector("#inherit-export")
                .addEventListener("click", () => {
                  delete overrides.exportReports;
                  exportToggle.checked = state.accessDefaults.exportReports;
                });

              permissionBody.querySelector("#reset-person-permissions")
                .addEventListener("click", () => {
                  person.permissionOverrides = {};
                  showPersonPermissions(person, trigger, false);
                });
            }

          }, trigger, saveHistory);
        };

        renderOverview();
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
        if (label === "Account Management") {
          if (accountAccessVerified) {
            showPage(config, button);
          } else {
            openModal(button, accountAccessModal);
          }

          return;
        }

        showPage(config, button);
      });
    });
  }

  bindSection(privacySection, privacyPages);
  bindSection(careSection, carePages);

  // Opened from a notification: jump to the pending connection requests.
  function handleHint() {
    const hint = Store.nav.consumeHint("settings");

    if (!hint) return;

    if (hint.openConnectionRequests && carePages["Connection requests"]) {
      showPage(carePages["Connection requests"], null, false);
    }

    // Opened from the profile selector's "Add a Person".
    if (hint.openManageProfiles) {
      showPage(carePages["Manage profiles"], null, false);
      highlightProfileActions();
    }
  }

  function highlightProfileActions() {
    const buttons = [
      bodyElement.querySelector("#make-connection"),
      bodyElement.querySelector("#create-profile")
    ].filter(Boolean);

    buttons.forEach(button => button.classList.add("is-highlighted"));

    setTimeout(() => {
      buttons.forEach(button => button.classList.remove("is-highlighted"));
    }, 3600);
  }

  document.addEventListener("medisync:applyhint", handleHint);

  handleHint();
});