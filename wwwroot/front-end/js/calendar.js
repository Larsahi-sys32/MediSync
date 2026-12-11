
/* ========================================
   MEDISYNC - CALENDAR FRONTEND

   Reads every dose from the shared store (selected
   profile, grace period and recorded statuses), so
   the Calendar, Dashboard and Adherence pages
   always agree.
======================================== */

const Store = window.MediSync;
const Sched = window.MSSchedule;
const DoseUI = window.MSDoseUI;
const escapeHTML = Store.ui.escapeHTML;

/* ========================================
   GLOBAL ELEMENTS
======================================== */

const todayPanel = document.getElementById("today-panel");
const monthPanel = document.getElementById("month-panel");

const calendarGrid = document.getElementById("calendar-grid");
const currentMonthLabel = document.getElementById("current-month");

const previousMonthButton = document.getElementById("prev-month");
const nextMonthButton = document.getElementById("next-month");

const noteOverlay = document.getElementById("note-overlay");
const noteTitle = document.getElementById("note-title");
const noteSubtitle = document.getElementById("note-subtitle");
const noteDetails = document.getElementById("note-details");
const noteContent = document.getElementById("note-content");
const noteMoreLink = document.getElementById("note-more");
const noteClose = document.getElementById("note-close");
const noteDone = document.getElementById("note-done");

const todayTab = document.getElementById("todsched-tab");
const monthTab = document.getElementById("monthcal-tab");

const datePreviewOverlay = document.getElementById("date-preview-overlay");
const previewMedications = document.getElementById("preview-medications");
const datePreviewTitle = document.getElementById("date-preview-title");
const closeDatePreview = document.getElementById("close-date-preview");
const dateHoverPreview = document.getElementById("date-hover-preview");

/* ========================================
   STATE + DATE UTILITIES
======================================== */

const formatDate = Sched.formatDate;
const parseDate = Sched.parseDate;

let displayedMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

let selectedDate = formatDate(new Date());

let previewDate = null;

let highlightedDoseKey = null;

let noteDoseKey = null;

