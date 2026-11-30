
/* ========================================
   ADHERENCE PAGE
======================================== */

document.addEventListener("DOMContentLoaded", () => {

  let medicationHistories = [];

  const periodSelect = document.getElementById("report-period");
  const reportDateRange = document.getElementById("report-date-range");
  const historyList = document.getElementById("dose-history-list");

  const reportCards = document.querySelectorAll(".report-card");

  /* ========================================
     LOAD MEDICATION HISTORIES
  ======================================== */

  async function loadMedicationHistories() {
    try {
      const response = await fetch("/api/MedicationHistories", {
        method: "GET",
        credentials: "same-origin"
      });

      if (!response.ok) {
        throw new Error(`Unable to load medication history (${response.status}).`);
      }

      medicationHistories = await response.json();

      console.log("Adherence histories loaded:", medicationHistories);

      updateReport();

    } catch (error) {
      console.error("Error loading adherence histories:", error);
    }
  }

  /* ========================================
     FILTER BY REPORT PERIOD
  ======================================== */

  function getFilteredHistories() {
    const period = periodSelect?.value || "this-week";

    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);

    switch (period) {
      case "today":
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;

      case "this-week": {
        const day = now.getDay();
        const difference = day === 0 ? 6 : day - 1;

        start.setDate(now.getDate() - difference);
        start.setHours(0, 0, 0, 0);

        end.setTime(start.getTime());
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
        break;
      }

      case "this-month":
        start.setDate(1);
        start.setHours(0, 0, 0, 0);

        end.setMonth(now.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);
        break;

      case "this-year":
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);

        end.setMonth(11, 31);
        end.setHours(23, 59, 59, 999);
        break;

      case "all-time":
        return medicationHistories;

      default:
        return medicationHistories;
    }

    return medicationHistories.filter(history => {
      const scheduledDate = new Date(history.scheduledTime);

      return scheduledDate >= start && scheduledDate <= end;
    });
  }


  /* ========================================
     REPORT PERIOD DISPLAY
  ======================================== */

  function formatDate(date) {
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric"
    });
  }

  function updateReportPeriod() {
    if (!periodSelect || !reportDateRange) return;

    const period = periodSelect.value;
    const today = new Date();

    const start = new Date(today);
    const end = new Date(today);

    switch (period) {
      case "today":
        reportDateRange.textContent =
          `Showing reports for ${formatDate(today)}`;
        return;

      case "this-week": {
        const day = today.getDay();
        const difference = day === 0 ? 6 : day - 1;

        start.setDate(today.getDate() - difference);
        end.setTime(start.getTime());
        end.setDate(start.getDate() + 6);
        break;
      }

      case "this-month":
        start.setDate(1);
        end.setMonth(today.getMonth() + 1, 0);
        break;

      case "this-year":
        start.setMonth(0, 1);
        end.setMonth(11, 31);
        break;

      case "all-time":
        reportDateRange.textContent =
          "Showing all recorded medication reports";
        return;

      default:
        return;
    }

    reportDateRange.textContent =
      `Showing reports from ${formatDate(start)} to ${formatDate(end)}`;
  }


  /* ========================================
     CALCULATE REPORT
  ======================================== */

  function updateReport() {
    const histories = getFilteredHistories();

    const taken = histories.filter(
      h => h.status?.toLowerCase() === "taken"
    ).length;

    const missed = histories.filter(
      h => h.status?.toLowerCase() === "missed"
    ).length;

    const late = histories.filter(
      h => h.status?.toLowerCase() === "late"
    ).length;

    const skipped = histories.filter(
      h => h.status?.toLowerCase() === "skipped"
    ).length;

    const total = taken + missed + late + skipped;

    const adherenceRate = total === 0
      ? 0
      : Math.round((taken / total) * 100);

    const values = document.querySelectorAll(
      ".report-card-value"
    );

    if (values.length >= 4) {
      values[0].textContent = `${adherenceRate}%`;
      values[1].textContent = taken;
      values[2].textContent = missed;
      values[3].textContent = late;
    }

    const progress = document.querySelector(
      ".adherence-progress-fill"
    );

    if (progress) {
      progress.style.width = `${adherenceRate}%`;
    }

    renderHistory(histories);
  }

  /* ========================================
     RENDER HISTORY
  ======================================== */

  
