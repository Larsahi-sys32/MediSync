/* ========================================
   MEDISYNC - MEDICATION REMINDERS

   Uses the browser Notification API to alert the
   user when a scheduled dose of the SELECTED
   profile is ready to be taken.

   IMPORTANT LIMITATIONS (frontend-only prototype):
   - This runs while a MediSync tab is open (it may
     be in the background / another tab). It does NOT
     work when the browser is completely closed.
   - Background tabs can be throttled by the browser,
     so alerts may be delayed by up to a minute.
     Reminders that passed less than 5 minutes ago are
     still delivered when the tab catches up.
   - Reliable background alerts would need a service
     worker with push notifications and a server.

   Fallback: when notifications are unsupported or
   blocked, reminders still appear as an in-app toast
   and in the notification panel.
======================================== */

(function (global) {
  "use strict";

  const Store = global.MediSync;
  const S = global.MSSchedule;

  if (!Store) return;

  const CHECK_INTERVAL_MS = 15000;
  const CATCH_UP_WINDOW_MS = 5 * 60000;

  /* ----------------------------------------
     PERMISSION
  ---------------------------------------- */

  const supported = () => "Notification" in global;

  async function requestPermission() {
    if (!supported()) return "unsupported";

    try {
      // Some browsers only expose the callback form.
      const result = await new Promise(resolve => {
        const maybePromise = global.Notification.requestPermission(resolve);

        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(resolve);
        }
      });

      Store.emit("medisync:notificationpermission", { permission: result });
      check();

      return result;
    } catch (error) {
      return global.Notification.permission;
    }
  }

  function getStatus() {
    const current = supported() ? global.Notification.permission : "unsupported";

    return {
      supported: supported(),
      permission: current,
      enabled: Store.getPrefs().medicationReminders
    };
  }

  /* ----------------------------------------
     DELIVERY
  ---------------------------------------- */

  function deliver(dose, profile, key) {
    const isSelf = profile.id === "self";
    const timeText = S.formatTime12(dose.time);

    const details = [dose.doseAmount, dose.strength && `(${dose.strength})`]
      .filter(Boolean)
      .join(" ");

    const body = `${details ? `${details} · ` : ""}${timeText}${isSelf ? "" : ` · for ${profile.name}`}`;

    // 1. Always keep an in-app record (also the fallback).
    if (Store.notifications) {
      Store.notifications.add({
        id: `reminder:${key}`,
        type: "medication",
        title: "Medication Reminder",
        body: `${dose.name} is ready to be taken (${timeText})`,
        createdAt: Date.now(),
        profileId: profile.id,
        doseKey: dose.key,
        target: { page: "calendar", tab: "today", doseKey: dose.key }
      });

      Store.notifications.render();
    }

    // 2. In-app toast while the tab is visible.
    if (document.visibilityState === "visible" && Store.ui) {
      Store.ui.toast(`Time to take ${dose.name} (${timeText})`, { type: "info", duration: 6000 });
    }

    // 3. Browser notification when allowed.
    if (supported() && global.Notification.permission === "granted") {
      try {
        const notification = new global.Notification(`Time to take ${dose.name}`, {
          body,
          tag: key, // same tag => the browser replaces instead of duplicating
          requireInteraction: false
        });

        notification.onclick = () => {
          global.focus();
          notification.close();

          if (!global.location.pathname.endsWith("/calendar.html")) {
            Store.nav.go("calendar.html", { page: "calendar", tab: "today", doseKey: dose.key });
          } else {
            Store.nav.setHint({ page: "calendar", tab: "today", doseKey: dose.key });
            Store.emit("medisync:applyhint", {});
          }
        };
      } catch (error) {
        // Some mobile browsers require a service worker. The in-app
        // fallback above has already been delivered.
      }
    }
  }

  /* ----------------------------------------
     SCHEDULER
  ---------------------------------------- */

  /*
    Looks at the selected profile's doses and delivers a reminder for
    every dose that has just come due. Returns the doses it delivered.
    `now` can be supplied for testing.
  */
  function check(now = new Date()) {
    const delivered = [];

    if (!Store.getPrefs().medicationReminders) return delivered;

    const profileId = Store.getCurrentProfileId();
    const profile = Store.getProfile(profileId);

    if (!profile || !Store.canView(profileId, "schedule")) return delivered;

    const from = S.addDays(S.startOfDay(now), -1);

    Store.getDoses(profileId, from, now, now).forEach(dose => {
      if (!dose.notificationEnabled) return;

      const recorded = ["taken", "late"].includes(dose.status) ||
        (dose.status === "missed" && !dose.auto);

      if (recorded) return;

      const elapsed = now.getTime() - dose.scheduledAt.getTime();

      if (elapsed < 0 || elapsed > CATCH_UP_WINDOW_MS) return;

      const key = `${profileId}|${dose.key}`;

      // Duplicate prevention: only the first claim delivers.
      if (!Store.claimReminder(key)) return;

      deliver(dose, profile, key);
      delivered.push(dose);
    });

    return delivered;
  }

  let timer = null;

  function start() {
    if (timer) return;

    check();
    timer = setInterval(() => check(), CHECK_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });

    document.addEventListener("medisync:profilechange", () => check());
    document.addEventListener("medisync:datachange", () => check());
  }

  if (document.querySelector(".sidebar")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start);
    } else {
      start();
    }
  }

  Store.reminders = { supported, requestPermission, getStatus, check, CATCH_UP_WINDOW_MS };
})(window);
