/* ========================================
   MEDISYNC - SCHEDULE HELPERS (PURE)

   Shared by every page. No DOM access and no
   storage access: only date, time, frequency,
   interval and dose-expansion maths so the
   Medications form, Calendar, Dashboard and
   Adherence pages all calculate schedules the
   same way.
======================================== */

(function (global) {
  "use strict";

  const pad = number => String(number).padStart(2, "0");

  /* ---------- Dates ---------- */

  function formatDate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDate(dateString) {
    const [year, month, day] = String(dateString).split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function addDays(date, days) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + days);
    return copy;
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function endOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  }

  /* ---------- Times ("HH:MM", 24 hour) ---------- */

  function toMinutes(time) {
    const match = /^(\d{1,2}):(\d{2})/.exec(time || "");
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  function fromMinutes(totalMinutes) {
    const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
    return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`;
  }

  function formatTime12(time) {
    const minutes = toMinutes(time);
    if (minutes === null) return time || "--:--";
    let hours = Math.floor(minutes / 60);
    const suffix = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${hours}:${pad(minutes % 60)} ${suffix}`;
  }

  /* ---------- Daily frequency ---------- */

  const FREQUENCY_OPTIONS = [
    "Once a day",
    "Twice a day",
    "3 times a day",
    "4 times a day",
    "5 times a day"
  ];

  const MAX_DAILY_DOSES = 12;

  function frequencyToCount(text) {
    const value = String(text || "").toLowerCase().trim();
    if (!value) return null;

    if (/\bonce\b/.test(value) || /^1\s*(x|time)/.test(value)) return 1;
    if (/\btwice\b/.test(value)) return 2;
    if (/\bthrice\b/.test(value)) return 3;

    const match = /(\d{1,2})\s*(x|times?|doses?)?/.exec(value);

    if (match) {
      const count = Number(match[1]);
      if (count >= 1 && count <= MAX_DAILY_DOSES) return count;
    }

    return null;
  }

  function frequencyLabel(count) {
    if (count === 1) return "Once a day";
    if (count === 2) return "Twice a day";
    return `${count} times a day`;
  }

  // Returns the canonical label ("Twice a day") or null when unusable.
  function normalizeFrequency(text) {
    const count = frequencyToCount(text);
    return count ? frequencyLabel(count) : null;
  }

  /* ---------- Hourly interval ---------- */

  const INTERVAL_OPTIONS = ["4 hours", "6 hours", "8 hours", "12 hours", "24 hours"];

  // Only intervals that divide 24 evenly keep the same daily pattern,
  // so custom entries are limited to those values.
  const VALID_INTERVAL_HOURS = [1, 2, 3, 4, 6, 8, 12, 24];

  function intervalToHours(text) {
    const match = /(\d{1,2})/.exec(String(text || ""));
    if (!match) return null;
    const hours = Number(match[1]);
    return VALID_INTERVAL_HOURS.includes(hours) ? hours : null;
  }

  function intervalLabel(hours) {
    return hours === 1 ? "1 hour" : `${hours} hours`;
  }

  function normalizeInterval(text) {
    const hours = intervalToHours(text);
    return hours ? intervalLabel(hours) : null;
  }

  /*
    First reminder 08:00 + every 6 hours =>
    08:00, 14:00, 20:00, 02:00 (dayOffset 1 = following day)
  */
  function generateIntervalTimes(firstTime, hours) {
    const start = toMinutes(firstTime);
    if (start === null || !hours) return [];

    const results = [];

    for (let offset = 0; offset < 1440; offset += hours * 60) {
      const total = start + offset;
      results.push({
        time: fromMinutes(total),
        dayOffset: Math.floor(total / 1440)
      });
    }

    return results;
  }

  /* ---------- Dose expansion ---------- */

  function doseKey(medicationId, date, time) {
    return `${medicationId}|${date}|${time}`;
  }

  /*
    Returns every scheduled dose of one medication that falls inside
    [fromDate, toDate] (inclusive, local dates).
    Hourly schedules step from the start date + first reminder, so
    times after midnight land on the correct following day.
  */
  function expandDoses(medication, fromDate, toDate) {
    const doses = [];

    if (!medication || !medication.startDate) return doses;

    const start = parseDate(medication.startDate);
    const end = medication.endDate ? endOfDay(parseDate(medication.endDate)) : null;

    const rangeStart = startOfDay(fromDate) > start ? startOfDay(fromDate) : start;
    let rangeEnd = endOfDay(toDate);
    if (end && end < rangeEnd) rangeEnd = end;

    if (rangeStart > rangeEnd) return doses;

    const times = Array.isArray(medication.reminderTimes) ? medication.reminderTimes : [];

    if (medication.scheduleType === "interval") {
      const hours = intervalToHours(medication.takeEvery);
      const firstMinutes = toMinutes(times[0]);

      if (!hours || firstMinutes === null) return doses;

      const stepMs = hours * 3600000;
      const anchor = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, firstMinutes);

      let step = Math.max(0, Math.floor((rangeStart - anchor) / stepMs) - 1);

      for (let guard = 0; guard < 20000; guard++, step++) {
        const scheduledAt = new Date(
          start.getFullYear(), start.getMonth(), start.getDate(), 0,
          firstMinutes + step * hours * 60
        );

        if (scheduledAt > rangeEnd) break;
        if (scheduledAt < rangeStart) continue;

        const date = formatDate(scheduledAt);
        const time = `${pad(scheduledAt.getHours())}:${pad(scheduledAt.getMinutes())}`;

        doses.push({ medicationId: medication.id, date, time, scheduledAt });
      }

      return doses;
    }

    const uniqueTimes = [...new Set(times.filter(time => toMinutes(time) !== null))].sort();

    for (let day = new Date(rangeStart); day <= rangeEnd; day = addDays(day, 1)) {
      uniqueTimes.forEach(time => {
        const minutes = toMinutes(time);
        const scheduledAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);

        if (scheduledAt < rangeStart || scheduledAt > rangeEnd) return;

        doses.push({
          medicationId: medication.id,
          date: formatDate(scheduledAt),
          time,
          scheduledAt
        });
      });
    }

    return doses;
  }

  /* ---------- Stock / refill maths ---------- */

  function unitsPerDose(doseAmount) {
    const text = String(doseAmount || "").trim().replace("½", ".5").replace("¼", ".25");
    const fraction = /^(\d+)\s*\/\s*(\d+)/.exec(text);
    if (fraction) return Number(fraction[1]) / Number(fraction[2]);
    const number = /^(\d*\.?\d+)/.exec(text);
    return number ? Number(number[1]) : 1;
  }

  function dosesPerDay(medication) {
    if (medication.scheduleType === "interval") {
      const hours = intervalToHours(medication.takeEvery);
      return hours ? 24 / hours : (medication.reminderTimes || []).length || 1;
    }
    return (medication.reminderTimes || []).length || frequencyToCount(medication.frequency) || 1;
  }

  // Whole days of stock left, or null when stock is not tracked.
  function daysRemaining(medication) {
    const stock = Number(medication.quantityAvailable);

    if (
      medication.quantityAvailable === undefined ||
      medication.quantityAvailable === null ||
      medication.quantityAvailable === "" ||
      !Number.isFinite(stock)
    ) {
      return null;
    }

    const perDay = unitsPerDose(medication.doseAmount) * dosesPerDay(medication);
    return perDay > 0 ? Math.floor(stock / perDay) : null;
  }

  global.MSSchedule = {
    pad, formatDate, parseDate, addDays, startOfDay, endOfDay,
    toMinutes, fromMinutes, formatTime12,
    FREQUENCY_OPTIONS, MAX_DAILY_DOSES, frequencyToCount, frequencyLabel, normalizeFrequency,
    INTERVAL_OPTIONS, VALID_INTERVAL_HOURS, intervalToHours, intervalLabel, normalizeInterval,
    generateIntervalTimes,
    doseKey, expandDoses,
    unitsPerDose, dosesPerDay, daysRemaining
  };
})(window);