function formatDisplayDate(dateString) {
  return parseDate(dateString).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

function profileId() {
  return Store.getCurrentProfileId();
}

/* ========================================
   ACCESS (VIEW ONLY / NO ACCESS)
======================================== */

let accessLevel = "manage";

function applyScheduleAccess() {
  accessLevel = Store.shell.applyAccess("schedule");

  return accessLevel;
}

/* ========================================
   DOSE QUERIES
======================================== */

function getDosesForDate(dateString) {
  if (accessLevel === "disabled") return [];

  return Store.getDosesForDate(profileId(), dateString);
}

/* ========================================
   CALENDAR TABS
======================================== */

function switchTab(tabName) {
  const showToday = tabName === "today";

  todayPanel.hidden = !showToday;
  monthPanel.hidden = showToday;

  todayTab.classList.toggle("active", showToday);
  monthTab.classList.toggle("active", !showToday);

  todayTab.setAttribute("aria-selected", String(showToday));
  monthTab.setAttribute("aria-selected", String(!showToday));

  if (!showToday) {
    renderCalendar();
  }
}

todayTab.addEventListener("click", () => switchTab("today"));
monthTab.addEventListener("click", () => switchTab("month"));

/* ========================================
   BROWSER REMINDER STATUS BAR
======================================== */

function renderReminderStatus() {
  const prefs = Store.getPrefs();
  const status = Store.reminders
    ? Store.reminders.getStatus()
    : { supported: false, permission: "unsupported" };

  let icon = "fa-bell";
  let tone = "info";
  let message = "";
  let action = "";

  if (!prefs.medicationReminders) {
    icon = "fa-bell-slash";
    message = "Medication reminders are turned off in Settings → Notifications.";
  } else if (!status.supported) {
    icon = "fa-circle-info";
    message =
      "This browser does not support notifications. Reminders will still appear inside MediSync while it is open.";
  } else if (status.permission === "granted") {
    icon = "fa-bell";
    tone = "success";
    message =
      "Browser reminders are on. They alert you at each reminder time while MediSync is open in a browser tab — they will not work after the browser is fully closed.";
  } else if (status.permission === "denied") {
    icon = "fa-bell-slash";
    tone = "warning";
    message =
      "Browser notifications are blocked. Reminders will appear inside MediSync while it is open. Allow notifications for this site in your browser settings to get alerts in other tabs.";
  } else {
    action = `
      <button type="button" class="ms-btn ms-btn-primary ms-btn-small" data-enable-notifications>
        Enable alerts
      </button>
    `;
    message =
      "Get a browser alert when a scheduled dose is ready to be taken.";
  }

  return `
    <div class="alarm-status alarm-${tone}" role="status">
      <i class="fa-solid ${icon}" aria-hidden="true"></i>
      <p>${escapeHTML(message)}</p>
      ${action}
    </div>
  `;
}

document.addEventListener("click", async event => {
  const button = event.target.closest("[data-enable-notifications]");

  if (!button || !Store.reminders) return;

  const result = await Store.reminders.requestPermission();

  if (result === "denied") {
    Store.ui.toast("Notifications were blocked. Reminders will show inside MediSync.", { type: "error" });
  } else if (result === "granted") {
    Store.ui.toast("Browser reminders enabled.", { type: "success" });
  }

  renderTodaySchedule();
});

document.addEventListener("medisync:notificationpermission", () => renderTodaySchedule());

/* ========================================
   TODAY'S SCHEDULE
======================================== */

function renderTodaySchedule() {
  const container = document.querySelector("#today-panel .workspace-container");

  if (!container) return;

  const now = new Date();
  const todayString = formatDate(now);

  container.innerHTML = "";

  if (accessLevel === "disabled") return;

  const doses = getDosesForDate(todayString);

  const heading = document.createElement("div");

  heading.className = "view-heading";

  heading.innerHTML = `
    <div>
      <p>${escapeHTML(formatDisplayDate(todayString))}</p>
      <p class="grace-note">
        Missed-dose Grace Period: ${escapeHTML(String(Store.getGraceMinutes()))} minutes
      </p>
    </div>

    <span class="schedule-count">
      ${doses.length} scheduled
    </span>
  `;

  container.appendChild(heading);

  container.insertAdjacentHTML("beforeend", renderReminderStatus());

  if (doses.length === 0) {
    const emptyState = document.createElement("div");

    emptyState.className = "empty-schedule";

    emptyState.innerHTML = `
      <i class="fa-regular fa-calendar-check"></i>

      <h2>No medications scheduled</h2>

      <p>
        Scheduled medications will appear here
        when they are added.
      </p>
    `;

    container.appendChild(emptyState);
    return;
  }

  const medicationList = document.createElement("div");

  medicationList.className = "medication-list";

  const canEditSchedule = accessLevel === "manage";

  doses.forEach(dose => {
    const row = document.createElement("article");

    row.className = "medication-row";
    row.dataset.doseKey = dose.key;

    if (dose.status === "taken" || dose.status === "late") row.classList.add("taken");
    if (dose.status === "missed") row.classList.add("is-missed");
    if (dose.key === highlightedDoseKey) row.classList.add("highlight");

    const detailLine = [dose.doseAmount, dose.strength].filter(Boolean).join(" · ");

    row.innerHTML = `
      <div class="medication-time">
        ${escapeHTML(Sched.formatTime12(dose.time))}
      </div>

      <div class="medication-information">
        <h3>${escapeHTML(dose.name || "Medication name")}</h3>
        <p>${escapeHTML(detailLine || "Dose amount")}</p>
      </div>

      <div class="medication-actions">

        <div class="notification-control">
          <i class="fa-regular fa-clock notification-icon"></i>
          <label class="notification-switch">
            <input
              type="checkbox"
              data-notification-toggle="${escapeHTML(dose.medicationId)}"
              ${dose.notificationEnabled ? "checked" : ""}
              ${canEditSchedule ? "" : "disabled"}
              aria-label="Toggle reminders for ${escapeHTML(dose.name || "medication")}"
            >
            <span class="switch-slider"></span>
          </label>
        </div>

        <button
          type="button"
          class="medication-action-button"
          data-note="${escapeHTML(dose.key)}"
          aria-label="View ${escapeHTML(dose.name)} instructions"
          title="Instructions"
        >
          <i class="fa-regular fa-note-sticky"></i>
        </button>

        ${DoseUI.statusSelect(dose, { now })}

      </div>
    `;

    medicationList.appendChild(row);
  });

  container.appendChild(medicationList);

  if (highlightedDoseKey) {
    const target = medicationList.querySelector(".highlight");

    target?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
}

/* ========================================
   REMINDER TOGGLE PER MEDICATION
======================================== */

document.addEventListener("change", async event => {
  const toggle = event.target.closest("[data-notification-toggle]");

  if (!toggle) return;

  if (!Store.canManage(profileId(), "schedule")) {
    toggle.checked = !toggle.checked;
    Store.ui.toast("You have view-only access to this profile.", { type: "error" });
    return;
  }

  const medication = Store.getMedications(profileId()).find(item =>
    item.id === toggle.dataset.notificationToggle
  );

  if (!medication) return;

  medication.notificationEnabled = toggle.checked;

  const saved = await Store.saveMedicationNotifications(profileId(), medication);

  if (!saved.ok) {
    // Put the switch back and say why.
    medication.notificationEnabled = !toggle.checked;
    toggle.checked = medication.notificationEnabled;
    Store.ui.toast(saved.message, { type: "error" });
    return;
  }

  // Ask for browser permission at a natural moment (user just turned alerts on).
  if (toggle.checked && Store.reminders && Store.reminders.getStatus().permission === "default") {
    await Store.reminders.requestPermission();
  }

  renderTodaySchedule();
});

/* ========================================
   NOTE (INSTRUCTIONS) MODAL
======================================== */

document.addEventListener("click", event => {
  const noteButton = event.target.closest("[data-note]");

  if (!noteButton) return;

  const dose = Store.findDose(profileId(), noteButton.dataset.note);

  if (dose) openNote(dose);
});

function openNote(dose) {
  noteDoseKey = dose.key;

  const details = [
    ["Dose", dose.doseAmount || "Not provided"],
    ["Strength", dose.strength || "Not provided"],
    ["Form", dose.form || "Not provided"]
  ];

  if (dose.prescribingDoctor) {
    details.push(["Prescribed by", dose.prescribingDoctor]);
  }

  noteTitle.textContent = dose.name || "Instructions";

  noteDetails.innerHTML = details
    .map(([label, value]) => `
      <div>
        <dt>${escapeHTML(label)}</dt>
        <dd>${escapeHTML(value)}</dd>
      </div>
    `)
    .join("");

  const instructions = (dose.instructions || "").trim();

  noteContent.textContent = instructions || "No instructions were added for this medication.";
  noteContent.classList.toggle("is-empty", !instructions);

  if (noteMoreLink) {
    noteMoreLink.hidden = !Store.canView(profileId(), "medication");
  }

  noteOverlay.classList.add("open");
  noteOverlay.setAttribute("aria-hidden", "false");

  document.body.classList.add("modal-open");

  noteClose.focus();
}

function closeNote() {
  noteOverlay.classList.remove("open");
  noteOverlay.setAttribute("aria-hidden", "true");

  if (!datePreviewOverlay.classList.contains("open")) {
    document.body.classList.remove("modal-open");
  }

  noteDoseKey = null;
}

noteClose.addEventListener("click", closeNote);
noteDone.addEventListener("click", closeNote);

noteMoreLink?.addEventListener("click", event => {
  event.preventDefault();

  const dose = noteDoseKey ? Store.findDose(profileId(), noteDoseKey) : null;

  Store.nav.go("medications.html", dose ? { page: "medications", openMedId: dose.medicationId } : null);
});

noteOverlay.addEventListener("click", event => {
  if (event.target === noteOverlay) {
    closeNote();
  }
});

/* ========================================
   MONTH CALENDAR
======================================== */

function summarizeDay(doses) {
  if (!doses.length) return "";

  const done = doses.filter(dose => dose.status === "taken" || dose.status === "late").length;
  const missed = doses.filter(dose => dose.status === "missed").length;
  const pending = doses.length - done - missed;

  if (done === doses.length) return "all-taken";
  if (missed === doses.length) return "missed";
  if (pending === doses.length) return "upcoming";

  return "partial";
}

function renderCalendar() {
  if (!calendarGrid || !currentMonthLabel) return;

  const year = displayedMonth.getFullYear();
  const month = displayedMonth.getMonth();

  currentMonthLabel.textContent = displayedMonth.toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric"
    }
  );

  calendarGrid.innerHTML = "";

  renderWeekdays();

  if (accessLevel === "disabled") return;

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const startingDay = firstDay.getDay();
  const totalDays = lastDay.getDate();

  const totalCells = Math.ceil(
    (startingDay + totalDays) / 7
  ) * 7;

  // One query for the whole visible grid, grouped by date.
  const gridStart = new Date(year, month, 1 - startingDay);
  const gridEnd = new Date(year, month, 1 - startingDay + totalCells - 1);

  const byDate = {};

  Store.getDoses(profileId(), gridStart, gridEnd).forEach(dose => {
    (byDate[dose.date] || (byDate[dose.date] = [])).push(dose);
  });

  const todayString = formatDate(new Date());

  for (let i = 0; i < totalCells; i++) {
    const dayNumber = i - startingDay + 1;

    const cellDate = new Date(year, month, dayNumber);

    const dateString = formatDate(cellDate);

    const dayDoses = byDate[dateString] || [];

    const dayElement = document.createElement("button");

    dayElement.type = "button";
    dayElement.className = "calendar-day";

    dayElement.dataset.date = dateString;

    if (cellDate.getMonth() !== month) dayElement.classList.add("other-month");
    if (dateString === todayString) dayElement.classList.add("today");
    if (dateString === selectedDate) dayElement.classList.add("selected");

    const summary = summarizeDay(dayDoses);

    dayElement.innerHTML = `
      <span class="calendar-day-number">
        ${cellDate.getDate()}
      </span>

      <span class="calendar-day-indicators">
        ${summary ? `<i class="${summary}"></i>` : ""}
      </span>
    `;

    dayElement.setAttribute(
      "aria-label",
      `${formatDisplayDate(dateString)}, ${dayDoses.length} scheduled medications`
    );

    calendarGrid.appendChild(dayElement);
  }
}

