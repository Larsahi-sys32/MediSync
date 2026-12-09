/* ========================================
   MEDISYNC - DASHBOARD

   Everything shown here is calculated from the
   shared store for the SELECTED profile, using the
   same dose statuses and grace period as the
   Calendar and Adherence pages.
======================================== */

(function () {
  "use strict";

  const Store = window.MediSync;
  const Sched = window.MSSchedule;
  const Report = window.MSReport;
  const History = window.MSDoseHistory;
  const escapeHTML = Store.ui.escapeHTML;

  const workspace = document.querySelector(".workspace");

  if (!workspace) return;

  /* ---------- helpers ---------- */

  function getGreeting() {
    const hour = new Date().getHours();

    if (hour < 12) return "Good morning!";
    if (hour < 18) return "Good afternoon!";

    return "Good evening!";
  }

  function unitLabel(medication, count) {
    const forms = { Tablet: "tablet", Capsule: "capsule", Patch: "patch" };
    const base = forms[medication.form] || "unit";

    return `${count} ${base}${Number(count) === 1 ? "" : "s"}`;
  }

  function statusText(dose) {
    return window.MSDoseUI.BADGE_TEXT[dose.status] || dose.status;
  }

  const PERIODS = [
    { id: "morning", title: "Morning medication", icon: "fa-sun", from: 0, to: 12 },
    { id: "afternoon", title: "Afternoon medication", icon: "fa-cloud-sun", from: 12, to: 18 },
    { id: "evening", title: "Evening medication", icon: "fa-moon", from: 18, to: 24 }
  ];

  /* ---------- section builders ---------- */

  function buildProgress(doses) {
    const done = doses.filter(dose => dose.status === "taken" || dose.status === "late").length;
    const missed = doses.filter(dose => dose.status === "missed").length;
    const percent = doses.length ? Math.round((done / doses.length) * 100) : 0;

    return `
      <article class="overview-card progress-card is-link" data-go="progress" tabindex="0" role="link"
               aria-label="Today's progress: ${done} of ${doses.length} doses taken. Go to today's schedule.">
        <h2>Today’s Progress</h2>

        <p class="progress-number">${doses.length ? `${done} of ${doses.length}` : "- of -"}</p>

        <div class="progress-track" role="progressbar" aria-label="Today's medication progress"
             aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-current" style="width:${percent}%"></div>
        </div>

        <p class="progress-description">Doses taken</p>
      </article>
    `;
  }

  function findNextDose(profileId, todayDoses) {
    const now = new Date();

    let next = todayDoses.find(dose => dose.status === "upcoming" || dose.status === "due");

    if (!next) {
      const tomorrow = Sched.addDays(Sched.startOfDay(now), 1);

      next = Store.getDoses(profileId, tomorrow, Sched.addDays(tomorrow, 6), now)[0] || null;
    }

    return next;
  }

  function buildNextDose(next) {
    if (!next) {
      return `
        <article class="overview-card next-dose-card">
          <h2>Next dose</h2>
          <p class="next-dose-time">No upcoming doses</p>
          <div class="next-dose-details">
            <span class="next-dose-medication">Nothing is scheduled</span>
          </div>
        </article>
      `;
    }

    const isToday = next.date === Sched.formatDate(new Date());

    const label = next.status === "due"
      ? "Due now"
      : isToday
        ? Sched.formatTime12(next.time)
        : `${next.scheduledAt.toLocaleDateString("en-US", { weekday: "short" })} ${Sched.formatTime12(next.time)}`;

    return `
      <article class="overview-card next-dose-card is-link" data-go="next" tabindex="0" role="link"
               aria-label="Next dose: ${escapeHTML(next.name)} at ${escapeHTML(Sched.formatTime12(next.time))}. View in schedule.">
        <h2>Next dose</h2>
        <p class="next-dose-time">${escapeHTML(label)}</p>

        <div class="next-dose-details">
          <span class="next-dose-medication">
            ${escapeHTML(next.name)}${next.status === "due" ? ` · ${escapeHTML(Sched.formatTime12(next.time))}` : ""}
          </span>

          <a href="calendar.html" class="details-link" data-go="med-details">
            View details <span>→</span>
          </a>
        </div>
      </article>
    `;
  }

  // Same calculation as the "Adherence Rate" card on the Adherence page (This Week).
  function buildAdherence(profileId) {
    const percent = Report.computeReport(profileId, "this-week").stats.rate;

    return `
      <article class="overview-card is-link" data-go="adherence" tabindex="0" role="link"
               aria-label="This week's adherence ${percent === null ? "not available" : `${percent} percent`}. View dose history.">
        <h2>This week</h2>
        <p class="progress-number">${percent === null ? "--" : `${percent}%`}</p>

        <div class="progress-track" role="progressbar" aria-label="Weekly adherence"
             aria-valuenow="${percent || 0}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-current" style="width:${percent || 0}%"></div>
        </div>

        <p class="progress-description">Adherence rate</p>
      </article>
    `;
  }

  function buildSchedule(doses) {
    const cards = PERIODS.map(period => {
      const items = doses.filter(dose => {
        const hour = Math.floor(Sched.toMinutes(dose.time) / 60);
        return hour >= period.from && hour < period.to;
      });

      const taken = items.filter(dose => dose.status === "taken" || dose.status === "late").length;
      const missed = items.filter(dose => dose.status === "missed").length;

      let summaryClass = "upcoming";
      let summary = "Nothing scheduled";

      if (items.length) {
        if (taken === items.length) {
          summaryClass = "taken";
          summary = items.length === 1 ? "Taken" : "All taken";
        } else if (missed) {
          summaryClass = "missed";
          summary = `${missed} missed · ${taken} of ${items.length} taken`;
        } else {
          summary = taken ? `${taken} of ${items.length} taken` : "Upcoming";
        }
      }

      return `
        <article class="schedule-card ${period.id}-card ${items.length && taken === items.length ? "taken" : ""}">
          <i class="fa-solid ${period.icon} schedule-icon"></i>
          <h3>${period.title}</h3>

          ${
            items.length
              ? `<ul class="schedule-dose-list">
                  ${items.map(dose => `
                    <li>
                      <button type="button" class="schedule-dose" data-dose-key="${escapeHTML(dose.key)}"
                              aria-label="${escapeHTML(dose.name)} at ${escapeHTML(Sched.formatTime12(dose.time))}, ${escapeHTML(statusText(dose))}. Open in schedule.">
                        <span class="schedule-dose-time">${escapeHTML(Sched.formatTime12(dose.time))}</span>
                        <span class="schedule-dose-name">${escapeHTML(dose.name)}</span>
                        ${window.MSDoseUI.badge(dose)}
                      </button>
                    </li>
                  `).join("")}
                </ul>`
              : `<p class="schedule-empty">No doses in the ${period.id}.</p>`
          }

          <span class="schedule-status ${summaryClass}">${escapeHTML(summary)}</span>
        </article>
      `;
    }).join("");

    return `
      <section class="schedule-section" id="todays-schedule">
        <div class="section-heading">
          <h2>Today’s schedule</h2>

          <a href="calendar.html" class="details-link">
            View full schedule <span>→</span>
          </a>
        </div>

        <div class="schedule-cards">${cards}</div>
      </section>
    `;
  }

  function findRefillCandidate(profileId) {
    return Store.getMedications(profileId)
      .filter(medication => medication.status !== "inactive")
      .map(medication => ({ medication, days: Sched.daysRemaining(medication) }))
      .filter(item => item.days !== null && item.days <= Store.CONFIG.refillThresholdDays)
      .sort((a, b) => a.days - b.days)[0] || null;
  }

  function buildRefill(profileId, canRefill) {
    const candidate = findRefillCandidate(profileId);

    if (!candidate) {
      return `
        <section class="refill-card is-ok">
          <i class="fa-solid fa-retweet refill-icon"></i>
          <div class="refill-information">
            <h2>Refill reminder</h2>
            <p>All tracked medications have enough stock for now.</p>
          </div>
        </section>
      `;
    }

    const { medication, days } = candidate;
    const owner = profileId === "self" ? "Your" : `${escapeHTML(Store.getProfile(profileId).name)}’s`;

    const when = days <= 0
      ? "has run out"
      : `runs out in ${days} ${days === 1 ? "day" : "days"}`;

    return `
      <section class="refill-card">
        <i class="fa-solid fa-retweet refill-icon"></i>

        <div class="refill-information">
          <h2>Refill reminder</h2>
          <p>
            ${owner} ${escapeHTML(medication.name)} ${when}
            (${escapeHTML(unitLabel(medication, medication.quantityAvailable))} left).
          </p>
        </div>

        <button type="button" class="ms-btn ms-btn-primary ms-btn-small" data-refill="${escapeHTML(medication.id)}"
                ${canRefill ? "" : "disabled"}
                ${canRefill ? "" : 'title="You have view-only access to this profile’s medications."'}>
          <i class="fa-solid fa-plus" aria-hidden="true"></i> Refill
        </button>
      </section>
    `;
  }

  function buildRestricted(title, text) {
    return `
      <section class="refill-card is-ok">
        <i class="fa-solid fa-lock refill-icon"></i>
        <div class="refill-information">
          <h2>${escapeHTML(title)}</h2>
          <p>${escapeHTML(text)}</p>
        </div>
      </section>
    `;
  }

  function buildEmpty(profileId) {
    const isOwn = profileId === "self";
    const name = Store.getProfile(profileId).name;

    return `
      <section class="empty-dashboard">
        <div class="empty-dashboard-icon"><i class="fa-solid fa-capsules"></i></div>
        <h2>No medications yet</h2>
        <p>${
          isOwn
            ? "Add your medications to see your daily progress, upcoming doses, and refill reminders here."
            : `There are no medications added to ${escapeHTML(name)}’s profile yet.`
        }</p>
        ${
          isOwn || Store.canManage(profileId, "medication")
            ? `<a href="medications.html" class="empty-dashboard-button">
                 <i class="fa-solid fa-plus"></i><span>Go to Medications</span>
               </a>`
            : ""
        }
      </section>
    `;
  }

  /* ---------- render ---------- */

  let nextDoseCache = null;
  let scheduleHighlightUntil = 0;

  function render() {
    const profileId = Store.getCurrentProfileId();
    const schedule = Store.getAccess(profileId, "schedule");
    const medication = Store.getAccess(profileId, "medication");
    const reports = Store.getAccess(profileId, "reports");

    const greeting = `
      <section class="greeting">
        <h1>${getGreeting()}</h1>
        <p>${
          profileId === "self"
            ? "Here’s your medication overview for today."
            : `Here’s ${escapeHTML(Store.getProfile(profileId).name)}’s medication overview for today.`
        }</p>
      </section>
    `;

    // Nothing visible at all => single no-access state.
    if (schedule === "disabled" && medication === "disabled") {
      workspace.innerHTML = "";
      Store.shell.applyAccess("schedule");
      return;
    }

    const hasMedications = Store.getMedications(profileId).length > 0;

    let html = greeting;

    if (!hasMedications) {
      html += buildEmpty(profileId);
    } else {
      const todayDoses = schedule === "disabled"
        ? []
        : Store.getDosesForDate(profileId, Sched.formatDate(new Date()));

      nextDoseCache = schedule === "disabled" ? null : findNextDose(profileId, todayDoses);

      if (schedule !== "disabled") {
        const cards = [buildProgress(todayDoses), buildNextDose(nextDoseCache)];

        if (reports !== "disabled") cards.push(buildAdherence(profileId));

        html += `<section class="overview-cards ${cards.length === 3 ? "has-three" : ""}">${cards.join("")}</section>`;
        html += buildSchedule(todayDoses);
      } else {
        html += buildRestricted(
          "Schedule is not shared",
          "You do not have permission to view this person’s dose schedule."
        );
      }

      html += medication === "disabled"
        ? buildRestricted("Refills are not shared", "You do not have permission to view this person’s medication stock.")
        : buildRefill(profileId, medication === "manage");
    }

    workspace.innerHTML = html;

    // A re-render (timer / data change) must not cut the highlight short.
    if (Date.now() < scheduleHighlightUntil) {
      document.getElementById("todays-schedule")?.classList.add("is-highlighted");
    }

    // Banner for view-only profiles (uses the most relevant area).
    Store.shell.applyAccess(schedule !== "disabled" ? "schedule" : "medication");
  }

  /* ---------- interactions ---------- */

  workspace.addEventListener("click", event => {
    const profileId = Store.getCurrentProfileId();

    const refill = event.target.closest("[data-refill]");

    if (refill) {
      if (!Store.canManage(profileId, "medication")) return;

      // Reuse the Medications page refill dialog.
      Store.nav.go("medications.html", { page: "medications", refillMedId: refill.dataset.refill });
      return;
    }

    const medLink = event.target.closest("[data-go='med-details']");

    if (medLink) {
      event.preventDefault();
      event.stopPropagation();

      // Same destination as clicking the Next dose card itself.
      goFromCard("next", profileId);

      return;
    }

    const dose = event.target.closest(".schedule-dose");

    if (dose) {
      Store.nav.go("calendar.html", { page: "calendar", tab: "today", doseKey: dose.dataset.doseKey });
      return;
    }

    const card = event.target.closest("[data-go]");

    if (card) goFromCard(card.dataset.go, profileId);
  });

  workspace.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;

    const card = event.target.closest("[data-go]");

    if (!card || card.tagName === "A") return;

    event.preventDefault();
    goFromCard(card.dataset.go, Store.getCurrentProfileId());
  });

  // Scroll to Today's schedule and highlight it for a moment.
  function showTodaySchedule() {
    const section = document.getElementById("todays-schedule");

    if (!section) return;

    scheduleHighlightUntil = Date.now() + 2600;

    section.classList.remove("is-highlighted");
    void section.offsetWidth; // restart the animation if it is clicked again
    section.classList.add("is-highlighted");

    section.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });

    setTimeout(() => {
      scheduleHighlightUntil = 0;
      document.getElementById("todays-schedule")?.classList.remove("is-highlighted");
    }, 2600);
  }

  function goFromCard(kind, profileId) {
    if (kind === "progress") {
      showTodaySchedule();
    } else if (kind === "next" && nextDoseCache) {
      // Calendar scrolls to this dose and highlights it.
      const isToday = nextDoseCache.date === Sched.formatDate(new Date());

      Store.nav.go("calendar.html", isToday
        ? { page: "calendar", tab: "today", doseKey: nextDoseCache.key }
        : { page: "calendar", tab: "month", date: nextDoseCache.date, openPreview: true, doseKey: nextDoseCache.key });
    } else if (kind === "adherence") {
      // Same dialog as the Adherence Rate card on the Adherence page.
      History.open({
        getReport: () => Report.computeReport(Store.getCurrentProfileId(), "this-week"),
        filter: "all",
        title: "Adherence Rate - Dose History",
        returnFocus: document.activeElement
      });
    }
  }

  document.addEventListener("medisync:profilechange", render);
  document.addEventListener("medisync:datachange", render);

  // Dose states change with the clock.
  setInterval(() => {
    render();

    if (!document.activeElement || !document.activeElement.matches("[data-status-select]")) History.refresh();
  }, 30000);

  render();
})();
