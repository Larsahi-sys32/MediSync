// ========================================
// 1. ELEMENT SELECTORS
// ========================================

const medicationTabs = [
  ...document.querySelectorAll(".medication-tab")
];

const medicationPanels = {
  list: document.getElementById("medlist-panel"),
  add: document.getElementById("addmed-panel")
};

const medicationForm =
  document.getElementById("medication-form");

const formSteps = [
  ...document.querySelectorAll(".form-step")
];

const pageIndicator =
  document.getElementById("page-indicator");

const stepDots = [
  ...pageIndicator.querySelectorAll(".dot")
];

const medicationList =
  document.getElementById("medication-list");

const emptyMedications =
  document.getElementById("empty-medications");

const medicationTotal =
  document.getElementById("medication-total");

const medicationSearch =
  document.getElementById("medication-search");

const medicationFilter =
  document.getElementById("medication-filter");

const filterLabel = document.getElementById("filter-label");

medicationFilter.addEventListener("change", () => {
  filterLabel.textContent =
    medicationFilter.options[medicationFilter.selectedIndex].text;
});

const formType =
  document.getElementById("medication-form-type");

const quantityInput =
  document.getElementById("quantity-available");

const quantityGroup =
  document.getElementById("quantity-group");

const quantityUnit =
  document.getElementById("quantity-unit");

const frequencyGroup =
  document.getElementById("frequency-group");

const frequencySelect =
  document.getElementById("frequency");

const intervalGroup =
  document.getElementById("interval-group");

const intervalSelect =
  document.getElementById("take-every");

const reminderList =
  document.getElementById("reminder-list");

const customImageInput =
  document.getElementById("custom-image");

const imagePreview =
  document.getElementById("image-preview");

const fileNameText =
  document.getElementById("file-name-text");

const presetsPanel =
  document.getElementById("presets-panel");

const removeImageButton =
  document.getElementById("remove-image");

const draftsModal =
  document.getElementById("drafts-modal");

const draftList =
  document.getElementById("draft-list");

const draftCount =
  document.getElementById("draft-count");
  
// REFILL MODAL ELEMENTS

const refillModal =
  document.getElementById("refill-modal");

const refillForm =
  document.getElementById("refill-form");

const refillMedicationName =
  document.getElementById("refill-medication-name");

const refillMedicationStrength =
  document.getElementById("refill-medication-strength");

const refillCurrentStock =
  document.getElementById("refill-current-stock");

const refillQuantityInput =
  document.getElementById("refill-quantity");
  

let selectedRefillMedicationId = null;

// ========================================
// 2. TEMPORARY APPLICATION DATA
// ========================================

let currentStep = 0;

let selectedImage = {
  type: "preset",
  value: "bottle"
};

let uploadedImageUrl = null;

// Data exists only while the page is open.
// Refreshing the page clears all data.

const Store = window.MediSync;
const Sched = window.MSSchedule;

// Medications now live in the shared store (one list per profile),
// so every page and every profile sees the same data.
let currentProfileId = Store.getCurrentProfileId();

let medications = Store.getMedications(currentProfileId);

let drafts = [];

// "manage" | "view" | "disabled" for the selected profile's medications.
let accessLevel = "manage";

const canManage = () => accessLevel === "manage";

// Shows the API's error message when a save is refused.
function reportSaveError(result) {
  Store.ui.toast(result.message || "Could not save the medication.", { type: "error" });
}

function requireManage() {
  if (canManage()) return true;

  Store.ui.toast("You have view-only access to this profile.", { type: "error" });

  return false;
}


// ========================================
// 3. UTILITY FUNCTIONS
// ========================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}


// ========================================
// 4. MAIN TABS
// ========================================

function switchMainTab(tabName) {
  // Only people with "manage" access can open the Add Medication form.
  if (tabName === "add" && accessLevel !== "manage") tabName = "list";

  const showList = tabName === "list";

  medicationPanels.list.hidden = !showList;
  medicationPanels.add.hidden = showList;

  medicationTabs.forEach(tab => {
    const isActive =
      (showList && tab.id === "medlist-tab") ||
      (!showList && tab.id === "addmed-tab");

    tab.classList.toggle("active", isActive);

    tab.setAttribute(
      "aria-selected",
      String(isActive)
    );

    tab.tabIndex = isActive ? 0 : -1;
  });

  if (!showList) {
    updateDraftCount();
  }
}

medicationTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    switchMainTab(
      tab.id === "medlist-tab" ? "list" : "add"
    );
  });
});

medicationTabs.forEach((tab, index) => {
  tab.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) {
      return;
    }

    event.preventDefault();

    const nextIndex = event.key === "ArrowRight"
      ? (index + 1) % medicationTabs.length
      : (index - 1 + medicationTabs.length) %
        medicationTabs.length;

    medicationTabs[nextIndex].focus();
    medicationTabs[nextIndex].click();
  });
});

document.querySelectorAll("[data-open-add]").forEach(button => {
  button.addEventListener("click", () => {
    if (!requireManage()) return;

    resetForm();
    switchMainTab("add");
  });
});


// ========================================
// 5. FOUR-STEP FORM NAVIGATION
// ========================================

function showStep(index) {
  currentStep = Math.max(
    0,
    Math.min(index, formSteps.length - 1)
  );

  formSteps.forEach((step, stepIndex) => {
    const isActive = stepIndex === currentStep;

    step.hidden = !isActive;

    step.classList.toggle(
      "active",
      isActive
    );
  });

  stepDots.forEach((dot, dotIndex) => {
    dot.classList.toggle(
      "active",
      dotIndex === currentStep
    );
  });

  pageIndicator.setAttribute(
    "aria-label",
    `Step ${currentStep + 1} of ${formSteps.length}`
  );

  document.querySelectorAll(".btn-prev").forEach(button => {
    button.disabled = currentStep === 0;
  });

  document.querySelectorAll(".btn-next").forEach(button => {
    button.disabled =
      currentStep === formSteps.length - 1;
  });
}


// ========================================
// 6. FORM VALIDATION
// ========================================

function validateStep(index) {
  const step = formSteps[index];

  const fields = [
    ...step.querySelectorAll(
      "input, select, textarea"
    )
  ].filter(field => field.required && !field.disabled);

  for (const field of fields) {
    // Typeable comboboxes validate through their visible input.
    if (field._msCombobox) {
      if (!field._msCombobox.validate()) return false;

      continue;
    }

    if (!field.checkValidity()) {
      field.reportValidity();
      field.focus();

      return false;
    }
  }

  if (index === 1) {
    const scheduleType = medicationForm.querySelector(
      'input[name="schedule_type"]:checked'
    );

    if (!scheduleType) {
      return false;
    }

    const reminderInputs = [
      ...reminderList.querySelectorAll(
        'input[type="time"]'
      )
    ];

    const reminderError = getReminderError();

    const emptyInput = reminderInputs.find(input => !input.value);

    if (!reminderInputs.length || emptyInput) {
      reminderError.textContent = "Enter every reminder time before continuing.";
      reminderError.hidden = false;

      (emptyInput || reminderInputs[0])?.focus();

      return false;
    }

    const values = reminderInputs.map(input => input.value);

    if (new Set(values).size !== values.length) {
      reminderError.textContent = "Reminder times must be different from each other.";
      reminderError.hidden = false;

      reminderInputs[0].focus();

      return false;
    }

    reminderError.hidden = true;
  }

  return true;
}


// ========================================
// 7. NEXT BUTTONS
// ========================================

document.querySelectorAll(".btn-next").forEach(button => {
  button.addEventListener("click", () => {
    // Allow navigation without validating required fields.
    showStep(currentStep + 1);
  });
});

// ========================================
// 8. PREVIOUS BUTTONS
// ========================================

document.querySelectorAll(".btn-prev").forEach(button => {
  button.addEventListener("click", () => {
    showStep(currentStep - 1);
  });
});
// ========================================
// 9. QUANTITY AVAILABLE
// ========================================

const countableForms = new Set([
  "Tablet",
  "Capsule"
]);

