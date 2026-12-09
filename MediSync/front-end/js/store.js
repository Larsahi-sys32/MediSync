/* ========================================
   MEDISYNC - SHARED FRONTEND STORE

   Single source of truth for the prototype.
   Every page reads and writes through this file
   so profiles, medications, dose statuses,
   permissions and the grace period stay in sync.

   FRONTEND DEMO ONLY:
   Data lives in the browser (localStorage) so it
   can be shared between pages. In production this
   whole module would be replaced by API calls and
   server-side authorization.

   Load after schedule.js.
======================================== */

(function (global) {
  "use strict";

  const S = global.MSSchedule;

  const DATA_KEY = "medisync.data.v1";
  const ACCOUNTS_KEY = "medisync.accounts.v1";
  const SESSION_KEY = "medisync.session.v1";
  const PROFILE_KEY = "medisync.profile.v1";
  const NAV_HINT_KEY = "medisync.navhint.v1";
  const DATA_VERSION = 2;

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

    // How long a "Remember me" session lasts.
    rememberDays: 30,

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

  function hashToUnit(text) {
    let hash = 2166136261;

    for (let index = 0; index < text.length; index++) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0) / 4294967295;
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

  /* ----------------------------------------
     DEMO DATA
     Dates are relative to today so the
     dashboard and calendar always have
     current doses to show.
  ---------------------------------------- */

  const DEMO_USER_NAME = "Cyrus Florendo";

  function buildMedication(fields) {
    return Object.assign({
      scheduleType: "daily",
      frequency: "",
      takeEvery: "",
      reminderTimes: [],
      endDate: "",
      prescribingDoctor: "",
      instructions: "",
      image: { type: "preset", value: "bottle" },
      status: "active",
      notificationEnabled: true
    }, fields);
  }

  function seedData() {
    const today = S.startOfDay(new Date());
    const day = offset => S.formatDate(S.addDays(today, offset));
    const iso = offset => S.addDays(today, offset).toISOString();

    const data = {
      version: DATA_VERSION,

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
        accessDefaults: {
          medication: "manage",
          schedule: "view",
          reports: "view",
          exportReports: false
        },

        people: [
          {
            id: "p1",
            name: "Maria Florendo",
            nickname: "",
            relation: "Mother",
            email: "maria@example.com",
            access: "manage",
            status: "connected",
            source: "request",
            // Can manage medications and record doses, reports are view only,
            // exporting follows the default (not allowed).
            permissionOverrides: { schedule: "manage" }
          },
          {
            id: "p2",
            name: "Lito Florendo",
            nickname: "",
            relation: "Father",
            email: "lito@example.com",
            access: "view",
            status: "connected",
            source: "request",
            // View-only medications and schedule, no access to reports.
            permissionOverrides: { medication: "view", reports: "disabled" }
          }
        ],

        incomingRequests: [
          {
            id: "r1",
            name: "Ana Reyes",
            email: "ana@example.com",
            relation: "Patient",
            detail: "Wants to be looked after by you"
          },
          {
            id: "r2",
            name: "Dr. Santos",
            email: "santos@example.com",
            relation: "Healthcare provider",
            detail: "Wants to look after your medication"
          }
        ],

        outgoingRequests: []
      },

      medications: {
        self: [
          buildMedication({
            id: "med-001",
            name: "Amoxicillin",
            strength: "500 mg",
            form: "Capsule",
            doseAmount: "1 capsule",
            quantityAvailable: "24",
            frequency: "3 times a day",
            reminderTimes: ["08:00", "14:00", "20:00"],
            startDate: day(-6),
            endDate: day(4),
            prescribingDoctor: "Dr. Michael Santos",
            instructions: "Take with food. Complete the prescribed course.",
            image: { type: "preset", value: "capsule" },
            createdAt: iso(-6)
          }),
          buildMedication({
            id: "med-002",
            name: "Cetirizine",
            strength: "10 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            frequency: "Once a day",
            reminderTimes: ["08:00"],
            startDate: day(-9),
            endDate: day(20),
            prescribingDoctor: "Dr. Maria Reyes",
            instructions: "Take as prescribed.",
            image: { type: "preset", value: "tablet" },
            createdAt: iso(-9)
          }),
          buildMedication({
            id: "med-003",
            name: "Vitamin C",
            strength: "500 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "30",
            frequency: "Once a day",
            reminderTimes: ["09:00"],
            startDate: day(-13),
            instructions: "Take after breakfast.",
            image: { type: "preset", value: "pills" },
            createdAt: iso(-13)
          }),
          buildMedication({
            id: "med-004",
            name: "Vitamin D",
            strength: "1000 IU",
            form: "Capsule",
            doseAmount: "1 capsule",
            quantityAvailable: "45",
            frequency: "Once a day",
            reminderTimes: ["20:00"],
            startDate: day(-13),
            instructions: "Take with the evening meal.",
            image: { type: "preset", value: "capsule" },
            createdAt: iso(-13)
          }),
          buildMedication({
            id: "med-005",
            name: "Paracetamol",
            strength: "500 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "40",
            scheduleType: "interval",
            takeEvery: "8 hours",
            reminderTimes: ["07:00", "15:00", "23:00"],
            startDate: day(-3),
            endDate: day(3),
            instructions: "Do not take more than the prescribed amount.",
            image: { type: "preset", value: "bottle" },
            createdAt: iso(-3)
          })
        ],

        p1: [
          buildMedication({
            id: "med-p1-001",
            name: "Metformin",
            strength: "500 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "56",
            frequency: "Twice a day",
            reminderTimes: ["08:00", "20:00"],
            startDate: day(-20),
            prescribingDoctor: "Dr. Elena Cruz",
            instructions: "Take with meals.",
            image: { type: "preset", value: "tablet" },
            createdAt: iso(-20)
          }),
          buildMedication({
            id: "med-p1-002",
            name: "Losartan",
            strength: "50 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "6",
            frequency: "Once a day",
            reminderTimes: ["07:00"],
            startDate: day(-20),
            prescribingDoctor: "Dr. Elena Cruz",
            instructions: "Take at the same time every morning.",
            image: { type: "preset", value: "pills" },
            createdAt: iso(-20)
          })
        ],

        p2: [
          buildMedication({
            id: "med-p2-001",
            name: "Amlodipine",
            strength: "5 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "30",
            frequency: "Once a day",
            reminderTimes: ["09:00"],
            startDate: day(-15),
            prescribingDoctor: "Dr. Ramon Lim",
            instructions: "Take in the morning.",
            image: { type: "preset", value: "tablet" },
            createdAt: iso(-15)
          }),
          buildMedication({
            id: "med-p2-002",
            name: "Atorvastatin",
            strength: "20 mg",
            form: "Tablet",
            doseAmount: "1 tablet",
            quantityAvailable: "14",
            frequency: "Once a day",
            reminderTimes: ["21:00"],
            startDate: day(-15),
            prescribingDoctor: "Dr. Ramon Lim",
            instructions: "Take at bedtime.",
            image: { type: "preset", value: "capsule" },
            createdAt: iso(-15)
          })
        ]
      },

      doseRecords: { self: {}, p1: {}, p2: {} },
      notifications: [],
      firedReminders: {}
    };

    seedDoseHistory(data, today);

    return data;
  }

  // Creates believable past dose history so reports are not empty.
  function seedDoseHistory(data, today) {
    const now = new Date();
    const todayEnd = S.endOfDay(today);
    const grace = CONFIG.defaultGraceMinutes * 60000;

    Object.keys(data.medications).forEach(profileId => {
      const records = data.doseRecords[profileId] || (data.doseRecords[profileId] = {});
      const earliest = S.addDays(today, -30);

      data.medications[profileId].forEach(medication => {
        S.expandDoses(medication, earliest, todayEnd).forEach(dose => {
          // Only doses whose reminder time has passed; the most recent
          // one of today is left unrecorded to show automatic "Missed".
          if (dose.scheduledAt >= now) return;
          if (dose.date === S.formatDate(today) && now - dose.scheduledAt < grace * 3) return;

          const key = S.doseKey(medication.id, dose.date, dose.time);
          const roll = hashToUnit(key);

          if (roll >= 0.96) return; // left unrecorded => becomes Missed automatically

          let status = "taken";
          let delayMinutes = 4;

          if (roll >= 0.88) {
            status = "missed";
            delayMinutes = 0;
          } else if (roll >= 0.78) {
            status = "late";
            delayMinutes = 95;
          }

          const recordedBy =
            profileId === "self" && status === "taken" && roll > 0.7 && roll < 0.72
              ? "MJ Fenol"
              : profileId === "self"
                ? DEMO_USER_NAME
                : data.care.people.find(person => person.id === profileId)?.name || DEMO_USER_NAME;

          records[key] = {
            status,
            recordedAt: new Date(dose.scheduledAt.getTime() + delayMinutes * 60000).toISOString(),
            recordedBy
          };
        });
      });
    });
  }

  /* ----------------------------------------
     LOAD / SAVE
  ---------------------------------------- */

  let data = null;

  function load() {
    const stored = readJSON(localStorage, DATA_KEY);

    if (stored && stored.version === DATA_VERSION) {
      data = stored;
    } else {
      data = seedData();
      save();
    }

    return data;
  }

  function save() {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      console.warn("MediSync: could not save demo data.", error);
      emit("medisync:storageerror", { error });
      return false;
    }
  }

  function resetDemoData() {
    data = seedData();
    save();
    sessionStorage.removeItem(PROFILE_KEY);
    emit("medisync:datachange", { reason: "reset" });
  }

  // Keep other open tabs in sync.
  window.addEventListener("storage", event => {
    if (event.key === DATA_KEY) {
      load();
      emit("medisync:datachange", { reason: "external" });
    }
  });

  /* ----------------------------------------
     SESSION (demo only)

     Remember me  => localStorage (survives closing the browser)
     Not selected => sessionStorage (ends with the tab/window)
     No password or secret is ever kept in the session.
  ---------------------------------------- */

  function getSession() {
    const fromSession = readJSON(sessionStorage, SESSION_KEY);
    const fromLocal = readJSON(localStorage, SESSION_KEY);
    const session = fromSession || fromLocal;

    if (!session || !session.email) return null;

    if (session.expiresAt && session.expiresAt < Date.now()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }

    return session;
  }

  function startSession(email, options = {}) {
    const remember = Boolean(options.remember);

    const session = {
      id: randomId("session"),
      email,
      remember,
      loginAt: Date.now(),
      expiresAt: remember ? Date.now() + CONFIG.rememberDays * 86400000 : null
    };

    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);

    (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(session));

    return session;
  }

  function endSession() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(PROFILE_KEY);
    sessionStorage.removeItem(NAV_HINT_KEY);
  }

  /* ----------------------------------------
     ACCOUNTS (demo only)
     Passwords are never stored: only a salted
     PBKDF2 hash. A real system would do this
     on the server.
  ---------------------------------------- */

  const bytesToBase64 = bytes => btoa(String.fromCharCode(...bytes));
  const base64ToBytes = text => Uint8Array.from(atob(text), character => character.charCodeAt(0));

  async function hashPassword(password, saltBase64) {
    if (global.crypto && global.crypto.subtle) {
      const encoder = new TextEncoder();

      const key = await global.crypto.subtle.importKey(
        "raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]
      );

      const bits = await global.crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: base64ToBytes(saltBase64), iterations: 120000, hash: "SHA-256" },
        key,
        256
      );

      return bytesToBase64(new Uint8Array(bits));
    }

    // Fallback for non-secure contexts (e.g. opened without https/localhost).
    // Not cryptographically strong: acceptable for a prototype only.
    return `fallback-${hashToUnit(saltBase64 + password).toString(36)}`;
  }

  function loadAccounts() {
    return readJSON(localStorage, ACCOUNTS_KEY) || {};
  }

  function saveAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }

  function newSalt() {
    const bytes = new Uint8Array(16);

    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      bytes.forEach((_, index) => { bytes[index] = Math.floor(Math.random() * 256); });
    }

    return bytesToBase64(bytes);
  }

  const normalizeEmail = email => String(email || "").trim().toLowerCase();

  const auth = {
    DEMO_EMAIL: "cyruspogi178@gmail.com",
    DEMO_PASSWORD: "MediSync123",

    async ensureDemoAccount() {
      const accounts = loadAccounts();

      if (accounts[normalizeEmail(auth.DEMO_EMAIL)]) return;

      const salt = newSalt();

      accounts[normalizeEmail(auth.DEMO_EMAIL)] = {
        email: auth.DEMO_EMAIL,
        name: DEMO_USER_NAME,
        salt,
        hash: await hashPassword(auth.DEMO_PASSWORD, salt),
        createdAt: new Date().toISOString()
      };

      saveAccounts(accounts);
    },

    findAccount(email) {
      return loadAccounts()[normalizeEmail(email)] || null;
    },

    async register(email, password) {
      const accounts = loadAccounts();
      const key = normalizeEmail(email);

      if (accounts[key]) {
        return { ok: false, error: "An account with this email already exists. Try logging in." };
      }

      const salt = newSalt();
      const localPart = key.split("@")[0].replace(/[._-]+/g, " ").trim();

      accounts[key] = {
        email: key,
        name: localPart.replace(/\b\w/g, letter => letter.toUpperCase()) || "MediSync User",
        salt,
        hash: await hashPassword(password, salt),
        createdAt: new Date().toISOString()
      };

      saveAccounts(accounts);

      return { ok: true, account: accounts[key] };
    },

    async login(email, password) {
      const account = auth.findAccount(email);

      if (!account) {
        return { ok: false, error: "Incorrect email or password." };
      }

      const hash = await hashPassword(password, account.salt);

      if (hash !== account.hash) {
        return { ok: false, error: "Incorrect email or password." };
      }

      return { ok: true, account };
    },

    async resetPassword(email, newPassword) {
      const accounts = loadAccounts();
      const key = normalizeEmail(email);

      if (!accounts[key]) return { ok: false, error: "Account not found." };

      accounts[key].salt = newSalt();
      accounts[key].hash = await hashPassword(newPassword, accounts[key].salt);
      saveAccounts(accounts);

      return { ok: true };
    }
  };

  function getUserName() {
    const session = getSession();
    const account = session ? auth.findAccount(session.email) : null;
    return account?.name || DEMO_USER_NAME;
  }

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
    Effective permission for a page area:
    personal override -> default for everyone connected.
    The signed-in user always manages their own profile.
  */
  function getAccess(profileId, area) {
    if (profileId === "self") return "manage";

    const person = getConnectedPeople().find(item => item.id === profileId);

    if (!person) return "disabled";

    const value = person.permissionOverrides?.[area] ?? data.care.accessDefaults[area];

    return ["manage", "view", "disabled"].includes(value) ? value : "view";
  }

  const canView = (profileId, area) => getAccess(profileId, area) !== "disabled";
  const canManage = (profileId, area) => getAccess(profileId, area) === "manage";

  function canExport(profileId) {
    if (profileId === "self") return true;

    const person = getConnectedPeople().find(item => item.id === profileId);

    if (!person || !canView(profileId, "reports")) return false;

    const value = person.permissionOverrides?.exportReports ?? data.care.accessDefaults.exportReports;

    return value === true;
  }

  /* ----------------------------------------
     MEDICATIONS
  ---------------------------------------- */

  function getMedications(profileId) {
    if (!data.medications[profileId]) data.medications[profileId] = [];
    return data.medications[profileId];
  }

  function setMedications(profileId, medications) {
    data.medications[profileId] = medications;
    return save();
  }

  function removeMedicationRecords(profileId, medicationId) {
    const records = data.doseRecords[profileId] || {};

    Object.keys(records).forEach(key => {
      if (key.startsWith(`${medicationId}|`)) delete records[key];
    });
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

  function setGraceMinutes(minutes) {
    const value = Number(minutes);

    if (!CONFIG.graceMinutesOptions.includes(value)) return false;

    data.settings.graceMinutes = value;
    save();
    emit("medisync:datachange", { reason: "grace" });

    return true;
  }

  function getPrefs() {
    return data.settings.prefs;
  }

  function setPref(key, value) {
    data.settings.prefs[key] = Boolean(value);
    save();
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
    Permission and date rules are enforced HERE, so a restricted
    profile can never change a dose through any page or console.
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

    data.doseRecords[profileId][key] = {
      status,
      recordedAt: now.toISOString(),
      recordedBy: getUserName()
    };

    save();
    emit("medisync:datachange", { reason: "dose", profileId, key });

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
    const stored = readJSON(localStorage, DATA_KEY);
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

  load();

  global.MediSync = {
    CONFIG,
    load,
    save,
    resetDemoData,

    auth,
    getSession,
    startSession,
    endSession,
    getUserName,

    getCare,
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
    setMedications,
    removeMedicationRecords,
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
