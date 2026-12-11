/* ========================================
   MEDISYNC - SHARED DOSE HISTORY DIALOG

   The dose history rows and the "Dose History" dialog,
   used by the Adherence page and the Dashboard adherence
   card so both open exactly the same modal.

   Load after shell.js, dose-ui.js and adherence-report.js.
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;
  const Sched = global.MSSchedule;
  const DoseUI = global.MSDoseUI;
  const Report = global.MSReport;
  const escapeHTML = Store.ui.escapeHTML;

  /* ----------------------------------------
     ROWS
  ---------------------------------------- */

  function relativeTime(date) {
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);

    if (minutes < 0) {
      const ahead = Math.abs(minutes);

      return ahead < 60 ? `in ${ahead} min` : ahead < 1440 ? `in ${Math.round(ahead / 60)} hrs` : `in ${Math.round(ahead / 1440)} days`;
    }

    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    if (minutes < 1440) return `${Math.round(minutes / 60)} hrs ago`;

    const days = Math.round(minutes / 1440);

    return `${days} ${days === 1 ? "day" : "days"} ago`;
  }

  function statusClass(dose) {
    if (dose.status === "taken") return "taken-status";
    if (dose.status === "late") return "late-status";
    if (dose.status === "missed") return "missed-status";

    return "upcoming-status";
  }

  // The person whose medication this is (the profile owner).
  function ownerName(profileId) {
    if (profileId === "self") return Store.getUserName();

    return Store.getCare().people.find(person => person.id === profileId)?.name || "";
  }

  // Only doses recorded by someone other than the profile owner get a profile avatar.
  function recordedByOther(dose) {
    return dose.recordedBy && dose.recordedBy !== ownerName(dose.profileId) ? dose.recordedBy : "";
  }

  function rowHTML(dose) {
    const recordedBy = recordedByOther(dose);

    const dateLabel = dose.scheduledAt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

    const label = dose.status === "missed" && dose.auto ? "Missed (auto)" : DoseUI.BADGE_TEXT[dose.status];

    // The "Mark as" control already shows the status when it can be edited;
    // keep a pill for read-only viewers and to flag automatic "Missed".
    const showPill = !Store.canManage(Store.getCurrentProfileId(), "schedule") || (dose.status === "missed" && dose.auto);

    return `
      <div class="dose-history-row" data-status="${escapeHTML(dose.status)}" data-dose-key="${escapeHTML(dose.key)}">
        <div class="his-left-side">
          <i class="fa-solid fa-prescription-bottle-medical"></i>

          <div class="dose-history-information">
            <span class="dose-med-name">${escapeHTML(dose.name)}</span>
            <span class="dose-time">${escapeHTML(Sched.formatTime12(dose.time))} • ${escapeHTML(dateLabel)} • ${escapeHTML(relativeTime(dose.scheduledAt))}</span>
          </div>
        </div>

        <div class="his-right-side">
          ${
            recordedBy
              ? `<span class="recorded-by-avatar" tabindex="0" role="img"
                       aria-label="Recorded by ${escapeHTML(recordedBy)}"
                       data-tooltip="Recorded by ${escapeHTML(recordedBy)}">
                   <i class="fa-solid fa-circle-user" aria-hidden="true"></i>
                 </span>`
              : ""
          }
          ${showPill ? `<span class="dose-status ${statusClass(dose)}">${escapeHTML(label)}</span>` : ""}
          ${DoseUI.statusSelect(dose)}
        </div>
      </div>
    `;
  }

  function listHTML(doses, emptyText) {
    if (!doses.length) {
      return `<div class="dose-history-empty">${escapeHTML(emptyText)}</div>`;
    }

    return `<div class="dose-history-list">${doses.map(rowHTML).join("")}</div>`;
  }

  /* ----------------------------------------
     DIALOG
  ---------------------------------------- */

  const overlay = document.createElement("div");

  overlay.className = "dose-history-overlay";
  overlay.setAttribute("aria-hidden", "true");

  overlay.innerHTML = `
    <div class="dose-history-dialog" role="dialog" aria-modal="true" aria-labelledby="dose-history-title">
      <div class="dose-history-dialog-header">
        <div class="dose-history-heading">
          <h2 id="dose-history-title">Dose History</h2>
          <p id="dose-history-period">This Week</p>
        </div>

        <button type="button" class="dose-history-close" aria-label="Close dose history">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="dose-history-dialog-content"></div>
    </div>
  `;

  document.body.appendChild(overlay);

  const dialogContent = overlay.querySelector(".dose-history-dialog-content");
  const dialogTitle = overlay.querySelector("#dose-history-title");
  const dialogPeriod = overlay.querySelector("#dose-history-period");
  const closeButton = overlay.querySelector(".dose-history-close");

  // What is currently shown. getReport() is called again on every refresh,
  // so the dialog always reflects the latest recorded doses.
  let current = null;
  let returnFocus = null;

  const isOpen = () => overlay.classList.contains("is-open");

  function render() {
    if (!current) return;

    const report = current.getReport();

    dialogTitle.textContent = current.title;
    dialogPeriod.textContent = `${report.periodLabel} · ${report.profileName}`;

    dialogContent.innerHTML = listHTML(
      Report.filterHistory(report, current.filter),
      "No dose records found for this category."
    );
  }

  function open(options) {
    const profileId = Store.getCurrentProfileId();

    if (!Store.canView(profileId, "reports")) return;

    current = {
      getReport: options.getReport,
      filter: options.filter || "all",
      title: options.title || "Dose History"
    };

    returnFocus = options.returnFocus || document.activeElement;

    render();

    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";
    closeButton.focus();
  }

  function close(restoreFocus = false) {
    if (!isOpen()) return;

    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");

    document.body.style.overflow = "";

    if (restoreFocus && returnFocus && document.contains(returnFocus)) returnFocus.focus();

    current = null;
  }

  function refresh() {
    if (isOpen()) render();
  }

  closeButton.addEventListener("click", () => close(true));

  overlay.addEventListener("click", event => {
    if (event.target === overlay) close();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
  });

  document.addEventListener("medisync:profilechange", () => close());
  document.addEventListener("medisync:datachange", refresh);

  global.MSDoseHistory = { open, close, refresh, isOpen, rowHTML };
})(window);