function updateQuantityAvailability() {
  const isCountable = countableForms.has(formType.value);

  quantityInput.disabled = !isCountable;

  quantityGroup.classList.toggle(
    "is-disabled",
    !isCountable
  );

  quantityUnit.textContent = isCountable
    ? (
        formType.value === "Tablet"
          ? "Tablets"
          : "Capsules"
      )
    : "Select a countable form";

  if (!isCountable) {
    quantityInput.value = "";
  }
}

formType.addEventListener(
  "change",
  updateQuantityAvailability
);


// ========================================
// 10. SCHEDULE TYPE + 11. SMART REMINDER TIMES
// ========================================

/*
  Daily Frequency  -> one time field per dose (Once = 1, Twice = 2, ...).
                      Changing the frequency adds / removes fields but
                      remembers what was typed so nothing valid is lost.
  Hourly Interval  -> only the first time is typed. The rest are
                      calculated from "Take Every" (and marked "+1 day"
                      when they pass midnight).
*/

const reminderState = {
  daily: [],
  intervalFirst: ""
};

function getScheduleType() {
  return medicationForm.querySelector(
    'input[name="schedule_type"]:checked'
  )?.value || "daily";
}

function getReminderHint() {
  let hint = document.getElementById("reminder-hint");

  if (!hint) {
    hint = document.createElement("small");
    hint.id = "reminder-hint";
    hint.className = "field-hint";
    reminderList.after(hint);
  }

  return hint;
}

function getReminderError() {
  let error = document.getElementById("reminder-error");

  if (!error) {
    error = document.createElement("span");
    error.id = "reminder-error";
    error.className = "ms-field-error";
    error.setAttribute("role", "alert");
    error.hidden = true;
    getReminderHint().after(error);
  }

  return error;
}

function buildReminderRow(value, { readonly = false, label = "", nextDay = false } = {}) {
  const row = document.createElement("div");

  row.className = "reminder-row";

  row.innerHTML = `
    <input
      type="time"
      name="reminder_times[]"
      aria-label="${Store.ui.escapeHTML(label || "Reminder time")}"
      ${readonly ? "readonly tabindex=\"-1\"" : ""}
      required
    >
    ${nextDay ? '<span class="reminder-next-day">+1 day</span>' : ""}
  `;

  row.querySelector("input").value = value || "";

  return row;
}

// Rebuilds the reminder fields from the current schedule choices.
function syncReminderRows() {
  const isInterval = getScheduleType() === "interval";
  const hint = getReminderHint();

  getReminderError().hidden = true;

  reminderList.innerHTML = "";

  if (isInterval) {
    const hours = Sched.intervalToHours(intervalSelect.value);

    reminderList.appendChild(
      buildReminderRow(reminderState.intervalFirst, { label: "First reminder time" })
    );

    const generated = hours && reminderState.intervalFirst
      ? Sched.generateIntervalTimes(reminderState.intervalFirst, hours)
      : [];

    generated.slice(1).forEach((item, index) => {
      reminderList.appendChild(
        buildReminderRow(item.time, {
          readonly: true,
          label: `Reminder time ${index + 2} (calculated)`,
          nextDay: item.dayOffset > 0
        })
      );
    });

    hint.textContent = !hours
      ? "Choose how often to take it, then enter the first reminder time."
      : !reminderState.intervalFirst
        ? `Enter the first reminder time. The other ${Math.max(0, 24 / hours - 1)} reminders are calculated for you.`
        : "Only the first time is entered. The rest follow your “Take Every” interval automatically.";

    return;
  }

  const count = Sched.frequencyToCount(frequencySelect.value) || 1;

  for (let index = 0; index < count; index++) {
    reminderList.appendChild(
      buildReminderRow(reminderState.daily[index] || "", {
        label: `Reminder time ${index + 1} of ${count}`
      })
    );
  }

  hint.textContent = Sched.frequencyToCount(frequencySelect.value)
    ? `${count} reminder ${count === 1 ? "time is" : "times are"} needed for “${frequencySelect.value}”.`
    : "Choose a frequency to set how many reminder times you need.";
}

function updateScheduleFields() {
  const isInterval = getScheduleType() === "interval";

  // Frequency settings
  frequencyGroup.hidden = isInterval;
  frequencySelect.disabled = isInterval;
  frequencySelect.required = !isInterval;

  // Interval settings
  intervalGroup.hidden = !isInterval;
  intervalSelect.disabled = !isInterval;
  intervalSelect.required = isInterval;

  MSSmart.refreshCombobox(frequencySelect);
  MSSmart.refreshCombobox(intervalSelect);

  syncReminderRows();
}

medicationForm.querySelectorAll(
  'input[name="schedule_type"]'
).forEach(radio => {
  radio.addEventListener("change", updateScheduleFields);
});

frequencySelect.addEventListener("change", syncReminderRows);
intervalSelect.addEventListener("change", syncReminderRows);

// Remember typed times so changing the frequency never throws them away.
reminderList.addEventListener("input", event => {
  const input = event.target.closest('input[type="time"]');

  if (!input || input.readOnly) return;

  const inputs = [...reminderList.querySelectorAll('input[type="time"]')];

  if (getScheduleType() === "interval") {
    reminderState.intervalFirst = input.value;

    // Regenerate the calculated rows without losing focus on the first field.
    if (Sched.intervalToHours(intervalSelect.value) && input.value) {
      syncReminderRows();
      reminderList.querySelector("input")?.focus();
    }

    return;
  }

  reminderState.daily[inputs.indexOf(input)] = input.value;
  getReminderError().hidden = true;
});

// Restore reminder values (drafts) into the smart fields.
function setReminderValues(times, scheduleType) {
  const list = Array.isArray(times) ? times : [];

  reminderState.daily = scheduleType === "interval" ? [] : [...list];
  reminderState.intervalFirst = scheduleType === "interval" ? (list[0] || "") : "";
}

// ========================================
// 12. IMAGE PREVIEW AND PERSISTENCE
// ========================================

/*
  Uploaded pictures used to be stored as a file NAME only (and a
  temporary blob URL), so the picture vanished when saving. The
  image is now read, scaled down, and kept as a data URL inside
  the medication record itself, so it survives step changes,
  saving, viewing details, editing, and page navigation.
*/

const MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_SIDE = 480;

let imageProcessing = null;

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function scaleImage(dataUrl) {
  return new Promise(resolve => {
    const image = new Image();

    image.onload = () => {
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));

      const canvas = document.createElement("canvas");

      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };

    image.onerror = () => resolve(null);
    image.src = dataUrl;
  });
}

// Shared by the Add form and the details editor.
async function processImageFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    Store.ui.toast("Please choose an image file (JPG, PNG, WEBP...).", { type: "error" });
    return null;
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    Store.ui.toast("That image is larger than 8 MB. Please choose a smaller one.", { type: "error" });
    return null;
  }

  try {
    const scaled = await scaleImage(await readFileAsDataURL(file));

    if (!scaled) throw new Error("decode failed");

    return scaled;
  } catch (error) {
    Store.ui.toast("That image could not be read. Try a different file.", { type: "error" });
    return null;
  }
}

// ========================================
// MEDICATION IMAGE PRESETS
//
// One list drives the Add form, the Medication Details
// editor, the medication list and the enlarged image.
// A preset with `src` is a photo; one with `icon` is a
// generic icon. To add a medicine, drop its image in the
// medicine-imgs folder and add a row to MEDICINE_PRESETS.
// Saved medications store only the preset id.
// ========================================

const MEDICINE_IMAGE_DIR = "../../medicine-imgs/";

const GENERIC_PRESETS = [
  { id: "bottle", name: "Bottle", icon: "fa-prescription-bottle-medical" },
  { id: "tablet", name: "Tablet", icon: "fa-tablets" },
  { id: "capsule", name: "Capsule", icon: "fa-capsules" },
  { id: "pills", name: "Pills", icon: "fa-pills" }
];

