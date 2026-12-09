
/* ========================================
   SETTINGS PAGE INTERACTIONS
======================================== */

document.addEventListener("DOMContentLoaded", () => {
  const workspace = document.querySelector(".workspace");
  const settingsContent = document.querySelector(".settings-content");
  const settingsNav = document.querySelector(".settings-nav-bar");

  if (!workspace || !settingsContent || !settingsNav) return;

  /* ========================================
     PERSONAL INFORMATION
  ======================================== */

  const personalInfo = document.querySelector("#perso-info");

  const personalValues = {
    "Full Name": "Cyrus Florendo",
    "Email Address": "cyruspogi178@gmail.com",
    "Date of Birth": "October 27, 2004",
    "Phone Number": "+63 942 457 1789",
  };

  if (personalInfo) {
    let rows = [...personalInfo.querySelectorAll(":scope > .settings-row")];

    rows.forEach(row => {
      const label = row.querySelector(".subtitle")?.textContent.trim();
      const value = row.querySelector(".pi-value");
      const editButton = row.querySelector(".rs-action-button");

      if (!label || !value || !editButton || !(label in personalValues)) return;

      value.textContent = personalValues[label];
      editButton.type = "button";
      editButton.setAttribute("aria-label", `Edit ${label.toLowerCase()}`);

      editButton.addEventListener("click", () => {
        if (row.classList.contains("is-editing")) return;

        const originalValue = value.textContent;

        const input = document.createElement("input");
        input.className = "settings-edit-input";
        input.type = "text";
        input.value = originalValue;
        input.setAttribute("aria-label", label);

        const actions = document.createElement("div");
        actions.className = "settings-edit-actions";

        actions.innerHTML = `
          <button type="button" class="settings-edit-cancel">Cancel</button>
          <button type="button" class="settings-edit-save">Save</button>
        `;

        value.replaceWith(input);
        editButton.replaceWith(actions);
        row.classList.add("is-editing");

        input.focus();
        input.select();

        actions.querySelector(".settings-edit-cancel").addEventListener("click", () => {
          input.replaceWith(value);
          actions.replaceWith(editButton);
          row.classList.remove("is-editing");
        });

        actions.querySelector(".settings-edit-save").addEventListener("click", () => {
          const nextValue = input.value.trim();

          if (!nextValue) {
            input.focus();
            return;
          }

          personalValues[label] = nextValue;
          value.textContent = nextValue;

          input.replaceWith(value);
          actions.replaceWith(editButton);
          row.classList.remove("is-editing");
        });
      });
    });
  }

  /* ========================================
     SETTINGS SECTION NAVIGATION
  ======================================== */

  const sectionLinks = [...settingsNav.querySelectorAll('a[href^="#"]')];

  const sections = sectionLinks
    .map(link => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  function setActiveSection(sectionId) {
    sectionLinks.forEach(link => {
      const isActive = link.getAttribute("href") === `#${sectionId}`;

      link.classList.toggle("active", isActive);

      if (isActive) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  sectionLinks.forEach(link => {
    link.addEventListener("click", event => {
      const target = document.querySelector(link.getAttribute("href"));

      if (!target) return;

      event.preventDefault();

      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start"
      });

      setActiveSection(target.id);
    });
  });

  if ("IntersectionObserver" in window && sections.length) {
    const sectionObserver = new IntersectionObserver(entries => {
      const visibleSections = entries
        .filter(entry => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (visibleSections.length) {
        setActiveSection(visibleSections[0].target.id);
      }
    }, {
      root: settingsContent,
      rootMargin: "-12% 0px -68% 0px",
      threshold: [0, 0.15, 0.35, 0.6]
    });

    sections.forEach(section => sectionObserver.observe(section));
  }

  /* ========================================
     PROFILE PICTURE SELECTOR
  ======================================== */

  const profileButton = settingsNav.querySelector(".pfp-select");

  if (!profileButton) return;

  const overlay = document.createElement("div");
  overlay.className = "settings-pfp-overlay";
  overlay.setAttribute("aria-hidden", "true");

  overlay.innerHTML = `

<div class="settings-pfp-dialog"
  role="dialog"
  aria-modal="true"
  aria-labelledby="settings-pfp-title">

  <button class="settings-pfp-close" type="button"
    aria-label="Close">&times;</button>

  <div class="settings-pfp-header">
    <h2 id="settings-pfp-title">Change profile picture</h2>
    <p>Personalize your account profile</p>
  </div>

  <div class="settings-pfp-content">

    <!-- Profile Preview -->
    <div class="settings-pfp-preview">

      <div class="settings-pfp-preview-image">
        <i class="fa-solid fa-circle-user"></i>
      </div>

      <span class="settings-pfp-preview-label">
        Profile preview
      </span>

    </div>

    <!-- Upload and Presets -->
    <div class="settings-pfp-options">

      <label class="settings-pfp-upload-area"
        for="settings-pfp-file">

        <i class="fa-solid fa-cloud-arrow-up"></i>

        <strong>Upload a photo</strong>

        <span>Drag and drop your image here or browse files.</span>

        <small>JPG or PNG · Max 5 MB</small>

      </label>

      <input id="settings-pfp-file" type="file"
        accept="image/*" hidden>

      <!-- Presets -->
      <div class="settings-pfp-group">

        <h3>Choose an avatar preset</h3>

        <div class="settings-pfp-choices">

          <button class="settings-pfp-choice"
            type="button"
            data-preset="orange"
            aria-label="Orange profile picture"
            aria-pressed="false">
            <i class="fa-regular fa-user"></i>
          </button>

          <button class="settings-pfp-choice"
            type="button"
            data-preset="red"
            aria-label="Red profile picture"
            aria-pressed="false">
            <i class="fa-regular fa-user"></i>
          </button>

          <button class="settings-pfp-choice"
            type="button"
            data-preset="navy"
            aria-label="Blue profile picture"
            aria-pressed="true">
            <i class="fa-regular fa-user"></i>
          </button>

        </div>

      </div>

    </div>

  </div>

  <!-- Footer -->
  <div class="settings-pfp-footer">

    <button class="settings-pfp-cancel" type="button">
      Cancel
    </button>

    <button class="settings-pfp-save" type="button">
      Save changes
    </button>

  </div>

</div>
  `;

  document.body.appendChild(overlay);

  const preview = overlay.querySelector(".settings-pfp-preview-image");
  const fileInput = overlay.querySelector("#settings-pfp-file");
  const choices = [...overlay.querySelectorAll(".settings-pfp-choice")];

  const closeButton = overlay.querySelector(".settings-pfp-close");
  const cancelButton = overlay.querySelector(".settings-pfp-cancel");
  const saveButton = overlay.querySelector(".settings-pfp-save");

  let selectedPreset = "navy";
  let uploadedImageUrl = null;

  function openProfileOverlay() {
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";
    closeButton.focus();
  }

  function closeProfileOverlay() {
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");

    document.body.style.overflow = "";
    profileButton.focus();
  }

  function selectPreset(preset, button) {
    selectedPreset = preset;
    uploadedImageUrl = null;

    const color =
      preset === "orange" ? "#E28A00" :
      preset === "red" ? "#E53935" :
      "var(--color-primary)";

    preview.innerHTML = `
      <i class="fa-solid fa-circle-user" style="color:${color}"></i>
    `;

    choices.forEach(choice => {
      choice.setAttribute("aria-pressed", String(choice === button));
    });
  }

  profileButton.addEventListener("click", openProfileOverlay);

  closeButton.addEventListener("click", closeProfileOverlay);
  cancelButton.addEventListener("click", closeProfileOverlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay) {
      closeProfileOverlay();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && overlay.classList.contains("is-open")) {
      closeProfileOverlay();
    }
  });

  choices.forEach(choice => {
    choice.addEventListener("click", () => {
      selectPreset(choice.dataset.preset, choice);
    });
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    if (!file) return;

    if (uploadedImageUrl) {
      URL.revokeObjectURL(uploadedImageUrl);
    }

    uploadedImageUrl = URL.createObjectURL(file);
    preview.innerHTML = "";

    const image = document.createElement("img");
    image.src = uploadedImageUrl;
    image.alt = "Selected profile picture preview";

    preview.appendChild(image);

    choices.forEach(choice => {
      choice.setAttribute("aria-pressed", "false");
    });
  });

  saveButton.addEventListener("click", () => {
    if (uploadedImageUrl) {
      profileButton.innerHTML = `
        <img src="${uploadedImageUrl}"
          alt="Profile picture"
          style="width:42px;height:42px;object-fit:cover;border-radius:50%">
      `;
    } else {
      const color =
        selectedPreset === "orange" ? "#E28A00" :
        selectedPreset === "red" ? "#E53935" :
        "var(--color-primary)";

      profileButton.innerHTML = `
        <i class="fa-solid fa-circle-user" style="color:${color}"></i>
      `;
    }

    closeProfileOverlay();
  });
});


/* ========================================
   BUG REPORT: IMAGE ATTACHMENTS + PREVIEW
======================================== */

document.addEventListener("DOMContentLoaded", () => {
  const fileInput = document.querySelector("#image-upload");
  const primaryRow = document.querySelector("#primary-attachment-row");
  const fileName = document.querySelector("#file-name-text");
  const initialAttachLabel = document.querySelector("#initial-attach-label");
  const additionalFileList = document.querySelector("#attachment-file-list");
  const attachMoreButton = document.querySelector("#attach-more-btn");

  if (!fileInput || !primaryRow || !fileName ||
      !initialAttachLabel || !additionalFileList || !attachMoreButton) return;

  const attachedFiles = [];
  const objectUrls = new Map();

  const previewOverlay = document.createElement("div");
  previewOverlay.className = "attachment-preview-overlay";
  previewOverlay.setAttribute("aria-hidden", "true");
  previewOverlay.innerHTML = `
    <div class="attachment-preview-dialog" role="dialog"
      aria-modal="true" aria-label="Image preview">
      <button type="button" class="attachment-preview-close"
        aria-label="Close preview">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
      <img src="" alt="Attached image preview">
    </div>
  `;
  document.body.appendChild(previewOverlay);

  const previewImage = previewOverlay.querySelector("img");
  const previewCloseButton = previewOverlay.querySelector(".attachment-preview-close");

  function getObjectUrl(file) {
    if (!objectUrls.has(file)) {
      objectUrls.set(file, URL.createObjectURL(file));
    }

    return objectUrls.get(file);
  }

  function openPreview(file) {
    previewImage.src = getObjectUrl(file);
    previewImage.alt = `Preview of ${file.name}`;
    previewOverlay.classList.add("is-open");
    previewOverlay.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    previewCloseButton.focus();
  }

  function closePreview() {
    previewOverlay.classList.remove("is-open");
    previewOverlay.setAttribute("aria-hidden", "true");
    previewImage.removeAttribute("src");
    document.body.style.overflow = "";
  }

  previewCloseButton.addEventListener("click", closePreview);

  previewOverlay.addEventListener("click", event => {
    if (event.target === previewOverlay) closePreview();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && previewOverlay.classList.contains("is-open")) {
      closePreview();
    }
  });

  function makeAttachmentRow(file, index, isPrimary = false) {
    const row = isPrimary
      ? primaryRow
      : document.createElement("li");

    if (!isPrimary) {
      row.className = "attachment-file-item";
    }

    row.replaceChildren();

    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.className = "attachment-preview-btn";
    previewButton.setAttribute("aria-label", `Preview ${file.name}`);
    previewButton.title = "Preview image";
    previewButton.innerHTML = '<i class="fa-solid fa-image" aria-hidden="true"></i>';
    previewButton.addEventListener("click", () => openPreview(file));

    const name = document.createElement("span");
    name.className = "file-name";
    name.textContent = file.name;
    name.title = file.name;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-attachment-btn";
    removeButton.setAttribute("aria-label", `Remove ${file.name}`);
    removeButton.title = "Remove attachment";
    removeButton.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';

    removeButton.addEventListener("click", () => {
      attachedFiles.splice(index, 1);

      const url = objectUrls.get(file);
      if (url) {
        URL.revokeObjectURL(url);
        objectUrls.delete(file);
      }

      renderAttachments();
    });

    row.append(previewButton, name, removeButton);
    return row;
  }

  function renderAttachments() {
    const hasFiles = attachedFiles.length > 0;

    if (!hasFiles) {
      primaryRow.replaceChildren();

      const attachLabel = document.createElement("label");
      attachLabel.htmlFor = "image-upload";
      attachLabel.className = "attach-btn";
      attachLabel.id = "initial-attach-label";
      attachLabel.innerHTML = 'Attach Image <i class="fa-solid fa-paperclip" aria-hidden="true"></i>';

      const emptyName = document.createElement("span");
      emptyName.id = "file-name-text";
      emptyName.className = "file-name";
      emptyName.textContent = "No file chosen";

      primaryRow.append(attachLabel, emptyName, fileInput);
      additionalFileList.replaceChildren();
      additionalFileList.hidden = true;
      attachMoreButton.hidden = true;
      return;
    }

    makeAttachmentRow(attachedFiles[0], 0, true);
    primaryRow.append(fileInput);

    additionalFileList.replaceChildren();

    attachedFiles.slice(1).forEach((file, offset) => {
      const index = offset + 1;
      additionalFileList.append(makeAttachmentRow(file, index));
    });

    additionalFileList.hidden = attachedFiles.length <= 1;
    attachMoreButton.hidden = false;
  }

  fileInput.addEventListener("change", () => {
    const selectedFiles = Array.from(fileInput.files || [])
      .filter(file => file.type.startsWith("image/"));

    if (!selectedFiles.length) {
      fileInput.value = "";
      return;
    }

    selectedFiles.forEach(file => {
      const isDuplicate = attachedFiles.some(existing =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified
      );

      if (!isDuplicate) attachedFiles.push(file);
    });

    fileInput.value = "";
    renderAttachments();
  });

  attachMoreButton.addEventListener("click", () => fileInput.click());

  renderAttachments();
});
