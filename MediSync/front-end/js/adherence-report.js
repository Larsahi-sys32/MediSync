/* ========================================
   MEDISYNC - ADHERENCE REPORT MODEL + EXPORT

   computeReport() is the ONE calculation used by both
   the Adherence page and the PDF / Excel exports, so
   an exported report always matches what is on screen.

   Export libraries are loaded from cdnjs only when the
   user chooses to export:
     - jsPDF + jsPDF-AutoTable  (PDF)
     - SheetJS (xlsx)           (Excel)
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;
  const S = global.MSSchedule;

  const PERIOD_LABELS = {
    "today": "Today",
    "this-week": "This Week",
    "this-month": "This Month",
    "this-year": "This Year",
    "all-time": "All Time"
  };

  /* ----------------------------------------
     PERIOD RANGES
  ---------------------------------------- */

  function startOfWeek(date) {
    const start = S.startOfDay(date);
    const difference = start.getDay() === 0 ? 6 : start.getDay() - 1; // week starts Monday

    return S.addDays(start, -difference);
  }

  function getRange(period, now, profileId) {
    const today = S.startOfDay(now);

    switch (period) {
      case "today":
        return { start: today, end: today, previous: { start: S.addDays(today, -1), end: S.addDays(today, -1) } };

      case "this-week": {
        const start = startOfWeek(today);

        return {
          start,
          end: S.addDays(start, 6),
          previous: { start: S.addDays(start, -7), end: S.addDays(start, -1) }
        };
      }

      case "this-month": {
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);

        return {
          start,
          end,
          previous: {
            start: new Date(today.getFullYear(), today.getMonth() - 1, 1),
            end: new Date(today.getFullYear(), today.getMonth(), 0)
          }
        };
      }

      case "this-year":
        return {
          start: new Date(today.getFullYear(), 0, 1),
          end: new Date(today.getFullYear(), 11, 31),
          previous: {
            start: new Date(today.getFullYear() - 1, 0, 1),
            end: new Date(today.getFullYear() - 1, 11, 31)
          }
        };

      default: {
        // all-time: from the earliest start date to today
        const starts = Store.getMedications(profileId)
          .map(medication => medication.startDate)
          .filter(Boolean)
          .sort();

        return {
          start: starts.length ? S.parseDate(starts[0]) : today,
          end: today,
          previous: null
        };
      }
    }
  }

  function describeRange(period, range) {
    const format = date => date.toLocaleDateString("en-US", { month: "long", day: "numeric" });

    if (period === "today") return `Showing reports for ${format(range.start)}`;
    if (period === "all-time") return "Showing all recorded medication reports";

    return `Showing reports from ${format(range.start)} to ${format(range.end)}`;
  }

  /* ----------------------------------------
     STATISTICS
  ---------------------------------------- */

  const isResolved = dose => ["taken", "late", "missed"].includes(dose.status);

  function tally(doses) {
    const taken = doses.filter(dose => dose.status === "taken").length;
    const late = doses.filter(dose => dose.status === "late").length;
    const missed = doses.filter(dose => dose.status === "missed").length;
    const resolved = taken + late + missed;

    return {
      taken,
      late,
      missed,
      resolved,
      pending: doses.length - resolved,
      total: doses.length,
      rate: resolved ? Math.round(((taken + late) / resolved) * 100) : null,
      onTimeRate: resolved ? Math.round((taken / resolved) * 100) : null,
      missedRate: resolved ? Math.round((missed / resolved) * 100) : null
    };
  }

  const percent = value => (value === null ? "--" : `${value}%`);

  function computeReport(profileId, period, now = new Date()) {
    const range = getRange(period, now, profileId);

    const doses = Store.getDoses(profileId, range.start, range.end, now);
    const stats = tally(doses);

    // Medication-specific adherence
    const byName = {};

    doses.forEach(dose => {
      (byName[dose.name] || (byName[dose.name] = [])).push(dose);
    });

    const medications = Object.keys(byName)
      .map(name => ({ name, ...tally(byName[name]) }))
      .sort((a, b) => {
        if (a.rate === null) return 1;
        if (b.rate === null) return -1;
        return a.rate - b.rate || a.name.localeCompare(b.name);
      });

    const cards = [
      {
        id: "rate",
        label: "Adherence Rate",
        value: percent(stats.rate),
        description: "Doses taken",
        filter: "all",
        progress: stats.rate || 0
      },
      {
        id: "taken",
        label: "Taken",
        value: String(stats.taken),
        description: "Taken on time",
        filter: "taken"
      },
      {
        id: "missed",
        label: "Missed",
        value: String(stats.missed),
        description: "Uncompleted doses",
        filter: "missed",
        tone: "missed-value"
      },
      {
        id: "late",
        label: "Late",
        value: String(stats.late),
        description: "Taken later than scheduled",
        filter: "late",
        tone: "late-value"
      },
      {
        id: "ontime",
        label: "On-Time Adherence",
        value: percent(stats.onTimeRate),
        description: "Recorded doses taken on time",
        filter: "taken"
      },
      {
        id: "missedrate",
        label: "Missed Dose Rate",
        value: percent(stats.missedRate),
        description: "Of recorded doses",
        filter: "missed",
        tone: "missed-value"
      }
    ];

    // Newest first, for history lists.
    const history = [...doses].sort((a, b) => b.scheduledAt - a.scheduledAt);

    return {
      profileId,
      profileName: (Store.getProfile(profileId) || { name: "My Medications" }).name,
      period,
      periodLabel: PERIOD_LABELS[period] || period,
      range,
      rangeText: describeRange(period, range),
      generatedAt: now,
      stats,
      cards,
      medications,
      history
    };
  }

  /* ----------------------------------------
     FILTERING (shared by page + overlay)
  ---------------------------------------- */

  function filterHistory(report, filter) {
    if (filter && filter.startsWith("med:")) {
      const name = filter.slice(4);

      return report.history.filter(dose => dose.name === name && isResolved(dose));
    }

    if (filter === "all" || !filter) return report.history.filter(isResolved);

    return report.history.filter(dose => dose.status === filter);
  }

  /* ----------------------------------------
     EXPORT
  ---------------------------------------- */

  const STATUS_TEXT = {
    taken: "Taken",
    late: "Taken but Late",
    missed: "Missed",
    upcoming: "Upcoming",
    due: "Due now"
  };

  function statusText(dose) {
    return dose.status === "missed" && dose.auto ? "Missed (auto)" : STATUS_TEXT[dose.status] || dose.status;
  }

  function recordedByText(report, dose) {
    if (!dose.recordedBy) return "";

    return report.profileId === "self" && dose.recordedBy === Store.getUserName()
      ? "Self"
      : dose.recordedBy;
  }

  function historyRows(report) {
    return report.history.map(dose => [
      dose.date,
      S.formatTime12(dose.time),
      dose.name,
      [dose.doseAmount, dose.strength].filter(Boolean).join(" · "),
      statusText(dose),
      recordedByText(report, dose)
    ]);
  }

  function fileName(report, extension) {
    const safeName = report.profileName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

    return `MediSync-Report-${safeName}-${report.period}-${S.formatDate(report.generatedAt)}.${extension}`;
  }

  const loaders = {};

  function loadScript(url) {
    if (!loaders[url]) {
      loaders[url] = new Promise((resolve, reject) => {
        const script = document.createElement("script");

        script.src = url;
        script.onload = resolve;
        script.onerror = () => {
          delete loaders[url];
          reject(new Error(`Could not load ${url}`));
        };

        document.head.appendChild(script);
      });
    }

    return loaders[url];
  }

  const LIBS = {
    jspdf: "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
    autotable: "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js",
    xlsx: "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
  };

  function permissionCheck(profileId) {
    if (Store.canExport(profileId)) return null;

    return "You do not have permission to export adherence reports for this profile.";
  }

  async function exportPDF(report) {
    const denied = permissionCheck(report.profileId);

    if (denied) throw new Error(denied);

    await loadScript(LIBS.jspdf);
    await loadScript(LIBS.autotable);

    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });

    const primary = [27, 75, 114];
    const margin = 40;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...primary);
    doc.text("MediSync Medication Report", margin, 50);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(60);
    doc.text(`Profile: ${report.profileName}`, margin, 70);
    doc.text(`Period: ${report.periodLabel} (${report.rangeText.replace("Showing reports ", "").replace("Showing ", "")})`, margin, 84);
    doc.text(`Generated: ${report.generatedAt.toLocaleString("en-US")}`, margin, 98);

    doc.autoTable({
      startY: 114,
      head: [["Report card", "Value", "Description"]],
      body: report.cards.map(card => [card.label, card.value, card.description]),
      headStyles: { fillColor: primary },
      styles: { fontSize: 9 },
      margin: { left: margin, right: margin }
    });

    if (report.medications.length) {
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 18,
        head: [["Medication", "Scheduled", "Recorded", "Taken", "Late", "Missed", "Adherence"]],
        body: report.medications.map(item => [
          item.name, item.total, item.resolved, item.taken, item.late, item.missed, percent(item.rate)
        ]),
        headStyles: { fillColor: primary },
        styles: { fontSize: 9 },
        margin: { left: margin, right: margin }
      });
    }

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 18,
      head: [["Date", "Time", "Medication", "Dose", "Status", "Recorded by"]],
      body: historyRows(report).length ? historyRows(report) : [["No doses in this period", "", "", "", "", ""]],
      headStyles: { fillColor: primary },
      styles: { fontSize: 8 },
      margin: { left: margin, right: margin },
      didDrawPage: () => {
        doc.setFontSize(8);
        doc.setTextColor(120);
        doc.text(
          `Page ${doc.internal.getNumberOfPages()} · Generated by MediSync (frontend demo)`,
          margin,
          doc.internal.pageSize.getHeight() - 20
        );
      }
    });

    doc.save(fileName(report, "pdf"));
  }

  async function exportExcel(report) {
    const denied = permissionCheck(report.profileId);

    if (denied) throw new Error(denied);

    await loadScript(LIBS.xlsx);

    const XLSX = global.XLSX;

    const summary = [
      ["MediSync Medication Report"],
      ["Profile", report.profileName],
      ["Period", report.periodLabel],
      ["Range", report.rangeText.replace("Showing reports ", "").replace("Showing ", "")],
      ["Generated", report.generatedAt.toLocaleString("en-US")],
      [],
      ["Report card", "Value", "Description"],
      ...report.cards.map(card => [card.label, card.value, card.description]),
      [],
      ["Medication-specific adherence"],
      ["Medication", "Scheduled", "Recorded", "Taken", "Late", "Missed", "Adherence"],
      ...report.medications.map(item => [
        item.name, item.total, item.resolved, item.taken, item.late, item.missed, percent(item.rate)
      ])
    ];

    const history = [
      ["Date", "Time", "Medication", "Dose", "Status", "Recorded by"],
      ...historyRows(report)
    ];

    const workbook = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.aoa_to_sheet(summary);
    summarySheet["!cols"] = [{ wch: 30 }, { wch: 16 }, { wch: 44 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }];

    const historySheet = XLSX.utils.aoa_to_sheet(history);
    historySheet["!cols"] = [{ wch: 12 }, { wch: 10 }, { wch: 24 }, { wch: 22 }, { wch: 16 }, { wch: 20 }];

    XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");
    XLSX.utils.book_append_sheet(workbook, historySheet, "Dose History");

    XLSX.writeFile(workbook, fileName(report, "xlsx"));
  }

  global.MSReport = {
    PERIOD_LABELS,
    computeReport,
    filterHistory,
    exportPDF,
    exportExcel,
    historyRows,
    statusText,
    percent,
    LIBS
  };
})(window);
