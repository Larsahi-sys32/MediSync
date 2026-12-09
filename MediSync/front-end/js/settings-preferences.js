/* ========================================
   MEDISYNC - SETTINGS: APP PREFERENCES

   Wires the Notifications section to the shared store:
   - the four notification switches
   - the missed-dose grace period (central setting used by
     the Calendar, Dashboard and Adherence pages)
   - browser notification permission status
   - demo data reset
======================================== */

document.addEventListener("DOMContentLoaded", () => {

  const Store = window.MediSync;

  const section = document.getElementById("notifs");

  if (!section) return;

  /* ---------- switches ---------- */

  const prefByTitle = {
    "Medication reminders": "medicationReminders",
    "Missed-dose alerts": "missedDoseAlerts",
    "Refill reminders": "refillReminders",
    "Connection requests": "connectionRequests"
  };

  section.querySelectorAll(".settings-row").forEach(row => {
    const title = row.querySelector(".title")?.textContent.trim();
    const key = prefByTitle[title];
    const input = row.querySelector('input[type="checkbox"]');

    if (!key || !input) return;

    input.checked = Store.getPrefs()[key];

    input.addEventListener("change", async () => {
      Store.setPref(key, input.checked);

      if (key === "medicationReminders" && input.checked && Store.reminders &&
          Store.reminders.getStatus().permission === "default") {
        await Store.reminders.requestPermission();
        renderBrowserStatus();
      }

      Store.emit("medisync:datachange", { reason: "prefs" });
    });
  });

  /* ---------- grace period ---------- */

  const graceSelect = document.getElementById("grace-period-select");

  const graceLabel = minutes =>
    minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`;

  graceSelect.innerHTML = Store.CONFIG.graceMinutesOptions
    .map(minutes => `<option value="${minutes}">${graceLabel(minutes)}</option>`)
    .join("");

  graceSelect.value = String(Store.getGraceMinutes());

  graceSelect.addEventListener("change", () => {
    if (Store.setGraceMinutes(Number(graceSelect.value))) {
      Store.ui.toast(`Grace period set to ${graceLabel(Number(graceSelect.value))}.`, { type: "success" });
    }
  });

  /* ---------- browser notification permission ---------- */

  const statusText = document.getElementById("browser-notification-status");
  const enableButton = document.getElementById("browser-notification-button");

  function renderBrowserStatus() {
    const status = Store.reminders.getStatus();

    enableButton.hidden = true;

    if (!status.supported) {
      statusText.textContent = "Not supported in this browser. Reminders appear inside MediSync instead.";
    } else if (status.permission === "granted") {
      statusText.textContent = "On. Alerts work while MediSync is open in a browser tab, not after the browser is closed.";
    } else if (status.permission === "denied") {
      statusText.textContent = "Blocked. Allow notifications for this site in your browser settings; reminders still appear inside MediSync.";
    } else {
      statusText.textContent = "Off. Allow browser alerts to be reminded when a dose is due.";
      enableButton.hidden = false;
    }
  }

  enableButton.addEventListener("click", async () => {
    await Store.reminders.requestPermission();
    renderBrowserStatus();
  });

  renderBrowserStatus();

  /* ---------- reset demo data ---------- */

  document.getElementById("reset-demo-button").addEventListener("click", async () => {
    const confirmed = await Store.ui.confirm({
      title: "Reset demo data?",
      message: "This restores the sample medications, dose history, notifications and connections. Your login is not affected.",
      confirmText: "Reset",
      danger: true,
      icon: "fa-rotate-left"
    });

    if (confirmed) {
      Store.resetDemoData();
      window.location.reload();
    }
  });
});
