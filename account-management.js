// =====================================================
// MEDISYNC ADMIN - ACCOUNT MANAGEMENT
// Separate JavaScript module (frontend demo only)
//
// dashboard.js loads account_management.html into
// #page-accounts, then calls window.initAccountManagement().
// =====================================================

window.initAccountManagement = function (root) {

    // Prevent duplicate event listeners
    if (!root || root.dataset.initialized === "true") return;

    root.dataset.initialized = "true";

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
    const reviewFeedback = root.querySelector("#amReviewFeedback");
    const reviewStatus = root.querySelector("#amReviewStatus");
    const approveDeletion = root.querySelector("#amApproveDeletion");

    const toast = root.querySelector("#amToast");

    let selectedDeletionRow = null;

    // -------------------------------------------------
    // 2. SMALL HELPERS
    // -------------------------------------------------

    // plural(1, "user") -> "1 user", plural(2, "user") -> "2 users"
    function plural(count, word) {
        return `${count} ${word}${count === 1 ? "" : "s"}`;
    }

    // Find the status badge (Active, Suspended, Pending, Deleted)
    function getStatusBadge(row) {
        return row ? row.querySelector(".am-status") : null;
    }

    function getStatus(row) {
        const badge = getStatusBadge(row);
        return badge ? badge.textContent.trim().toLowerCase() : "";
    }

    // Change a badge's text AND color together
    function setStatus(row, status) {
        const badge = getStatusBadge(row);

        if (!badge) return;

        badge.className = `am-status ${status}`;
        badge.textContent = status.charAt(0).toUpperCase() + status.slice(1);
    }

    // Find a row inside a table body using its data-user-id
    function findRow(tableBody, userId) {
        if (!tableBody || !userId) return null;

        return tableBody.querySelector(
            `tr[data-user-id="${CSS.escape(userId)}"]`
        );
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
    // 5. COUNTS
    // -------------------------------------------------

    function updateUserCounts() {

        if (!userTableBody) return;

        const rows = Array.from(userTableBody.querySelectorAll("tr"));
        const visibleRows = rows.filter(row => !row.hidden);

        if (totalUsers) {
            totalUsers.textContent = plural(rows.length, "Registered User");
        }

        if (userResultCount) {
            userResultCount.textContent =
                `Showing ${visibleRows.length} of ${plural(rows.length, "user")}`;
        }

        if (userEmpty) {
            userEmpty.hidden = visibleRows.length !== 0;
        }
    }

    function updateDeletionCounts() {

        if (!deletionTableBody) return;

        const rows = Array.from(deletionTableBody.querySelectorAll("tr"));

        const pending = rows.filter(row => getStatus(row) === "pending").length;

        if (pendingCount) {
            pendingCount.textContent = plural(pending, "Pending Request");
        }

        if (deletionResultCount) {
            deletionResultCount.textContent =
                `Showing ${plural(rows.length, "request")}`;
        }

        if (deletionEmpty) {
            deletionEmpty.hidden = rows.length !== 0;
        }

        // Keep the "Pending Account Deletions" card on the
        // Dashboard Overview page in sync with this table.
        const dashboardCard = document.getElementById("pendingDeletions");

        if (dashboardCard) {
            dashboardCard.textContent = String(pending).padStart(2, "0");
        }
    }

    // -------------------------------------------------
    // 6. SEARCH AND STATUS FILTER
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
    // 7. TABLE BUTTON ACTIONS
    // -------------------------------------------------

    root.addEventListener("click", function (event) {

        const actionButton = event.target.closest("[data-action]");

        if (!actionButton || !root.contains(actionButton)) return;

        const action = actionButton.dataset.action;
        const userId = actionButton.dataset.userId;
        const row = actionButton.closest("tr");

        // RESET PASSWORD
        if (action === "reset") {

            const email = row
                ?.querySelector(".am-user-info small")
                ?.textContent.trim();

            if (!email) {
                showToast("User email address is unavailable.");
                return;
            }

            // Demo only. No password is shown or generated here.
            showToast(`Demo: password reset requested for ${email}.`);
            return;
        }

        // DEACTIVATE ACCOUNT
        if (action === "deactivate") {

            if (getStatus(row) === "suspended") {
                showToast("This account is already suspended.");
                return;
            }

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

        // REVIEW DELETION REQUEST (or view details when already deleted)
        if (action === "review") {

            if (!row) return;

            selectedDeletionRow = row;

            const cells = row.cells;

            reviewUserId.textContent = userId || "";

            reviewUserName.textContent =
                row.querySelector(".am-user-info strong")
                    ?.textContent.trim() || "";

            reviewDate.textContent = cells[1].textContent.trim();
            reviewReason.textContent = cells[2].textContent.trim();
            reviewFeedback.textContent = cells[3].textContent.trim();
            reviewStatus.textContent = cells[4].textContent.trim();

            // Only pending requests can be approved
            if (approveDeletion) {
                approveDeletion.hidden = getStatus(row) !== "pending";
            }

            openModal(reviewModal);
        }

    });

    // -------------------------------------------------
    // 8. CONFIRM DEACTIVATION  (Active -> Suspended)
    // -------------------------------------------------

    if (confirmDeactivate) {

        confirmDeactivate.addEventListener("click", function () {

            const userRow = findRow(userTableBody, deactivateUserId?.value);

            closeModal(deactivateModal);

            if (!userRow) {
                showToast("User account not found.");
                return;
            }

            setStatus(userRow, "suspended");

            // Re-apply the search/filter so the table stays correct
            filterUsers();

            showToast(
                `Demo only: ${deactivateUserId.value} is now suspended.`
            );
        });

    }

    // -------------------------------------------------
    // 9. APPROVE DELETION  (Pending -> Deleted)
    // -------------------------------------------------

    if (approveDeletion) {

        approveDeletion.addEventListener("click", function () {

            if (!selectedDeletionRow) {
                showToast("No deletion request selected.");
                return;
            }

            const userId = selectedDeletionRow.dataset.userId;

            // Mark the request as Deleted
            setStatus(selectedDeletionRow, "deleted");

            // The button is no longer "Review Request"
            const rowButton =
                selectedDeletionRow.querySelector("[data-action='review']");

            if (rowButton) {
                rowButton.className = "am-action-btn am-view-btn";
                rowButton.innerHTML =
                    '<i class="fa-solid fa-eye"></i> View Details';
            }

            // Demo behavior: remove the user from the directory view
            const userRow = findRow(userTableBody, userId);

            if (userRow) {
                userRow.remove();
            }

            selectedDeletionRow = null;

            closeModal(reviewModal);

            filterUsers();
            updateDeletionCounts();

            showToast(
                `Demo only: deletion approved for ${userId}. No real data was deleted.`
            );
        });

    }

    // -------------------------------------------------
    // 10. INITIAL DISPLAY
    // -------------------------------------------------

    filterUsers();
    updateDeletionCounts();

};