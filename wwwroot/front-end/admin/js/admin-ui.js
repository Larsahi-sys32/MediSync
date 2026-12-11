// =====================================================
// MEDISYNC ADMIN - NOTIFICATIONS DRAWER + CARD MODALS
// Load after api.js and dashboard.js.
//
// 1. The bell in the topbar opens a right-side drawer that lists
//    what needs the admin's attention: open bug reports and
//    pending account deletion requests.
// 2. The Active Users, Bug Reports and Pending Deletions cards on
//    the Dashboard open a details modal with the matching records.
//
// Data comes from the same endpoints the other admin pages use:
//   GET /api/Admin/bug-reports
//   GET /api/Admin/deletion-requests
//   GET /api/Admin/users
// =====================================================

(function () {

    "use strict";

    const {
        apiFetch,
        escapeHTML,
        formatDate,
        formatTime,
        formatTicketId,
        formatUserId,
        isToday,
        timeAgo
    } = window.MediSyncAdmin;

    // -------------------------------------------------
    // 1. ELEMENTS
    // -------------------------------------------------

    const bell = document.getElementById("notificationButton");
    const overlay = document.getElementById("notificationsOverlay");
    const closeButton = document.getElementById("notificationsClose");
    const notificationList = document.getElementById("notificationsList");

    let lastFocused = null;

    // -------------------------------------------------
    // 2. SMALL HELPERS
    // -------------------------------------------------

    // Switch pages with the sidebar's own buttons, so dashboard.js
    // keeps control of showing, hiding and loading the pages.
    function goToPage(page) {

        const navButton = document.querySelector(
            `.nav-link[data-page="${CSS.escape(page)}"]`
        );

        if (navButton) navButton.click();
    }

    function isDrawerOpen() {
        return Boolean(overlay) && overlay.classList.contains("active");
    }

    function shorten(text, length) {

        const clean = String(text || "").trim();

        return clean.length > length
            ? clean.slice(0, length - 1).trimEnd() + "…"
            : clean;
    }

    function displayName(name, fallback) {
        return (name && name.trim()) || fallback || "A user";
    }

    function statusMessage(text) {
        return `<p class="notifications-status">${escapeHTML(text)}</p>`;
    }

    // -------------------------------------------------
    // 3. NOTIFICATIONS DRAWER
    // -------------------------------------------------

    function notificationHTML(item) {

        // Anything from the last 24 hours is highlighted as new
        const isNew = Date.now() - new Date(item.at).getTime() < 86400000;

        return `
            <a class="notification-item${isNew ? " unread" : ""}"
                href="#"
                data-go-page="${item.page}">

                <i class="fa-solid ${item.icon} notification-icon ${item.iconClass}"></i>

                <div class="notification-information">
                    <h4>${escapeHTML(item.title)}</h4>
                    <p>${escapeHTML(item.detail)}</p>
                </div>

                <span class="notification-time">${escapeHTML(timeAgo(item.at))}</span>

            </a>
        `;
    }

    async function loadNotifications() {

        if (!notificationList) return;

        notificationList.innerHTML = statusMessage("Loading notifications...");

        try {

            const [bugs, deletions] = await Promise.all([
                apiFetch("/api/Admin/bug-reports"),
                apiFetch("/api/Admin/deletion-requests")
            ]);

            const items = [];

            bugs
                .filter(bug => bug.status !== "resolved")
                .forEach(bug => items.push({
                    page: "bugs",
                    icon: "fa-bug",
                    iconClass: "bug-notification",
                    title: "New Bug Report",
                    detail: `${formatTicketId(bug.id)} submitted by ${displayName(bug.userName)}`,
                    at: bug.createdAt
                }));

            deletions
                .filter(request => request.status === "pending")
                .forEach(request => items.push({
                    page: "accounts",
                    icon: "fa-user-minus",
                    iconClass: "deletion-notification",
                    title: request.type === "deactivation"
                        ? "Account Deactivation Request"
                        : "Account Deletion Request",
                    detail: `${displayName(request.userName, request.userEmail)} requested account ${request.type === "deactivation" ? "deactivation" : "deletion"}`,
                    at: request.requestedAt
                }));

            items.sort((a, b) => new Date(b.at) - new Date(a.at));

            notificationList.innerHTML = items.length === 0
                ? statusMessage("You're all caught up.")
                : items.slice(0, 30).map(notificationHTML).join("");

        } catch (error) {

            // 401 / 403 already redirected to the login page
            notificationList.innerHTML = statusMessage(
                "Unable to load notifications. Please try again."
            );
        }
    }

    function openDrawer() {

        if (!overlay) return;

        lastFocused = document.activeElement;

        overlay.classList.add("active");
        overlay.setAttribute("aria-hidden", "false");
        bell.setAttribute("aria-expanded", "true");

        if (closeButton) closeButton.focus();

        loadNotifications();
    }

    function closeDrawer(restoreFocus = true) {

        if (!overlay) return;

        overlay.classList.remove("active");
        overlay.setAttribute("aria-hidden", "true");
        bell.setAttribute("aria-expanded", "false");

        if (restoreFocus && lastFocused) lastFocused.focus();
    }

    if (bell) {

        bell.addEventListener("click", function () {

            if (isDrawerOpen()) {
                closeDrawer();
            } else {
                openDrawer();
            }
        });
    }

    // -------------------------------------------------
    // 4. DASHBOARD CARD MODALS
    // -------------------------------------------------

    function itemHTML(main, secondary, meta) {

        return `
            <li class="kpi-modal-item">
                <div class="kpi-modal-main">
                    <strong>${escapeHTML(main)}</strong>
                    <span>${escapeHTML(secondary)}</span>
                </div>
                <span class="kpi-modal-meta">${escapeHTML(meta)}</span>
            </li>
        `;
    }

    // What each card shows. Each loader returns a list of <li> items.
    const kpiLoaders = {

        activeUsersModal: async function () {

            const users = await apiFetch("/api/Admin/users");

            return users
                .filter(user => isToday(user.lastActiveAt))
                .sort((a, b) =>
                    new Date(b.lastActiveAt) - new Date(a.lastActiveAt))
                .map(user => itemHTML(
                    displayName(user.fullName, user.email),
                    `${formatUserId(user.id)} · ${user.email}`,
                    `Active ${timeAgo(user.lastActiveAt)}`
                ));
        },

        bugReportsModal: async function () {

            const bugs = await apiFetch("/api/Admin/bug-reports");

            return bugs
                .filter(bug => isToday(bug.createdAt))
                .map(bug => itemHTML(
                    `${formatTicketId(bug.id)} · ${displayName(bug.userName)}`,
                    shorten(bug.message, 110),
                    formatTime(bug.createdAt)
                ));
        },

        pendingDeletionsModal: async function () {

            const requests = await apiFetch("/api/Admin/deletion-requests");

            return requests
                .filter(request => request.status === "pending")
                .map(request => itemHTML(
                    displayName(request.userName, request.userEmail),
                    `${request.type === "deactivation" ? "Deactivation" : "Deletion"}: ${request.reason || "No reason given"}`,
                    `Requested ${formatDate(request.requestedAt)}`
                ));
        }
    };

    const emptyMessages = {
        activeUsersModal: "No users have been active today.",
        bugReportsModal: "No bug reports were received today.",
        pendingDeletionsModal: "No account requests are waiting for review."
    };

    async function openKpiModal(modalId, trigger) {

        const modal = document.getElementById(modalId);
        const list = modal && modal.querySelector(".kpi-modal-list");
        const load = kpiLoaders[modalId];

        if (!modal || !list || !load) return;

        lastFocused = trigger || document.activeElement;

        list.innerHTML = `<li class="kpi-modal-status">Loading...</li>`;
        modal.hidden = false;

        const close = modal.querySelector(".modal-close");

        if (close) close.focus();

        try {

            const items = await load();

            list.innerHTML = items.length === 0
                ? `<li class="kpi-modal-status">${escapeHTML(emptyMessages[modalId])}</li>`
                : items.join("");

        } catch (error) {

            list.innerHTML =
                `<li class="kpi-modal-status">Unable to load this list. Please try again.</li>`;
        }
    }

    function closeKpiModal(modal, restoreFocus = true) {

        if (!modal) return;

        modal.hidden = true;

        if (restoreFocus && lastFocused) lastFocused.focus();
    }

    function closeAll(restoreFocus) {

        closeDrawer(restoreFocus);

        document
            .querySelectorAll(".kpi-modal:not([hidden])")
            .forEach(modal => closeKpiModal(modal, restoreFocus));
    }

    // -------------------------------------------------
    // 5. KEYBOARD
    // -------------------------------------------------

    // Cards are <div role="button">, so Enter and Space work like a click
    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {

            if (isDrawerOpen() || document.querySelector(".kpi-modal:not([hidden])")) {
                closeAll(true);
            }

            return;
        }

        const card = event.target.closest
            ? event.target.closest("[data-kpi-modal]")
            : null;

        if (card && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openKpiModal(card.dataset.kpiModal, card);
        }
    });

    // -------------------------------------------------
    // 6. CLICKS
    // -------------------------------------------------

    document.addEventListener("click", function (event) {

        const target = event.target;

        // Open a card's details modal
        const card = target.closest("[data-kpi-modal]");

        if (card) {
            openKpiModal(card.dataset.kpiModal, card);
            return;
        }

        // A notification or modal button that goes to another page
        const goButton = target.closest("[data-go-page]");

        if (goButton) {

            event.preventDefault();

            closeAll(false);
            goToPage(goButton.dataset.goPage);
            return;
        }

        // Close button inside a card modal
        const closer = target.closest("[data-close-modal]");

        if (closer && closer.closest(".kpi-modal")) {
            closeKpiModal(closer.closest(".kpi-modal"));
            return;
        }

        // Dark backdrop behind a card modal or the drawer
        if (target.classList && target.classList.contains("kpi-modal")) {
            closeKpiModal(target);
            return;
        }

        if (target === overlay || target.closest("#notificationsClose")) {
            closeDrawer();
        }
    });

})();
