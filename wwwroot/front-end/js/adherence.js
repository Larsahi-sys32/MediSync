/* ========================================
   MEDISYNC - ADHERENCE PAGE

   All numbers come from MSReport.computeReport(), which reads
   the shared dose records for the selected profile (and the
   shared grace period), so this page always agrees with the
   Calendar and Dashboard and matches the exported files.
======================================== */

document.addEventListener("DOMContentLoaded", () => {

  const Store = window.MediSync;
  const Report = window.MSReport;
  const History = window.MSDoseHistory;
  const escapeHTML = Store.ui.escapeHTML;

  const periodSelect = document.getElementById("report-period");
  const reportDateRange = document.getElementById("report-date-range");
  const cardsContainer = document.getElementById("report-cards");
  const historyList = document.getElementById("dose-history-list");
  const viewAllButton = document.getElementById("view-all-history");
  const exportButton = document.getElementById("exportbtn");
  const exportMenu = document.getElementById("export-menu");
  const exportMenuList = document.getElementById("export-menu-list");
  const exportRestricted = document.getElementById("export-restricted");
  const pageContent = document.querySelector(".adherence-page-content");
  const emptyState = document.getElementById("adherence-empty");

  let report = null;
  let accessLevel = "manage";

  function profileId() {
    return Store.getCurrentProfileId();
  }

  /* ========================================
     REPORT CARDS
  ======================================== */

  function cardHTML(card) {
    return `
      <article class="report-card" data-history-filter="${escapeHTML(card.filter)}" data-card-title="${escapeHTML(card.label)}"
               tabindex="0" role="button" aria-label="View ${escapeHTML(card.label)} dose history">
        <span class="report-card-label">${escapeHTML(card.label)}</span>
        <h2 class="report-card-value ${escapeHTML(card.tone || "")}">${escapeHTML(card.value)}</h2>

        ${
          card.progress !== undefined
            ? `<div class="adherence-progress"><div class="adherence-progress-fill" style="width:${card.progress}%"></div></div>`
            : ""
        }

        <p class="report-card-description">${escapeHTML(card.description)}</p>
      </article>
    `;
  }

  function medicationCardHTML() {
    const rows = report.medications.filter(item => item.resolved > 0);

    return `
      <article class="report-card medication-adherence-card" aria-label="Medication-specific adherence">
        <span class="report-card-label">Medication-Specific Adherence</span>

        ${
          rows.length
            ? `<ul class="medication-adherence-list">
                ${rows.map(item => `
                  <li>
                    <button type="button" class="med-adherence-row" data-history-med="${escapeHTML(item.name)}"
                            aria-label="${escapeHTML(item.name)}: ${item.rate}% adherence. View doses.">
                      <span class="med-adherence-label">
                        <span>${escapeHTML(item.name)}</span>
                        <strong>${item.rate}%</strong>
                      </span>
                      <span class="med-adherence-bar"><span style="width:${item.rate}%"></span></span>
                    </button>
                  </li>
                `).join("")}
              </ul>`
            : '<p class="report-card-description">No recorded doses in this period yet.</p>'
        }
      </article>
    `;
  }

  /* ========================================
     RENDER PAGE
  ======================================== */

  function renderExportState() {
    const allowed = Store.canExport(profileId());

    exportButton.setAttribute("aria-disabled", String(!allowed));
    exportButton.title = allowed ? "" : "You do not have permission to export adherence reports.";

    exportRestricted.hidden = allowed;

    if (!allowed) {
      exportRestricted.innerHTML = `
        <i class="fa-solid fa-lock" aria-hidden="true"></i>
        <span>You do not have permission to export adherence reports for ${escapeHTML(Store.getProfile(profileId())?.name || "this profile")}.</span>
      `;

      closeExportMenu();
    }
  }

  // Shown instead of the report while the profile has no medications.
  function renderEmptyState(id) {
    const isOwn = id === "self";
    const name = Store.getProfile(id)?.name || "this profile";

    emptyState.innerHTML = `
      <div class="empty-dashboard-icon"><i class="fa-solid fa-file-waveform" aria-hidden="true"></i></div>
      <h2>No adherence report yet</h2>
      <p>${
        isOwn
          ? "Add your medications and record your doses to see your adherence report here."
          : `${escapeHTML(name)}’s adherence report will appear here once medications are added to their profile.`
      }</p>
      ${
        isOwn || Store.canManage(id, "medication")
          ? `<a href="medications.html" class="empty-dashboard-button">
               <i class="fa-solid fa-plus" aria-hidden="true"></i><span>Go to Medications</span>
             </a>`
          : ""
      }
    `;
  }

  function render() {
    accessLevel = Store.shell.applyAccess("reports");

    if (accessLevel === "disabled") {
      cardsContainer.innerHTML = "";
      historyList.innerHTML = "";
      History.close();
      return;
    }

    const hasMedications = Store.getMedications(profileId()).length > 0;

    pageContent.classList.toggle("is-empty", !hasMedications);
    emptyState.hidden = hasMedications;

    if (!hasMedications) {
      renderEmptyState(profileId());
      closeExportMenu();
      History.close();
      return;
    }

    report = Report.computeReport(profileId(), periodSelect.value);

    reportDateRange.textContent = report.rangeText;

    cardsContainer.innerHTML = report.cards.map(cardHTML).join("") + medicationCardHTML();

    const recent = report.history.filter(dose => ["taken", "late", "missed"].includes(dose.status)).slice(0, 6);

    historyList.innerHTML = recent.length
      ? recent.map(History.rowHTML).join("")
      : '<div class="dose-history-empty">No doses have been recorded for this period yet.</div>';

    renderExportState();

    History.refresh();
  }

  /* ========================================
     EXPORT AS (PDF / EXCEL)
  ======================================== */

  function closeExportMenu() {
    exportMenuList.hidden = true;
    exportButton.setAttribute("aria-expanded", "false");
  }

  exportButton.addEventListener("click", () => {
    // Enforced again here and inside the export functions.
    if (!Store.canExport(profileId())) {
      Store.ui.toast("You do not have permission to export adherence reports for this profile.", { type: "error" });
      return;
    }

    const open = exportMenuList.hidden;

    exportMenuList.hidden = !open;
    exportButton.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", event => {
    if (!exportMenu.contains(event.target)) closeExportMenu();
  });

  exportMenuList.addEventListener("click", async event => {
    const choice = event.target.closest("[data-export]");

    if (!choice) return;

    closeExportMenu();

    if (!Store.canExport(profileId()) || accessLevel === "disabled") {
      Store.ui.toast("You do not have permission to export adherence reports for this profile.", { type: "error" });
      return;
    }

    // Always export what is currently displayed.
    const current = Report.computeReport(profileId(), periodSelect.value);

    Store.ui.toast("Preparing your report...", { duration: 1800 });

    try {
      if (choice.dataset.export === "pdf") await Report.exportPDF(current);
      else await Report.exportExcel(current);

      Store.ui.toast("Report downloaded.", { type: "success" });
    } catch (error) {
      console.error(error);

      Store.ui.toast(
        /permission/i.test(error.message)
          ? error.message
          : "The export library could not be loaded. Check your internet connection and try again.",
        { type: "error", duration: 6000 }
      );
    }
  });

  /* ========================================
     DOSE HISTORY DIALOG (shared with the Dashboard)
  ======================================== */

  function openHistoryOverlay(filter = "all", title = "Dose History", returnFocus = null) {
    if (accessLevel === "disabled") return;

    History.open({
      getReport: () => Report.computeReport(profileId(), periodSelect.value),
      filter,
      title,
      returnFocus
    });
  }

  viewAllButton.addEventListener("click", () => openHistoryOverlay("all", "Dose History", viewAllButton));

  pageContent.addEventListener("click", event => {
    const medicationRow = event.target.closest("[data-history-med]");

    if (medicationRow) {
      openHistoryOverlay(`med:${medicationRow.dataset.historyMed}`, `${medicationRow.dataset.historyMed} - Dose History`, medicationRow);
      return;
    }

    const card = event.target.closest(".report-card[data-history-filter]");

    if (card) {
      openHistoryOverlay(card.dataset.historyFilter, `${card.dataset.cardTitle} - Dose History`, card);
    }
  });

  pageContent.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;

    const card = event.target.closest(".report-card[data-history-filter]");

    if (!card) return;

    event.preventDefault();
    openHistoryOverlay(card.dataset.historyFilter, `${card.dataset.cardTitle} - Dose History`, card);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !exportMenuList.hidden) {
      closeExportMenu();
      exportButton.focus();
    }
  });

  /* ========================================
     REFRESH TRIGGERS + HINTS
  ======================================== */

  periodSelect.addEventListener("change", render);

  document.addEventListener("medisync:profilechange", () => {
    History.close();
    render();
  });

  document.addEventListener("medisync:datachange", render);

  // Dose statuses change with the clock (Due -> Missed).
  setInterval(() => {
    if (!document.activeElement || !document.activeElement.matches("[data-status-select]")) render();
  }, 30000);

  function handleHint() {
    const hint = Store.nav.consumeHint("adherence");

    if (hint && hint.period && [...periodSelect.options].some(option => option.value === hint.period)) {
      periodSelect.value = hint.period;
      render();
    }
  }

  document.addEventListener("medisync:applyhint", handleHint);

  render();
  handleHint();
});