/* ========================================
   WEEKDAY LABELS + LEGEND
======================================== */

function renderWeekdays() {
  let weekdays = document.querySelector(".calendar-weekdays");

  if (!weekdays) {
    weekdays = document.createElement("div");
    weekdays.className = "calendar-weekdays";

    calendarGrid.before(weekdays);
  }

  weekdays.innerHTML = `
    <span>Sun</span>
    <span>Mon</span>
    <span>Tue</span>
    <span>Wed</span>
    <span>Thu</span>
    <span>Fri</span>
    <span>Sat</span>
  `;

  let legend = document.querySelector(".calendar-legend");

  if (!legend) {
    legend = document.createElement("div");
    legend.className = "calendar-legend";

    calendarGrid.after(legend);
  }

  legend.innerHTML = `
    <span>
      <i class="legend-dot all-taken"></i>
      All Taken
    </span>

    <span>
      <i class="legend-dot upcoming"></i>
      Upcoming
    </span>

    <span>
      <i class="legend-dot partial"></i>
      Partial
    </span>

    <span>
      <i class="legend-dot missed"></i>
      Missed
    </span>
  `;
}

/* ========================================
   MONTH NAVIGATION
======================================== */

previousMonthButton.addEventListener("click", () => {
  displayedMonth.setMonth(displayedMonth.getMonth() - 1);

  selectedDate = null;

  renderCalendar();
});

