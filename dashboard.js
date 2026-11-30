
// =====================================================
// MEDISYNC ADMIN DASHBOARD
// Main JavaScript
// =====================================================


// =====================================================
// 1. GENERAL ELEMENTS
// =====================================================

const navLinks = document.querySelectorAll(".nav-link");
const pageSections = document.querySelectorAll(".page-section");

const adminNameElement = document.getElementById("adminName");
const topbarAdminName = document.getElementById("topbarAdminName");

const toast = document.getElementById("toast");


// =====================================================
// 2. ADMIN PROFILE
// =====================================================

// Demo admin information.
// Later, this will come from the backend login session.

const defaultAdmin = {
    name: "Admin Name",
    email: "admin@medisync.com",
    id: "ADMIN-001",
    role: "Administrator"
};

let currentAdmin = {
    ...defaultAdmin,
    ...JSON.parse(localStorage.getItem("medisyncAdmin") || "{}")
};


// Display admin information

function displayAdminProfile() {

    if (adminNameElement) {
        adminNameElement.textContent = currentAdmin.name;
    }

    if (topbarAdminName) {
        topbarAdminName.textContent = currentAdmin.name;
    }

    const nameInput = document.getElementById("settingsAdminName");
    const emailInput = document.getElementById("settingsAdminEmail");
    const idInput = document.getElementById("settingsAdminID");
    const roleInput = document.getElementById("settingsAdminRole");

    if (nameInput) nameInput.value = currentAdmin.name;
    if (emailInput) emailInput.value = currentAdmin.email;
    if (idInput) idInput.value = currentAdmin.id;
    if (roleInput) roleInput.value = currentAdmin.role;
}

displayAdminProfile();


// =====================================================
// 3. PAGE NAVIGATION
// =====================================================


// =====================================================
// 3. PAGE NAVIGATION
// =====================================================

navLinks.forEach(link => {

    link.addEventListener("click", async function () {

        const selectedPage = this.dataset.page;

        // Update active navigation
        navLinks.forEach(nav => {
            nav.classList.remove("active");
        });

        this.classList.add("active");

        // Hide all pages
        pageSections.forEach(section => {
            section.classList.remove("active");
        });

        const targetPage = document.getElementById(
            `page-${selectedPage}`
        );

        if (!targetPage) return;

        targetPage.classList.add("active");

        // Load Account Management module
        if (selectedPage === "accounts") {

            try {

                if (targetPage.dataset.loaded !== "true") {

                    const response = await fetch(
                        "account-management.html"
                    );

                    if (!response.ok) {
                        throw new Error("Unable to load Account Management HTML.");
                    }

                    const html = await response.text();

                    targetPage.innerHTML = html;
                    targetPage.dataset.loaded = "true";

                }

                // Initialize Account Management JavaScript
                if (typeof window.initAccountManagement === "function") {
                    window.initAccountManagement(targetPage);
                } else {
                    throw new Error("Account Management JavaScript is not loaded.");
                }

            } catch (error) {

                console.error(error);

                targetPage.innerHTML = `
                    <p class="module-error">
                        Unable to load Account Management.
                        Please check the file paths and JavaScript files.
                    </p>
                `;
            }
        }

              // Load Analytics module
        if (selectedPage === "analytics") {

            try {

                if (targetPage.dataset.loaded !== "true") {

                    const response = await fetch("analytics.html");

                    if (!response.ok) {
                        throw new Error("Unable to load Analytics HTML.");
                    }

                    targetPage.innerHTML = await response.text();
                    targetPage.dataset.loaded = "true";
                }

                if (typeof window.initAnalytics === "function") {
                    window.initAnalytics(targetPage);
                } else {
                    throw new Error("Analytics JavaScript is not loaded.");
                }

            } catch (error) {

                console.error(error);

                targetPage.innerHTML = `
                    <p class="module-error">
                        Unable to load Analytics.
                        Please check the file paths and JavaScript files.
                    </p>
                `;
            }
        }
        // Load Bug Reports module
        if (selectedPage === "bugs") {

            try {

                // Fetch the HTML file only once
                if (targetPage.dataset.loaded !== "true") {

                    const response = await fetch("bug-reports.html");

                    if (!response.ok) {
                        throw new Error("Unable to load Bug Reports HTML.");
                    }

                    targetPage.innerHTML = await response.text();
                    targetPage.dataset.loaded = "true";
                }

                // Start the Bug Reports JavaScript
                if (typeof window.initBugReports === "function") {
                    window.initBugReports(targetPage);
                } else {
                    throw new Error("Bug Reports JavaScript is not loaded.");
                }

            } catch (error) {

                console.error(error);

                targetPage.innerHTML = `
                    <p class="module-error">
                        Unable to load Bug Reports.
                        Please check the file paths and JavaScript files.
                    </p>
                `;
            }
        }
        // Scroll to top
        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    });

});



