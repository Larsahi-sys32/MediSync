
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("accsetup-form");

    const pictureInput = document.getElementById("profile-pic");
    const pictureButton = document.getElementById("pic-action-btn");
    const picturePreview = document.getElementById("profile-preview");
    const fileName = document.getElementById("file-name");

    const error = document.getElementById("form-error");
    const finishButton = form.querySelector(".finish-button");

    // Open profile picture selector
    pictureButton.addEventListener("click", () => {
        pictureInput.click();
    });

    // Preview selected profile picture
    pictureInput.addEventListener("change", () => {
        const file = pictureInput.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            error.textContent = "Please select a JPG, PNG, or WEBP image.";
            pictureInput.value = "";
            return;
        }

        error.textContent = "";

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

    // Submit account setup
    form.addEventListener("submit", async event => {
        event.preventDefault();

        error.textContent = "";

        const fullName = document.getElementById("fullname").value.trim();
        const birthDate = document.getElementById("b-date").value;
        const phoneNumber = document.getElementById("phone").value.trim();
        const sex = document.getElementById("sex").value;

        if (!fullName || !birthDate || !phoneNumber || !sex) {
            error.textContent = "Please complete all required fields.";
            return;
        }

        const formData = new FormData();

        formData.append("fullName", fullName);
        formData.append("birthDate", birthDate);
        formData.append("phoneNumber", phoneNumber);
        formData.append("sex", sex);

        const picture = pictureInput.files[0];

        if (picture) {
            formData.append("profilePicture", picture);
        }

        finishButton.disabled = true;
        finishButton.innerHTML = "Saving...";

        try {
            const response = await fetch("/api/Auth/account-setup", {
                method: "POST",
                credentials: "same-origin",
                body: formData
            });

            const result = await response.json().catch(() => null);
                console.log("Account Setup Response:", result);
            if (!response.ok) {
                throw new Error(
                    result?.message ||
                    (typeof result === "string" ? result : null) ||
                    "Unable to save your account setup."
                );
            }

            window.location.href = "/front-end/html/dashboard.html";

        } catch (err) {
            error.textContent =
                err.message || "Unable to connect to the server.";

            finishButton.disabled = false;
            finishButton.innerHTML = `
                Finish
                <i class="fa-solid fa-arrow-right"></i>
            `;
        }
    });
});
