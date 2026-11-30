// =====================================================
// MEDISYNC ADMIN - BUG REPORTS
// Separate JavaScript module (frontend demo only)
//
// dashboard.js loads bug-reports.html into #page-bugs,
// then calls window.initBugReports().
// =====================================================

window.initBugReports = function (root) {

    // Prevent duplicate event listeners
    if (!root || root.dataset.initialized === "true") return;

    root.dataset.initialized = "true";

    // -------------------------------------------------
    // 1. ELEMENTS
    // -------------------------------------------------

    const filterButtons = root.querySelectorAll("[data-bug-filter]");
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

    // A ticket was received "today" when its day offset is 0
    function isToday(row) {
        return row.dataset.dayOffset === "0";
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
    // 4. SAMPLE DATES
    // -------------------------------------------------

    // The sample tickets use "day offsets" (0 = today, 1 = yesterday)
    // so the "Today" filter keeps working no matter which day you open
    // the page. When the backend is connected, real timestamps replace this.
    function fillSampleDates() {

        getRows().forEach(row => {

            const offset = Number(row.dataset.dayOffset || 0);

            const day = new Date();
            day.setDate(day.getDate() - offset);

            const dateCell = row.querySelector(".br-date");
            const timeCell = row.querySelector(".br-time");

            if (dateCell) {
                dateCell.textContent = day.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                });
            }

            if (timeCell) {
                timeCell.textContent = row.dataset.time || "";
            }
        });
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
    // 6. COUNTS AND DASHBOARD CARD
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

        // Keep the "Bug Reports Received Today" card on the
        // Dashboard Overview page in sync with this table.
        const dashboardCard = document.getElementById("bugReportsToday");

        if (dashboardCard) {
            const todayCount = rows.filter(isToday).length;
            dashboardCard.textContent = String(todayCount).padStart(2, "0");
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

            // Filter bar: All, Today, Open, In Progress, Resolved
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

    filterButtons.forEach(button => {

        button.addEventListener("click", function () {

            activeFilter = this.dataset.bugFilter;

            filterButtons.forEach(other => {
                const isActive = other === this;

                other.classList.toggle("active", isActive);
                other.setAttribute("aria-pressed", String(isActive));
            });

            applyFilters();
        });

    });

    if (searchInput) {
        searchInput.addEventListener("input", applyFilters);
    }

    // -------------------------------------------------
    // 8. STATUS CHANGE
    // -------------------------------------------------

    root.addEventListener("change", function (event) {

        const select = event.target.closest(".br-status-select");

        if (!select || !root.contains(select)) return;

        const row = select.closest("tr");
        const ticketId = select.dataset.ticketId;

        if (row) {
            row.dataset.status = select.value;
        }

        applyStatusColor(select);

        // Re-apply the filter, so a ticket that no longer matches
        // (for example, Open -> Resolved while viewing Open) updates.
        applyFilters();

        showToast(
            `Demo only: ${ticketId} marked as ${STATUS_LABELS[select.value]}.`
        );
    });

    // -------------------------------------------------
    // 9. SCREENSHOT (ATTACHMENT) MODAL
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

    function showScreenshot(ticketId, userName, imageUrl) {

        attachmentTicket.textContent =
            `Ticket ID: ${ticketId}  •  Reported by ${userName}`;

        attachmentPreview.innerHTML = "";

        if (imageUrl) {

            // Used later, when the backend provides real screenshot URLs
            const image = document.createElement("img");

            image.src = imageUrl;
            image.alt = `Screenshot attached to ${ticketId}`;

            attachmentPreview.appendChild(image);

        } else {

            attachmentPreview.innerHTML = `
                <i class="fa-regular fa-image"></i>
                <p>
                    Sample screenshot preview. Uploaded screenshots
                    will appear here once the backend is connected.
                </p>
            `;
        }

        openModal(attachmentModal);
    }

    root.addEventListener("click", function (event) {

        const viewButton = event.target.closest("[data-action='view-screenshot']");

        if (!viewButton || !root.contains(viewButton)) return;

        const row = viewButton.closest("tr");

        if (!row) return;

        showScreenshot(
            viewButton.dataset.ticketId,
            row.cells[1].textContent.trim(),
            viewButton.dataset.screenshot || ""
        );
    });

    // -------------------------------------------------
    // 10. INITIAL DISPLAY
    // -------------------------------------------------

    fillSampleDates();

    root.querySelectorAll(".br-status-select").forEach(applyStatusColor);

    applyFilters();

};