// =====================================================
// 4. TOAST NOTIFICATIONS
// =====================================================

let toastTimeout;

function showToast(message) {

    if (!toast) return;

    toast.textContent = message;

    toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);

}


// =====================================================
// 5. CURRENT DATE
// =====================================================

function displayCurrentDate() {

    const dateElement = document.getElementById("todayDate");

    if (!dateElement) return;

    const today = new Date();

    dateElement.textContent = today.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });

}

displayCurrentDate();


// =====================================================
// 6. ACCOUNT MANAGEMENT
// =====================================================


// USER SEARCH

const userSearch = document.getElementById("userSearch");

if (userSearch) {

    userSearch.addEventListener("input", function () {

        const searchValue = this.value.toLowerCase();

        const userRows = document.querySelectorAll(
            "#userTableBody tr"
        );

        userRows.forEach(row => {

            const rowText = row.textContent.toLowerCase();

            row.style.display = rowText.includes(searchValue)
                ? ""
                : "none";

        });

    });

}


// USER STATUS FILTER

const userStatusFilter = document.getElementById("userStatusFilter");

if (userStatusFilter) {

    userStatusFilter.addEventListener("change", function () {

        const selectedStatus = this.value.toLowerCase();

        const userRows = document.querySelectorAll(
            "#userTableBody tr"
        );

        userRows.forEach(row => {

            const statusElement = row.querySelector(".status-badge");

            if (!statusElement) return;

            const userStatus = statusElement.textContent
                .trim()
                .toLowerCase();

            row.style.display =
                selectedStatus === "all" ||
                userStatus === selectedStatus
                    ? ""
                    : "none";

        });

    });

}


// =====================================================
// 7. RESET PASSWORD
// =====================================================

document.querySelectorAll(".reset-password").forEach(button => {

    button.addEventListener("click", function () {

        const userId = this.dataset.userId;

        const row = this.closest("tr");

        const emailElement = row?.querySelector("td:nth-child(2) small");

        const userEmail = emailElement?.textContent.trim();

        if (!userEmail) {
            showToast("User email address is unavailable.");
            return;
        }

        // Backend integration will send the actual email.
        // Never display or generate a user's new password here.

        showToast(
            `Password reset request for ${userEmail} is ready for backend integration.`
        );

        console.log("Password reset request:", {
            userId,
            email: userEmail
        });

    });

});


// =====================================================
// 8. DEACTIVATE ACCOUNT MODAL
// =====================================================

const deactivateModal = document.getElementById("deactivateModal");

const deactivateUserId = document.getElementById("deactivateUserId");

const confirmDeactivate = document.getElementById("confirmDeactivate");


// Open confirmation modal

document.querySelectorAll(".deactivate").forEach(button => {

    button.addEventListener("click", function () {

        const userId = this.dataset.userId;

        if (deactivateUserId) {
            deactivateUserId.value = userId;
        }

        openModal("deactivateModal");

    });

});


// Confirm deactivation