const MEDICINE_PRESETS = [
  { id: "amlodipine", name: "Amlodipine", file: "Amlodipine.jpg" },
  { id: "amoxicillin", name: "Amoxicillin", file: "Amoxicillin.jpg" },
  { id: "aspirin", name: "Aspirin", file: "Aspirin.webp" },
  { id: "atorvastatin", name: "Atorvastatin", file: "Atorvastatin.jpg" },
  { id: "cetirizine", name: "Cetirizine", file: "Cetirizine.jpg" },
  { id: "escitalopram", name: "Escitalopram", file: "Escitalopram.jpg" },
  { id: "lisinopril", name: "Lisinopril", file: "Lisinopril.jpg" },
  { id: "loratadine", name: "Loratadine", file: "Loratadine.jpg" },
  { id: "losartan", name: "Losartan", file: "Losartan.webp" },
  { id: "metformin", name: "Metformin", file: "Metformin.jpg" },
  { id: "metoprolol", name: "Metoprolol", file: "Metoprolol.webp" },
  { id: "montelukast", name: "Montelukast", file: "Montelukast.jpg" },
  { id: "omeprazole", name: "Omeprazole", file: "Omeprazole.jpg" },
  { id: "ondansetron", name: "Ondansetron", file: "Ondansetron.jpg" },
  { id: "pantoprazole", name: "Pantoprazole", file: "Pantoprazole.jpg" },
  { id: "rosuvastatin", name: "Rosuvastatin", file: "Rosuvastatin.jpg" },
  { id: "sertraline", name: "Sertraline", file: "Sertraline.jpg" }
].map(medicine => ({
  id: medicine.id,
  name: medicine.name,
  src: MEDICINE_IMAGE_DIR + medicine.file
}));

const ALL_PRESETS = [...GENERIC_PRESETS, ...MEDICINE_PRESETS];

function getPreset(id) {
  return ALL_PRESETS.find(preset => preset.id === id) || GENERIC_PRESETS[0];
}

function presetVisual(preset, alt = "") {
  if (preset.src) {
    return `<img src="${preset.src}" alt="${escapeHTML(alt)}" loading="lazy">`;
  }

  return `<i class="fa-solid ${preset.icon}" aria-hidden="true"></i>`;
}

function presetTileHTML(preset, selectedId, attribute) {
  const isSelected = preset.id === selectedId;

  return `
    <button type="button"
      class="preset-item ${isSelected ? "selected" : ""}"
      ${attribute}="${preset.id}"
      data-name="${escapeHTML(preset.name.toLowerCase())}"
      aria-pressed="${isSelected}"
      aria-label="${escapeHTML(preset.name)}"
      title="${escapeHTML(preset.name)}">
      <span class="preset-thumb">${presetVisual(preset)}</span>
      <span class="preset-name">${escapeHTML(preset.name)}</span>
    </button>
  `;
}

// Search box + grouped, scrollable grid of presets.
function presetPickerHTML(selectedId, attribute) {
  const group = (title, presets) => `
    <div class="preset-group">
      <h4 class="preset-group-title">${title}</h4>
      <div class="presets-row">
        ${presets.map(preset => presetTileHTML(preset, selectedId, attribute)).join("")}
      </div>
    </div>
  `;

  return `
    <h3>Presets</h3>

    <label class="preset-search">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <input type="search" class="preset-search-input"
        placeholder="Search presets"
        aria-label="Search medication presets"
        autocomplete="off">
    </label>

    <div class="presets-scroll" role="group" aria-label="Choose a medication image">
      ${group("Generic", GENERIC_PRESETS)}
      ${group("Common medications", MEDICINE_PRESETS)}

      <p class="preset-empty" hidden>No presets match your search.</p>
    </div>
  `;
}

// Hides the presets that do not match the search text.
function filterPresets(panel, query) {
  const text = query.trim().toLowerCase();
  let anyVisible = false;

  panel.querySelectorAll(".preset-group").forEach(group => {
    let visible = 0;

    group.querySelectorAll(".preset-item").forEach(tile => {
      const match = !text || tile.dataset.name.includes(text);

      tile.hidden = !match;

      if (match) visible++;
    });

    group.hidden = visible === 0;

    if (visible) anyVisible = true;
  });

  panel.querySelector(".preset-empty").hidden = anyVisible;
}

function markSelectedPreset(panel, selectedId, attribute) {
  panel.querySelectorAll(".preset-item").forEach(tile => {
    const isSelected = tile.getAttribute(attribute) === selectedId;

    tile.classList.toggle("selected", isSelected);
    tile.setAttribute("aria-pressed", String(isSelected));
  });
}

presetsPanel.innerHTML = presetPickerHTML("bottle", "data-preset");

presetsPanel.addEventListener("input", event => {
  if (event.target.classList.contains("preset-search-input")) {
    filterPresets(presetsPanel, event.target.value);
  }
});

function resetPresetSearch() {
  const input = presetsPanel.querySelector(".preset-search-input");

  input.value = "";

  filterPresets(presetsPanel, "");
}

function setPresetImage(preset) {
  selectedImage = {
    type: "preset",
    value: preset
  };

  uploadedImageUrl = null;

  removeImageButton.hidden = true;

  customImageInput.value = "";

  fileNameText.textContent = "No file chosen";

  const info = getPreset(preset);

  imagePreview.innerHTML = `
    ${presetVisual(info, `${info.name} preview`)}

    <span>
      ${escapeHTML(info.name)}${info.src ? "" : " preset"}
    </span>
  `;

  markSelectedPreset(presetsPanel, info.id, "data-preset");
}

function setUploadedImage(image) {
  selectedImage = {
    type: "upload",
    value: image.value || "Uploaded image",
    dataUrl: image.dataUrl
  };

  removeImageButton.hidden = false;

  imagePreview.innerHTML = `
    <img
      src="${image.dataUrl}"
      alt="Selected medication image preview"
    >
  `;

  fileNameText.textContent = selectedImage.value;

  markSelectedPreset(presetsPanel, null, "data-preset");
}

// Restore any saved image (presets and uploads) into the form.
function applyImageSelection(image) {
  if (image && image.type === "upload" && image.dataUrl) {
    setUploadedImage(image);
  } else {
    setPresetImage(image?.type === "preset" ? image.value || "bottle" : "bottle");
  }
}


// Preset image buttons

presetsPanel.addEventListener("click", event => {
  const tile = event.target.closest("[data-preset]");

  if (tile) setPresetImage(tile.dataset.preset);
});


// Custom image upload

customImageInput.addEventListener("change", () => {
  const file = customImageInput.files?.[0];

  if (!file) return;

  fileNameText.textContent = "Reading image...";

  imageProcessing = processImageFile(file).then(dataUrl => {
    imageProcessing = null;

    if (!dataUrl) {
      customImageInput.value = "";
      applyImageSelection(selectedImage);
      return;
    }

    setUploadedImage({ value: file.name, dataUrl });
  });
});


// Remove image button

removeImageButton.addEventListener("click", () => {
  customImageInput.value = "";

  setPresetImage("bottle");
});


// Get selected image data

function getImageData() {
  return { ...selectedImage };
}

// ========================================
// 13. FORM DATA
// ========================================

function getFormData() {
  const formData = new FormData(medicationForm);

  const reminderTimes = formData
    .getAll("reminder_times[]")
    .filter(Boolean);

  return {
    id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,

    name:
      formData.get("medication_name")?.trim() || "",

    strength:
      formData.get("strength")?.trim() || "",

    form:
      formData.get("form") || "",

    doseAmount:
      formData.get("dose_amount")?.trim() || "",

    quantityAvailable:
      formData.get("quantity_available") || "",

    scheduleType:
      formData.get("schedule_type") || "daily",

    frequency:
      formData.get("frequency") || "",

    takeEvery:
      formData.get("take_every") || "",

    reminderTimes,

    startDate:
      formData.get("start_date") || "",

    endDate:
      formData.get("end_date") || "",

    prescribingDoctor:
      formData.get("prescribing_doctor")?.trim() || "",

    instructions:
      formData.get("instructions")?.trim() || "",

    image: getImageData(),

    status: "active"
  };
}


// ========================================
// 14. COMPLETE FORM VALIDATION
// ========================================

function validateWholeForm() {
  for (
    let index = 0;
    index < formSteps.length;
    index++
  ) {
    showStep(index);

    if (!validateStep(index)) {
      return false;
    }
  }

  const startDate =
    document.getElementById("start-date").value;

  const endDate =
    document.getElementById("end-date").value;

  if (endDate && startDate && endDate < startDate) {
    showStep(1);

    const endDateInput =
      document.getElementById("end-date");

    endDateInput.setCustomValidity(
      "End date cannot be earlier than the start date."
    );

    endDateInput.reportValidity();

    endDateInput.setCustomValidity("");

    return false;
  }

  return true;
}