nextMonthButton.addEventListener("click", () => {
  displayedMonth.setMonth(displayedMonth.getMonth() + 1);

  selectedDate = null;

  renderCalendar();
});

/* ========================================
   DATE INTERACTIONS
======================================== */

// CLICK: OPEN CENTERED MODAL

calendarGrid.addEventListener("click", event => {
  const day = event.target.closest(".calendar-day");

  if (!day || !day.dataset.date) return;

  selectedDate = day.dataset.date;

  displayedMonth = new Date(
    parseDate(selectedDate).getFullYear(),
    parseDate(selectedDate).getMonth(),
    1
  );

  renderCalendar();

  openDatePreview(selectedDate);
});

// HOVER: SHOW FLOATING PREVIEW

calendarGrid.addEventListener("pointerover", event => {

  if (event.pointerType !== "mouse") return;

  const day = event.target.closest(".calendar-day");

  if (!day || !calendarGrid.contains(day)) return;

  // Ignore movement between children of the same date

  if (day.contains(event.relatedTarget)) return;

  showDateHoverPreview(day.dataset.date, day);

});

// HIDE WHEN LEAVING A DATE

calendarGrid.addEventListener("pointerout", event => {

  if (event.pointerType !== "mouse") return;

  const day = event.target.closest(".calendar-day");

  if (!day) return;

  if (day.contains(event.relatedTarget)) return;

  hideDateHoverPreview();

});