if (confirmDeactivate) {

    confirmDeactivate.addEventListener("click", function () {

        const userId = deactivateUserId.value;

        const userRow = document.querySelector(
            `#userTableBody tr td:first-child`
        );

        const rows = document.querySelectorAll("#userTableBody tr");

        let selectedRow = null;

        rows.forEach(row => {

            if (row.cells[0]?.textContent.trim() === userId) {
                selectedRow = row;
            }

        });

        if (!selectedRow) {
            showToast("User account not found.");
            closeModal("deactivateModal");
            return;
        }

        const statusElement = selectedRow.querySelector(".status-badge");

        if (statusElement) {

            statusElement.textContent = "Inactive";

            statusElement.className =
                "status-badge inactive-status";

        }

        closeModal("deactivateModal");

        showToast("Demo account deactivated successfully.");

        // Later: Send deactivation request to backend.

        console.log("Deactivation requested:", userId);

    });

}


// =====================================================
// 9. ACCOUNT DELETION REQUESTS
// =====================================================

const deletionModal = document.getElementById("deletionModal");

const approveDeletion = document.getElementById("approveDeletion");

let selectedDeletionRow = null;


// Open review modal

document.querySelectorAll(".review-deletion").forEach(button => {

    button.addEventListener("click", function () {

        selectedDeletionRow = this.closest("tr");

        if (!selectedDeletionRow) return;

        const cells = selectedDeletionRow.cells;

        document.getElementById("deletionUserId").textContent =
            this.dataset.userId || cells[0].textContent;

        document.getElementById("deletionReason").textContent =
            cells[2].textContent;

        document.getElementById("deletionFeedback").textContent =
            cells[3].textContent;

        openModal("deletionModal");

    });

});


// Approve deletion request

if (approveDeletion) {

    approveDeletion.addEventListener("click", function () {

        if (!selectedDeletionRow) {
            showToast("No deletion request selected.");
            return;
        }

        const userId = document.getElementById(
            "deletionUserId"
        ).textContent;

        // Demo behavior only.
        // The backend will perform the actual account deletion.

        selectedDeletionRow.remove();

        selectedDeletionRow = null;

        closeModal("deletionModal");

        updateDashboardCounts();

        showToast(
            `Demo deletion approved for ${userId}.`
        );

        console.log("Deletion approval requested:", userId);

    });

}


// =====================================================
// 10. UPDATE DASHBOARD COUNTS
// =====================================================

function updateDashboardCounts() {

    // Account Management loads only when opened.
    // Until then, keep the number already shown in the card.
    if (!document.getElementById("deletionTableBody")) return;

    const pendingCount = document.querySelectorAll(
        "#deletionTableBody .am-status.pending"
    ).length;

    const pendingElement = document.getElementById("pendingDeletions");

    if (pendingElement) {
        pendingElement.textContent = String(pendingCount).padStart(2, "0");
    }

}

updateDashboardCounts();


// =====================================================
// 11. ANALYTICS CHARTS
// =====================================================

let chartsInitialized = false;


// Load Chart.js

function loadChartLibrary() {

    return new Promise((resolve, reject) => {

        if (window.Chart) {
            resolve();
            return;
        }

        const existingScript = document.getElementById("chartJsLibrary");

        if (existingScript) {

            existingScript.addEventListener("load", resolve, { once: true });
            existingScript.addEventListener("error", reject, { once: true });

            return;
        }

        const script = document.createElement("script");

        script.id = "chartJsLibrary";

        script.src =
            "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js";

        script.onload = resolve;

        script.onerror = () => {
            reject(new Error("Unable to load Chart.js."));
        };

        document.head.appendChild(script);

    });

}


// Initialize all analytics charts

async function initializeCharts() {

    if (chartsInitialized) return;

    try {

        await loadChartLibrary();

        createActiveUsersChart();

        createAgeDemographicsChart();

        createAdherenceChart();

        createDeletionReasonsChart();

        chartsInitialized = true;

    } catch (error) {

        console.error(error);

        showToast("Unable to load analytics charts.");

    }

}