// ========================================
// 15. RESET MEDICATION FORM
// ========================================

function resetForm() {
  medicationForm.reset();

  setReminderValues([], "daily");

  showStep(0);

  updateQuantityAvailability();

  document.querySelectorAll("select[data-combobox-ready]").forEach(MSSmart.refreshCombobox);

  updateScheduleFields();

  setPresetImage("bottle");
  resetPresetSearch();

  imageProcessing = null;
}


// ========================================
// 16. SUBMIT MEDICATION
// ========================================

medicationForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!requireManage()) return;

  // Wait for a picture that is still being read/scaled.
  if (imageProcessing) await imageProcessing;

  if (!validateWholeForm()) {
    return;
  }

  const medication = getFormData();

  // Save through the API (kept with the selected profile).
  const submitButton = medicationForm.querySelector('[type="submit"]');

  if (submitButton) submitButton.disabled = true;

  const saved = await Store.addMedication(currentProfileId, medication);

  if (submitButton) submitButton.disabled = false;

  if (!saved.ok) {
    reportSaveError(saved);
    return;
  }

  medications = Store.getMedications(currentProfileId);

  // Clear the form.
  resetForm();

  // Refresh medication display.
  renderMedications();

  // Return to medication list.
  switchMainTab("list");
});


// ========================================
// 17. TEMPORARY DRAFT MANAGEMENT
// ========================================