// CLOSE MODAL

closeDatePreview.addEventListener("click", closeDatePreviewModal);

// CLOSE WHEN CLICKING DIMMED BACKGROUND

datePreviewOverlay.addEventListener("click", event => {
  if (event.target === datePreviewOverlay) {
    closeDatePreviewModal();
  }
});

// ESCAPE KEY (closes the top-most modal first)

document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;

  if (noteOverlay.classList.contains("open")) {
    closeNote();
    return;
  }

  if (datePreviewOverlay.classList.contains("open")) {
    closeDatePreviewModal();
  }
});

// HIDE HOVER PREVIEW WHEN SCROLLING

document.querySelector(".workspace").addEventListener(
  "scroll",
  hideDateHoverPreview
);

/* ========================================
   DATE PREVIEW CONTENT
======================================== */

// editable = true inside the modal (status can be changed),
// false for the floating hover preview (read only).

// limit = the most medications to list (used by the hover preview);
// the rest are summarised as "+ N more medications".

function renderDatePreviewContent(dateString, editable = false, limit = Infinity) {
  const allDoses = getDosesForDate(dateString);

  if (allDoses.length === 0) {
    return `
      <p class="preview-empty">
        No medications scheduled for this date.
      </p>
    `;
  }

  const now = new Date();

  const doses = allDoses.slice(0, limit);
  const hiddenCount = allDoses.length - doses.length;

  const rows = doses.map(dose => `
    <div class="preview-medication ${dose.key === highlightedDoseKey ? "highlight" : ""}"
         data-dose-key="${escapeHTML(dose.key)}">

      <span class="preview-medication-time">
        ${escapeHTML(Sched.formatTime12(dose.time))}
      </span>

      <div class="preview-medication-info">
        <strong>
          ${escapeHTML(dose.name || "Medication name")}
        </strong>

        <span>
          ${escapeHTML([dose.doseAmount, dose.strength].filter(Boolean).join(" · ") || "Dose amount")}
        </span>
      </div>

      ${
        editable
          ? DoseUI.statusSelect(dose, { now, className: "preview-status-control" })
          : DoseUI.badge(dose)
      }

    </div>
  `).join("");

  const more = hiddenCount > 0
    ? `<div class="preview-more">+ ${hiddenCount} more ${hiddenCount === 1 ? "medication" : "medications"}</div>`
    : "";

  return rows + more;
}

/* ========================================
   FLOATING HOVER PREVIEW
======================================== */

function showDateHoverPreview(dateString, dayElement) {
  if (!dateHoverPreview || accessLevel === "disabled") return;

  dateHoverPreview.innerHTML = `
    <h3>${escapeHTML(formatDisplayDate(dateString))}</h3>

    <div class="preview-medications">
      ${renderDatePreviewContent(dateString, false, 3)}
    </div>
  `;

  const rect = dayElement.getBoundingClientRect();

  const previewWidth = 300;
  const previewHeight = dateHoverPreview.offsetHeight || 180;

  let left = rect.left + rect.width / 2 - previewWidth / 2;
  let top = rect.bottom + 10;

  // Keep preview inside screen horizontally

  left = Math.max(
    12,
    Math.min(left, window.innerWidth - previewWidth - 12)
  );

  // Display above the date if there isn't enough room below

  if (top + previewHeight > window.innerHeight - 12) {
    top = rect.top - previewHeight - 10;
  }

  dateHoverPreview.style.left = `${left}px`;
  dateHoverPreview.style.top = `${Math.max(12, top)}px`;

  dateHoverPreview.classList.add("visible");
  dateHoverPreview.setAttribute("aria-hidden", "false");
}