// CHART 1: ACTIVE USERS

function createActiveUsersChart() {

    const canvas = document.getElementById("activeUsersChart");

    if (!canvas) return;

    new Chart(canvas, {

        type: "line",

        data: {

            labels: [
                "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"
            ],

            datasets: [

                {
                    label: "Daily Active Users",

                    data: [45, 52, 48, 65, 72, 68, 80],

                    borderColor: "#24577D",

                    backgroundColor: "rgba(36, 87, 125, 0.12)",

                    fill: true,

                    tension: 0.4

                },

                {
                    label: "Monthly Active Users",

                    data: [65, 70, 68, 75, 80, 85, 90],

                    borderColor: "#79B5D9",

                    backgroundColor: "rgba(121, 181, 217, 0.10)",

                    fill: true,

                    tension: 0.4

                }

            ]

        },

        options: chartOptions()

    });

}


// CHART 2: AGE DEMOGRAPHICS

function createAgeDemographicsChart() {

    const canvas = document.getElementById("ageDemographicsChart");

    if (!canvas) return;

    new Chart(canvas, {

        type: "bar",

        data: {

            labels: [
                "18–24",
                "25–34",
                "35–44",
                "45+"
            ],

            datasets: [{

                label: "Users",

                data: [25, 40, 22, 13],

                backgroundColor: [
                    "#24577D",
                    "#438CB9",
                    "#79B5D9",
                    "#B4D7EA"
                ],

                borderRadius: 6

            }]

        },

        options: chartOptions()

    });

}


// CHART 3: APP-WIDE ADHERENCE

function createAdherenceChart() {

    const canvas = document.getElementById("adherenceChart");

    if (!canvas) return;

    new Chart(canvas, {

        type: "doughnut",

        data: {

            labels: ["Taken", "Missed"],

            datasets: [{

                data: [82, 18],

                backgroundColor: [
                    "#24577D",
                    "#BFD8E8"
                ],

                borderWidth: 0

            }]

        },

        options: {

            ...chartOptions(),

            cutout: "65%"

        }

    });

}


// CHART 4: ACCOUNT DELETION REASONS

function createDeletionReasonsChart() {

    const canvas = document.getElementById("deletionReasonsChart");

    if (!canvas) return;

    new Chart(canvas, {

        type: "pie",

        data: {

            labels: [
                "Privacy concerns",
                "Not using the app",
                "Technical issues",
                "Other"
            ],

            datasets: [{

                data: [30, 35, 20, 15],

                backgroundColor: [
                    "#24577D",
                    "#438CB9",
                    "#79B5D9",
                    "#B4D7EA"
                ],

                borderWidth: 1,

                borderColor: "#FFFFFF"

            }]

        },

        options: chartOptions()

    });

}


// COMMON CHART OPTIONS

function chartOptions() {

    return {

        responsive: true,

        maintainAspectRatio: false,

        plugins: {

            legend: {
                position: "bottom"
            }

        },

        scales: {

            y: {

                beginAtZero: true,

                grid: {
                    color: "#EAF0F5"
                }

            },

            x: {

                grid: {
                    display: false
                }

            }

        }

    };

}


// =====================================================
// 12. AI DATA REVIEW
// =====================================================

const generateAIReview = document.getElementById("generateAIReview");