function saveDraft() {
  const draft = getFormData();

  draft.id =
    `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  draft.savedAt = new Date().toISOString();

  draft.step = currentStep;

  // Drafts are stored only in memory.
  drafts.unshift(draft);

  updateDraftCount();

}


// Save draft button

document.getElementById("save-draft-btn").addEventListener(
  "click",
  saveDraft
);


// ========================================
// 18. UPDATE DRAFT COUNT
// ========================================

function updateDraftCount() {
  draftCount.textContent = drafts.length;
}


// ========================================
// 19. DISPLAY SAVED DRAFTS
// ========================================

function renderDrafts() {
  draftList.innerHTML = "";

  if (drafts.length === 0) {
    draftList.innerHTML = `
      <p class="draft-empty">
        You do not have any saved drafts yet.
      </p>
    `;

    return;
  }

  drafts.forEach(draft => {
    const item = document.createElement("article");

    item.className = "draft-item";

    const title =
      draft.name || "Untitled medication";

    const date = draft.savedAt
      ? new Date(draft.savedAt).toLocaleString()
      : "Saved draft";

    item.innerHTML = `
      <div class="draft-item-main">

        <strong>
          ${escapeHTML(title)}
        </strong>

        <span>
          ${escapeHTML(date)}
        </span>

      </div>

      <div class="draft-item-actions">

        <button
          type="button"
          data-action="load"
          data-id="${escapeHTML(draft.id)}"
        >
          Open
        </button>

        <button
          type="button"
          data-action="delete"
          data-id="${escapeHTML(draft.id)}"
        >
          Delete
        </button>

      </div>
    `;

    draftList.appendChild(item);
  });
}


// ========================================
// 20. OPEN DRAFTS MODAL
// ========================================

document.getElementById("open-drafts-btn").addEventListener(
  "click",
  () => {
    renderDrafts();

    draftsModal.showModal();
  }
);


// ========================================
// 21. CLOSE DRAFTS MODAL
// ========================================

document.getElementById("close-modal-btn").addEventListener(
  "click",
  () => {
    draftsModal.close();
  }
);


// Close modal when clicking outside.

draftsModal.addEventListener("click", event => {
  if (event.target === draftsModal) {
    draftsModal.close();
  }
});


// ========================================
// 22. DRAFT ACTIONS
// ========================================

draftList.addEventListener("click", event => {
  const button = event.target.closest(
    "button[data-action]"
  );

  if (!button) return;

  const draft = drafts.find(
    item => item.id === button.dataset.id
  );

  if (!draft) return;


  // DELETE DRAFT

  if (button.dataset.action === "delete") {
    drafts = drafts.filter(
      item => item.id !== draft.id
    );

    updateDraftCount();

    renderDrafts();

    return;
  }


  // OPEN DRAFT

  loadDraft(draft);

  draftsModal.close();

  switchMainTab("add");
});


// ========================================
// 23. LOAD DRAFT INTO FORM
// ========================================

function loadDraft(draft) {
  medicationForm.elements.medication_name.value =
    draft.name || "";

  medicationForm.elements.strength.value =
    draft.strength || "";

  medicationForm.elements.form.value =
    draft.form || "";

  medicationForm.elements.dose_amount.value =
    draft.doseAmount || "";

  quantityInput.value =
    draft.quantityAvailable || "";

  medicationForm.elements.schedule_type.value =
    draft.scheduleType || "daily";

  frequencySelect.value =
    draft.frequency || "";

  intervalSelect.value =
    draft.takeEvery || "";

  medicationForm.elements.start_date.value =
    draft.startDate || "";

  medicationForm.elements.end_date.value =
    draft.endDate || "";

  medicationForm.elements.prescribing_doctor.value =
    draft.prescribingDoctor || "";

  medicationForm.elements.instructions.value =
    draft.instructions || "";


  // Restore reminder times.

  setReminderValues(draft.reminderTimes, draft.scheduleType);

  // Typeable comboboxes mirror their <select>.

  [[formType, draft.form], [frequencySelect, draft.frequency], [intervalSelect, draft.takeEvery]].forEach(([select, value]) => {
    if (value && ![...select.options].some(option => option.value === value)) {
      select.add(new Option(value, value));
    }

    select.value = value || "";
  });


  // Update conditional form fields.

  updateQuantityAvailability();

  MSSmart.refreshCombobox(formType);

  updateScheduleFields();


  // Restore the saved image (preset OR uploaded picture).

  applyImageSelection(draft.image);


  // Restore previous form step.

  showStep(
    Number.isInteger(draft.step)
      ? draft.step
      : 0
  );
}


// ========================================
// 24. CANCEL MEDICATION FORM
// ========================================

document.getElementById("cancel-btn").addEventListener(
  "click",
  () => {
    resetForm();

    switchMainTab("list");
  }
);
// ========================================
// 25. MEDICATION LIST
// ========================================

function getScheduleLabel(medication) {
  if (medication.scheduleType === "interval") {
    return `Every ${medication.takeEvery || "—"}`;
  }

  return medication.frequency || "—";
}

// ========================================
// 31. REFILL MEDICATION MODAL
// ========================================

// OPEN REFILL MODAL

function openRefillModal(medication) {

  selectedRefillMedicationId = medication.id;

  const unit =
    medication.form === "Tablet"
      ? "Tablets"
      : "Capsules";

  refillMedicationName.textContent =
    medication.name;

  refillMedicationStrength.textContent =
    `${medication.strength} · ${medication.form}`;

  refillCurrentStock.textContent =
    `${medication.quantityAvailable} ${unit}`;

  refillQuantityInput.value = "";

  refillQuantityInput.setCustomValidity("");

  refillModal.showModal();

  refillQuantityInput.focus();
}


// CLOSE REFILL MODAL

function closeRefillModal() {

  refillModal.close();

  refillForm.reset();

  selectedRefillMedicationId = null;
}


// REFILL BUTTON EVENT

medicationList.addEventListener("click", event => {

  const refillButton = event.target.closest(
    "[data-refill-id]"
  );

  if (!refillButton || !requireManage()) return;

  const medication = medications.find(
    item => item.id === refillButton.dataset.refillId
  );

  if (!medication) return;

  openRefillModal(medication);

});


// CONFIRM REFILL

refillForm.addEventListener("submit", async event => {

  event.preventDefault();

  const quantity = Number(refillQuantityInput.value);

  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1
  ) {
    refillQuantityInput.setCustomValidity(
      "Please enter a valid whole number greater than zero."
    );

    refillQuantityInput.reportValidity();

    return;
  }

  const medication = medications.find(
    item => item.id === selectedRefillMedicationId
  );

  if (!medication) {
    closeRefillModal();
    return;
  }

  const currentStock =
    Number(medication.quantityAvailable);

  if (
    !Number.isSafeInteger(currentStock) ||
    currentStock < 0 ||
    !Number.isSafeInteger(currentStock + quantity)
  ) {
    refillQuantityInput.setCustomValidity(
      "The resulting stock quantity is invalid."
    );

    refillQuantityInput.reportValidity();

    return;
  }

  if (!requireManage()) {
    closeRefillModal();
    return;
  }

  // UPDATE AVAILABLE STOCK

  medication.quantityAvailable =
    String(currentStock + quantity);

  const saved = await Store.saveMedication(currentProfileId, medication);

  if (!saved.ok) {
    medication.quantityAvailable = String(currentStock);
    reportSaveError(saved);
    return;
  }

  Store.ui.toast(`${medication.name} stock updated.`, { type: "success" });

  // REFRESH MEDICATION LIST (and other pages' reminders)

  renderMedications();

  Store.emit("medisync:datachange", { reason: "refill" });

  closeRefillModal();

});


// CLEAR CUSTOM VALIDATION MESSAGE

refillQuantityInput.addEventListener("input", () => {
  refillQuantityInput.setCustomValidity("");
});


// CLOSE BUTTON

document.getElementById("close-refill-btn")
  .addEventListener("click", closeRefillModal);


// CANCEL BUTTON

document.getElementById("cancel-refill-btn")
  .addEventListener("click", closeRefillModal);


// CLOSE WHEN CLICKING OUTSIDE

refillModal.addEventListener("click", event => {

  if (event.target === refillModal) {
    closeRefillModal();
  }

});

// ========================================
// 26. RENDER MEDICATIONS
// ========================================

function medicationImageMarkup(medication) {
  const image = medication.image || {};

  if (image.type === "upload" && image.dataUrl) {
    return `<img src="${image.dataUrl}" alt="${escapeHTML(medication.name)}">`;
  }

  return presetVisual(getPreset(image.value), medication.name);
}

function renderMedications() {
  medications = Store.getMedications(currentProfileId);

  // No access: render nothing at all (no restricted data in the page).
  if (accessLevel === "disabled") {
    medicationList.innerHTML = "";
    medicationList.hidden = true;
    emptyMedications.classList.remove("visible");
    medicationTotal.textContent = "";
    return;
  }

  const searchTerm = medicationSearch.value
    .trim()
    .toLowerCase();

  const filterValue = medicationFilter.value;

  const filtered = medications.filter(medication => {

    const matchesSearch = [
      medication.name,
      medication.strength,
      medication.form,
      medication.doseAmount
    ]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm);

    const matchesStatus =
      filterValue === "all" ||
      medication.status === filterValue;

    return matchesSearch && matchesStatus;
  });


  // Clear previous medication cards.

  medicationList.innerHTML = "";


  // Update medication count.

  medicationTotal.textContent =
    `${filtered.length} ${
      filtered.length === 1
        ? "medication"
        : "medications"
    }`;


  // Display empty state.

  if (filtered.length === 0) {
    medicationList.hidden = true;

    emptyMedications.classList.add("visible");

    const heading =
      emptyMedications.querySelector("h2");

    const paragraph =
      emptyMedications.querySelector("p");

    const addButton =
      emptyMedications.querySelector("[data-open-add]");

    if (medications.length > 0) {

      heading.textContent =
        "No matching medications";

      paragraph.textContent =
        "Try changing your search or filter.";

      addButton.hidden = true;

    } else {

      heading.textContent =
        "No medications added yet";

      paragraph.textContent =
        "Your medications will appear here after you add them.";

      addButton.hidden = !canManage();
    }

    return;
  }


  // Display medication list.

  medicationList.hidden = false;

  emptyMedications.classList.remove("visible");


  // Create medication cards.

  filtered.forEach(medication => {

    const card = document.createElement("article");

    card.className = "medication-card";


    // Medication status.

    const statusClass =
      medication.status === "inactive"
        ? "inactive"
        : "";

    const statusLabel =
      medication.status === "inactive"
        ? "Inactive"
        : "Active";


    // Medication reminder schedule.

    const schedule = medication.reminderTimes?.length
      ? medication.reminderTimes[0] +
        (
          medication.reminderTimes.length > 1
            ? ` +${medication.reminderTimes.length - 1} more`
            : ""
        )
      : "No reminder set";


    // Medication card HTML.
    card.innerHTML = `

        <div class="medication-information">

          <button type="button" class="medication-img"
            data-image-id="${escapeHTML(medication.id)}"
            aria-label="View ${escapeHTML(medication.name)} image"
            title="View image">
            ${medicationImageMarkup(medication)}
          </button>

          <div class="medication-details">
            <h3>${escapeHTML(medication.name)}</h3>
            <p>
              ${escapeHTML(medication.strength)}
              ·
              ${escapeHTML(medication.form)}
            </p>
          </div>

          ${
            medication.quantityAvailable !== undefined &&
            medication.quantityAvailable !== null &&
            medication.quantityAvailable !== ""
            ? `
              <div class="medication-stock">
                <div class="stock-information">
                  <span>Available stock</span>
                  <strong>
                    ${escapeHTML(medication.quantityAvailable)}
                    ${escapeHTML(
                      medication.form === "Tablet"
                        ? "tablets"
                        : medication.form === "Capsule"
                          ? "capsules"
                          : "units"
                    )}
                  </strong>
                </div>
              </div>
            `
            : ""
          }

        </div>

        <div class="medication-actions">

          ${
            canManage() &&
            medication.quantityAvailable !== undefined &&
            medication.quantityAvailable !== null &&
            medication.quantityAvailable !== ""
            ? `
              <button
                type="button"
                class="medication-refill"
                data-refill-id="${escapeHTML(medication.id)}"
                aria-label="Refill ${escapeHTML(medication.name)}"
              >
                <i class="fa-solid fa-plus"></i>
                <span>Refill</span>
              </button>
            `
            : ""
          }

          ${
            canManage()
              ? `<button
                  type="button"
                  class="medication-status ${statusClass}"
                  data-status-id="${escapeHTML(medication.id)}"
                >
                  ${statusLabel}
                </button>`
              : `<span class="medication-status ${statusClass}" aria-label="Status: ${statusLabel}">${statusLabel}</span>`
          }

          <button
            type="button"
            class="medication-open"
            data-open-id="${escapeHTML(medication.id)}"
            aria-label="View ${escapeHTML(medication.name)} details"
          >
            <i class="fa-solid fa-chevron-right"></i>
          </button>

        </div>

    `;
    medicationList.appendChild(card);

  });
}


// ========================================
// 27. MEDICATION SEARCH
// ========================================

medicationSearch.addEventListener(
  "input",
  renderMedications
);


// ========================================
// 28. MEDICATION FILTER
// ========================================

medicationFilter.addEventListener(
  "change",
  renderMedications
);


// ========================================
// 29. MEDICATION STATUS AND DETAILS
// ========================================

// ========================================
// ENLARGED MEDICATION IMAGE
// ========================================

const imageViewer = document.createElement("div");

imageViewer.className = "image-viewer-overlay";
imageViewer.setAttribute("aria-hidden", "true");

imageViewer.innerHTML = `
  <div class="image-viewer" role="dialog" aria-modal="true" aria-labelledby="image-viewer-title">
    <button type="button" class="image-viewer-close" aria-label="Close image">
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>

    <div class="image-viewer-picture"></div>
    <h2 id="image-viewer-title"></h2>
  </div>
`;

document.body.appendChild(imageViewer);

const imageViewerPicture = imageViewer.querySelector(".image-viewer-picture");
const imageViewerTitle = imageViewer.querySelector("#image-viewer-title");
const imageViewerClose = imageViewer.querySelector(".image-viewer-close");

let imageViewerTrigger = null;

function openImageViewer(medication, trigger) {
  imageViewerTrigger = trigger;

  imageViewerPicture.innerHTML = medicationImageMarkup(medication);
  imageViewerTitle.textContent = medication.name;

  imageViewer.classList.add("is-open");
  imageViewer.setAttribute("aria-hidden", "false");

  imageViewerClose.focus();
}

function closeImageViewer() {
  if (!imageViewer.classList.contains("is-open")) return;

  imageViewer.classList.remove("is-open");
  imageViewer.setAttribute("aria-hidden", "true");

  if (imageViewerTrigger && document.contains(imageViewerTrigger)) imageViewerTrigger.focus();

  imageViewerTrigger = null;
}

imageViewerClose.addEventListener("click", closeImageViewer);

imageViewer.addEventListener("click", event => {
  if (event.target === imageViewer) closeImageViewer();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeImageViewer();
});

document.addEventListener("medisync:profilechange", closeImageViewer);


medicationList.addEventListener("click", async event => {

  // Enlarge medication image.

  const imageButton = event.target.closest("[data-image-id]");

  if (imageButton) {
    const medication = medications.find(item => item.id === imageButton.dataset.imageId);

    if (medication) openImageViewer(medication, imageButton);

    return;
  }

  // Change medication status.

  const statusButton = event.target.closest(
    "[data-status-id]"
  );

  if (statusButton) {

    const medication = medications.find(
      item => item.id === statusButton.dataset.statusId
    );

    if (!medication || !requireManage()) return;

    const previousStatus = medication.status;

    medication.status =
      medication.status === "inactive"
        ? "active"
        : "inactive";

    const saved = await Store.saveMedication(currentProfileId, medication);

    if (!saved.ok) {
      medication.status = previousStatus;
      reportSaveError(saved);
    }

    renderMedications();

    Store.emit("medisync:datachange", { reason: "status" });

    return;
  }


  // Open medication details.

  const openButton = event.target.closest(
    "[data-open-id]"
  );

  if (openButton) {

    const medication = medications.find(
      item => item.id === openButton.dataset.openId
    );

    if (!medication) return;
    detailsOpen(medication);
  }

});


// ========================================
// MEDICATION DETAILS WORKSPACE
// ========================================
const detailsWorkspace = document.getElementById("medication-details-workspace");
const detailsBack = document.getElementById("details-back");
const detailsTopActions = document.getElementById("details-top-actions");
const detailsIdentity = document.getElementById("details-identity-row");
const detailsStepContent = document.getElementById("details-step-content");
const detailsDots = [...document.querySelectorAll("#details-page-indicator .dot")];
let viewedMedicationId = null, detailsStep = 0, detailsEditing = false, detailsOriginal = null;
let detailsUploadUrl = null;
const detailsLabels = ["Medication Information", "Schedule & Frequency", "Prescription & Instructions", "Medication Image"];
function detailsDisplay(value) { return value === undefined || value === null || value === "" ? "Not provided" : escapeHTML(value); }
function detailsBox(value, extra="") { return `<div class="details-value-box ${extra}">${detailsDisplay(value)}</div>`; }
function detailsField(label, key, value, type="text", options=null, hint="", required=false) {
 const id=`details-${key}`;
 let control;
 if(options){ const comboKinds={form:'form',frequency:'frequency',takeEvery:'interval'}; const list=value&&!options.includes(value)?[value,...options]:options; control=`<select id="${id}" data-detail-key="${key}" ${comboKinds[key]?`data-combobox="${comboKinds[key]}"`:''}><option value="">Select</option>${list.map(o=>`<option value="${escapeHTML(o)}" ${o===value?'selected':''}>${escapeHTML(o)}</option>`).join('')}</select>`; }
 else if(type==='textarea') control=`<textarea id="${id}" data-detail-key="${key}" rows="4">${escapeHTML(value??'')}</textarea>`;
 else control=`<input id="${id}" type="${type}" data-detail-key="${key}" value="${escapeHTML(value??'')}" ${type==='number'?'min="0" step="1"':''}>`;
 return `<div class="form-group details-field"><label for="${id}">${label}${required?'<span class="required-mark">*</span>':''}</label>${detailsEditing?control:detailsBox(value)}${detailsEditing&&hint?`<small class="field-hint">${hint}</small>`:''}</div>`;
}
function detailsImageStep(m) {
 const image=m.image||{type:"preset",value:"bottle"};
 const preset=image.type==="preset"?(image.value||"bottle"):"";
 const uploadName=image.type==="upload"?(image.value||"Uploaded image"):"";
 const info=getPreset(preset);
 const displayName=preset?`${info.name}${info.src?"":" preset"}`:uploadName;
 const preview=image.type==="upload"&&image.dataUrl?`<img src="${image.dataUrl}" alt="Selected medication image">`:presetVisual(info,`${info.name} preview`);
 if(!detailsEditing) return `<div class="image-grid details-image-grid"><div class="preview-col details-preview">${preview}<span>${escapeHTML(displayName||"Medication image")}</span></div><div class="image-options"><div class="presets-panel"><h3>Medication Image</h3>${detailsBox(displayName||"No image selected")}</div></div></div>`;
 return `<div class="image-grid details-image-grid"><div class="preview-col details-preview" id="details-image-preview">${preview}<span>${escapeHTML(displayName||"Image preview")}</span></div><div class="image-options"><div class="presets-panel" id="details-presets-panel">${presetPickerHTML(preset,"data-details-preset")}</div><div class="upload-row details-upload-row"><label for="details-custom-image" class="btn-attach">Attach Image <i class="fa-solid fa-paperclip"></i></label><span id="details-file-name" class="file-name">${escapeHTML(uploadName||"No file chosen")}</span><input type="file" id="details-custom-image" accept="image/*" hidden><button type="button" class="remove-image details-remove-image" id="details-remove-image" aria-label="Remove selected image" title="Remove selected image" ${image.type!=='upload'?'hidden':''}><i class="fa-solid fa-xmark"></i></button></div></div></div>`;
}
let detailsStash = [];

// Keeps reminder times consistent with the chosen schedule (same rules as the Add form).
function applyDetailsSchedule(m) {
  (m.reminderTimes || []).forEach((time, index) => { if (time) detailsStash[index] = time; });

  if (m.scheduleType === "interval") {
    const hours = Sched.intervalToHours(m.takeEvery);
    const first = (m.reminderTimes || [])[0] || detailsStash[0] || "";

    m.reminderTimes = hours && first
      ? Sched.generateIntervalTimes(first, hours).map(item => item.time)
      : (first ? [first] : []);

    m.frequency = "";
  } else {
    const count = Sched.frequencyToCount(m.frequency) || (m.reminderTimes || []).length || 1;

    m.reminderTimes = Array.from({ length: count }, (_, index) =>
      (m.reminderTimes || [])[index] || detailsStash[index] || ""
    );

    m.takeEvery = "";
  }
}

function detailsReminderRows(m) {
 const times=Array.isArray(m.reminderTimes)?m.reminderTimes:[];
 if(!detailsEditing) return `<div class="form-group details-field reminder-group"><label>Reminder Time(s)</label><div class="reminder-list details-reminder-list">${times.length?times.map((t,i)=>`<div class="reminder-row"><div class="details-value-box reminder-value">${escapeHTML(Sched.formatTime12(t))}${m.scheduleType==='interval'&&Sched.toMinutes(t)<Sched.toMinutes(times[0])?' <small>(+1 day)</small>':''}</div></div>`).join(''):'<div class="details-value-box">No reminder set</div>'}</div></div>`;
 const isInterval=m.scheduleType==='interval';
 const rows=isInterval?(times.length?times:['']):(times.length?times:['']);
 return `<div class="form-group reminder-group details-field"><label>Reminder Time(s) <span>*</span></label><div class="reminder-list details-reminder-list">${rows.map((t,i)=>{const readonly=isInterval&&i>0;const nextDay=isInterval&&i>0&&Sched.toMinutes(t)<Sched.toMinutes(rows[0]);return `<div class="reminder-row"><input type="time" data-details-reminder value="${escapeHTML(t)}" ${readonly?'readonly tabindex="-1"':''} aria-label="Reminder time ${i+1}">${nextDay?'<span class="reminder-next-day">+1 day</span>':''}</div>`;}).join('')}</div><small class="field-hint">${isInterval?'Enter the first time. The rest are calculated from “Take Every”.':'One time field per daily dose, based on “Frequency”.'}</small></div>`;
}
function detailsRender() {
 const m=medications.find(x=>x.id===viewedMedicationId); if(!m)return;
 const statusClass=m.status==='inactive'?'inactive':'';
 detailsIdentity.innerHTML=`<h2>${escapeHTML(m.name)}</h2>${canManage()?`<button type="button" class="medication-status ${statusClass}" id="details-status">${m.status==='inactive'?'Inactive':'Active'}</button>`:`<span class="medication-status ${statusClass}" id="details-status">${m.status==='inactive'?'Inactive':'Active'}</span>`}`;
 detailsTopActions.innerHTML=!canManage()?'':detailsEditing?`<div class="details-save-cancel"><button type="button" class="details-icon-action" id="details-cancel-edit">Cancel</button><button type="button" class="details-icon-action" id="details-save-edit"><i class="fa-solid fa-check"></i> Save</button></div>`:`<button type="button" class="details-icon-action" id="details-edit"><i class="fa-solid fa-pen"></i> Edit</button><button type="button" class="details-icon-action danger" id="details-delete" title="Delete medication" aria-label="Delete medication"><i class="fa-solid fa-trash"></i></button>`;
 const nameField=detailsField('Medication Name','name',m.name,'text',null,'',true);
 const strengthForm=`<div class="form-row">${detailsField('Strength','strength',m.strength,'text',null,'',true)}${detailsField('Form','form',m.form,'text',['Tablet','Capsule','Liquid','Syrup','Drops','Inhaler','Injection','Cream','Ointment','Patch','Other'],'',true)}</div>`;
 const doseField=detailsField('Dose Amount','doseAmount',m.doseAmount,'text',null,'',true);
 const countable=['Tablet','Capsule','Patch'].includes(m.form);
 const quantityField=`<div class="form-group quantity-group details-field"><label for="details-quantityAvailable">Quantity Available</label>${detailsEditing?`<div class="input-with-unit"><input type="number" id="details-quantityAvailable" data-detail-key="quantityAvailable" min="0" step="1" value="${escapeHTML(m.quantityAvailable??'')}" ${!countable?'disabled':''}><span class="quantity-unit">${countable?'units available':'Quantity'}</span></div>`:`<div class="input-with-unit">${detailsBox(m.quantityAvailable)}<span class="quantity-unit">${countable?'units available':'Quantity'}</span></div>`}${detailsEditing?'<small class="field-hint">For countable medicines, enter the number of units you currently have.</small>':''}</div>`;
 const scheduleChoice=`<fieldset class="form-group schedule-type-group"><legend>How is your medication scheduled?</legend>${detailsEditing?`<div class="radio-row"><label class="radio-option"><input type="radio" name="details-scheduleType" data-detail-key="scheduleType" value="daily" ${m.scheduleType==='daily'?'checked':''}><span>Daily Frequency</span></label><label class="radio-option"><input type="radio" name="details-scheduleType" data-detail-key="scheduleType" value="interval" ${m.scheduleType==='interval'?'checked':''}><span>Hourly Interval</span></label></div>`:detailsBox(m.scheduleType==='interval'?'Hourly Interval':'Daily Frequency')}</fieldset>`;
 const scheduleFields=m.scheduleType==='interval'?detailsField('Take Every','takeEvery',m.takeEvery,'text',['4 hours','6 hours','8 hours','12 hours','24 hours'],'',true):detailsField('Frequency','frequency',m.frequency,'text',['Once a day','Twice a day','3 times a day','4 times a day','5 times a day'],'',true);
 const dates=`<div class="form-row">${detailsField('Start Date','startDate',m.startDate,'date',null,'',true)}${detailsField('End Date','endDate',m.endDate,'date')}</div>`;
 const body=[`${nameField}${strengthForm}${doseField}${quantityField}`,`${scheduleChoice}${scheduleFields}${detailsReminderRows(m)}${dates}`,`${detailsField('Prescribing Doctor','prescribingDoctor',m.prescribingDoctor)}${detailsField('Additional Instructions','instructions',m.instructions,'textarea')}`,detailsImageStep(m)];
 detailsStepContent.innerHTML=`<div class="details-step-content"><header class="header-row"><h2>${detailsLabels[detailsStep]}</h2><div class="step-nav"><button type="button" class="step-arrow" id="details-prev" ${detailsStep===0?'disabled':''} aria-label="Previous step"><i class="fa-solid fa-chevron-left"></i></button><button type="button" class="step-arrow" id="details-next" ${detailsStep===3?'disabled':''} aria-label="Next step"><i class="fa-solid fa-chevron-right"></i></button></div></header><div class="form-fields details-fields">${body[detailsStep]}</div></div>`;
 detailsDots.forEach((d,i)=>d.classList.toggle('active',i===detailsStep));
 detailsDots.forEach((d,i)=>{d.onclick=()=>{detailsStep=i;detailsRender();};});
 document.getElementById('details-prev').onclick=()=>{if(detailsStep>0){detailsStep--;detailsRender();}};
 document.getElementById('details-next').onclick=()=>{if(detailsStep<3){detailsStep++;detailsRender();}};
 document.getElementById('details-edit')?.addEventListener('click',()=>{if(!requireManage())return;detailsOriginal=structuredClone(m);detailsStash=[];detailsEditing=true;detailsRender();});
 document.getElementById('details-cancel-edit')?.addEventListener('click',()=>{Object.assign(m,detailsOriginal);detailsEditing=false;detailsRender();});
 document.getElementById('details-save-edit')?.addEventListener('click',async()=>{
   if(!requireManage())return;
   // Inputs are written to the record as they change, so every step is included.
   const problem=detailsValidate(m);
   if(problem){Store.ui.toast(problem.message,{type:'error'});detailsStep=problem.step;detailsRender();return;}
   m.name=MSSmart.normalizeMedicationName(m.name,MSSmart.COMMON_MEDICATIONS);
   m.frequency=m.scheduleType==='interval'?'':(Sched.normalizeFrequency(m.frequency)||m.frequency);
   m.takeEvery=m.scheduleType==='interval'?(Sched.normalizeInterval(m.takeEvery)||m.takeEvery):'';
   const saved=await Store.saveMedication(currentProfileId,m);
   if(!saved.ok){reportSaveError(saved);return;}
   detailsEditing=false;detailsOriginal=null;renderMedications();Store.emit('medisync:datachange',{reason:'medication'});detailsRender();Store.ui.toast('Medication updated.',{type:'success'});
 });
 document.getElementById('details-delete')?.addEventListener('click',()=>detailsShowDeleteDialog(m));
 document.getElementById('details-status').onclick=async()=>{if(!requireManage())return;const previousStatus=m.status;m.status=m.status==='inactive'?'active':'inactive';const saved=await Store.saveMedication(currentProfileId,m);if(!saved.ok){m.status=previousStatus;reportSaveError(saved);}renderMedications();Store.emit('medisync:datachange',{reason:'status'});detailsRender();};
 const detailsPresetsPanel=document.getElementById('details-presets-panel');
 detailsPresetsPanel?.addEventListener('input',e=>{if(e.target.classList.contains('preset-search-input'))filterPresets(detailsPresetsPanel,e.target.value);});
 detailsPresetsPanel?.addEventListener('click',e=>{const tile=e.target.closest('[data-details-preset]');if(!tile)return;const search=detailsPresetsPanel.querySelector('.preset-search-input').value;const scroll=detailsPresetsPanel.querySelector('.presets-scroll').scrollTop;m.image={type:'preset',value:tile.dataset.detailsPreset};detailsRender();const panel=document.getElementById('details-presets-panel');if(panel){panel.querySelector('.preset-search-input').value=search;filterPresets(panel,search);panel.querySelector('.presets-scroll').scrollTop=scroll;}});
 const imageInput=document.getElementById('details-custom-image');
 imageInput?.addEventListener('change',async()=>{const file=imageInput.files?.[0];if(!file)return;const dataUrl=await processImageFile(file);if(!dataUrl)return;m.image={type:'upload',value:file.name,dataUrl};detailsRender();});
 document.getElementById('details-remove-image')?.addEventListener('click',()=>{m.image={type:'preset',value:'bottle'};detailsRender();});
 enhanceDetailsFields(m);
}
function detailsShowDeleteDialog(m) {
 let dialog=document.getElementById('details-delete-dialog');
 if(!dialog){dialog=document.createElement('div');dialog.id='details-delete-dialog';dialog.className='details-delete-overlay';dialog.innerHTML=`<div class="details-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="details-delete-title"><div class="details-delete-icon"><i class="fa-solid fa-trash"></i></div><h2 id="details-delete-title">Delete medication?</h2><p id="details-delete-message"></p><div class="details-delete-actions"><button type="button" id="details-delete-cancel" class="details-dialog-cancel">Cancel</button><button type="button" id="details-delete-confirm" class="details-dialog-confirm">Delete</button></div></div>`;detailsWorkspace.appendChild(dialog);}
 dialog.querySelector('#details-delete-message').textContent=`${m.name} will be removed from your medication list. This action cannot be undone.`;dialog.hidden=false;
 dialog.querySelector('#details-delete-cancel').onclick=()=>dialog.hidden=true;
 dialog.querySelector('#details-delete-confirm').onclick=async()=>{if(!requireManage()){dialog.hidden=true;return;}const removed=await Store.deleteMedication(currentProfileId,m.id);if(!removed.ok){dialog.hidden=true;reportSaveError(removed);return;}medications=Store.getMedications(currentProfileId);dialog.hidden=true;detailsExit();renderMedications();Store.emit('medisync:datachange',{reason:'delete'});Store.ui.toast('Medication deleted.',{type:'success'});};
 dialog.onclick=e=>{if(e.target===dialog)dialog.hidden=true;};
}
function detailsOpen(m) { viewedMedicationId=m.id;detailsStep=0;detailsEditing=false;medicationTabs.forEach(t=>t.hidden=true);Object.values(medicationPanels).forEach(p=>p.hidden=true);detailsWorkspace.hidden=false;document.querySelector(".medications-workspace").classList.add("details-view-active");detailsRender(); }
function detailsExit() { detailsWorkspace.hidden=true;document.querySelector('.medications-workspace').classList.remove('details-view-active');applyTabVisibility();switchMainTab('list');viewedMedicationId=null;detailsEditing=false; }
detailsBack.addEventListener('click',detailsExit);


