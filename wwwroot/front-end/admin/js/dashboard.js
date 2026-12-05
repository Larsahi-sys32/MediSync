// =====================================================
// MEDISYNC ADMIN DASHBOARD
// Main JavaScript
//
// Talks to the same ASP.NET app that serves the user site:
//   GET  /api/Auth/me           who is signed in (must be an Admin)
//   GET  /api/Admin/dashboard   KPI cards, badges, recent activity
//   PUT  /api/Auth/profile      save the admin name / email
//   POST /api/Auth/logout       end the session
// The Account Management, Analytics and Bug Reports pages
// have their own scripts and are loaded when you open them.
// =====================================================

const {
    LOGIN_PAGE,
    apiFetch,
    escapeHTML,
    timeAgo,
    tzOffsetMinutes
} = window.MediSyncAdmin;


// =====================================================
// 1. GENERAL ELEMENTS
// =====================================================

const navLinks = document.querySelectorAll(".nav-link");
const pageSections = document.querySelectorAll(".page-section");

const adminNameElement = document.getElementById("adminName");
const adminRoleElement = document.getElementById("adminRole");
const topbarAdminName = document.getElementById("topbarAdminName");

const toast = document.getElementById("toast");

const bugNavBadge = document.getElementById("bugNavBadge");
const notificationCount = document.getElementById("notificationCount");

// Keep the page hidden until we know an administrator is signed in
document.body.style.visibility = "hidden";


// =====================================================
// 2. TOAST NOTIFICATIONS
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
// 3. ADMIN PROFILE  (from the signed-in account)
// =====================================================

let currentAdmin = {
    id: null,
    name: "",
    email: "",
    role: "Administrator"
};

function setCurrentAdmin(user) {

    currentAdmin = {
        id: user.id,
        name: user.fullName || "",
        email: user.email || "",
        role: "Administrator"
    };

    displayAdminProfile();
}

function displayAdminProfile() {

    const shownName = currentAdmin.name || currentAdmin.email || "Admin";

    if (adminNameElement) adminNameElement.textContent = shownName;
    if (adminRoleElement) adminRoleElement.textContent = currentAdmin.role;
    if (topbarAdminName) topbarAdminName.textContent = shownName;

    const nameInput = document.getElementById("settingsAdminName");
    const emailInput = document.getElementById("settingsAdminEmail");
    const idInput = document.getElementById("settingsAdminID");
    const roleInput = document.getElementById("settingsAdminRole");

    if (nameInput) nameInput.value = currentAdmin.name;
    if (emailInput) emailInput.value = currentAdmin.email;

    if (idInput) {
        idInput.value = currentAdmin.id == null
            ? ""
            : `ADMIN-${String(currentAdmin.id).padStart(3, "0")}`;
    }

    if (roleInput) roleInput.value = currentAdmin.role;
}

// Only Admin accounts may use this site. Everyone else goes back to login.
async function loadAdmin() {

    const me = await apiFetch("/api/Auth/me");

    if (!me || me.role !== "Admin") {
        window.location.href = LOGIN_PAGE;
        return false;
    }

    setCurrentAdmin(me);

    return true;
}


// =====================================================
// 4. PAGE NAVIGATION
// =====================================================

// Pages that load their own HTML + JavaScript when opened
const modules = {
    accounts: {
        file: "account-management.html",
        init: "initAccountManagement",
        label: "Account Management"
    },
    analytics: {
        file: "analytics.html",
        init: "initAnalytics",
        label: "Analytics"
    },
    bugs: {
        file: "bug-reports.html",
        init: "initBugReports",
        label: "Bug Reports"
    }
};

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

        if (selectedPage === "dashboard") {
            refreshDashboard();
        }

        const module = modules[selectedPage];

        if (module) {

            try {

                // Fetch the HTML file only once
                if (targetPage.dataset.loaded !== "true") {

                    const response = await fetch(module.file, {
                        credentials: "same-origin"
                    });

                    if (!response.ok) {
                        throw new Error(
                            `Unable to load ${module.label} HTML.`
                        );
                    }

                    targetPage.innerHTML = await response.text();
                    targetPage.dataset.loaded = "true";
                }

                // First visit: set up the page. Later visits: reload its data.
                if (typeof window[module.init] === "function") {
                    window[module.init](targetPage);
                } else {
                    throw new Error(
                        `${module.label} JavaScript is not loaded.`
                    );
                }

            } catch (error) {

                console.error(error);

                targetPage.innerHTML = `
                    <p class="module-error">
                        Unable to load ${escapeHTML(module.label)}.
                        Please check the file paths and JavaScript files.
                    </p>
                `;

                // Allow another attempt the next time the page is opened
                targetPage.dataset.loaded = "false";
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


// =====================================================
// 6. DASHBOARD DATA  (KPI cards, badges, recent activity)
// =====================================================

let attentionSummary = { openBugReports: 0, pendingDeletions: 0 };

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) element.textContent = value;
}

