/* ========================================
   MEDISYNC - SHARED DOSE STATUS UI

   The "Mark as" dropdown and status badges used by
   the Calendar (today + date preview) and the
   Adherence page, so all three behave identically.

   Load after shell.js.
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;
  const S = global.MSSchedule;
  const escapeHTML = Store.ui.escapeHTML;

  const OPTIONS = [
    ["taken", "Taken"],
    ["late", "Taken but Late"],
    ["missed", "Missed"]
  ];

  const BADGE_TEXT = {
    taken: "Taken",
    late: "Taken-Late",
    missed: "Missed",
    upcoming: "Upcoming",
    due: "Due now"
  };

  function badge(dose) {
    const text = dose.status === "missed" && dose.auto
      ? "Missed"
      : BADGE_TEXT[dose.status] || dose.status;

    const title = dose.status === "missed" && dose.auto
      ? "No status was recorded before the grace period ended."
      : "";

    return `<span class="dose-badge dose-${escapeHTML(dose.status)}" ${title ? `title="${escapeHTML(title)}"` : ""}>${escapeHTML(text)}</span>`;
  }

  /*
    "Mark as" combobox.
    - Taken / Taken but Late / Missed
    - Future-date doses cannot be recorded yet
    - "Taken but Late" is unavailable before the dose is due
    - View-only profiles get a read-only pill instead
  */
  function statusSelect(dose, options = {}) {
    const now = options.now || new Date();
    const className = options.className || "";

    const canEdit = Store.canManage(dose.profileId, "schedule");
    const isFutureDate = S.startOfDay(dose.scheduledAt) > S.startOfDay(now);
    const notDueYet = dose.scheduledAt > now;

    const selected = ["taken", "late", "missed"].includes(dose.status) ? dose.status : "";

    if (!canEdit) {
      return `<span class="status-readonly ${className} dose-${escapeHTML(dose.status)}" title="View-only access">${escapeHTML(BADGE_TEXT[dose.status] || "")}</span>`;
    }

    const optionsHTML = OPTIONS.map(([value, label]) => {
      const disabled = (value === "late" && notDueYet) ? "disabled" : "";

      return `<option value="${value}" ${value === selected ? "selected" : ""} ${disabled}>${label}</option>`;
    }).join("");

    return `
      <div class="status-select-wrap ${className}">
        <select
          class="status-select status-${selected || "none"}"
          data-status-select
          data-profile="${escapeHTML(dose.profileId)}"
          data-dose-key="${escapeHTML(dose.key)}"
          aria-label="Mark ${escapeHTML(dose.name)} at ${escapeHTML(S.formatTime12(dose.time))} as"
          ${isFutureDate ? "disabled" : ""}
          ${isFutureDate ? 'title="This dose is scheduled for a future date."' : ""}
        >
          <option value="" ${selected ? "" : "selected"} disabled>Mark as</option>
          ${optionsHTML}
        </select>
        <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
      </div>
    `;
  }

  // One delegated listener for every page that renders status selects.
  document.addEventListener("change", event => {
    const select = event.target.closest("[data-status-select]");

    if (!select) return;

    const result = Store.setDoseStatus(select.dataset.profile, select.dataset.doseKey, select.value);

    if (!result.ok) {
      Store.ui.toast(result.message, { type: "error" });
      // Re-render so the control returns to its stored value.
      Store.emit("medisync:datachange", { reason: "rejected" });
      return;
    }

    const label = OPTIONS.find(([value]) => value === result.status)?.[1] || result.status;

    Store.ui.toast(`Marked as ${label}.`, { type: "success", duration: 2200 });
  });

  global.MSDoseUI = { badge, statusSelect, OPTIONS, BADGE_TEXT };
})(window);