// ----- details editor: smart fields, write-through, validation -----

function enhanceDetailsFields(m) {
  if (!detailsEditing) return;

  detailsStepContent.querySelectorAll('select[data-combobox]').forEach(select => {
    MSSmart.enhanceCombobox(select, select.dataset.combobox);
  });

  const kinds = { name: 'name', strength: 'strength', doseAmount: 'dose', prescribingDoctor: 'doctor', instructions: 'instructions' };

  detailsStepContent.querySelectorAll('[data-detail-key]').forEach(element => {
    const kind = kinds[element.dataset.detailKey];

    if (kind && element.tagName !== 'SELECT') {
      MSSmart.attachText(element, kind, () => ({ form: m.form }));
    }
  });
}

function detailsWriteThrough(event) {
  if (!detailsEditing) return;

  const m = medications.find(item => item.id === viewedMedicationId);

  if (!m) return;

  const reminder = event.target.closest('[data-details-reminder]');

  if (reminder) {
    const inputs = [...detailsStepContent.querySelectorAll('[data-details-reminder]')];
    const index = inputs.indexOf(reminder);

    m.reminderTimes = inputs.map(input => input.value);

    if (m.scheduleType === 'interval' && index === 0 && event.type === 'change') {
      applyDetailsSchedule(m);
      detailsRender();
    }

    return;
  }

  const field = event.target.closest('[data-detail-key]');

  if (!field) return;

  const key = field.dataset.detailKey;

  if (field.type === 'radio') {
    if (!field.checked) return;

    m[key] = field.value;
    applyDetailsSchedule(m);
    detailsRender();
    return;
  }

  m[key] = field.value;

  if (event.type !== 'change' || !field.value) return;

  if (key === 'frequency' || key === 'takeEvery') {
    applyDetailsSchedule(m);
    detailsRender();
  } else if (key === 'form') {
    detailsRender();
  }
}