function two(number) {
    return String(number).padStart(2, "0");
}

function setBadge(element, count) {

    if (!element) return;

    element.textContent = count > 99 ? "99+" : String(count);
    element.style.display = count > 0 ? "" : "none";
}

function renderActivity(items) {

    const list = document.getElementById("activityList");

    if (!list) return;

    if (!items || items.length === 0) {
        list.innerHTML =
            "<p class=\"activity-empty\">No recent activity yet.</p>";
        return;
    }

    list.innerHTML = items.map(item => `
        <div class="activity-item">

            <div class="activity-icon">
                <i class="fa-solid ${item.type === "bug" ? "fa-bug" : "fa-user-plus"}"></i>
            </div>

            <div class="activity-details">
                <strong>${escapeHTML(item.title)}</strong>
                <p>${escapeHTML(item.detail)}</p>
            </div>

            <span class="activity-time">${escapeHTML(timeAgo(item.at))}</span>

        </div>
    `).join("");
}

async function refreshDashboard() {

    try {

        const data = await apiFetch(
            `/api/Admin/dashboard?tzOffsetMinutes=${tzOffsetMinutes()}`
        );

        setText("activeUsersCount", `${data.activeToday} / ${data.totalUsers}`);
        setText("bugReportsToday", two(data.bugReportsToday));
        setText("pendingDeletions", two(data.pendingDeletions));

        renderActivity(data.recentActivity);

        attentionSummary = {
            openBugReports: data.openBugReports,
            pendingDeletions: data.pendingDeletions
        };

        setBadge(bugNavBadge, data.openBugReports);

        setBadge(
            notificationCount,
            data.openBugReports + data.pendingDeletions
        );

    } catch (error) {

        // 401 / 403 already redirected to the login page
        if (error.status !== 401 && error.status !== 403) {
            showToast(error.message);
        }
    }
}

// Other admin pages call this after they change data
window.MediSyncAdmin.refreshDashboard = refreshDashboard;


// =====================================================
// 7. SETTINGS  (saved with the same endpoint as the user profile)
// =====================================================

const saveAdminSettings = document.getElementById("saveAdminSettings");

if (saveAdminSettings) {

    saveAdminSettings.addEventListener("click", async function () {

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

        // The admin User ID may be a plain name, so only check the format
        // when it was changed.
        if (newEmail !== currentAdmin.email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
            showToast("Please enter a valid email address.");
            return;
        }

        saveAdminSettings.disabled = true;

        try {

            await apiFetch("/api/Auth/profile", {
                method: "PUT",
                body: JSON.stringify(
                    newEmail === currentAdmin.email
                        ? { fullName: newName }
                        : { fullName: newName, email: newEmail }
                )
            });

            // Show exactly what the server saved
            setCurrentAdmin(await apiFetch("/api/Auth/me"));

            showToast("Admin profile updated successfully.");

        } catch (error) {

            showToast(error.message);

        } finally {

            saveAdminSettings.disabled = false;
        }

    });

}


// =====================================================
// 8. SYSTEM PREFERENCES  (kept in this browser only)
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
    notificationPreference.addEventListener("change", savePreferences);
}

if (emailPreference) {
    emailPreference.addEventListener("change", savePreferences);
}


// =====================================================
// 9. NOTIFICATIONS
// =====================================================

const notificationButton = document.getElementById("notificationButton");

if (notificationButton) {

    notificationButton.addEventListener("click", function () {

        const { openBugReports, pendingDeletions } = attentionSummary;

        if (openBugReports + pendingDeletions === 0) {
            showToast("You are all caught up.");
            return;
        }

        showToast(
            `${openBugReports} open bug report${openBugReports === 1 ? "" : "s"}, ` +
            `${pendingDeletions} pending deletion request${pendingDeletions === 1 ? "" : "s"}.`
        );

    });

}


// =====================================================
// 10. LOGOUT
// =====================================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {

    logoutButton.addEventListener("click", async function () {

        if (!confirm("Are you sure you want to log out?")) return;

        try {

            await apiFetch("/api/Auth/logout", {
                method: "POST",
                allowUnauthorized: true
            });

        } catch (error) {

            console.error(error);

        }

        window.location.href = LOGIN_PAGE;

    });

}


// =====================================================
// 11. INITIALIZE DASHBOARD
// =====================================================

(async function initDashboard() {

    displayCurrentDate();
    loadPreferences();

    try {

        if (!(await loadAdmin())) return;

    } catch (error) {

        // 401 / 403 already redirected. Anything else (server down):
        // show the page so the message below is visible.
        document.body.style.visibility = "";
        showToast(error.message);
        return;
    }

    document.body.style.visibility = "";

    refreshDashboard();

})();
