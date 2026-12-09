// ========================================
// MEDISYNC - PROFILE SELECTOR

// One shared switcher for every page that shows it
// (not Settings). The selected profile lives in the
// store, so it is the same everywhere. Each page
// re-renders itself by listening to the
// "medisync:profilechange" event.
// ========================================

document.addEventListener("DOMContentLoaded", () => {

  const Store = window.MediSync;

  const profileSelector = document.getElementById("profile-selector");
  const selectedProfile = document.getElementById("selected-profile");
  const dropdownCurrentName = document.getElementById("dropdown-current-name");
  const dropdownCurrentProfile = document.querySelector(".dropdown-current-profile");
  const dropdownContent = document.querySelector(".profile-dropdown .dropdown-content");

  if (
    !Store ||
    !profileSelector ||
    !selectedProfile ||
    !dropdownCurrentName ||
    !dropdownCurrentProfile ||
    !dropdownContent
  ) {
    return;
  }

  const escapeHTML = Store.ui.escapeHTML;


  // Small badge describing the access level of the selected person.

  let modeBadge = document.getElementById("profile-mode-badge");

  if (!modeBadge) {
    modeBadge = document.createElement("span");
    modeBadge.id = "profile-mode-badge";
    modeBadge.className = "profile-mode-badge";
    modeBadge.hidden = true;
    selectedProfile.after(modeBadge);
  }

  function getAccessSummary(profileId) {
    if (profileId === "self") return null;

    const medication = Store.getAccess(profileId, "medication");
    const schedule = Store.getAccess(profileId, "schedule");

    if (medication === "manage" && schedule === "manage") return null;

    if (medication !== "manage" && schedule !== "manage") {
      return { text: "View only", title: "You can view this profile but not change it." };
    }

    return { text: "Limited access", title: "You can change some parts of this profile." };
  }


  function renderProfileOption(profile, currentId) {
    const isCurrent = profile.id === currentId;

    return `
      <button
        class="connected-profile ${isCurrent ? "selected" : ""}"
        type="button"
        data-profile="${escapeHTML(profile.id)}"
        aria-pressed="${isCurrent}"
      >
        <i class="fa-solid fa-circle-user"></i>
        <span class="profile-option-text">
          <span>${escapeHTML(profile.name)}</span>
          ${profile.relation ? `<small>${escapeHTML(profile.relation)}</small>` : ""}
        </span>
        ${isCurrent ? '<i class="fa-solid fa-check profile-selected-check" aria-label="Selected"></i>' : ""}
      </button>
    `;
  }


  function render() {
    const profiles = Store.getProfiles();
    const currentId = Store.getCurrentProfileId();
    const current = profiles.find(profile => profile.id === currentId) || profiles[0];

    selectedProfile.textContent = current.name;
    dropdownCurrentName.textContent = current.name;

    const summary = getAccessSummary(current.id);

    modeBadge.hidden = !summary;

    if (summary) {
      modeBadge.textContent = summary.text;
      modeBadge.title = summary.title;
    }

    const own = profiles.filter(profile => profile.isSelf);
    const connected = profiles.filter(profile => !profile.isSelf);

    dropdownContent.innerHTML = `
      <h2>My Profile</h2>
      ${own.map(profile => renderProfileOption(profile, currentId)).join("")}

      <h2 class="profile-group-title">People I Care For</h2>
      ${
        connected.length
          ? connected.map(profile => renderProfileOption(profile, currentId)).join("")
          : '<p class="profile-empty">No connected people yet.</p>'
      }

      <a href="settings.html#picf" class="add-person">
        <i class="fa-solid fa-circle-plus"></i>
        <span>Add a Person</span>
      </a>
    `;
  }


  // Choose a profile.

  dropdownContent.addEventListener("click", event => {
    const option = event.target.closest(".connected-profile");

    if (!option) return;

    profileSelector.open = false;

    if (option.dataset.profile === Store.getCurrentProfileId()) return;

    Store.setCurrentProfileId(option.dataset.profile);
  });


  // "Add a Person" opens Settings straight on the Manage Profiles subpage.

  dropdownContent.addEventListener("click", event => {
    const addPerson = event.target.closest(".add-person");

    if (!addPerson) return;

    event.preventDefault();
    profileSelector.open = false;

    Store.nav.go("settings.html", { page: "settings", openManageProfiles: true });
  });


  // Close dropdown when clicking the current profile.

  dropdownCurrentProfile.addEventListener("click", () => {
    profileSelector.open = false;
  });


  // Close dropdown when clicking elsewhere or pressing Escape.

  document.addEventListener("click", event => {
    if (profileSelector.open && !profileSelector.contains(event.target)) {
      profileSelector.open = false;
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && profileSelector.open) {
      profileSelector.open = false;
      profileSelector.querySelector("summary")?.focus();
    }
  });


  // Keep the indicator correct when the profile or the
  // connection list / permissions change.

  document.addEventListener("medisync:profilechange", render);
  document.addEventListener("medisync:datachange", render);

  render();
});