function renderHistory(histories) {
  if (!historyList) return;

  historyList.innerHTML = "";

  if (histories.length === 0) {
    historyList.innerHTML = `
      <div class="dose-history-empty">
        No dose records found for this period.
      </div>
    `;
    return;
  }

  // Show newest scheduled doses first.
  const sortedHistories = [...histories].sort(
    (a, b) =>
      new Date(b.scheduledTime) - new Date(a.scheduledTime)
  );

  sortedHistories.forEach(history => {
    const status = (history.status || "pending").toLowerCase();

    const statusLabels = {
      taken: "Taken",
      missed: "Missed",
      skipped: "Skipped",
      pending: "Pending",
      late: "Late"
    };

    const statusLabel = statusLabels[status] || "Unknown";

    const statusClass = `${status}-status`;

    const scheduledDate = new Date(history.scheduledTime);

    const scheduledTime = scheduledDate.toLocaleTimeString(
      "en-US",
      {
        hour: "numeric",
        minute: "2-digit"
      }
    );

    const relativeTime = scheduledDate.toLocaleDateString(
      "en-US",
      {
        month: "short",
        day: "numeric",
        year: "numeric"
      }
    );

    const row = document.createElement("div");

    row.className = "dose-history-row";
    row.dataset.status = status;

    row.innerHTML = `
      <div class="his-left-side">
        <i class="fa-solid fa-prescription-bottle-medical"></i>

        <div class="dose-history-information">
          <span class="dose-med-name"></span>
          <span class="dose-time">
            ${scheduledTime} • ${relativeTime}
          </span>
        </div>
      </div>

      <div class="his-right-side">
        <span class="dose-status ${statusClass}">
          ${statusLabel}
        </span>
      </div>
    `;

    // Safely insert medication name.
    row.querySelector(".dose-med-name").textContent =
      history.medicationName || "Medication";

    historyList.appendChild(row);
  });
}


  /* ========================================
     EXPORT REPORT TO CSV
  ======================================== */

  const exportButton = document.getElementById("exportbtn");

  if (exportButton) {
    exportButton.addEventListener("click", () => {
      const reportData = [
        ["Medication Report"],
        ["Period", periodSelect?.selectedOptions[0]?.textContent || "This Week"],
        [reportDateRange?.textContent || ""],
        [],
        ["Category", "Value"]
      ];

      document.querySelectorAll(".report-card").forEach(card => {
        const label = card.querySelector(".report-card-label")?.textContent.trim();
        const value = card.querySelector(".report-card-value")?.textContent.trim();

        reportData.push([label, value]);
      });

      reportData.push([]);
      reportData.push(["Recent Dose History"]);
      reportData.push(["Medication", "Scheduled Time", "Status"]);

      document.querySelectorAll("#dose-history-list .dose-history-row").forEach(row => {
        reportData.push([
          row.querySelector(".dose-med-name")?.textContent.trim(),
          row.querySelector(".dose-time")?.textContent.trim(),
          row.querySelector(".dose-status")?.textContent.trim()
        ]);
      });

      const csv = reportData.map(row =>
        row.map(value =>
          `"${String(value ?? "").replace(/"/g, '""')}"`
        ).join(",")
      ).join("\n");

      const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "MediSync-Medication-Report.csv";

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    });
  }


  /* ========================================
     VIEW ALL DOSE HISTORY
  ======================================== */

  const viewAllButton = document.getElementById("view-all-history");

  if (viewAllButton && historyList) {

    const overlay = document.createElement("div");
    overlay.className = "dose-history-overlay";
    overlay.setAttribute("aria-hidden", "true");

    overlay.innerHTML = `
      <div class="dose-history-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dose-history-title">

        <div class="dose-history-dialog-header">
          <div class="dose-history-heading">
            <h2 id="dose-history-title">Dose History</h2>
            <p id="dose-history-period">This Week</p>
          </div>

          <button
            type="button"
            class="dose-history-close"
            aria-label="Close dose history">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="dose-history-dialog-content"></div>
      </div>
    `;

    document.body.appendChild(overlay);

    const dialogContent = overlay.querySelector(
      ".dose-history-dialog-content"
    );

    const dialogTitle = overlay.querySelector("#dose-history-title");
    const dialogPeriod = overlay.querySelector("#dose-history-period");
    const closeButton = overlay.querySelector(".dose-history-close");

    function openHistoryOverlay(filter = "all", title = "Dose History") {
      dialogContent.innerHTML = "";
      dialogTitle.textContent = title;

      dialogPeriod.textContent =
        periodSelect?.selectedOptions[0]?.textContent || "This Week";

      const rows = [
        ...historyList.querySelectorAll(".dose-history-row")
      ];

      const filteredRows = rows.filter(row =>
        filter === "all" || row.dataset.status === filter
      );

      if (filteredRows.length === 0) {
        dialogContent.innerHTML = `
          <div class="dose-history-empty">
            No dose records found for this category.
          </div>
        `;
      } else {
        const filteredList = document.createElement("div");
        filteredList.className = "dose-history-list";

        filteredRows.forEach(row => {
          filteredList.appendChild(row.cloneNode(true));
        });

        dialogContent.appendChild(filteredList);
      }

      overlay.classList.add("is-open");
      overlay.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";

      closeButton.focus();
    }

    function closeHistoryOverlay() {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";

      viewAllButton.focus();
    }

    viewAllButton.addEventListener("click", () => {
      openHistoryOverlay("all", "Dose History");
    });

    reportCards.forEach(card => {
      const filter = card.dataset.historyFilter;

      if (!filter) return;

      function handleCardClick() {
        const titles = {
          all: "Adherence Rate - Dose History",
          taken: "Taken Doses",
          missed: "Missed Doses",
          late: "Late Doses"
        };

        openHistoryOverlay(
          filter,
          titles[filter] || "Dose History"
        );
      }

      card.addEventListener("click", handleCardClick);

      card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleCardClick();
        }
      });
    });

    closeButton.addEventListener("click", closeHistoryOverlay);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        closeHistoryOverlay();
      }
    });

    document.addEventListener("keydown", event => {
      if (
        event.key === "Escape" &&
        overlay.classList.contains("is-open")
      ) {
        closeHistoryOverlay();
      }
    });
  }


  /* ========================================
     INITIALIZE
  ======================================== */

  if (periodSelect) {
  periodSelect.addEventListener("change", () => {
    updateReportPeriod();
    updateReport();
  });
}

updateReportPeriod();

  loadMedicationHistories();

});
