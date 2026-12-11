// =====================================================
// MEDISYNC ADMIN - ACCOUNT MANAGEMENT
// Separate JavaScript module
//
// dashboard.js loads account-management.html into
// #page-accounts, then calls window.initAccountManagement().
// Every time the page is opened the data is loaded again.
//
// API used:
//   GET  /api/Admin/users
//   POST /api/Admin/users/{id}/suspend
//   POST /api/Admin/users/{id}/reactivate
//   GET  /api/Admin/deletion-requests
//   POST /api/Admin/deletion-requests/{id}/approve
// =====================================================

window.initAccountManagement = function (root) {

    if (!root) return;

    // Already set up: just load fresh data
    if (root.dataset.initialized === "true") {

        if (typeof root.reloadData === "function") {
            root.reloadData();
        }

        return;
    }

    root.dataset.initialized = "true";

    const {
        apiFetch,
        escapeHTML,
        formatDate,
        formatUserId
    } = window.MediSyncAdmin;

    // -------------------------------------------------
    // 1. ELEMENTS
    // -------------------------------------------------

    // User Directory
    const userSearch = root.querySelector("#amUserSearch");
    const userStatusFilter = root.querySelector("#amUserStatusFilter");
    const userTableBody = root.querySelector("#amUserTableBody");
    const totalUsers = root.querySelector("#amTotalUsers");
    const userResultCount = root.querySelector("#amUserResultCount");
    const userEmpty = root.querySelector("#amUserEmpty");

    // Account Deletion Requests
    const deletionTableBody = root.querySelector("#amDeletionTableBody");
    const pendingCount = root.querySelector("#amPendingCount");
    const deletionResultCount = root.querySelector("#amDeletionResultCount");
    const deletionEmpty = root.querySelector("#amDeletionEmpty");

    // Deactivate modal
    const deactivateModal = root.querySelector("#amDeactivateModal");
    const deactivateUserId = root.querySelector("#amDeactivateUserId");
    const deactivateTarget = root.querySelector("#amDeactivateTarget");
    const confirmDeactivate = root.querySelector("#amConfirmDeactivate");

    // Review modal
    const reviewModal = root.querySelector("#amReviewModal");
    const reviewUserId = root.querySelector("#amReviewUserId");
    const reviewUserName = root.querySelector("#amReviewUserName");
    const reviewDate = root.querySelector("#amReviewDate");
    const reviewReason = root.querySelector("#amReviewReason");
    const reviewType = root.querySelector("#amReviewType");
    const reviewNote = root.querySelector("#amReviewNote");
    const approveLabel = root.querySelector("#amApproveLabel");
    const reviewFeedback = root.querySelector("#amReviewFeedback");
    const approveDeletion = root.querySelector("#amApproveDeletion");

    const toast = root.querySelector("#amToast");

    // Data from the server
    let users = [];
    let deletionRequests = [];

    let selectedRequest = null;

    // -------------------------------------------------
    // 2. SMALL HELPERS
    // -------------------------------------------------

    // plural(1, "user") -> "1 user", plural(2, "user") -> "2 users"
    function plural(count, word) {
        return `${count} ${word}${count === 1 ? "" : "s"}`;
    }

    function getStatusBadge(row) {
        return row ? row.querySelector(".am-status") : null;
    }

    function getStatus(row) {
        const badge = getStatusBadge(row);
        return badge ? badge.textContent.trim().toLowerCase() : "";
    }

    // A user who registered but has not finished account setup has no name yet
    function displayName(name, fallback) {
        return (name && name.trim()) || fallback || "Account setup pending";
    }

    function setText(element, value) {
        if (element) element.textContent = value;
    }

    // -------------------------------------------------
    // 3. TOAST NOTIFICATION
    // -------------------------------------------------

    let toastTimer;

    function showToast(message) {

        if (!toast) return;

        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            toast.classList.remove("show");
        }, 3500);
    }

    // -------------------------------------------------
    // 4. MODAL FUNCTIONS
    // -------------------------------------------------

    function openModal(modal) {
        if (modal) modal.hidden = false;
    }

    function closeModal(modal) {
        if (modal) modal.hidden = true;
    }

    // Close buttons and dark backdrop
    root.querySelectorAll("[data-close-modal]").forEach(button => {

        button.addEventListener("click", function () {

            const modalId = this.dataset.closeModal;

            const modal = modalId
                ? root.querySelector(`#${modalId}`)
                : this.closest(".am-modal");

            closeModal(modal);
        });

    });

    // -------------------------------------------------
    // 5. RENDER TABLES
    // -------------------------------------------------

    function userRowHTML(user) {

        const suspended = user.isSuspended;
        const status = suspended ? "suspended" : "active";
        const label = suspended ? "Suspended" : "Active";

        const toggleButton = suspended
            ? `<button
                    class="am-action-btn am-reset-btn"
                    type="button"
                    data-action="reactivate"
                    data-user-id="${user.id}">
                    <i class="fa-solid fa-user-check"></i>
                    Reactivate
                </button>`
            : `<button
                    class="am-action-btn am-deactivate-btn"
                    type="button"
                    data-action="deactivate"
                    data-user-id="${user.id}">
                    <i class="fa-solid fa-user-slash"></i>
                    Deactivate
                </button>`;

        return `
            <tr data-user-id="${user.id}">

                <td>
                    <span class="am-user-id">${formatUserId(user.id)}</span>
                </td>

                <td>
                    <div class="am-user-info">
                        <strong>${escapeHTML(displayName(user.fullName))}</strong>
                        <small>${escapeHTML(user.email)}</small>
                    </div>
                </td>

                <td>${user.medicationCount}</td>

                <td>
                    <span class="am-status ${status}">${label}</span>
                </td>

                <td>${escapeHTML(formatDate(user.createdAt))}</td>

                <td>
                    <div class="am-actions">
                        <button
                            class="am-action-btn am-reset-btn"
                            type="button"
                            data-action="reset"
                            data-user-id="${user.id}">
                            <i class="fa-solid fa-key"></i>
                            Reset Password
                        </button>

                        ${toggleButton}
                    </div>
                </td>

            </tr>
        `;
    }

    // "deletion" (default) or "deactivation"
    const isDeactivation = request => request.type === "deactivation";

    function typeLabel(request) {
        return isDeactivation(request) ? "Deactivation" : "Deletion";
    }

    function statusClass(request) {
        if (request.status === "pending") return "pending";
        return isDeactivation(request) ? "deactivated" : "deleted";
    }

    function statusLabel(request) {
        if (request.status === "pending") return "Pending";
        return isDeactivation(request) ? "Deactivated" : "Deleted";
    }

    function deletionRowHTML(request) {

        const pending = request.status === "pending";

        const actionButton = pending
            ? `<button
                    class="am-action-btn am-review-btn"
                    type="button"
                    data-action="review"
                    data-request-id="${request.id}">
                    <i class="fa-solid fa-eye"></i>
                    Review Request
                </button>`
            : `<button
                    class="am-action-btn am-view-btn"
                    type="button"
                    data-action="review"
                    data-request-id="${request.id}">
                    <i class="fa-solid fa-eye"></i>
                    View Details
                </button>`;

        return `
            <tr data-request-id="${request.id}" data-user-id="${request.userId}">

                <td>
                    <div class="am-user-info">
                        <strong>${escapeHTML(displayName(request.userName, request.userEmail))}</strong>
                        <small>${formatUserId(request.userId)}</small>
                    </div>
                </td>

                <td>${escapeHTML(formatDate(request.requestedAt))}</td>

                <td>${escapeHTML(typeLabel(request))}</td>

                <td>${escapeHTML(request.reason)}</td>

                <td>${escapeHTML(request.feedback || "—")}</td>

                <td>
                    <span class="am-status ${statusClass(request)}">
                        ${statusLabel(request)}
                    </span>
                </td>

                <td>${actionButton}</td>

            </tr>
        `;
    }

    function renderUsers() {

        if (!userTableBody) return;

        userTableBody.innerHTML = users.map(userRowHTML).join("");

        // Keep the current search / filter applied
        filterUsers();
    }

    function renderDeletions() {

        if (!deletionTableBody) return;

        deletionTableBody.innerHTML =
            deletionRequests.map(deletionRowHTML).join("");

        updateDeletionCounts();
    }

    // -------------------------------------------------
    // 6. COUNTS
    // -------------------------------------------------

    function updateUserCounts() {

        if (!userTableBody) return;

        const rows = Array.from(userTableBody.querySelectorAll("tr"));
        const visibleRows = rows.filter(row => !row.hidden);

        setText(totalUsers, plural(rows.length, "Registered User"));

        setText(
            userResultCount,
            `Showing ${visibleRows.length} of ${plural(rows.length, "user")}`
        );

        if (userEmpty) {
            userEmpty.hidden = visibleRows.length !== 0;
        }
    }

    function updateDeletionCounts() {

        const pending = deletionRequests
            .filter(request => request.status === "pending").length;

        setText(pendingCount, plural(pending, "Pending Request"));

        setText(
            deletionResultCount,
            `Showing ${plural(deletionRequests.length, "request")}`
        );

        if (deletionEmpty) {
            deletionEmpty.hidden = deletionRequests.length !== 0;
        }
    }

    // -------------------------------------------------
    // 7. SEARCH AND STATUS FILTER
    // -------------------------------------------------

    function filterUsers() {

        if (!userTableBody) return;

        const searchValue = userSearch
            ? userSearch.value.trim().toLowerCase()
            : "";

        const selectedStatus = userStatusFilter
            ? userStatusFilter.value.toLowerCase()
            : "all";

        userTableBody.querySelectorAll("tr").forEach(row => {

            // Search only the User ID and Name / Email columns
            const searchableText = (
                row.cells[0].textContent + " " + row.cells[1].textContent
            ).toLowerCase();

            const matchesSearch = searchableText.includes(searchValue);

            const matchesStatus =
                selectedStatus === "all" ||
                getStatus(row) === selectedStatus;

            row.hidden = !(matchesSearch && matchesStatus);
        });

        updateUserCounts();
    }

    if (userSearch) {
        userSearch.addEventListener("input", filterUsers);
    }

    if (userStatusFilter) {
        userStatusFilter.addEventListener("change", filterUsers);
    }

    // -------------------------------------------------
    // 8. LOAD DATA FROM THE API
    // -------------------------------------------------

    async function loadData() {

        try {

            const [userList, requestList] = await Promise.all([
                apiFetch("/api/Admin/users"),
                apiFetch("/api/Admin/deletion-requests")
            ]);

            users = userList;
            deletionRequests = requestList;

            renderUsers();
            renderDeletions();

        } catch (error) {

            showToast(error.message);
        }
    }

    root.reloadData = loadData;

    // Changing a user or a request also changes the dashboard numbers
    async function reloadEverything() {

        await loadData();

        window.MediSyncAdmin.refreshDashboard();
    }

    // -------------------------------------------------
    // 9. TABLE BUTTON ACTIONS
    // -------------------------------------------------

    root.addEventListener("click", async function (event) {

        const actionButton = event.target.closest("[data-action]");

        if (!actionButton || !root.contains(actionButton)) return;

        const action = actionButton.dataset.action;
        const userId = actionButton.dataset.userId;
        const row = actionButton.closest("tr");

        // RESET PASSWORD
        // The user site has no password recovery flow yet (its Forgot
        // Password link says so), so there is nothing to trigger.
        if (action === "reset") {

            const email = row
                ?.querySelector(".am-user-info small")
                ?.textContent.trim();

            showToast(
                email
                    ? `Password reset for ${email} is not available yet.`
                    : "Password reset is not available yet."
            );
            return;
        }

        // DEACTIVATE ACCOUNT (opens the confirmation)
        if (action === "deactivate") {

            if (deactivateUserId) {
                deactivateUserId.value = userId;
            }

            if (deactivateTarget) {
                deactivateTarget.textContent =
                    row?.querySelector(".am-user-info strong")
                        ?.textContent.trim() || "this user";
            }

            openModal(deactivateModal);
            return;
        }

        // REACTIVATE ACCOUNT
        if (action === "reactivate") {

            actionButton.disabled = true;

            try {

                await apiFetch(`/api/Admin/users/${userId}/reactivate`, {
                    method: "POST"
                });

                showToast(`${formatUserId(userId)} is active again.`);

                await reloadEverything();

            } catch (error) {

                actionButton.disabled = false;
                showToast(error.message);
            }

            return;
        }

        // REVIEW DELETION / DEACTIVATION REQUEST (or view details when already reviewed)
        if (action === "review") {

            const request = deletionRequests.find(
                item => String(item.id) === actionButton.dataset.requestId
            );

            if (!request) return;

            selectedRequest = request;

            setText(reviewUserId, formatUserId(request.userId));

            setText(
                reviewUserName,
                displayName(request.userName, request.userEmail)
            );

            setText(reviewDate, formatDate(request.requestedAt));
            setText(reviewType, typeLabel(request));
            setText(reviewReason, request.reason);

            setText(
                reviewNote,
                isDeactivation(request)
                    ? "Review the information submitted by the user. Approving suspends the account so the user can no longer log in. You can reactivate it later from Registered Users."
                    : "Review the information submitted by the user. Approving permanently deletes the account together with all of its medications and dose history. This cannot be undone."
            );

            setText(
                approveLabel,
                isDeactivation(request) ? "Approve Deactivation" : "Approve Deletion"
            );
            setText(reviewFeedback, request.feedback || "—");

            // Only pending requests can be approved
            if (approveDeletion) {
                approveDeletion.hidden = request.status !== "pending";
            }

            openModal(reviewModal);
        }

    });

    // -------------------------------------------------
    // 10. CONFIRM DEACTIVATION  (Active -> Suspended)
    // -------------------------------------------------

    if (confirmDeactivate) {

        confirmDeactivate.addEventListener("click", async function () {

            const userId = deactivateUserId?.value;

            if (!userId) return;

            confirmDeactivate.disabled = true;

            try {

                await apiFetch(`/api/Admin/users/${userId}/suspend`, {
                    method: "POST"
                });

                closeModal(deactivateModal);

                showToast(`${formatUserId(userId)} is now suspended.`);

                await reloadEverything();

            } catch (error) {

                closeModal(deactivateModal);
                showToast(error.message);

            } finally {

                confirmDeactivate.disabled = false;
            }
        });

    }

    // -------------------------------------------------
    // 11. APPROVE DELETION  (Pending -> Deleted)
    // -------------------------------------------------

    if (approveDeletion) {

        approveDeletion.addEventListener("click", async function () {

            if (!selectedRequest) {
                showToast("No request selected.");
                return;
            }

            const request = selectedRequest;

            approveDeletion.disabled = true;

            try {

                await apiFetch(
                    `/api/Admin/deletion-requests/${request.id}/approve`,
                    { method: "POST" }
                );

                selectedRequest = null;

                closeModal(reviewModal);

                showToast(
                    isDeactivation(request)
                        ? `${formatUserId(request.userId)} was deactivated.`
                        : `${formatUserId(request.userId)} was permanently deleted.`
                );

                await reloadEverything();

            } catch (error) {

                showToast(error.message);

            } finally {

                approveDeletion.disabled = false;
            }
        });

    }

    // -------------------------------------------------
    // 12. INITIAL DISPLAY
    // -------------------------------------------------

    loadData();

};
