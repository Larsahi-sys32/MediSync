/* ========================================
   MEDISYNC - SHARED FRONTEND STORE

   Single source of truth for every page.
   Pages read through this file (synchronously) and write through it,
   so profiles, medications, dose statuses, permissions and the grace
   period stay in sync.

   Data comes from the MediSync API:
   - one blocking request to api/Bootstrap when the page loads, so the
     page scripts that follow can read medications, doses, settings and
     care connections right away
   - every change is sent to the API (see the "WRITE" sections below)

   Only small per-user UI state stays in this browser's localStorage:
   the notification panel (read / dismissed) and which reminders
   have already alerted on this device.

   Load after schedule.js.
======================================== */

(function (global) {
  "use strict";

  const S = global.MSSchedule;

  const UI_KEY_PREFIX = "medisync.ui.v1.";
  const PROFILE_KEY = "medisync.profile.v1";
  const NAV_HINT_KEY = "medisync.navhint.v1";

  /* ----------------------------------------
     CENTRALIZED CONFIGURATION
     (grace period, refill threshold, labels)
  ---------------------------------------- */

  const CONFIG = {
    // How long after a reminder time a dose can still be recorded
    // before it is automatically treated as Missed.
    graceMinutesOptions: [15, 30, 60, 120, 240],
    defaultGraceMinutes: 60,

    // Show refill reminders when this many days of stock (or fewer) remain.
    refillThresholdDays: 10,

    statusLabels: {
      taken: "Taken",
      late: "Taken but Late",
      missed: "Missed",
      upcoming: "Upcoming",
      due: "Due now"
    },

    recordableStatuses: ["taken", "late", "missed"],

    areas: ["medication", "schedule", "reports"]
  };

  /* ----------------------------------------
     SMALL HELPERS
  ---------------------------------------- */

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function randomId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function readJSON(storage, key) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  const dateOnly = value => (value ? String(value).slice(0, 10) : "");

  /* ----------------------------------------
     API
  ---------------------------------------- */

  function errorMessage(status, body, fallback) {
    if (body && typeof body === "object") {
      if (body.message) return body.message;

      // ASP.NET validation problem: { errors: { Field: ["text"] } }
      if (body.errors) {
        const first = Object.values(body.errors).flat()[0];
        if (first) return first;
      }

      if (body.title) return body.title;
    }

    if (typeof body === "string" && body.trim()) return body.trim();

    if (status === 401) return "Your session has ended. Please log in again.";
    if (status === 403) return "You do not have permission to do that.";
    if (status === 0) return "Could not reach the server. Check your connection and try again.";

    return fallback || "Something went wrong. Please try again.";
  }

  function parseBody(text) {
    if (!text) return null;

    try {
      return JSON.parse(text);
    } catch (error) {
      return text;
    }
  }

  // Resolves to { ok, status, data, message }. Never rejects.
  async function api(method, url, body) {
    const options = { method, credentials: "same-origin", headers: {} };

    if (body instanceof FormData) {
      options.body = body;
    } else if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, options);
      const data = parseBody(await response.text());

      return {
        ok: response.ok,
        status: response.status,
        data,
        message: response.ok ? "" : errorMessage(response.status, data)
      };
    } catch (error) {
      return { ok: false, status: 0, data: null, message: errorMessage(0) };
    }
  }

  const profileQuery = profileId =>
    !profileId || profileId === "self" ? "" : `?profileId=${encodeURIComponent(profileId)}`;

  /* ----------------------------------------
     MAPPING: API <-> page shapes
  ---------------------------------------- */

  function parseImage(value) {
    const fallback = { type: "preset", value: "bottle" };

    if (!value || typeof value !== "string" || value[0] !== "{") return fallback;

    try {
      const image = JSON.parse(value);
      return image && image.type ? image : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function fromApiMedication(m) {
    return {
      id: String(m.id),
      name: m.name || "",
      strength: m.strength || "",
      form: m.form || "",
      doseAmount: m.doseAmount || "",
      quantityAvailable: m.quantityAvailable === null || m.quantityAvailable === undefined
        ? ""
        : String(m.quantityAvailable),
      scheduleType: m.scheduleType || "daily",
      frequency: m.frequency || "",
      takeEvery: m.takeEvery ? S.intervalLabel(m.takeEvery) : "",
      reminderTimes: Array.isArray(m.reminderTimes) ? m.reminderTimes : [],
      startDate: dateOnly(m.startDate),
      endDate: dateOnly(m.endDate),
      prescribingDoctor: m.prescribingDoctor || "",
      instructions: m.instructions || "",
      image: parseImage(m.image),
      status: m.isActive === false ? "inactive" : "active",
      notificationEnabled: m.notificationEnabled !== false
    };
  }

  function toApiMedication(m) {
    const stock = m.quantityAvailable === "" || m.quantityAvailable === null || m.quantityAvailable === undefined
      ? null
      : Number(m.quantityAvailable);

    const times = (m.reminderTimes || []).filter(Boolean);
    const isInterval = m.scheduleType === "interval";

    return {
      name: m.name,
      // The API's "dosage" column holds the strength (for example "500 mg").
      dosage: m.strength || m.doseAmount || "-",
      instructions: m.instructions || "",
      reminderTime: `${m.startDate || S.formatDate(new Date())}T${times[0] || "00:00"}:00`,
      isActive: m.status !== "inactive",
      strength: m.strength || "",
      form: m.form || "",
      doseAmount: m.doseAmount || "",
      quantityAvailable: Number.isFinite(stock) ? stock : null,
      scheduleType: m.scheduleType || "daily",
      frequency: m.frequency || "",
      takeEvery: isInterval ? S.intervalToHours(m.takeEvery) : null,
      reminderTimes: times,
      startDate: m.startDate ? `${m.startDate}T00:00:00` : null,
      endDate: m.endDate ? `${m.endDate}T00:00:00` : null,
      prescribingDoctor: m.prescribingDoctor || "",
      image: JSON.stringify(m.image || { type: "preset", value: "bottle" }),
      notificationEnabled: m.notificationEnabled !== false
    };
  }

  const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);

  /* ----------------------------------------
     STATE
  ---------------------------------------- */

  let user = null;

  let data = {
    settings: {
      graceMinutes: CONFIG.defaultGraceMinutes,
      prefs: {
        medicationReminders: true,
        missedDoseAlerts: true,
        refillReminders: true,
        connectionRequests: true
      }
    },
    care: {
      accessDefaults: { medication: "manage", schedule: "view", reports: "view", exportReports: false },
      people: [],
      caregivers: [],
      incomingRequests: [],
      outgoingRequests: []
    },
    medications: {},
    doseRecords: {},
    notifications: [],
    firedReminders: {}
  };

  function applySettings(settings) {
    data.settings = {
      graceMinutes: settings.graceMinutes,
      prefs: Object.assign({}, settings.prefs)
    };

    data.care.accessDefaults = Object.assign({}, settings.accessDefaults);
  }

  function applyCare(care) {
    data.care.people = care.people || [];
    data.care.caregivers = care.caregivers || [];
    data.care.incomingRequests = care.incomingRequests || [];
    data.care.outgoingRequests = care.outgoingRequests || [];
  }

  function applyProfiles(profiles) {
    data.medications = {};
    data.doseRecords = {};

    Object.keys(profiles || {}).forEach(profileId => {
      const profile = profiles[profileId];

      data.medications[profileId] = (profile.medications || []).map(fromApiMedication);

      const records = {};

      (profile.doses || []).forEach(dose => {
        const key = S.doseKey(
          dose.medicationId,
          String(dose.scheduledTime).slice(0, 10),
          String(dose.scheduledTime).slice(11, 16)
        );

        records[key] = {
          status: dose.status,
          recordedAt: dose.recordedAt || dose.scheduledTime,
          recordedBy: dose.recordedBy || ""
        };
      });

      data.doseRecords[profileId] = records;
    });
  }

  function applyBootstrap(payload) {
    user = payload.user;

    applySettings(payload.settings);
    applyCare(payload.care);
    applyProfiles(payload.profiles);
    loadUiState();
  }

  /*
    Blocking request: page scripts read the store as soon as they run, so
    the data has to be here before they do. (Everything after this point
    is asynchronous.)
  */
  function loadFromServer() {
    try {
      const request = new XMLHttpRequest();

      request.open("GET", "/api/Bootstrap", false);
      request.setRequestHeader("Accept", "application/json");
      request.send();

      if (request.status === 200) {
        applyBootstrap(JSON.parse(request.responseText));
        return true;
      }

      if (request.status !== 401) {
        console.error("MediSync: could not load data.", request.status);
      }
    } catch (error) {
      console.error("MediSync: could not load data.", error);
    }

    return false;
  }

  // Reloads everything from the server and tells the page to redraw.
  async function refresh() {
    const result = await api("GET", "/api/Bootstrap");

    if (!result.ok) return result;

    applyBootstrap(result.data);
    emit("medisync:datachange", { reason: "refresh" });

    return result;
  }

  /* ----------------------------------------
     UI STATE (this browser only)
     Notification panel items and "reminder already shown".
  ---------------------------------------- */

  const uiKey = () => `${UI_KEY_PREFIX}${user ? user.id : "guest"}`;

  function loadUiState() {
    const stored = readJSON(localStorage, uiKey());

    data.notifications = (stored && stored.notifications) || [];
    data.firedReminders = (stored && stored.firedReminders) || {};
  }

  function save() {
    if (!user) return false;

    try {
      localStorage.setItem(uiKey(), JSON.stringify({
        notifications: data.notifications,
        firedReminders: data.firedReminders
      }));

      return true;
    } catch (error) {
      console.warn("MediSync: could not save notification state.", error);
      return false;
    }
  }

  /* ----------------------------------------
     SESSION + ACCOUNT
     The session is the API's sign-in cookie. A user counts as
     signed in when api/Bootstrap accepted it.
  ---------------------------------------- */

  function getSession() {
    return user ? { email: user.email } : null;
  }

  async function endSession() {
    await api("POST", "/api/Auth/logout");

    user = null;

    sessionStorage.removeItem(PROFILE_KEY);
    sessionStorage.removeItem(NAV_HINT_KEY);
  }

  function getUserName() {
    if (!user) return "";

    return (user.fullName && user.fullName.trim()) || user.email.split("@")[0];
  }

  function getUser() {
    return user ? Object.assign({}, user) : null;
  }

  const auth = {
    // Resolves to { ok, account } or { ok: false, error }
    async login(email, password, remember) {
      const result = await api("POST", "/api/Auth/login", { email, password, rememberMe: Boolean(remember) });

      if (!result.ok) {
        return {
          ok: false,
          error: result.status === 401 ? "Incorrect email or password." : result.message
        };
      }

      return { ok: true, account: result.data.user };
    },

    async register(email, password, remember) {
      const result = await api("POST", "/api/Auth/register", { email, password, rememberMe: Boolean(remember) });

      if (!result.ok) return { ok: false, error: result.message };

      return { ok: true, account: result.data.user };
    },

    // Used by Settings > Account Management before it opens.
    async verifyPassword(password) {
      const result = await api("POST", "/api/Auth/verify-password", { password });

      return { ok: result.ok, error: result.ok ? "" : result.message };
    },

    async changePassword(currentPassword, newPassword) {
      const result = await api("PUT", "/api/Auth/password", { currentPassword, newPassword });

      return { ok: result.ok, error: result.ok ? "" : result.message };
    },

    // fields: { fullName, email, birthDate ("YYYY-MM-DD"), phoneNumber, sex ("Male" | "Female") }
    async updateProfile(fields) {
      const result = await api("PUT", "/api/Auth/profile", fields);

      if (!result.ok) return { ok: false, error: result.message };

      user = Object.assign({}, user, {
        fullName: result.data.fullName,
        email: result.data.email,
        birthDate: result.data.birthDate,
        phoneNumber: result.data.phoneNumber,
        sex: result.data.sex
      });

      emit("medisync:datachange", { reason: "profile" });

      return { ok: true };
    },

    // Either a File or { preset: "orange" | "red" | "navy" }.
    async updateProfilePicture(fileOrPreset) {
      const form = new FormData();

      if (fileOrPreset instanceof File) {
        form.append("profilePicture", fileOrPreset);
      } else {
        form.append("preset", fileOrPreset.preset);
      }

      const result = await api("POST", "/api/Auth/profile-picture", form);

      if (!result.ok) return { ok: false, error: result.message };

      user.profilePicturePath = result.data.profilePicturePath;

      return { ok: true };
    }
  };

  /* ----------------------------------------
     CARE CONNECTIONS, PROFILES, PERMISSIONS
  ---------------------------------------- */

  function getCare() {
    return data.care;
  }

  function personDisplayName(person) {
    return (person.nickname && person.nickname.trim()) || person.name;
  }

  function getConnectedPeople() {
    return data.care.people.filter(person => person.status === "connected");
  }

  function getProfiles() {
    return [
      { id: "self", name: "My Medications", isSelf: true },
      ...getConnectedPeople().map(person => ({
        id: person.id,
        name: personDisplayName(person),
        relation: person.relation,
        isSelf: false
      }))
    ];
  }

  function getProfile(profileId) {
    return getProfiles().find(profile => profile.id === profileId) || null;
  }

  function getCurrentProfileId() {
    const stored = sessionStorage.getItem(PROFILE_KEY);

    if (stored && getProfile(stored)) return stored;

    return "self";
  }

  function setCurrentProfileId(profileId) {
    const next = getProfile(profileId) ? profileId : "self";

    sessionStorage.setItem(PROFILE_KEY, next);
    emit("medisync:profilechange", { profileId: next });

    return next;
  }

  /*
    Effective permission for a page area ("manage" | "view" | "disabled").
    The signed-in user always manages their own profile. For someone they
    care for, it is what THAT person allows (decided and enforced by the
    server; this copy only decides what the page shows).
  */
  function getAccess(profileId, area) {
    if (profileId === "self") return "manage";

    const person = getConnectedPeople().find(item => item.id === profileId);

    if (!person) return "disabled";

    const value = person.permissions ? person.permissions[area] : null;

    return ["manage", "view", "disabled"].includes(value) ? value : "view";
  }

  const canView = (profileId, area) => getAccess(profileId, area) !== "disabled";
  const canManage = (profileId, area) => getAccess(profileId, area) === "manage";

  function canExport(profileId) {
    if (profileId === "self") return true;

    const person = getConnectedPeople().find(item => item.id === profileId);

    if (!person || !canView(profileId, "reports")) return false;

    return Boolean(person.permissions && person.permissions.exportReports === true);
  }

  /* ----- WRITE: care connections (each returns { ok, message }) ----- */

  async function careCall(method, url, body, options = {}) {
    const result = await api(method, url, body);

    if (!result.ok) return { ok: false, message: result.message };

    applyCare(result.data);

    // Accepting or ending a connection changes which profiles can be opened.
    if (options.reload) {
      await refresh();
    } else {
      emit("medisync:datachange", { reason: "care" });
    }

    return { ok: true };
  }

  const care = {
    sendRequest: ({ email, direction, relation }) =>
      careCall("POST", "/api/Care/requests", { email, direction, relation }),

    accept: id => careCall("POST", `/api/Care/requests/${id}/accept`, undefined, { reload: true }),

    decline: id => careCall("POST", `/api/Care/requests/${id}/decline`),

    cancel: id => careCall("DELETE", `/api/Care/requests/${id}`),

    createProfile: ({ name, relation, nickname, email }) =>
      careCall("POST", "/api/Care/profiles", { name, relation, nickname, email }),

    updatePerson: (id, { relation, nickname }) =>
      careCall("PUT", `/api/Care/people/${id}`, { relation, nickname }),

    disconnect: id => careCall("POST", `/api/Care/people/${id}/disconnect`, undefined, { reload: true }),

    removePerson: id => careCall("DELETE", `/api/Care/people/${id}`, undefined, { reload: true }),

    // overrides: { medication, schedule, reports, exportReports } where a
    // missing / null / "inherit" value means "use the default".
    setCaregiverPermissions: (id, overrides) =>
      careCall("PUT", `/api/Care/caregivers/${id}/permissions`, {
        medication: overrides.medication || null,
        schedule: overrides.schedule || null,
        reports: overrides.reports || null,
        exportReports: typeof overrides.exportReports === "boolean" ? overrides.exportReports : null
      }),

    // defaults: { medication, schedule, reports, exportReports }
    async setAccessDefaults(defaults) {
      const result = await api("PUT", "/api/Settings", {
        defaultMedicationAccess: defaults.medication,
        defaultScheduleAccess: defaults.schedule,
        defaultReportsAccess: defaults.reports,
        defaultExportReports: Boolean(defaults.exportReports)
      });

      if (!result.ok) return { ok: false, message: result.message };

      applySettings(result.data);
      emit("medisync:datachange", { reason: "care" });

      return { ok: true };
    }
  };

  /* ----------------------------------------
     MEDICATIONS
     Reads are synchronous (from the loaded data).
     Writes are asynchronous and resolve to { ok, message }.
  ---------------------------------------- */

  function getMedications(profileId) {
    if (!data.medications[profileId]) data.medications[profileId] = [];
    return data.medications[profileId];
  }

  async function addMedication(profileId, medication) {
    const result = await api("POST", `/api/Medicines${profileQuery(profileId)}`, toApiMedication(medication));

    if (!result.ok) return { ok: false, message: result.message };

    const saved = fromApiMedication(result.data);

    getMedications(profileId).unshift(saved);

    return { ok: true, medication: saved };
  }

  // Sends the medication's current values. The object stays the same one
  // the page already holds (it is updated in place).
  async function saveMedication(profileId, medication) {
    const result = await api(
      "PUT",
      `/api/Medicines/${encodeURIComponent(medication.id)}${profileQuery(profileId)}`,
      toApiMedication(medication)
    );

    if (!result.ok) return { ok: false, message: result.message };

    Object.assign(medication, fromApiMedication(result.data));

    return { ok: true };
  }

  async function deleteMedication(profileId, medicationId) {
    const result = await api(
      "DELETE",
      `/api/Medicines/${encodeURIComponent(medicationId)}${profileQuery(profileId)}`
    );

    if (!result.ok) return { ok: false, message: result.message };

    data.medications[profileId] = getMedications(profileId).filter(item => item.id !== medicationId);

    const records = data.doseRecords[profileId] || {};

    Object.keys(records).forEach(key => {
      if (key.startsWith(`${medicationId}|`)) delete records[key];
    });

    return { ok: true };
  }

  // The Calendar's reminder switch (needs schedule access, not medication access).
  async function saveMedicationNotifications(profileId, medication) {
    const result = await api(
      "PUT",
      `/api/Medicines/${encodeURIComponent(medication.id)}/notifications${profileQuery(profileId)}`,
      { enabled: medication.notificationEnabled !== false }
    );

    return { ok: result.ok, message: result.message };
  }

  function getAllKnownValues(field) {
    const values = new Set();

    Object.values(data.medications).forEach(list => {
      list.forEach(medication => {
        if (medication[field]) values.add(medication[field]);
      });
    });

    return [...values];
  }

  /* ----------------------------------------
     GRACE PERIOD AND DOSE STATUS

     This is the ONLY place that decides whether
     a dose is upcoming, due, or missed, so the
     Calendar, Dashboard and Adherence pages can
     never disagree.
  ---------------------------------------- */

  function getGraceMinutes() {
    const value = Number(data.settings.graceMinutes);
    return Number.isFinite(value) && value > 0 ? value : CONFIG.defaultGraceMinutes;
  }

  // Changes below are applied right away and then sent to the API.
  // If the API refuses, the old value comes back and the person is told.
  function sendSetting(body, undo) {
    api("PUT", "/api/Settings", body).then(result => {
      if (result.ok) return;

      undo();
      emit("medisync:datachange", { reason: "rejected" });

      if (global.MediSync && global.MediSync.ui) {
        global.MediSync.ui.toast(result.message, { type: "error" });
      }
    });
  }

  function setGraceMinutes(minutes) {
    const value = Number(minutes);

    if (!CONFIG.graceMinutesOptions.includes(value)) return false;

    const previous = data.settings.graceMinutes;

    data.settings.graceMinutes = value;

    sendSetting({ graceMinutes: value }, () => { data.settings.graceMinutes = previous; });

    emit("medisync:datachange", { reason: "grace" });

    return true;
  }

  function getPrefs() {
    return data.settings.prefs;
  }

  function setPref(key, value) {
    const previous = data.settings.prefs[key];

    data.settings.prefs[key] = Boolean(value);

    sendSetting({ [key]: Boolean(value) }, () => { data.settings.prefs[key] = previous; });
  }

  function resolveStatus(scheduledAt, record, now = new Date()) {
    if (record) {
      return { status: record.status, auto: false };
    }

    if (scheduledAt.getTime() > now.getTime()) {
      return { status: "upcoming", auto: false };
    }

    const deadline = scheduledAt.getTime() + getGraceMinutes() * 60000;

    if (now.getTime() <= deadline) {
      return { status: "due", auto: false };
    }

    return { status: "missed", auto: true };
  }

  function getDoses(profileId, fromDate, toDate, now = new Date()) {
    const records = data.doseRecords[profileId] || {};
    const doses = [];

    getMedications(profileId).forEach(medication => {
      S.expandDoses(medication, fromDate, toDate).forEach(item => {
        const key = S.doseKey(medication.id, item.date, item.time);
        const record = records[key] || null;

        // Deactivated medications stop producing new doses but keep history.
        if (medication.status === "inactive" && !record) return;

        const resolved = resolveStatus(item.scheduledAt, record, now);

        doses.push({
          key,
          profileId,
          medicationId: medication.id,
          name: medication.name,
          strength: medication.strength,
          form: medication.form,
          doseAmount: medication.doseAmount,
          instructions: medication.instructions,
          prescribingDoctor: medication.prescribingDoctor,
          notificationEnabled: medication.notificationEnabled !== false,
          date: item.date,
          time: item.time,
          scheduledAt: item.scheduledAt,
          status: resolved.status,
          auto: resolved.auto,
          recordedBy: record?.recordedBy || "",
          recordedAt: record?.recordedAt || ""
        });
      });
    });

    return doses.sort((a, b) => a.scheduledAt - b.scheduledAt || a.name.localeCompare(b.name));
  }

  function getDosesForDate(profileId, dateString, now = new Date()) {
    const date = S.parseDate(dateString);
    return getDoses(profileId, date, date, now);
  }

  function findDose(profileId, key, now = new Date()) {
    const [, date] = key.split("|");

    if (!date) return null;

    return getDosesForDate(profileId, date, now).find(dose => dose.key === key) || null;
  }

  /*
    Records a status for one dose.
    Permission and date rules are checked HERE for instant feedback (the
    server checks them again), then the change is shown immediately and
    sent to the API. If the API refuses it, the previous status returns.
  */
  function setDoseStatus(profileId, key, status, now = new Date()) {
    if (!canManage(profileId, "schedule")) {
      return { ok: false, reason: "permission", message: "You have view-only access to this profile's schedule." };
    }

    if (!CONFIG.recordableStatuses.includes(status)) {
      return { ok: false, reason: "invalid", message: "Unknown dose status." };
    }

    const dose = findDose(profileId, key, now);

    if (!dose) {
      return { ok: false, reason: "missing", message: "That dose no longer exists." };
    }

    if (S.startOfDay(dose.scheduledAt) > S.startOfDay(now)) {
      return { ok: false, reason: "future", message: "Doses on future dates cannot be recorded yet." };
    }

    if (status === "late" && dose.scheduledAt > now) {
      return { ok: false, reason: "early", message: "A dose that is not due yet cannot be marked as late." };
    }

    if (!data.doseRecords[profileId]) data.doseRecords[profileId] = {};

    const records = data.doseRecords[profileId];
    const previous = records[key];

    records[key] = {
      status,
      recordedAt: now.toISOString(),
      recordedBy: getUserName()
    };

    emit("medisync:datachange", { reason: "dose", profileId, key });

    api("PUT", `/api/MedicationHistories/dose${profileQuery(profileId)}`, {
      medicationId: Number(dose.medicationId),
      scheduledTime: `${dose.date}T${dose.time}:00`,
      status: capitalize(status)
    }).then(result => {
      if (result.ok) return;

      if (previous) records[key] = previous;
      else delete records[key];

      emit("medisync:datachange", { reason: "rejected", profileId, key });

      if (global.MediSync && global.MediSync.ui) {
        global.MediSync.ui.toast(result.message, { type: "error" });
      }
    });

    return { ok: true, status };
  }

  /* ----------------------------------------
     NOTIFICATION + REMINDER STATE
  ---------------------------------------- */

  const getNotifications = () => data.notifications;
  const getFiredReminders = () => data.firedReminders;

  /*
    Atomically-ish claims a reminder so the same scheduled dose can
    never alert twice (page reloads, several tabs, profile switches).
    Returns true only for the first caller.
  */
  function claimReminder(key) {
    const stored = readJSON(localStorage, uiKey());
    const storedFired = (stored && stored.firedReminders) || {};

    if (storedFired[key] || data.firedReminders[key]) {
      data.firedReminders[key] = storedFired[key] || data.firedReminders[key];
      return false;
    }

    data.firedReminders[key] = Date.now();

    // Forget very old entries.
    const cutoff = Date.now() - 4 * 86400000;

    Object.keys(data.firedReminders).forEach(existing => {
      if (data.firedReminders[existing] < cutoff) delete data.firedReminders[existing];
    });

    save();

    return true;
  }

  /* ----------------------------------------
     NAVIGATION HINTS
     One-shot instructions passed to the next
     page (e.g. "open this refill dialog").
  ---------------------------------------- */

  const nav = {
    setHint(hint) {
      sessionStorage.setItem(NAV_HINT_KEY, JSON.stringify(hint));
    },

    consumeHint(page) {
      const hint = readJSON(sessionStorage, NAV_HINT_KEY);

      if (!hint || (page && hint.page && hint.page !== page)) return null;

      sessionStorage.removeItem(NAV_HINT_KEY);

      return hint;
    },

    go(url, hint) {
      if (hint) nav.setHint(hint);
      global.location.href = url;
    }
  };

  /* ----------------------------------------
     PUBLIC API
  ---------------------------------------- */

  loadFromServer();

  global.MediSync = {
    CONFIG,
    api,
    refresh,
    save,

    auth,
    getSession,
    endSession,
    getUser,
    getUserName,

    getCare,
    care,
    getConnectedPeople,
    personDisplayName,
    getProfiles,
    getProfile,
    getCurrentProfileId,
    setCurrentProfileId,

    getAccess,
    canView,
    canManage,
    canExport,

    getMedications,
    addMedication,
    saveMedication,
    deleteMedication,
    saveMedicationNotifications,
    getAllKnownValues,

    getGraceMinutes,
    setGraceMinutes,
    getPrefs,
    setPref,
    resolveStatus,
    getDoses,
    getDosesForDate,
    findDose,
    setDoseStatus,

    getNotifications,
    getFiredReminders,
    claimReminder,

    nav,
    emit,
    randomId
  };
})(window);
