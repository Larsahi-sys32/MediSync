// =====================================================
// MEDISYNC ADMIN - BUG REPORTS
// Separate JavaScript module
//
// dashboard.js loads bug-reports.html into #page-bugs,
// then calls window.initBugReports(). Every time the page
// is opened the tickets are loaded again.
//
// API used:
//   GET /api/Admin/bug-reports
//   PUT /api/Admin/bug-reports/{id}/status   { status }
//
// Tickets are created by users through POST /api/BugReports.
// =====================================================

window.initBugReports = function (root) {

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
        formatTime,
        formatTicketId,
        isToday: isTodayDate
    } = window.MediSyncAdmin;

    // -------------------------------------------------
    // 1. ELEMENTS
    // -------------------------------------------------

    const filterSelect = root.querySelector("#brFilter");
    const searchInput = root.querySelector("#brSearch");
    const tableBody = root.querySelector("#brTableBody");

    const totalChip = root.querySelector("#brTotalChip");
    const resultCount = root.querySelector("#brResultCount");
    const emptyMessage = root.querySelector("#brEmpty");

    const attachmentModal = root.querySelector("#brAttachmentModal");
    const attachmentTicket = root.querySelector("#brAttachmentTicket");
    const attachmentPreview = root.querySelector("#brAttachmentPreview");

    const toast = root.querySelector("#brToast");

    // The filter that is currently selected
    let activeFilter = "all";

    // Text shown for each status
    const STATUS_LABELS = {
        "open": "Open",
        "in-progress": "In Progress",
        "resolved": "Resolved"
    };

    // -------------------------------------------------
    // 2. SMALL HELPERS
    // -------------------------------------------------

    function getRows() {
        return tableBody ? Array.from(tableBody.querySelectorAll("tr")) : [];
    }

    // A ticket was received "today" when it was created on the
    // current calendar day in the browser
    function isToday(row) {
        return isTodayDate(row.dataset.createdAt);
    }

    function plural(count, word) {
        return `${count} ${word}${count === 1 ? "" : "s"}`;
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
    // 4. RENDER TICKETS
    // -------------------------------------------------

    function rowHTML(bug) {

        const ticketId = formatTicketId(bug.id);

        const screenshots = Array.isArray(bug.screenshotPaths)
            ? bug.screenshotPaths
            : [];

        const attachment = screenshots.length > 0
            ? `<button class="br-view-btn"
                       type="button"
                       data-action="view-screenshot"
                       data-ticket-id="${ticketId}"
                       data-screenshots="${escapeHTML(JSON.stringify(screenshots))}">
                    <i class="fa-regular fa-image"></i>
                    ${screenshots.length === 1
                        ? "View Screenshot"
                        : `View Screenshots (${screenshots.length})`}
                </button>`
            : `<span class="br-no-attachment">No attachment</span>`;

        const options = Object.keys(STATUS_LABELS).map(value => `
            <option value="${value}"${value === bug.status ? " selected" : ""}>
                ${STATUS_LABELS[value]}
            </option>
        `).join("");

        return `
            <tr data-bug-id="${bug.id}"
                data-status="${escapeHTML(bug.status)}"
                data-created-at="${escapeHTML(bug.createdAt)}">

                <td>
                    <span class="br-ticket-id">${ticketId}</span>
                </td>

                <td>
                    <strong class="br-user-name">${escapeHTML(bug.userName || "Unknown user")}</strong>
                </td>

                <td>
                    <div class="br-datetime">
                        <strong class="br-date">${escapeHTML(formatDate(bug.createdAt))}</strong>
                        <small class="br-time">${escapeHTML(formatTime(bug.createdAt))}</small>
                    </div>
                </td>

                <td class="br-description">${escapeHTML(bug.message)}</td>

                <td>${attachment}</td>

                <td>
                    <select class="br-status-select"
                            data-ticket-id="${ticketId}"
                            data-bug-id="${bug.id}"
                            aria-label="Status of ${ticketId}">
                        ${options}
                    </select>
                </td>

            </tr>
        `;
    }

    function renderTickets(bugs) {

        if (!tableBody) return;

        tableBody.innerHTML = bugs.map(rowHTML).join("");

        root.querySelectorAll(".br-status-select").forEach(applyStatusColor);

        applyFilters();
    }

    // -------------------------------------------------
    // 5. STATUS DROPDOWN COLORS
    // -------------------------------------------------

    function applyStatusColor(select) {

        select.classList.remove(
            "br-status-open",
            "br-status-in-progress",
            "br-status-resolved"
        );

        select.classList.add(`br-status-${select.value}`);
    }

    // -------------------------------------------------
    // 6. COUNTS
    // -------------------------------------------------

    function updateCounts() {

        const rows = getRows();
        const visibleRows = rows.filter(row => !row.hidden);

        if (totalChip) {
            totalChip.textContent = plural(rows.length, "Ticket");
        }

        if (resultCount) {
            resultCount.textContent =
                `Showing ${visibleRows.length} of ${plural(rows.length, "ticket")}`;
        }

        if (emptyMessage) {
            emptyMessage.hidden = visibleRows.length !== 0;
        }
    }

    // -------------------------------------------------
    // 7. FILTER BAR + SEARCH
    // -------------------------------------------------

    function applyFilters() {

        const searchValue = searchInput
            ? searchInput.value.trim().toLowerCase()
            : "";

        getRows().forEach(row => {

            // Filter dropdown: All, Today, Open, In Progress, Resolved
            let matchesFilter;

            if (activeFilter === "all") {
                matchesFilter = true;
            } else if (activeFilter === "today") {
                matchesFilter = isToday(row);
            } else {
                matchesFilter = row.dataset.status === activeFilter;
            }

            // Search: Ticket ID and User Name columns only
            const searchableText = (
                row.cells[0].textContent + " " + row.cells[1].textContent
            ).toLowerCase();

            const matchesSearch = searchableText.includes(searchValue);

            row.hidden = !(matchesFilter && matchesSearch);
        });

        updateCounts();
    }

    if (filterSelect) {
        filterSelect.addEventListener("change", function () {
            activeFilter = this.value;
            applyFilters();
        });
    }

    if (searchInput) {
        searchInput.addEventListener("input", applyFilters);
    }

    // -------------------------------------------------
    // 8. LOAD TICKETS FROM THE API
    // -------------------------------------------------

    async function loadTickets() {

        try {

            renderTickets(await apiFetch("/api/Admin/bug-reports"));

        } catch (error) {

            showToast(error.message);
        }
    }

    root.reloadData = loadTickets;

    // -------------------------------------------------
    // 9. STATUS CHANGE
    // -------------------------------------------------

    root.addEventListener("change", async function (event) {

        const select = event.target.closest(".br-status-select");

        if (!select || !root.contains(select)) return;

        const row = select.closest("tr");
        const ticketId = select.dataset.ticketId;

        const previousStatus = row ? row.dataset.status : "open";
        const newStatus = select.value;

        select.disabled = true;

        try {

            await apiFetch(
                `/api/Admin/bug-reports/${select.dataset.bugId}/status`,
                {
                    method: "PUT",
                    body: JSON.stringify({ status: newStatus })
                }
            );

            if (row) {
                row.dataset.status = newStatus;
            }

            applyStatusColor(select);

            // Re-apply the filter, so a ticket that no longer matches
            // (for example, Open -> Resolved while viewing Open) updates.
            applyFilters();

            showToast(`${ticketId} marked as ${STATUS_LABELS[newStatus]}.`);

            // The open-ticket badge on the sidebar changed
            window.MediSyncAdmin.refreshDashboard();

        } catch (error) {

            // Put the dropdown back to what the server still has
            select.value = previousStatus;
            applyStatusColor(select);

            showToast(error.message);

        } finally {

            select.disabled = false;
        }
    });

    // -------------------------------------------------
    // 10. SCREENSHOT (ATTACHMENT) MODAL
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
                : this.closest(".br-modal");

            closeModal(modal);
        });

    });

    function showScreenshot(ticketId, userName, imageUrls) {

        attachmentTicket.textContent =
            `Ticket ID: ${ticketId}  •  Reported by ${userName}`;

        attachmentPreview.innerHTML = "";

        if (imageUrls.length > 0) {

            imageUrls.forEach((imageUrl, index) => {

                const image = document.createElement("img");

                image.src = imageUrl;
                image.alt = `Screenshot ${index + 1} of ${imageUrls.length} attached to ${ticketId}`;

                attachmentPreview.appendChild(image);
            });

        } else {

            attachmentPreview.innerHTML = `
                <i class="fa-regular fa-image"></i>
                <p>No screenshot was attached to this report.</p>
            `;
        }

        openModal(attachmentModal);
    }

    root.addEventListener("click", function (event) {

        const viewButton = event.target.closest("[data-action='view-screenshot']");

        if (!viewButton || !root.contains(viewButton)) return;

        const row = viewButton.closest("tr");

        if (!row) return;

        let imageUrls = [];

        try {
            imageUrls = JSON.parse(viewButton.dataset.screenshots || "[]");
        } catch (error) {
            imageUrls = [];
        }

        showScreenshot(
            viewButton.dataset.ticketId,
            row.cells[1].textContent.trim(),
            imageUrls
        );
    });

    // -------------------------------------------------
    // 11. INITIAL DISPLAY
    // -------------------------------------------------

    loadTickets();

};