detailsStepContent.addEventListener('input', detailsWriteThrough);
detailsStepContent.addEventListener('change', detailsWriteThrough);

// Returns { message, step } for the first problem, or null when valid.
function detailsValidate(m) {
  const missing = (value) => !String(value ?? '').trim();

  if (missing(m.name) || missing(m.strength) || missing(m.form) || missing(m.doseAmount)) {
    return { message: 'Name, strength, form and dose amount are required.', step: 0 };
  }

  const times = (m.reminderTimes || []).filter(Boolean);

  if (m.scheduleType === 'interval') {
    if (!Sched.intervalToHours(m.takeEvery)) return { message: 'Choose a valid “Take Every” interval (1, 2, 3, 4, 6, 8, 12 or 24 hours).', step: 1 };
    if (!times.length) return { message: 'Enter the first reminder time.', step: 1 };
  } else {
    const count = Sched.frequencyToCount(m.frequency);

    if (!count) return { message: 'Choose a valid frequency.', step: 1 };
    if (times.length !== count || (m.reminderTimes || []).length !== count) return { message: `Enter all ${count} reminder times.`, step: 1 };
    if (new Set(times).size !== times.length) return { message: 'Reminder times must be different from each other.', step: 1 };
  }

  if (missing(m.startDate)) return { message: 'A start date is required.', step: 1 };
  if (m.endDate && m.endDate < m.startDate) return { message: 'End date cannot be earlier than the start date.', step: 1 };

  return null;
}

