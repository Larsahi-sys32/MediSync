/* ========================================
   MEDISYNC - SMART INPUTS

   1. Typeable comboboxes: a <select> becomes an input
      you can type in. The original options stay available
      and sensible custom entries are accepted. The hidden
      <select> keeps the value so existing form code and
      FormData keep working.
   2. Smart text fields: capitalization / formatting
      correction and suggestions for incomplete words.

   SAFETY: this only helps with spelling, casing and
   formatting. It never fills in strengths, doses,
   frequencies or instructions on its own - every
   suggestion must be chosen by the user.
======================================== */

(function (global) {
  "use strict";

  const Sched = global.MSSchedule;
  const Store = global.MediSync;

  /* ----------------------------------------
     REFERENCE LISTS (suggestions only)
  ---------------------------------------- */

  const COMMON_MEDICATIONS = [
    "Acetaminophen", "Allopurinol", "Amlodipine", "Amoxicillin", "Amoxicillin-Clavulanate",
    "Aspirin", "Atenolol", "Atorvastatin", "Azithromycin", "Betahistine", "Bisoprolol",
    "Calcium Carbonate", "Captopril", "Carbocisteine", "Cefalexin", "Cefuroxime",
    "Cetirizine", "Ciprofloxacin", "Clarithromycin", "Clopidogrel", "Co-Amoxiclav",
    "Dexamethasone", "Diclofenac", "Doxycycline", "Enalapril", "Famotidine", "Ferrous Sulfate",
    "Fluconazole", "Folic Acid", "Furosemide", "Gabapentin", "Gliclazide", "Glimepiride",
    "Hydrochlorothiazide", "Ibuprofen", "Insulin Glargine", "Isosorbide Mononitrate",
    "Levocetirizine", "Levothyroxine", "Lisinopril", "Loperamide", "Loratadine", "Losartan",
    "Mefenamic Acid", "Metformin", "Methylprednisolone", "Metoprolol", "Metronidazole",
    "Montelukast", "Multivitamins", "Naproxen", "Omeprazole", "Ondansetron", "Paracetamol",
    "Pantoprazole", "Prednisone", "Salbutamol", "Sertraline", "Simvastatin", "Telmisartan",
    "Tramadol", "Vitamin B Complex", "Vitamin B12", "Vitamin C", "Vitamin D", "Vitamin E",
    "Warfarin", "Zinc"
  ];

  const EXTRA_FORMS = [
    "Softgel", "Lozenge", "Spray", "Nasal Spray", "Eye Drops", "Ear Drops", "Gel",
    "Powder", "Suppository", "Gummy", "Sachet"
  ];

  const DOSE_SUGGESTIONS = {
    Tablet: ["1 tablet", "2 tablets", "½ tablet"],
    Capsule: ["1 capsule", "2 capsules"],
    Softgel: ["1 softgel", "2 softgels"],
    Liquid: ["5 mL", "10 mL", "15 mL"],
    Syrup: ["5 mL", "10 mL", "15 mL"],
    Drops: ["1 drop", "2 drops", "3 drops"],
    "Eye Drops": ["1 drop", "2 drops"],
    "Ear Drops": ["1 drop", "2 drops"],
    Inhaler: ["1 puff", "2 puffs"],
    "Nasal Spray": ["1 spray", "2 sprays"],
    Spray: ["1 spray", "2 sprays"],
    Injection: ["1 injection", "1 mL"],
    Cream: ["1 application"],
    Ointment: ["1 application"],
    Gel: ["1 application"],
    Patch: ["1 patch"],
    Sachet: ["1 sachet"],
    Gummy: ["1 gummy", "2 gummies"],
    Lozenge: ["1 lozenge"],
    Suppository: ["1 suppository"]
  };

  const INSTRUCTION_PHRASES = [
    "Take with food.",
    "Take on an empty stomach.",
    "Take before meals.",
    "Take after meals.",
    "Take in the morning.",
    "Take at bedtime.",
    "Take with a full glass of water.",
    "Swallow whole. Do not crush or chew.",
    "Shake well before use.",
    "Complete the prescribed course.",
    "Avoid alcohol while taking this medication.",
    "Store in a cool, dry place.",
    "Keep out of reach of children.",
    "Follow your doctor's instructions."
  ];

  const UNIT_MAP = { mg: "mg", mcg: "mcg", ug: "mcg", "µg": "mcg", g: "g", ml: "mL", l: "L", iu: "IU", "%": "%" };

  /* ----------------------------------------
     TEXT NORMALIZERS
  ---------------------------------------- */

  const collapse = text => String(text || "").replace(/\s+/g, " ").trim();

  function titleCase(text) {
    return collapse(text)
      .split(" ")
      .map(word => {
        // Keep codes like "B12", "XR" or "D3" as typed (upper-cased).
        if (/\d/.test(word) || (word === word.toUpperCase() && word.length <= 3 && /[A-Z]/.test(word))) {
          return word.toUpperCase();
        }

        return word
          .split("-")
          .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
          .join("-");
      })
      .join(" ");
  }

  function normalizeMedicationName(text, known) {
    const clean = collapse(text);
    const exact = known.find(name => name.toLowerCase() === clean.toLowerCase());

    return exact || titleCase(clean);
  }

  function normalizeStrength(text) {
    return collapse(text).replace(
      /(\d(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|g|ml|l|iu|%)(?![a-z])/gi,
      (match, number, unit) => `${number} ${UNIT_MAP[unit.toLowerCase()] || unit}`.replace(" %", "%")
    );
  }

  function normalizeDose(text) {
    const clean = collapse(text).replace(/\b1\/2\b/g, "½");

    return clean
      .split(" ")
      .map(word => {
        const unit = UNIT_MAP[word.toLowerCase()];

        if (unit) return unit;

        return /\d/.test(word) ? word : word.toLowerCase();
      })
      .join(" ");
  }

  function normalizeDoctor(text) {
    const clean = collapse(text);

    if (!clean) return "";

    const withTitle = clean.replace(/^dr\.?\s*/i, "Dr. ");

    return titleCase(withTitle).replace(/^Dr\.?\s*/i, "Dr. ").trim();
  }

  function normalizeSentences(text) {
    const clean = String(text || "")
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .trim();

    return clean.replace(/(^|[.!?]\s+|\n)([a-z])/g, (match, lead, letter) => lead + letter.toUpperCase());
  }

  /* ----------------------------------------
     SUGGESTION LISTBOX (shared)
  ---------------------------------------- */

  let listboxCounter = 0;

  function highlight(label, query) {
    if (!query) return Store.ui.escapeHTML(label);

    const index = label.toLowerCase().indexOf(query.toLowerCase());

    if (index < 0) return Store.ui.escapeHTML(label);

    return (
      Store.ui.escapeHTML(label.slice(0, index)) +
      `<mark>${Store.ui.escapeHTML(label.slice(index, index + query.length))}</mark>` +
      Store.ui.escapeHTML(label.slice(index + query.length))
    );
  }

  /*
    Generic suggestion popup attached to an input / textarea.
    getItems(query) -> [{ label, value?, hint? }]
    onPick(item)    -> called when the user chooses one
  */
  function createSuggest(input, { getItems, onPick, minChars = 0, openOnFocus = false }) {
    const host = input.parentElement;

    host.classList.add("ms-suggest-host");
    host.style.position = host.style.position || "relative";

    const list = document.createElement("ul");

    list.className = "ms-listbox";
    list.id = `ms-listbox-${++listboxCounter}`;
    list.setAttribute("role", "listbox");
    list.hidden = true;

    host.appendChild(list);

    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("autocomplete", "off");

    let items = [];
    let active = -1;
    let query = "";

    function setActive(index) {
      active = index;

      [...list.children].forEach((element, position) => {
        element.setAttribute("aria-selected", String(position === active));

        if (position === active) element.scrollIntoView({ block: "nearest" });
      });
    }

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      active = -1;
    }

    function open(currentQuery, force = false) {
      query = currentQuery;

      if (!force && query.length < minChars) {
        close();
        return;
      }

      items = getItems(query).slice(0, 8);

      if (!items.length) {
        close();
        return;
      }

      list.innerHTML = items.map((item, index) => `
        <li role="option" id="${list.id}-${index}" data-index="${index}" aria-selected="false">
          ${highlight(item.label, query)}
          ${item.hint ? `<small>${Store.ui.escapeHTML(item.hint)}</small>` : ""}
        </li>
      `).join("");

      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      active = -1;
    }

    function pick(index) {
      const item = items[index];

      if (!item) return;

      close();
      onPick(item);
    }

    list.addEventListener("mousedown", event => {
      // mousedown (not click) so the input does not blur first
      const element = event.target.closest("li[data-index]");

      if (!element) return;

      event.preventDefault();
      pick(Number(element.dataset.index));
    });

    input.addEventListener("keydown", event => {
      if (list.hidden) {
        if (event.key === "ArrowDown") {
          open(query, true);
          event.preventDefault();
        }

        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((active + 1) % items.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((active - 1 + items.length) % items.length);
      } else if (event.key === "Enter" && active >= 0) {
        event.preventDefault();
        pick(active);
      } else if (event.key === "Tab" && active >= 0) {
        pick(active);
      } else if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    });

    input.addEventListener("blur", () => setTimeout(close, 120));

    if (openOnFocus) {
      input.addEventListener("focus", () => open(input.value, true));
      input.addEventListener("click", () => open(input.value, true));
    }

    return { open, close, isOpen: () => !list.hidden };
  }

  function rank(options, query) {
    const q = query.trim().toLowerCase();

    if (!q) return options;

    const starts = options.filter(option => option.label.toLowerCase().startsWith(q));
    const contains = options.filter(
      option => !option.label.toLowerCase().startsWith(q) && option.label.toLowerCase().includes(q)
    );

    return [...starts, ...contains];
  }

  /* ----------------------------------------
     TYPEABLE COMBOBOX (wraps a <select>)
  ---------------------------------------- */

  const COMBOBOX_PRESETS = {
    form: {
      placeholder: "Select or type a form",
      extra: EXTRA_FORMS,
      normalize: text => titleCase(text),
      error: ""
    },
    frequency: {
      placeholder: "e.g. 6 times a day",
      extra: [],
      normalize: text => Sched.normalizeFrequency(text),
      error: "Enter a frequency such as “Twice a day” or “6 times a day” (1–12 times).",
      aliases: { "1": "Once a day", "2": "Twice a day", "3": "3 times a day", "4": "4 times a day", "5": "5 times a day" }
    },
    interval: {
      placeholder: "e.g. 6",
      extra: ["1 hour", "2 hours", "3 hours"],
      normalize: text => Sched.normalizeInterval(text),
      error: "Enter an interval that divides the day evenly: 1, 2, 3, 4, 6, 8, 12 or 24 hours."
    }
  };

  function enhanceCombobox(select, presetName) {
    if (!select || select._msCombobox) return select?._msCombobox;

    const preset = COMBOBOX_PRESETS[presetName] || COMBOBOX_PRESETS.form;

    const wrapper = document.createElement("div");

    wrapper.className = "ms-combobox";

    const input = document.createElement("input");

    input.type = "text";
    input.className = "ms-combobox-input";
    input.placeholder = preset.placeholder;
    input.id = select.id ? `${select.id}-input` : "";
    input.setAttribute("aria-label", select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.replace("*", "").trim() || "Value");

    const error = document.createElement("span");

    error.className = "ms-field-error";
    error.hidden = true;
    error.setAttribute("role", "alert");

    // Move the select inside the wrapper so the DOM stays together.
    select.before(wrapper);
    wrapper.append(input, select, error);

    select.hidden = true;
    select.style.display = "none";
    select.tabIndex = -1;

    // The existing <label for="id"> should focus the visible input.
    if (select.id) {
      const originalId = select.id;

      select.dataset.originalId = originalId;
      select.id = `${originalId}-native`;
      input.id = originalId;
    }

    function allOptions() {
      const fromSelect = [...select.options]
        .filter(option => option.value && !option.dataset.custom)
        .map(option => ({ label: option.value }));

      const extras = preset.extra
        .filter(label => !fromSelect.some(option => option.label.toLowerCase() === label.toLowerCase()))
        .map(label => ({ label }));

      return [...fromSelect, ...extras];
    }

    function showError(message) {
      error.textContent = message;
      error.hidden = !message;
      input.setAttribute("aria-invalid", message ? "true" : "false");
    }

    function setValue(value, fireChange) {
      if (value && ![...select.options].some(option => option.value === value)) {
        const option = document.createElement("option");

        option.value = value;
        option.textContent = value;
        option.dataset.custom = "true";
        select.appendChild(option);
      }

      const changed = select.value !== value;

      select.value = value;
      input.value = value;
      showError("");

      if (fireChange && changed) {
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    function commit() {
      const typed = collapse(input.value);

      if (!typed) {
        setValue("", true);
        return;
      }

      const exact = allOptions().find(option => option.label.toLowerCase() === typed.toLowerCase());

      if (exact) {
        setValue(exact.label, true);
        return;
      }

      const alias = preset.aliases?.[typed];

      if (alias) {
        setValue(alias, true);
        return;
      }

      const normalized = preset.normalize(typed);

      if (!normalized) {
        // Keep what they typed visible but flag it; value stays empty.
        select.value = "";
        showError(preset.error);
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }

      setValue(normalized, true);
    }

    const suggest = createSuggest(input, {
      openOnFocus: true,
      getItems: query => rank(allOptions(), query),
      onPick: item => {
        setValue(item.label, true);
        input.focus();
      }
    });

    input.addEventListener("input", () => {
      showError("");
      suggest.open(input.value, true);
    });

    input.addEventListener("blur", () => setTimeout(commit, 130));

    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !suggest.isOpen()) {
        event.preventDefault();
        commit();
      }
    });

    const api = {
      input,
      refresh() {
        input.value = select.value || "";
        input.disabled = select.disabled;
        showError("");
      },
      showError,
      validate() {
        if (select.disabled) return true;

        commit();

        if (!select.value && (select.required || select.dataset.required === "true")) {
          showError(error.textContent || "Please choose or type a value.");
          input.focus();
          return false;
        }

        return !error.textContent;
      }
    };

    select._msCombobox = api;

    // Mirror disabled state when other code toggles it.
    new MutationObserver(() => {
      input.disabled = select.disabled;
    }).observe(select, { attributes: true, attributeFilter: ["disabled"] });

    api.refresh();

    return api;
  }

  function refreshCombobox(select) {
    select?._msCombobox?.refresh();
  }

  /* ----------------------------------------
     SMART TEXT FIELDS
  ---------------------------------------- */

  function showNote(input, message) {
    let note = input.parentElement.querySelector(".ms-field-note");

    if (!note) {
      note = document.createElement("small");
      note.className = "ms-field-note";
      input.parentElement.appendChild(note);
    }

    note.textContent = message;

    clearTimeout(note._timer);
    note._timer = setTimeout(() => note.remove(), 2800);
  }

  function knownNames() {
    return [...new Set([...COMMON_MEDICATIONS, ...Store.getAllKnownValues("name")])]
      .sort((a, b) => a.localeCompare(b));
  }

  function attachText(input, kind, getContext = () => ({})) {
    if (!input || input._msSmart) return;

    input._msSmart = kind;

    const configs = {
      name: {
        items: query => rank(knownNames().map(label => ({ label })), query),
        minChars: 2,
        normalize: value => normalizeMedicationName(value, knownNames()),
        onPick: item => item.label
      },

      strength: {
        items: query => {
          const match = /^(\d+(?:[.,]\d+)?)\s*([a-zA-Zµ%]*)$/.exec(query.trim());

          if (!match) return [];

          const [, number, typedUnit] = match;
          const units = ["mg", "mcg", "g", "mL", "IU", "%"];

          return units
            .filter(unit => !typedUnit || unit.toLowerCase().startsWith(typedUnit.toLowerCase()))
            .map(unit => ({ label: unit === "%" ? `${number}%` : `${number} ${unit}` }));
        },
        minChars: 1,
        normalize: normalizeStrength,
        onPick: item => item.label
      },

      dose: {
        items: query => {
          const form = getContext().form;
          const options = (DOSE_SUGGESTIONS[form] || []).map(label => ({ label, hint: form }));

          return rank(options, query);
        },
        minChars: 0,
        openOnFocus: true,
        normalize: normalizeDose,
        onPick: item => item.label
      },

      doctor: {
        items: query => rank(
          Store.getAllKnownValues("prescribingDoctor").map(label => ({ label })),
          query
        ),
        minChars: 1,
        normalize: normalizeDoctor,
        onPick: item => item.label
      },

      instructions: {
        items: query => {
          // Suggest based on the line / sentence currently being typed.
          const current = query.split(/\n/).pop().split(/(?<=[.!?])\s+/).pop().trim();

          if (current.length < 3) return [];

          return rank(INSTRUCTION_PHRASES.map(label => ({ label, hint: "Suggestion" })), current)
            .filter(item => item.label.toLowerCase() !== current.toLowerCase());
        },
        minChars: 3,
        normalize: normalizeSentences,
        onPick: (item, input) => {
          const value = input.value;
          const current = value.split(/\n/).pop().split(/(?<=[.!?])\s+/).pop();
          const index = value.lastIndexOf(current);

          return value.slice(0, index) + item.label;
        }
      }
    };

    const config = configs[kind];

    if (!config) return;

    const suggest = createSuggest(input, {
      minChars: config.minChars,
      openOnFocus: Boolean(config.openOnFocus),
      getItems: config.items,
      onPick: item => {
        input.value = config.onPick(item, input);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.focus();
      }
    });

    input.addEventListener("input", () => suggest.open(input.value));

    input.addEventListener("blur", () => {
      const before = input.value;
      const after = config.normalize(before);

      if (after !== before) {
        input.value = after;
        input.dispatchEvent(new Event("change", { bubbles: true }));

        if (before.trim()) showNote(input, "Formatting adjusted");
      }
    });
  }

  /* ----------------------------------------
     PUBLIC API
  ---------------------------------------- */

  global.MSSmart = {
    enhanceCombobox,
    refreshCombobox,
    attachText,
    titleCase,
    normalizeStrength,
    normalizeDose,
    normalizeDoctor,
    normalizeSentences,
    normalizeMedicationName,
    COMMON_MEDICATIONS
  };
})(window);
