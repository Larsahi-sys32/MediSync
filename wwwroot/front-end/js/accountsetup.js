
document.addEventListener("DOMContentLoaded", () => {

    // Saves the profile through the API, then continues to the dashboard.
    const setupForm = document.getElementById("accsetup-form");
    const formError = document.getElementById("form-error");

    if (setupForm) {
        setupForm.addEventListener("submit", async event => {
            event.preventDefault();

            const submitButton = setupForm.querySelector(".finish-button");

            if (formError) formError.textContent = "";

            const body = new FormData();

            body.append("fullName", document.getElementById("fullname").value.trim());
            body.append("birthDate", document.getElementById("b-date").value);
            body.append("phoneNumber", document.getElementById("phone").value.trim());
            body.append("sex", document.getElementById("sex").value);

            const picture = document.getElementById("profile-pic").files[0];

            if (picture) body.append("profilePicture", picture);

            submitButton.disabled = true;

            try {
                const response = await fetch("/api/Auth/account-setup", {
                    method: "POST",
                    credentials: "same-origin",
                    body
                });

                if (response.status === 401) {
                    window.location.replace("index.html");
                    return;
                }

                if (!response.ok) {
                    let message = "Could not save your profile. Please try again.";

                    try {
                        const result = await response.json();
                        message = result.message || Object.values(result.errors || {}).flat()[0] || message;
                    } catch (parseError) {
                        // keep the default message
                    }

                    if (formError) formError.textContent = message;
                    return;
                }

                window.location.href = "dashboard.html";
            } catch (networkError) {
                if (formError) formError.textContent = "Could not reach the server. Please try again.";
            } finally {
                submitButton.disabled = false;
            }
        });
    }

    // ACCESSIBILITY MODAL
    // Holds the same three options as Settings > Accessibility.
    // Choices live in the modal's inputs until the backend stores them.
    const a11yButton = document.getElementById("a11y-toggle");
    const a11yOverlay = document.getElementById("a11y-overlay");
    const a11yClose = document.getElementById("a11y-close");
    const a11yDone = document.getElementById("a11y-done");

    if (a11yButton && a11yOverlay) {
        const openA11y = () => {
            a11yOverlay.classList.add("is-open");
            a11yOverlay.setAttribute("aria-hidden", "false");
            a11yButton.setAttribute("aria-pressed", "true");
            a11yClose.focus();
        };

        const closeA11y = () => {
            if (!a11yOverlay.classList.contains("is-open")) return;

            a11yOverlay.classList.remove("is-open");
            a11yOverlay.setAttribute("aria-hidden", "true");
            a11yButton.setAttribute("aria-pressed", "false");
            a11yButton.focus();
        };

        a11yButton.addEventListener("click", openA11y);
        a11yClose.addEventListener("click", closeA11y);
        a11yDone.addEventListener("click", closeA11y);

        a11yOverlay.addEventListener("click", event => {
            if (event.target === a11yOverlay) closeA11y();
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeA11y();
        });
    }

    const pictureInput = document.getElementById("profile-pic");
    const pictureButton = document.getElementById("pic-action-btn");
    const picturePreview = document.getElementById("profile-preview");
    const fileName = document.getElementById("file-name");

    if (!pictureInput || !pictureButton || !picturePreview) return;

    pictureButton.addEventListener("click", () => {
        pictureInput.click();
    });

    pictureInput.addEventListener("change", () => {

        const file = pictureInput.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            alert("Please select a JPG, PNG, or WEBP image.");
            pictureInput.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = event => {
            picturePreview.innerHTML = `
                <img src="${event.target.result}" alt="Profile picture preview">
            `;
        };

        reader.readAsDataURL(file);

        fileName.textContent = file.name;

        pictureButton.innerHTML = `
            <i class="fa-solid fa-pen"></i>
            Change Picture
        `;
    });

});