// ----- access, profile changes and navigation hints -----

function applyTabVisibility() {
  medicationTabs.forEach(tab => {
    tab.hidden = accessLevel === 'disabled' || (tab.id === 'addmed-tab' && accessLevel !== 'manage');
  });
}

function applyMedicationAccess() {
  currentProfileId = Store.getCurrentProfileId();
  accessLevel = Store.shell.applyAccess('medication');
  medications = Store.getMedications(currentProfileId);

  applyTabVisibility();

  if (accessLevel !== 'manage') switchMainTab('list');
}

function handleHint() {
  const hint = Store.nav.consumeHint('medications');

  if (!hint || accessLevel === 'disabled') return;

  const medication = medications.find(item => item.id === (hint.refillMedId || hint.openMedId));

  if (!medication) return;

  const hasStock = medication.quantityAvailable !== undefined && medication.quantityAvailable !== null && medication.quantityAvailable !== '';

  if (hint.refillMedId && canManage() && hasStock) {
    if (!detailsWorkspace.hidden) detailsExit();

    switchMainTab('list');
    openRefillModal(medication);
  } else {
    detailsOpen(medication);
  }
}

document.addEventListener('medisync:profilechange', () => {
  drafts = [];
  updateDraftCount();

  if (refillModal.open) closeRefillModal();
  if (!detailsWorkspace.hidden) detailsExit();

  resetForm();
  applyMedicationAccess();
  renderMedications();
});

document.addEventListener('medisync:datachange', () => {
  medications = Store.getMedications(currentProfileId);

  applyMedicationAccess();
  renderMedications();

  if (!detailsWorkspace.hidden && !detailsEditing) {
    if (medications.some(item => item.id === viewedMedicationId)) detailsRender();
    else detailsExit();
  }
});

document.addEventListener('medisync:applyhint', handleHint);

// INITIALIZE MEDISYNC

// Typeable comboboxes (the hidden <select> keeps the stored value).
[[formType, 'form'], [frequencySelect, 'frequency'], [intervalSelect, 'interval']].forEach(([select, kind]) => {
  select.dataset.comboboxReady = 'true';
  MSSmart.enhanceCombobox(select, kind);
});

// Smart capitalization + suggestions (never invents medical values).
MSSmart.attachText(document.getElementById('medication-name'), 'name');
MSSmart.attachText(document.getElementById('strength'), 'strength');
MSSmart.attachText(document.getElementById('dose-amount'), 'dose', () => ({ form: formType.value }));
MSSmart.attachText(document.getElementById('prescribing-doctor'), 'doctor');
MSSmart.attachText(document.getElementById('additional-instructions'), 'instructions');

setReminderValues([], 'daily');
updateQuantityAvailability();
updateScheduleFields();
showStep(0);
updateDraftCount();
applyMedicationAccess();
renderMedications();
handleHint();
