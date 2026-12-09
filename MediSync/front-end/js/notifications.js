/* ========================================
   MEDISYNC - NOTIFICATIONS PANEL

   One implementation shared by every page.
   Notifications are generated from real data
   (missed doses, low stock, connection requests,
   fired reminders), keep read / dismissed state,
   and act on click depending on their type.

   The panel shows notifications for the selected
   profile plus account-level ones (connections).
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;
  const S = global.MSSchedule;

  if (!Store) return;

  const escapeHTML = Store.ui.escapeHTML;

  const TYPE_ICONS = {
    medication: { icon: "fa-clock-rotate-left", className: "medication-notification" },
    missed: { icon: "fa-circle-question", className: "missed-dose-notification" },
    refill: { icon: "fa-arrows-rotate", className: "refill-notification" },
    connection: { icon: "fa-handshake", className: "connection-notification" }
  };

  const MISSED_LOOKBACK_HOURS = 48;
  const SEEDED_REQUEST_AGE_DAYS = { r1: 5, r2: 3 };

  /* ----------------------------------------
     DATA
  ---------------------------------------- */

  function add(notification) {
    const list = Store.getNotifications();

    if (list.some(item => item.id === notification.id)) return false;

    list.unshift(Object.assign({
      read: false,
      dismissed: false,
      createdAt: Date.now()
    }, notification));

    // Keep the stored list from growing forever.
    if (list.length > 150) list.length = 150;

    Store.save();

    return true;
  }

  function removeWhere(predicate) {
    const list = Store.getNotifications();
    const before = list.length;

    for (let index = list.length - 1; index >= 0; index--) {
      if (predicate(list[index])) list.splice(index, 1);
    }

    return list.length !== before;
  }

  function visibleList() {
    const profileId = Store.getCurrentProfileId();

    return Store.getNotifications()
      .filter(item => !item.dismissed)
      .filter(item => !item.profileId || item.profileId === profileId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  const unreadCount = () => visibleList().filter(item => !item.read).length;

  /*
    Creates / refreshes notifications that come from stored data.
    Safe to call repeatedly: ids prevent duplicates.
  */
  function sync() {
    const prefs = Store.getPrefs();
    const profileId = Store.getCurrentProfileId();
    const profile = Store.getProfile(profileId);
    const isSelf = profileId === "self";
    const now = new Date();
    let changed = false;

    // MISSED DOSES (grace period expired with nothing recorded)
    if (prefs.missedDoseAlerts && Store.canView(profileId, "schedule")) {
      const from = S.addDays(S.startOfDay(now), -3);

      Store.getDoses(profileId, from, now, now).forEach(dose => {
        if (dose.status !== "missed" || !dose.auto) return;

        const deadline = dose.scheduledAt.getTime() + Store.getGraceMinutes() * 60000;

        if (now.getTime() - deadline > MISSED_LOOKBACK_HOURS * 3600000) return;

        changed = add({
          id: `missed:${profileId}:${dose.key}`,
          type: "missed",
          title: "Missed Dose",
          body: isSelf
            ? `You missed your ${dose.name} dose`
            : `${profile.name} missed their ${dose.name} dose`,
          createdAt: deadline,
          profileId,
          target: { page: "calendar", tab: "month", date: dose.date, openPreview: true }
        }) || changed;
      });
    }

    // REFILL REMINDERS (low stock)
    const lowStockIds = new Set();

    if (prefs.refillReminders && Store.canView(profileId, "medication")) {
      Store.getMedications(profileId).forEach(medication => {
        if (medication.status === "inactive") return;

        const days = S.daysRemaining(medication);

        if (days === null || days > Store.CONFIG.refillThresholdDays) return;

        const id = `refill:${profileId}:${medication.id}`;
        const body = days <= 0
          ? `${isSelf ? "Your" : `${profile.name}'s`} ${medication.name} has run out`
          : `${isSelf ? "Your" : `${profile.name}'s`} ${medication.name} runs out in ${days} ${days === 1 ? "day" : "days"}`;

        lowStockIds.add(id);

        const existing = Store.getNotifications().find(item => item.id === id);

        if (existing) {
          if (existing.body !== body) {
            existing.body = body;
            changed = true;
          }
        } else {
          changed = add({
            id,
            type: "refill",
            title: "Refill Reminder",
            body,
            createdAt: Date.now(),
            profileId,
            target: { page: "medications", refillMedId: medication.id }
          }) || changed;
        }
      });
    }

    // Refill reminders that are no longer true (stock refilled / med removed).
    changed = removeWhere(item =>
      item.type === "refill" &&
      item.profileId === profileId &&
      !lowStockIds.has(item.id)
    ) || changed;

    // CONNECTION REQUESTS (account level)
    const pendingIds = new Set();

    if (prefs.connectionRequests) {
      Store.getCare().incomingRequests.forEach(request => {
        const id = `conn:${request.id}`;

        pendingIds.add(id);

        const ageDays = SEEDED_REQUEST_AGE_DAYS[request.id] || 0;

        changed = add({
          id,
          type: "connection",
          title: "Connection Request",
          body: `${request.name} ${(request.detail || "wants to connect").replace(/^Wants/, "wants")}`,
          createdAt: Date.now() - ageDays * 86400000,
          profileId: null,
          target: { page: "settings", openConnectionRequests: true }
        }) || changed;
      });
    }

    changed = removeWhere(item => item.type === "connection" && !pendingIds.has(item.id)) || changed;

    if (changed) Store.save();
  }

  /* ----------------------------------------
     TIME LABELS
  ---------------------------------------- */

  function timeLabel(timestamp) {
    const date = new Date(timestamp);
    const startToday = S.startOfDay(new Date()).getTime();

    if (timestamp >= startToday) {
      return S.formatTime12(`${S.pad(date.getHours())}:${S.pad(date.getMinutes())}`);
    }

    const days = Math.max(1, Math.round((startToday - S.startOfDay(date).getTime()) / 86400000));

    return `${days}D ago`;
  }

  function groupOf(timestamp) {
    const now = new Date();
    const startToday = S.startOfDay(now).getTime();

    if (timestamp >= startToday) return "Today";
    if (timestamp >= startToday - 6 * 86400000) return "Earlier This Week";

    return "Older";
  }

  /* ----------------------------------------
     PANEL
  ---------------------------------------- */

  let overlay;
  let panel;
  let bellButton;
  let badge;
  let lastFocus = null;

  function renderItem(item) {
    const meta = TYPE_ICONS[item.type] || TYPE_ICONS.medication;

    return `
      <article class="notification-item ${item.read ? "" : "unread"}" data-notification-id="${escapeHTML(item.id)}">
        <button type="button" class="notification-main" data-notification-open
                aria-label="${escapeHTML(item.title)}: ${escapeHTML(item.body)}${item.read ? "" : " (unread)"}">
          <i class="fa-solid ${meta.icon} notification-icon ${meta.className}"></i>

          <div class="notification-information">
            <h4>${escapeHTML(item.title)}</h4>
            <p>${escapeHTML(item.body)}</p>
          </div>

          <span class="notification-time">${escapeHTML(timeLabel(item.createdAt))}</span>
        </button>
      </article>
    `;
  }

  function renderPanel() {
    if (!panel) return;

    const items = visibleList();
    const unread = items.filter(item => !item.read).length;

    const groups = ["Today", "Earlier This Week", "Older"]
      .map(name => ({ name, items: items.filter(item => groupOf(item.createdAt) === name) }))
      .filter(group => group.items.length);

    panel.innerHTML = `
      <header class="notifications-header">
        <h2 id="notifications-title">Notifications</h2>

        <div class="notifications-header-actions">
          <button type="button" class="notifications-text-button" data-notifications-read-all
                  ${unread ? "" : "disabled"}>
            Mark all read
          </button>

          <button type="button" class="notifications-close" data-notifications-close
                  aria-label="Close notifications" title="Close">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      </header>

      <div class="notifications-content">
        ${
          groups.length
            ? groups.map((group, index) => `
                <section class="notification-group ${index > 0 ? "earlier-notifications" : ""}">
                  <h3 class="notification-group-title">${escapeHTML(group.name)}</h3>
                  ${group.items.map(renderItem).join("")}
                </section>
              `).join("")
            : `
                <div class="notifications-empty">
                  <i class="fa-regular fa-bell-slash" aria-hidden="true"></i>
                  <h3>You're all caught up</h3>
                  <p>New reminders and alerts will appear here.</p>
                </div>
              `
        }

        ${
          items.length
            ? `<div class="notifications-footer">
                 <button type="button" class="notifications-text-button" data-notifications-clear>
                   Clear all
                 </button>
               </div>`
            : ""
        }
      </div>
    `;

    updateBadge(unread);
  }

  function updateBadge(unread = unreadCount()) {
    if (!bellButton) return;

    if (!badge) {
      badge = document.createElement("span");
      badge.className = "notification-badge";
      badge.setAttribute("aria-hidden", "true");
      bellButton.appendChild(badge);
    }

    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? "9+" : String(unread);

    bellButton.setAttribute(
      "aria-label",
      unread ? `Notifications, ${unread} unread` : "Notifications"
    );
  }

  function openPanel() {
    sync();
    renderPanel();

    lastFocus = document.activeElement;

    overlay.classList.add("active");
    overlay.setAttribute("aria-hidden", "false");
    bellButton.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";

    panel.querySelector("[data-notifications-close]")?.focus();
  }

  function closePanel() {
    overlay.classList.remove("active");
    overlay.setAttribute("aria-hidden", "true");
    bellButton.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";

    (lastFocus && lastFocus.focus ? lastFocus : bellButton).focus();
  }

  const isOpen = () => overlay.classList.contains("active");

  /* ----------------------------------------
     ACTIONS
  ---------------------------------------- */

  /* ----------------------------------------
     DETAILS MODAL
     Clicking a notification opens this first. From here the
     person can go to the related page, mark it read or delete it.
  ---------------------------------------- */

  let detailOverlay = null;
  let detailItemId = null;
  let detailFocus = null;

  function actionLabel(item) {
    const target = item.target || {};

    if (target.page === "calendar") return item.type === "medication" ? "View in schedule" : "View in calendar";
    if (target.page === "medications") return target.refillMedId ? "Go to refill" : "View medication";
    if (target.page === "settings") return "View request";
    if (target.page === "adherence") return "View report";

    return "";
  }

  function fullTime(timestamp) {
    return new Date(timestamp).toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function detailItem() {
    return Store.getNotifications().find(entry => entry.id === detailItemId) || null;
  }

  function ensureDetailOverlay() {
    if (detailOverlay) return detailOverlay;

    detailOverlay = document.createElement("div");
    detailOverlay.className = "notification-detail-overlay";
    detailOverlay.setAttribute("aria-hidden", "true");

    detailOverlay.addEventListener("click", event => {
      if (event.target === detailOverlay || event.target.closest("[data-detail-close]")) {
        closeDetail();
        return;
      }

      const item = detailItem();

      if (!item) return;

      if (event.target.closest("[data-detail-open]")) {
        closeDetail(false);
        openNotification(item);
        return;
      }

      if (event.target.closest("[data-detail-read]")) {
        item.read = true;
        Store.save();
        renderPanel();
        renderDetail(item);
        return;
      }

      if (event.target.closest("[data-detail-delete]")) {
        item.dismissed = true;
        Store.save();
        closeDetail();
        renderPanel();
      }
    });

    document.body.appendChild(detailOverlay);

    return detailOverlay;
  }

  function renderDetail(item) {
    const meta = TYPE_ICONS[item.type] || TYPE_ICONS.medication;
    const label = actionLabel(item);
    const profile = item.profileId ? Store.getProfile(item.profileId) : null;

    detailOverlay.innerHTML = `
      <section class="notification-detail" role="dialog" aria-modal="true"
               aria-labelledby="notification-detail-title">
        <button type="button" class="notification-detail-close" data-detail-close aria-label="Close">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>

        <div class="notification-detail-header">
          <i class="fa-solid ${meta.icon} notification-detail-icon ${meta.className}" aria-hidden="true"></i>

          <div>
            <h2 id="notification-detail-title">${escapeHTML(item.title)}</h2>
          </div>
        </div>

        <p class="notification-detail-body">${escapeHTML(item.body)}</p>

        <dl class="notification-detail-meta">
          <div>
            <dt>Received</dt>
            <dd>${escapeHTML(fullTime(item.createdAt))}</dd>
          </div>

          ${
            profile && !profile.isSelf
              ? `<div><dt>Profile</dt><dd>${escapeHTML(profile.name)}</dd></div>`
              : ""
          }

          <div>
            <dt>Status</dt>
            <dd>${item.read ? "Read" : "Unread"}</dd>
          </div>
        </dl>

        <div class="notification-detail-actions">
          ${
            label
              ? `<button type="button" class="ms-btn ms-btn-primary" data-detail-open>
                   ${escapeHTML(label)}
                 </button>`
              : ""
          }

          <button type="button" class="ms-btn ms-btn-secondary" data-detail-read ${item.read ? "disabled" : ""}>
            <i class="fa-solid fa-check" aria-hidden="true"></i>
          </button>

          <button type="button" class="ms-btn ms-btn-secondary notification-detail-delete" data-detail-delete>
            <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
          </button>
        </div>
      </section>
    `;
  }

  function openDetail(item, trigger) {
    ensureDetailOverlay();

    detailItemId = item.id;
    detailFocus = trigger || null;

    renderDetail(item);

    detailOverlay.classList.add("open");
    detailOverlay.setAttribute("aria-hidden", "false");

    detailOverlay.querySelector("[data-detail-open], [data-detail-read]:not(:disabled), [data-detail-close]")?.focus();
  }

  function closeDetail(restoreFocus = true) {
    if (!detailOverlay || !detailOverlay.classList.contains("open")) return;

    detailOverlay.classList.remove("open");
    detailOverlay.setAttribute("aria-hidden", "true");

    detailItemId = null;

    if (restoreFocus && detailFocus && document.contains(detailFocus)) detailFocus.focus();

    detailFocus = null;
  }

  const isDetailOpen = () => Boolean(detailOverlay && detailOverlay.classList.contains("open"));

  function openNotification(item) {
    item.read = true;
    Store.save();

    const target = item.target || {};
    const page = target.page ? `${target.page}.html` : null;

    // Make sure the correct profile is selected for profile-specific items.
    if (item.profileId && item.profileId !== Store.getCurrentProfileId()) {
      Store.setCurrentProfileId(item.profileId);
    }

    closePanel();

    if (!page) {
      renderPanel();
      return;
    }

    const hint = Object.assign({}, target);

    if (item.type === "medication") {
      hint.tab = "today";
      hint.doseKey = item.doseKey;
    }

    const onSamePage = global.location.pathname.endsWith(`/${page}`);

    if (onSamePage) {
      Store.nav.setHint(hint);
      Store.emit("medisync:applyhint", {});
      renderPanel();
      return;
    }

    Store.nav.go(page, hint);
  }

  function handlePanelClick(event) {
    if (event.target.closest("[data-notifications-close]")) {
      closePanel();
      return;
    }

    if (event.target.closest("[data-notifications-read-all]")) {
      visibleList().forEach(item => { item.read = true; });
      Store.save();
      renderPanel();
      return;
    }

    if (event.target.closest("[data-notifications-clear]")) {
      visibleList().forEach(item => { item.dismissed = true; });
      Store.save();
      renderPanel();
      return;
    }

    const element = event.target.closest("[data-notification-id]");

    if (!element) return;

    const item = Store.getNotifications().find(entry => entry.id === element.dataset.notificationId);

    if (!item) return;

    if (event.target.closest("[data-notification-dismiss]")) {
      item.dismissed = true;
      Store.save();
      renderPanel();
      return;
    }

    if (event.target.closest("[data-notification-open]")) {
      openDetail(item, element.querySelector("[data-notification-open]"));
    }
  }

  /* ----------------------------------------
     INIT
  ---------------------------------------- */

  function init() {
    bellButton = document.getElementById("notification-button");
    overlay = document.getElementById("notifications-overlay");

    if (!bellButton || !overlay) return;

    panel = overlay.querySelector(".notifications-panel");

    if (!panel) return;

    bellButton.addEventListener("click", () => (isOpen() ? closePanel() : openPanel()));

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        closePanel();
        return;
      }

      handlePanelClick(event);
    });

    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;

      // The details modal sits on top, so it closes first.
      if (isDetailOpen()) {
        event.stopPropagation();
        closeDetail();
        return;
      }

      if (isOpen()) closePanel();
    }, true);

    // Keep the same state across profile switches / data changes.
    const refresh = () => {
      sync();
      renderPanel();
    };

    document.addEventListener("medisync:profilechange", refresh);
    document.addEventListener("medisync:datachange", refresh);

    refresh();

    // Re-check once a minute (new missed doses, relative times).
    setInterval(refresh, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  Store.notifications = { add, sync, openPanel, closePanel, render: renderPanel };
})(window);
