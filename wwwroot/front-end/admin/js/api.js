// =====================================================
// MEDISYNC ADMIN - SHARED HELPERS
//
// Loaded before every other admin script. The admin site is served by the
// same ASP.NET app as the user site (wwwroot/admin), so every request is
// same-origin and uses the same "MediSync.Auth" cookie as the user pages.
// =====================================================

(function () {

    // Where the admin site is served from (for example "/front-end/admin"),
    // taken from this page's own address, so no folder name is hard-coded.
    const ADMIN_ROOT = window.location.pathname.replace(/\/html\/[^/]*$/, "");

    const LOGIN_PAGE = ADMIN_ROOT + "/html/admin.html";

    class ApiError extends Error {
        constructor(message, status) {
            super(message);
            this.status = status;
        }
    }

    function redirectToLogin() {
        if (!window.location.pathname.endsWith("/admin.html")) {
            window.location.href = LOGIN_PAGE;
        }
    }

    // The API answers with { message: "..." }, a plain string,
    // or ASP.NET validation errors ({ title, errors }).
    function readMessage(data) {

        if (!data) return "";

        if (typeof data === "string") {
            return data.length < 200 ? data : "";
        }

        if (data.message) return data.message;

        if (data.errors) {
            const first = Object.values(data.errors).flat()[0];
            if (first) return first;
        }

        return data.title || "";
    }

    // fetch() wrapper: same-origin cookies, JSON in / JSON out, and
    // a readable Error when something goes wrong.
    //   { allowUnauthorized: true }  -> do not bounce to the login page on
    //   401 / 403 (used by the login form itself).
    async function apiFetch(url, options = {}) {

        const { allowUnauthorized, ...fetchOptions } = options;

        const headers = { ...(fetchOptions.headers || {}) };

        if (fetchOptions.body &&
            !(fetchOptions.body instanceof FormData) &&
            !headers["Content-Type"]) {
            headers["Content-Type"] = "application/json";
        }

        let response;

        try {
            response = await fetch(url, {
                credentials: "same-origin",
                ...fetchOptions,
                headers
            });
        } catch (error) {
            throw new ApiError("Unable to reach the server.", 0);
        }

        const text = await response.text();

        let data = null;

        try {
            data = text ? JSON.parse(text) : null;
        } catch (error) {
            data = text;
        }

        if ((response.status === 401 || response.status === 403) &&
            !allowUnauthorized) {
            redirectToLogin();
            throw new ApiError("Your session has ended.", response.status);
        }

        if (!response.ok) {
            throw new ApiError(
                readMessage(data) || `Request failed (${response.status}).`,
                response.status
            );
        }

        return data;
    }

    // ---- display helpers ----

    function pad(id, length) {
        return String(id).padStart(length, "0");
    }

    function escapeHTML(value) {
        const div = document.createElement("div");
        div.textContent = value == null ? "" : String(value);
        // innerHTML leaves quotes alone, which broke values placed inside
        // HTML attributes (for example the screenshot list of a bug report)
        return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function formatDate(iso) {
        if (!iso) return "";

        return new Date(iso).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatTime(iso) {
        if (!iso) return "";

        return new Date(iso).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function isToday(iso) {
        if (!iso) return false;

        return new Date(iso).toDateString() === new Date().toDateString();
    }

    function timeAgo(iso) {

        const seconds = Math.max(
            0,
            Math.round((Date.now() - new Date(iso).getTime()) / 1000)
        );

        if (seconds < 60) return "Just now";

        const minutes = Math.round(seconds / 60);
        if (minutes < 60) return `${minutes} min ago`;

        const hours = Math.round(minutes / 60);
        if (hours < 24) return `${hours} hr ago`;

        const days = Math.round(hours / 24);
        return `${days} day${days === 1 ? "" : "s"} ago`;
    }

    // Minutes to ADD to UTC to get this browser local time (e.g. 480 in the
    // Philippines). The server uses it so "today" is the admin day.
    function tzOffsetMinutes() {
        return -new Date().getTimezoneOffset();
    }

    window.MediSyncAdmin = {
        ADMIN_ROOT,
        LOGIN_PAGE,
        ApiError,
        apiFetch,
        escapeHTML,
        formatDate,
        formatTime,
        isToday,
        timeAgo,
        tzOffsetMinutes,

        // User IDs / ticket numbers are shown the way the design had them
        // (USR-001, BUG-001) but come from the real database id.
        formatUserId: id => `USR-${pad(id, 3)}`,
        formatTicketId: id => `BUG-${pad(id, 3)}`,

        // dashboard.js replaces this. Other pages call it after they change
        // data, so the KPI cards and sidebar badges stay correct.
        refreshDashboard: () => Promise.resolve()
    };

})();