if (generateAIReview) {

    generateAIReview.addEventListener("click", function () {

        const resultContainer = document.getElementById(
            "aiReviewResult"
        );

        const resultContent = document.getElementById(
            "aiReviewContent"
        );

        const activeUsers = document.getElementById(
            "activeUsersCount"
        ).textContent;

        const bugReports = document.getElementById(
            "bugReportsToday"
        ).textContent;

        const pendingDeletions = document.getElementById(
            "pendingDeletions"
        ).textContent;


        const deletionRows = document.querySelectorAll(
            "#deletionTableBody tr"
        );

        const bugRows = document.querySelectorAll(
            "#bugTableBody tr"
        );


        // Sample frontend summary.
        // Actual AI analysis will use backend data later.

        const summary = `

            <p>
                <strong>Active Users:</strong>
                The current dashboard reports ${activeUsers}
                active users according to the displayed sample data.
            </p>

            <p>
                <strong>Bug Reports:</strong>
                There are ${bugReports} bug reports received today.
                The system currently displays ${bugRows.length}
                sample tickets.
            </p>

            <p>
                <strong>Account Deletions:</strong>
                There are ${pendingDeletions} pending deletion requests
                according to the dashboard KPI.
                ${deletionRows.length} sample requests are currently displayed.
            </p>

            <p>
                <strong>Overall Summary:</strong>
                These metrics provide an overview of user activity,
                reported issues, and account deletion requests.
                Further analysis requires actual application data.
            </p>

        `;


        resultContent.innerHTML = summary;

        resultContainer.hidden = false;

        showToast("Sample analytics summary generated.");

        resultContainer.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });

    });

}


// =====================================================
// 13. BUG REPORTS
// =====================================================


// BUG SEARCH

const bugSearch = document.getElementById("bugSearch");

if (bugSearch) {

    bugSearch.addEventListener("input", function () {

        const searchValue = this.value.toLowerCase();

        const bugRows = document.querySelectorAll(
            "#bugTableBody tr"
        );

        bugRows.forEach(row => {

            const rowText = row.textContent.toLowerCase();

            row.style.display = rowText.includes(searchValue)
                ? ""
                : "none";

        });

    });

}


// BUG STATUS FILTER

const bugFilterButtons = document.querySelectorAll(
    ".filter-button"
);

bugFilterButtons.forEach(button => {

    button.addEventListener("click", function () {

        const selectedFilter = this.dataset.bugFilter;

        bugFilterButtons.forEach(filter => {
            filter.classList.remove("active");
        });

        this.classList.add("active");

        const bugRows = document.querySelectorAll(
            "#bugTableBody tr"
        );

        bugRows.forEach(row => {

            const status = row.dataset.status;

            const date = row.dataset.date;

            let shouldDisplay = false;

            if (selectedFilter === "all") {
                shouldDisplay = true;
            }

            else if (selectedFilter === "today") {
                shouldDisplay = date === "today";
            }

            else {
                shouldDisplay = status === selectedFilter;
            }

            row.style.display = shouldDisplay ? "" : "none";

        });

    });

});


// UPDATE BUG REPORT STATUS

document.querySelectorAll(".bug-status-select").forEach(select => {

    select.addEventListener("change", function () {

        const ticketId = this.dataset.ticketId;

        const newStatus = this.value;

        const row = this.closest("tr");

        if (row) {
            row.dataset.status = newStatus;
        }

        showToast(
            `${ticketId} status updated to ${newStatus.replace("-", " ")}.`
        );

        // Later: Save status through backend API.

        console.log("Bug status updated:", {
            ticketId,
            status: newStatus
        });

    });

});


// =====================================================
// 14. BUG REPORT ATTACHMENT MODAL
// =====================================================

document.querySelectorAll(".view-attachment").forEach(button => {

    button.addEventListener("click", function () {

        const ticketId = this.dataset.ticketId;

        document.getElementById(
            "attachmentTicketId"
        ).textContent = `Ticket ID: ${ticketId}`;

        openModal("attachmentModal");

    });

});


// =====================================================
// 15. SETTINGS
// =====================================================

const saveAdminSettings = document.getElementById(
    "saveAdminSettings"
);