function hideDateHoverPreview() {
  dateHoverPreview.classList.remove("visible");
  dateHoverPreview.setAttribute("aria-hidden", "true");
}

/* ========================================
   CENTERED DATE PREVIEW MODAL
======================================== */

function refreshDatePreview() {
  if (!previewDate) return;

  datePreviewTitle.textContent = formatDisplayDate(previewDate);

  const isFuture = parseDate(previewDate) > Sched.startOfDay(new Date());
  const canEdit = accessLevel === "manage";

  previewMedications.innerHTML = `
    ${
      getDosesForDate(previewDate).length && canEdit
        ? `<p class="preview-hint">
             ${isFuture
               ? "Doses on future dates can be recorded once the day arrives."
               : ""}
           </p>`
        : ""
    }
    ${renderDatePreviewContent(previewDate, true)}
  `;
}

function openDatePreview(dateString) {
  hideDateHoverPreview();

  previewDate = dateString;

  refreshDatePreview();

  datePreviewOverlay.classList.add("open");

  datePreviewOverlay.setAttribute("aria-hidden", "false");

  document.body.classList.add("modal-open");

  closeDatePreview.focus();
}

function closeDatePreviewModal() {
  datePreviewOverlay.classList.remove("open");

  datePreviewOverlay.setAttribute("aria-hidden", "true");

  document.body.classList.remove("modal-open");

  previewDate = null;
}

/* ========================================
   RE-RENDERING (profile / data / time)
======================================== */

function renderAll() {
  applyScheduleAccess();

  if (accessLevel === "disabled") {
    closeDatePreviewModal();
    closeNote();
  }

  renderTodaySchedule();
  renderCalendar();
  refreshDatePreview();
}

// Do not rebuild the page while the user is choosing a status.
function userIsInteractingWithSelect() {
  const active = document.activeElement;

  return Boolean(active && active.matches && active.matches("[data-status-select]"));
}

document.addEventListener("medisync:profilechange", () => {
  highlightedDoseKey = null;

  closeNote();
  closeDatePreviewModal();

  renderAll();
});

document.addEventListener("medisync:datachange", renderAll);

// Statuses depend on the clock (Upcoming -> Due -> Missed).
setInterval(() => {
  if (!userIsInteractingWithSelect()) renderAll();
}, 30000);

/* ========================================
   NAVIGATION HINTS
   (from notifications and the Dashboard)
======================================== */

function handleHint() {
  const hint = Store.nav.consumeHint("calendar");

  if (!hint || accessLevel === "disabled") return;

  if (hint.tab === "month") {
    switchTab("month");
  } else {
    switchTab("today");
  }

  if (hint.doseKey) {
    highlightedDoseKey = hint.doseKey;
    renderTodaySchedule();

    // The highlight is only a pointer; fade it after a moment.
    setTimeout(() => {
      highlightedDoseKey = null;
      document.querySelectorAll(".medication-row.highlight, .preview-medication.highlight")
        .forEach(row => row.classList.remove("highlight"));
    }, 4000);
  }

  if (hint.date) {
    selectedDate = hint.date;
    displayedMonth = new Date(parseDate(hint.date).getFullYear(), parseDate(hint.date).getMonth(), 1);
    renderCalendar();

    if (hint.openPreview) {
      openDatePreview(hint.date);

      previewMedications.querySelector(".preview-medication.highlight")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
}

document.addEventListener("medisync:applyhint", handleHint);

/* ========================================
   INITIALIZATION
======================================== */

function initializeCalendar() {
  if (!todayPanel || !monthPanel) {
    console.error("Calendar panels could not be found.");
    return;
  }

  switchTab("today");

  renderAll();

  handleHint();
}

initializeCalendar();
