// =====================================================
// MEDISYNC ADMIN - NOTIFICATIONS DRAWER + CARD MODALS
// Load after api.js and dashboard.js.
//
// 1. The bell in the topbar opens a right-side drawer that lists
//    what needs the admin's attention: open bug reports and
//    pending account deletion requests. Clicking one opens a details
//    pop-up (with the bug report's screenshots), like the user site.
//    This file also holds the confirm pop-up used by Logout.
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
    const panel = overlay && overlay.querySelector(".notifications-panel");
    const badge = document.getElementById("notificationCount");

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
    // 3. NOTIFICATIONS
    //    Works like the user site: grouped by day, an unread count on
    //    the bell, and a details pop-up when one is clicked. Which ones
    //    were read or deleted is remembered in this browser.
    // -------------------------------------------------

    const STATE_KEY = "medisyncAdminNotifications";
    const PREFERENCES_KEY = "medisyncAdminPreferences";

    const TYPE_META = {
        bug: {
            icon: "fa-bug",
            className: "bug-notification",
            label: "Bug report",
            action: "View bug report",
            page: "bugs"
        },
        deletion: {
            icon: "fa-user-minus",
            className: "deletion-notification",
            label: "Account deletion request",
            action: "Review request",
            page: "accounts"
        },
        deactivation: {
            icon: "fa-user-slash",
            className: "deletion-notification",
            label: "Account deactivation request",
            action: "Review request",
            page: "accounts"
        }
    };

    let notifications = [];
    let loaded = false;
    let loadFailed = false;

    let detailOverlay = null;
    let detailId = null;
    let detailFocus = null;

    function readState() {

        try {

            const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "{}");

            return { read: saved.read || {}, dismissed: saved.dismissed || {} };

        } catch (error) {

            return { read: {}, dismissed: {} };
        }
    }

    function writeState(state) {

        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
        } catch (error) {
            // Private mode: the state is simply not remembered
        }
    }

    function notificationsEnabled() {

        try {

            return JSON.parse(
                localStorage.getItem(PREFERENCES_KEY) || "{}"
            ).notifications !== false;

        } catch (error) {

            return true;
        }
    }

    function visibleList() {

        const state = readState();

        return notifications
            .filter(item => !state.dismissed[item.id])
            .map(item => Object.assign({}, item, {
                read: Boolean(state.read[item.id])
            }))
            .sort((a, b) => b.at - a.at);
    }

    function markRead(ids) {

        const state = readState();

        [].concat(ids).forEach(id => { state.read[id] = Date.now(); });

        writeState(state);
    }

    function dismiss(ids) {

        const state = readState();

        [].concat(ids).forEach(id => { state.dismissed[id] = true; });

        writeState(state);
    }

    // ---- time labels ----

    function startOfToday() {

        const date = new Date();

        date.setHours(0, 0, 0, 0);

        return date.getTime();
    }

    function timeLabel(at) {

        const start = startOfToday();

        if (at >= start) return formatTime(new Date(at).toISOString());

        const day = new Date(at);

        day.setHours(0, 0, 0, 0);

        return `${Math.max(1, Math.round((start - day.getTime()) / 86400000))}D ago`;
    }

    function groupOf(at) {

        const start = startOfToday();

        if (at >= start) return "Today";
        if (at >= start - 6 * 86400000) return "Earlier This Week";

        return "Older";
    }

    function fullTime(at) {

        return new Date(at).toLocaleString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    }

    // ---- data ----

    async function syncNotifications() {

        try {

            const [bugs, deletions] = await Promise.all([
                apiFetch("/api/Admin/bug-reports"),
                apiFetch("/api/Admin/deletion-requests")
            ]);

            const items = [];

            bugs
                .filter(bug => bug.status !== "resolved")
                .forEach(bug => {

                    const ticket = formatTicketId(bug.id);
                    const name = displayName(bug.userName);

                    items.push({
                        id: `bug-${bug.id}`,
                        type: "bug",
                        title: "New Bug Report",
                        body: `${ticket} from ${name}: ${shorten(bug.message, 90)}`,
                        detail: bug.message,
                        rows: [
                            ["Ticket", ticket],
                            ["Reported by", name]
                        ],
                        screenshots: Array.isArray(bug.screenshotPaths)
                            ? bug.screenshotPaths
                            : [],
                        at: new Date(bug.createdAt).getTime()
                    });
                });

            deletions
                .filter(request => request.status === "pending")
                .forEach(request => {

                    const type = request.type === "deactivation"
                        ? "deactivation"
                        : "deletion";

                    const verb = type === "deactivation" ? "deactivation" : "deletion";
                    const name = displayName(request.userName, request.userEmail);

                    items.push({
                        id: `account-${request.id}`,
                        type,
                        title: TYPE_META[type].label,
                        body: `${name} requested account ${verb}`,
                        detail: `${name} asked to have their account ${type === "deactivation" ? "deactivated" : "deleted"}.`,
                        rows: [
                            ["User", name],
                            ["Email", request.userEmail || "Not available"],
                            ["Reason", request.reason || "No reason given"]
                        ],
                        quote: request.feedback || "",
                        screenshots: [],
                        at: new Date(request.requestedAt).getTime()
                    });
                });

            notifications = items;
            loaded = true;
            loadFailed = false;

            // Forget read / deleted marks of items that no longer exist
            const ids = new Set(items.map(item => item.id));
            const state = readState();
            let changed = false;

            ["read", "dismissed"].forEach(key => {

                Object.keys(state[key]).forEach(id => {

                    if (!ids.has(id)) {
                        delete state[key][id];
                        changed = true;
                    }
                });
            });

            if (changed) writeState(state);

        } catch (error) {

            // 401 / 403 already redirected to the login page
            if (!loaded) loadFailed = true;
        }

        updateBadge();

        if (isDrawerOpen()) renderPanel();
    }

    // ---- bell + panel ----

    function updateBadge() {

        if (!badge || !bell) return;

        const unread = notificationsEnabled()
            ? visibleList().filter(item => !item.read).length
            : 0;

        badge.style.display = unread ? "" : "none";
        badge.textContent = unread > 9 ? "9+" : String(unread);

        bell.setAttribute(
            "aria-label",
            unread ? `Notifications, ${unread} unread` : "Notifications"
        );
    }

    function emptyState(icon, heading, text) {

        return `
            <div class="notifications-empty">
                <i class="${icon}" aria-hidden="true"></i>
                <h3>${escapeHTML(heading)}</h3>
                <p>${escapeHTML(text)}</p>
            </div>
        `;
    }

    function renderItem(item) {

        const meta = TYPE_META[item.type] || TYPE_META.bug;

        return `
            <article class="notification-item ${item.read ? "" : "unread"}"
                data-notification-id="${escapeHTML(item.id)}">

                <button type="button"
                    class="notification-main"
                    data-notification-open
                    aria-label="${escapeHTML(item.title)}: ${escapeHTML(item.body)}${item.read ? "" : " (unread)"}">

                    <i class="fa-solid ${meta.icon} notification-icon ${meta.className}"></i>

                    <div class="notification-information">
                        <h4>${escapeHTML(item.title)}</h4>
                        <p>${escapeHTML(item.body)}</p>
                    </div>

                    <span class="notification-time">${escapeHTML(timeLabel(item.at))}</span>

                </button>
            </article>
        `;
    }

    function renderPanel() {

        if (!panel) return;

        const enabled = notificationsEnabled();
        const items = enabled ? visibleList() : [];
        const unread = items.filter(item => !item.read).length;

        const groups = ["Today", "Earlier This Week", "Older"]
            .map(name => ({
                name,
                items: items.filter(item => groupOf(item.at) === name)
            }))
            .filter(group => group.items.length);

        let content;

        if (!enabled) {

            content = emptyState(
                "fa-regular fa-bell-slash",
                "Notifications are off",
                "Turn them on in Settings > System Preferences."
            );

        } else if (!loaded) {

            content = statusMessage(
                loadFailed
                    ? "Unable to load notifications. Please try again."
                    : "Loading notifications..."
            );

        } else if (groups.length === 0) {

            content = emptyState(
                "fa-regular fa-bell-slash",
                "You're all caught up",
                "New bug reports and account requests will appear here."
            );

        } else {

            content = groups.map((group, index) => `
                <section class="notification-group ${index > 0 ? "earlier-notifications" : ""}">
                    <h3 class="notification-group-title">${escapeHTML(group.name)}</h3>
                    ${group.items.map(renderItem).join("")}
                </section>
            `).join("");
        }

        panel.innerHTML = `
            <header class="notifications-header">
                <h2 id="notificationsTitle">Notifications</h2>

                <div class="notifications-header-actions">
                    <button type="button" class="notifications-text-button"
                        data-notifications-read-all ${unread ? "" : "disabled"}>
                        Mark all read
                    </button>

                    <button type="button" class="notifications-close"
                        data-notifications-close
                        aria-label="Close notifications" title="Close">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            </header>

            <div class="notifications-content">
                ${content}

                ${items.length
                    ? `<div class="notifications-footer">
                           <button type="button" class="notifications-text-button"
                               data-notifications-clear>
                               Clear all
                           </button>
                       </div>`
                    : ""}
            </div>
        `;

        updateBadge();
    }

    function openDrawer() {

        if (!overlay) return;

        lastFocused = document.activeElement;

        renderPanel();

        overlay.classList.add("active");
        overlay.setAttribute("aria-hidden", "false");
        bell.setAttribute("aria-expanded", "true");

        const close = panel && panel.querySelector("[data-notifications-close]");

        if (close) close.focus();

        // Pick up anything that arrived since the last check
        syncNotifications();
    }

    function closeDrawer(restoreFocus = true) {

        if (!overlay) return;

        overlay.classList.remove("active");
        overlay.setAttribute("aria-hidden", "true");
        bell.setAttribute("aria-expanded", "false");

        if (restoreFocus && lastFocused) lastFocused.focus();
    }

    // ---- details pop-up ----

    function currentDetail() {

        return visibleList().find(item => item.id === detailId) || null;
    }

    function isDetailOpen() {

        return Boolean(detailOverlay) && detailOverlay.classList.contains("open");
    }

    function ensureDetailOverlay() {

        if (detailOverlay) return detailOverlay;

        detailOverlay = document.createElement("div");
        detailOverlay.className = "notification-detail-overlay";
        detailOverlay.setAttribute("aria-hidden", "true");

        detailOverlay.addEventListener("click", function (event) {

            const target = event.target;

            if (target === detailOverlay || target.closest("[data-detail-close]")) {
                closeDetail();
                return;
            }

            const item = currentDetail();

            if (!item) return;

            if (target.closest("[data-detail-open]")) {

                markRead(item.id);
                closeDetail(false);
                closeDrawer(false);
                updateBadge();
                goToPage(TYPE_META[item.type].page);
                return;
            }

            if (target.closest("[data-detail-read]")) {

                markRead(item.id);
                renderPanel();
                renderDetail(currentDetail());
                return;
            }

            if (target.closest("[data-detail-delete]")) {

                dismiss(item.id);
                closeDetail();
                renderPanel();
            }
        });

        document.body.appendChild(detailOverlay);

        return detailOverlay;
    }

    function renderDetail(item) {

        if (!item) return;

        const meta = TYPE_META[item.type] || TYPE_META.bug;

        const rows = item.rows.concat([
            ["Status", item.read ? "Read" : "Unread"]
        ]);

        const shots = item.screenshots || [];

        detailOverlay.innerHTML = `
            <section class="notification-detail" role="dialog" aria-modal="true"
                aria-labelledby="notificationDetailTitle">

                <button type="button" class="notification-detail-close"
                    data-detail-close aria-label="Close">
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>

                <div class="notification-detail-header">
                    <i class="fa-solid ${meta.icon} notification-detail-icon ${meta.className}"
                        aria-hidden="true"></i>

                    <div>
                        <span class="notification-detail-type">${escapeHTML(meta.label)}</span>
                        <h2 id="notificationDetailTitle">${escapeHTML(item.title)}</h2>
                    </div>
                </div>

                <p class="notification-detail-body">${escapeHTML(item.detail)}</p>

                ${item.quote
                    ? `<blockquote class="notification-detail-quote">${escapeHTML(item.quote)}</blockquote>`
                    : ""}

                ${shots.length
                    ? `<div>
                           <span class="notification-detail-label">
                               Attachments (${shots.length})
                           </span>
                           <div class="notification-detail-shots">
                               ${shots.map((url, index) => `
                                   <a href="${escapeHTML(url)}" target="_blank" rel="noopener"
                                      aria-label="Open screenshot ${index + 1} in a new tab">
                                       <img src="${escapeHTML(url)}"
                                            alt="Screenshot ${index + 1} of ${shots.length}"
                                            loading="lazy">
                                   </a>
                               `).join("")}
                           </div>
                       </div>`
                    : ""}

                <dl class="notification-detail-meta">
                    <div>
                        <dt>Received</dt>
                        <dd>${escapeHTML(fullTime(item.at))}</dd>
                    </div>

                    ${rows.map(row => `
                        <div>
                            <dt>${escapeHTML(row[0])}</dt>
                            <dd>${escapeHTML(row[1])}</dd>
                        </div>
                    `).join("")}
                </dl>

                <div class="notification-detail-actions">
                    <button type="button" class="ms-btn ms-btn-primary" data-detail-open>
                        ${escapeHTML(meta.action)}
                    </button>

                    <button type="button" class="ms-btn ms-btn-secondary"
                        data-detail-read ${item.read ? "disabled" : ""}
                        aria-label="Mark as read" title="Mark as read">
                        <i class="fa-solid fa-check" aria-hidden="true"></i>
                    </button>

                    <button type="button"
                        class="ms-btn ms-btn-secondary notification-detail-delete"
                        data-detail-delete aria-label="Delete notification" title="Delete">
                        <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
                    </button>
                </div>
            </section>
        `;
    }

    function openDetail(item, trigger) {

        ensureDetailOverlay();

        detailId = item.id;
        detailFocus = trigger || null;

        renderDetail(item);

        detailOverlay.classList.add("open");
        detailOverlay.setAttribute("aria-hidden", "false");

        const first = detailOverlay.querySelector(
            "[data-detail-open], [data-detail-close]"
        );

        if (first) first.focus();
    }

    function closeDetail(restoreFocus = true) {

        if (!isDetailOpen()) return;

        detailOverlay.classList.remove("open");
        detailOverlay.setAttribute("aria-hidden", "true");

        detailId = null;

        if (restoreFocus && detailFocus && document.contains(detailFocus)) {
            detailFocus.focus();
        }

        detailFocus = null;
    }

    // ---- clicks inside the drawer ----

    function handleDrawerClick(event) {

        const target = event.target;

        if (target === overlay || target.closest("[data-notifications-close]")) {
            closeDrawer();
            return;
        }

        if (target.closest("[data-notifications-read-all]")) {

            markRead(visibleList().map(item => item.id));
            renderPanel();
            return;
        }

        if (target.closest("[data-notifications-clear]")) {

            dismiss(visibleList().map(item => item.id));
            renderPanel();
            return;
        }

        const main = target.closest("[data-notification-open]");

        if (!main) return;

        const row = main.closest("[data-notification-id]");
        const item = row && visibleList().find(
            entry => entry.id === row.dataset.notificationId
        );

        if (item) openDetail(item, main);
    }

    if (overlay) overlay.addEventListener("click", handleDrawerClick);

    if (bell) {

        bell.addEventListener("click", function () {

            if (isDrawerOpen()) {
                closeDrawer();
            } else {
                openDrawer();
            }
        });
    }

    // The red count on the bell, and a check every minute for new items
    syncNotifications();
    setInterval(syncNotifications, 60000);

    // The Settings > System Preferences toggle shows / hides the count
    window.addEventListener("storage", updateBadge);

    const notificationToggle = document.getElementById("notificationPreference");

    if (notificationToggle) {
        notificationToggle.addEventListener("change", function () {
            // dashboard.js saves the preference first, then this runs
            setTimeout(updateBadge, 0);
        });
    }

    // -------------------------------------------------
    // 3b. CONFIRM DIALOG (same pop-up as the user site)
    // -------------------------------------------------

    function confirmDialog(options) {

        return new Promise(resolve => {

            const previousFocus = document.activeElement;
            const dialog = document.createElement("div");

            dialog.className = "ms-modal-overlay";

            dialog.innerHTML = `
                <section class="ms-modal" role="alertdialog" aria-modal="true"
                    aria-labelledby="msModalTitle" aria-describedby="msModalMessage">
                    <div class="ms-modal-icon ${options.danger ? "danger" : ""}">
                        <i class="fa-solid ${escapeHTML(options.icon || "fa-circle-question")}"
                            aria-hidden="true"></i>
                    </div>
                    <h2 id="msModalTitle">${escapeHTML(options.title)}</h2>
                    <p id="msModalMessage">${escapeHTML(options.message || "")}</p>
                    <div class="ms-modal-actions">
                        <button type="button" class="ms-btn ms-btn-secondary" data-ms-cancel>
                            ${escapeHTML(options.cancelText || "Cancel")}
                        </button>
                        <button type="button"
                            class="ms-btn ${options.danger ? "ms-btn-danger" : "ms-btn-primary"}"
                            data-ms-confirm>
                            ${escapeHTML(options.confirmText || "Confirm")}
                        </button>
                    </div>
                </section>
            `;

            document.body.appendChild(dialog);

            requestAnimationFrame(() => dialog.classList.add("open"));

            const confirmButton = dialog.querySelector("[data-ms-confirm]");
            const cancelButton = dialog.querySelector("[data-ms-cancel]");

            function close(result) {

                document.removeEventListener("keydown", onKeydown, true);
                dialog.classList.remove("open");

                setTimeout(() => dialog.remove(), 200);

                if (previousFocus && previousFocus.focus) previousFocus.focus();

                resolve(result);
            }

            function onKeydown(event) {

                if (event.key === "Escape") {
                    event.stopPropagation();
                    close(false);
                    return;
                }

                if (event.key === "Tab") {

                    const buttons = [cancelButton, confirmButton];
                    const index = buttons.indexOf(document.activeElement);

                    event.preventDefault();

                    const next = event.shiftKey
                        ? buttons[(index - 1 + buttons.length) % buttons.length]
                        : buttons[(index + 1) % buttons.length];

                    next.focus();
                }
            }

            document.addEventListener("keydown", onKeydown, true);

            cancelButton.addEventListener("click", () => close(false));
            confirmButton.addEventListener("click", () => close(true));

            dialog.addEventListener("click", event => {
                if (event.target === dialog) close(false);
            });

            cancelButton.focus();
        });
    }

    window.MediSyncAdmin.confirmDialog = confirmDialog;
    window.MediSyncAdmin.refreshNotifications = syncNotifications;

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

        closeDetail(false);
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

            // The details pop-up sits on top, so it closes first
            if (isDetailOpen()) {
                closeDetail();
                return;
            }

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

    });

})();