if (saveAdminSettings) {

    saveAdminSettings.addEventListener("click", function () {

        const newName = document.getElementById(
            "settingsAdminName"
        ).value.trim();

        const newEmail = document.getElementById(
            "settingsAdminEmail"
        ).value.trim();


        if (!newName || !newEmail) {

            showToast("Please complete your name and email.");

            return;

        }


        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {

            showToast("Please enter a valid email address.");

            return;

        }


        currentAdmin.name = newName;

        currentAdmin.email = newEmail;


        // Demo storage only.
        // Backend authentication will manage the real profile.

        localStorage.setItem(
            "medisyncAdmin",
            JSON.stringify(currentAdmin)
        );


        displayAdminProfile();

        showToast("Admin profile updated successfully.");

    });

}


// =====================================================
// 16. SYSTEM PREFERENCES
// =====================================================

const notificationPreference = document.getElementById(
    "notificationPreference"
);

const emailPreference = document.getElementById(
    "emailPreference"
);


function loadPreferences() {

    const preferences = JSON.parse(
        localStorage.getItem("medisyncAdminPreferences") || "{}"
    );

    if (notificationPreference &&
        typeof preferences.notifications === "boolean") {

        notificationPreference.checked = preferences.notifications;

    }

    if (emailPreference &&
        typeof preferences.emailUpdates === "boolean") {

        emailPreference.checked = preferences.emailUpdates;

    }

}


function savePreferences() {

    const preferences = {

        notifications: notificationPreference?.checked ?? true,

        emailUpdates: emailPreference?.checked ?? true

    };

    localStorage.setItem(
        "medisyncAdminPreferences",
        JSON.stringify(preferences)
    );

    showToast("System preferences saved.");

}


if (notificationPreference) {

    notificationPreference.addEventListener(
        "change",
        savePreferences
    );

}


if (emailPreference) {

    emailPreference.addEventListener(
        "change",
        savePreferences
    );

}


loadPreferences();


// =====================================================
// 17. MODAL FUNCTIONS
// =====================================================

function openModal(modalId) {

    const modal = document.getElementById(modalId);

    if (modal) {

        modal.hidden = false;

        document.body.classList.add("modal-open");

    }

}


function closeModal(modalId) {

    const modal = document.getElementById(modalId);

    if (modal) {

        modal.hidden = true;

    }

    const openModals = document.querySelectorAll(
        ".modal-overlay:not([hidden])"
    );

    if (openModals.length === 0) {

        document.body.classList.remove("modal-open");

    }

}


// Close modal buttons

document.querySelectorAll("[data-close-modal]").forEach(button => {

    button.addEventListener("click", function () {

        closeModal(this.dataset.closeModal);

    });

});


// Close modal when clicking outside its content

document.querySelectorAll(".modal-overlay").forEach(modal => {

    modal.addEventListener("click", function (event) {

        if (event.target === this) {

            closeModal(this.id);

        }

    });

});


// Close modal using Escape key

document.addEventListener("keydown", function (event) {

    if (event.key === "Escape") {

        document.querySelectorAll(
            ".modal-overlay:not([hidden])"
        ).forEach(modal => {

            closeModal(modal.id);

        });

    }

});


// =====================================================
// 18. NOTIFICATIONS
// =====================================================

const notificationButton = document.getElementById(
    "notificationButton"
);

if (notificationButton) {

    notificationButton.addEventListener("click", function () {

        showToast("You have 4 sample notifications.");

    });

}


// =====================================================
// 19. LOGOUT
// =====================================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {

    logoutButton.addEventListener("click", function () {

        const confirmLogout = confirm(
            "Are you sure you want to log out?"
        );

        if (!confirmLogout) return;


        // Demo session cleanup.
        // Real authentication logout will be handled by the backend.

        localStorage.removeItem("medisyncAdmin");

        showToast("Demo admin session ended.");

        console.log("Admin logged out.");

        // Login page redirection will be added
        // when the admin login page is connected.

    });

}


// =====================================================
// 20. INITIALIZE DASHBOARD
// =====================================================

document.addEventListener("DOMContentLoaded", function () {

    displayAdminProfile();

    displayCurrentDate();

    updateDashboardCounts();

    console.log("MediSync Admin Dashboard initialized.");

});
