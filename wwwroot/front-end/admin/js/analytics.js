// =====================================================
// MEDISYNC ADMIN - ANALYTICS WITH AI REVIEW
// Separate JavaScript module
//
// dashboard.js loads analytics.html into #page-analytics,
// then calls window.initAnalytics(). Every time the page
// is opened the numbers are loaded again.
//
// API used:
//   GET /api/Admin/analytics
//
// All numbers come from ONE data object, so the charts, the
// chips, and the AI review always agree.
// =====================================================

window.initAnalytics = function (root) {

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
        tzOffsetMinutes
    } = window.MediSyncAdmin;

    // Same order as the "counts" array the server sends
    const AGE_LABELS = ["Under 18", "18–24", "25–34", "35–44", "45+"];

    // -------------------------------------------------
    // 1. DATA  (filled from the API)
    // -------------------------------------------------

    let analyticsData = null;

    // Chart.js instances, so they can be replaced when data reloads
    let charts = [];

    // -------------------------------------------------
    // 2. ELEMENTS
    // -------------------------------------------------

    const chartsError = root.querySelector("#anChartsError");
    const chartsErrorDefault = chartsError ? chartsError.innerHTML : "";

    const activeChip = root.querySelector("#anActiveChip");
    const ageChip = root.querySelector("#anAgeChip");
    const sexChip = root.querySelector("#anSexChip");
    const adherenceChip = root.querySelector("#anAdherenceChip");
    const deletionChip = root.querySelector("#anDeletionChip");

    const generateButton = root.querySelector("#anGenerateReview");
    const aiResult = root.querySelector("#anAIResult");
    const aiContent = root.querySelector("#anAIContent");
    const aiTime = root.querySelector("#anAITime");

    // -------------------------------------------------
    // 3. SMALL HELPERS
    // -------------------------------------------------

    function sum(numbers) {
        return numbers.reduce((total, value) => total + value, 0);
    }

    function percent(part, total) {
        return total ? Math.round((part / total) * 100) : 0;
    }

    function describeChange(from, to) {

        const difference = to - from;

        if (difference > 0) return `an increase of ${difference}`;
        if (difference < 0) return `a decrease of ${Math.abs(difference)}`;

        return "no change";
    }

    // "2026-11-30" -> "Nov 30"
    function dayLabel(isoDate) {

        return new Date(isoDate + "T00:00:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric"
        });
    }

    function showChartsError(message) {

        if (!chartsError) return;

        chartsError.innerHTML = message
            ? `<i class="fa-solid fa-triangle-exclamation"></i> ${escapeHTML(message)}`
            : chartsErrorDefault;

        chartsError.hidden = false;
    }

    function hideChartsError() {

        if (chartsError) chartsError.hidden = true;
    }

    // Turns the server response into the shape the charts use
    function shapeData(api) {

        const takenCount = api.adherence.taken;
        const missedCount = api.adherence.missed;
        const doseTotal = takenCount + missedCount;

        const takenPercent = percent(takenCount, doseTotal);

        return {

            totalUsers: api.totalUsers,

            activeUsers: {
                labels: api.activeUsers.labels.map(dayLabel),
                daily: api.activeUsers.daily,
                monthly: api.activeUsers.monthly
            },

            ageGroups: {
                labels: AGE_LABELS,
                counts: api.ageGroups.counts,
                unknown: api.ageGroups.unknown
            },

            // Taken vs. Missed only. Skipped and Pending doses are not counted.
            sexGroups: {
                male: api.sexGroups ? api.sexGroups.male : 0,
                female: api.sexGroups ? api.sexGroups.female : 0,
                unknown: api.sexGroups ? api.sexGroups.unknown : api.totalUsers
            },

            adherence: {
                takenCount: takenCount,
                missedCount: missedCount,
                total: doseTotal,
                taken: takenPercent,
                missed: doseTotal ? 100 - takenPercent : 0
            },

            deletionReasons: api.deletionReasons
        };
    }

    // -------------------------------------------------
    // 4. LABEL CHIPS
    // -------------------------------------------------

    function fillChips() {

        const data = analyticsData;

        const daily = data.activeUsers.daily;
        const activeToday = daily[daily.length - 1];

        const totalDeletions = sum(
            data.deletionReasons.map(item => item.count)
        );

        const knownAges = sum(data.ageGroups.counts);

        if (activeChip) {
            activeChip.textContent =
                `${activeToday} / ${data.totalUsers} Active Today`;
        }

        if (ageChip) {
            ageChip.textContent = data.ageGroups.unknown > 0
                ? `${knownAges} of ${data.totalUsers} Users Have a Birth Date`
                : `${knownAges} Registered Users`;
        }

        if (sexChip) {
            const sexKnown = data.sexGroups.male + data.sexGroups.female;

            sexChip.textContent = data.sexGroups.unknown > 0
                ? `${sexKnown} of ${data.totalUsers} Users Have Set Their Sex`
                : `${sexKnown} Registered Users`;
        }

        if (adherenceChip) {
            adherenceChip.textContent = data.adherence.total
                ? `${data.adherence.taken}% Taken`
                : "No Dose Data Yet";
        }

        if (deletionChip) {
            deletionChip.textContent =
                `${totalDeletions} Request${totalDeletions === 1 ? "" : "s"}`;
        }
    }

    // -------------------------------------------------
    // 5. CHART.JS
    // -------------------------------------------------

    // Chart.js is loaded once from a CDN
    // (same URL and script id used by dashboard.js).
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
            script.onerror = () => reject(new Error("Unable to load Chart.js."));

            document.head.appendChild(script);
        });
    }

    // Colors follow the dashboard's blue theme
    const COLORS = {
        primary: "#20577E",
        medium: "#438CB9",
        light: "#79B5D9",
        pale: "#B4D7EA",
        paler: "#DCE7EF",
        grid: "#EAF0F5"
    };

    function legendOptions() {
        return {
            position: "bottom",
            labels: {
                usePointStyle: true,
                boxWidth: 8,
                padding: 16
            }
        };
    }

    // CHART 1: ACTIVE USERS (daily vs. monthly)
    function createActiveUsersChart() {

        const canvas = root.querySelector("#anActiveUsersChart");

        if (!canvas) return;

        charts.push(new Chart(canvas, {
            type: "line",
            data: {
                labels: analyticsData.activeUsers.labels,
                datasets: [
                    {
                        label: "Daily Active Users",
                        data: analyticsData.activeUsers.daily,
                        borderColor: COLORS.primary,
                        backgroundColor: "rgba(32, 87, 126, 0.12)",
                        pointBackgroundColor: COLORS.primary,
                        fill: true,
                        tension: 0.35
                    },
                    {
                        label: "Monthly Active Users",
                        data: analyticsData.activeUsers.monthly,
                        borderColor: COLORS.light,
                        backgroundColor: "rgba(121, 181, 217, 0.12)",
                        pointBackgroundColor: COLORS.light,
                        fill: true,
                        tension: 0.35
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: legendOptions() },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { precision: 0 },
                        grid: { color: COLORS.grid }
                    },
                    x: { grid: { display: false } }
                }
            }
        }));
    }

    // CHART 2: AGE DEMOGRAPHICS
    function createAgeChart() {

        const canvas = root.querySelector("#anAgeChart");

        if (!canvas) return;

        const counts = analyticsData.ageGroups.counts;
        const total = sum(counts);

        charts.push(new Chart(canvas, {
            type: "bar",
            data: {
                labels: analyticsData.ageGroups.labels,
                datasets: [{
                    label: "Users",
                    data: counts,
                    backgroundColor: [
                        COLORS.primary,
                        COLORS.medium,
                        COLORS.light,
                        COLORS.pale,
                        COLORS.paler
                    ],
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.parsed.y} users (${percent(context.parsed.y, total)}%)`
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { precision: 0 },
                        grid: { color: COLORS.grid }
                    },
                    x: { grid: { display: false } }
                }
            }
        }));
    }

    // CHART 2b: SEX DISTRIBUTION (Male vs. Female)
    function createSexChart() {

        const canvas = root.querySelector("#anSexChart");

        if (!canvas) return;

        const sex = analyticsData.sexGroups;

        const labels = ["Male", "Female"];
        const values = [sex.male, sex.female];
        const colors = [COLORS.primary, COLORS.light];

        // Users who have not chosen yet only appear when there are some
        if (sex.unknown > 0) {
            labels.push("Not set");
            values.push(sex.unknown);
            colors.push(COLORS.paler);
        }

        const total = sum(values);

        charts.push(new Chart(canvas, {
            type: "doughnut",
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors,
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "65%",
                plugins: {
                    legend: legendOptions(),
                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.label}: ${context.parsed} users (${percent(context.parsed, total)}%)`
                        }
                    }
                }
            }
        }));
    }

    // CHART 3: APP-WIDE ADHERENCE (Taken vs. Missed)
    function createAdherenceChart() {

        const canvas = root.querySelector("#anAdherenceChart");

        if (!canvas) return;

        const adherence = analyticsData.adherence;

        charts.push(new Chart(canvas, {
            type: "doughnut",
            data: {
                labels: ["Taken", "Missed"],
                datasets: [{
                    data: [adherence.takenCount, adherence.missedCount],
                    backgroundColor: [COLORS.primary, COLORS.pale],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "65%",
                plugins: {
                    legend: legendOptions(),
                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.label}: ${context.parsed} doses (${percent(context.parsed, adherence.total)}%)`
                        }
                    }
                }
            }
        }));
    }

    // CHART 4: ACCOUNT DELETION REASONS
    function createDeletionChart() {

        const canvas = root.querySelector("#anDeletionChart");

        if (!canvas) return;

        const reasons = analyticsData.deletionReasons;
        const total = sum(reasons.map(item => item.count));

        charts.push(new Chart(canvas, {
            type: "pie",
            data: {
                labels: reasons.map(item => item.reason),
                datasets: [{
                    data: reasons.map(item => item.count),
                    backgroundColor: reasons.map((item, index) => [
                        COLORS.primary,
                        COLORS.medium,
                        COLORS.light,
                        COLORS.pale,
                        COLORS.paler
                    ][index % 5]),
                    borderWidth: 2,
                    borderColor: "#FFFFFF"
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: legendOptions(),
                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.label}: ${context.parsed} requests (${percent(context.parsed, total)}%)`
                        }
                    }
                }
            }
        }));
    }

    async function buildCharts() {

        try {

            await loadChartLibrary();

            // Wait for Inter / Manrope / Poppins so the chart text uses them
            if (document.fonts && document.fonts.load) {
                await Promise.all([
                    document.fonts.load('400 12px "Inter"'),
                    document.fonts.load('700 12px "Manrope"'),
                    document.fonts.load('600 12px "Poppins"')
                ]).catch(() => {});
            }

            Chart.defaults.font.family =
                '"Inter", "Segoe UI", Arial, sans-serif';
            Chart.defaults.font.size = 12;
            Chart.defaults.color = "#637D91";

            // Replace the charts from the previous load
            charts.forEach(chart => chart.destroy());
            charts = [];

            createActiveUsersChart();
            createAgeChart();
            createSexChart();
            createAdherenceChart();
            createDeletionChart();

            hideChartsError();

        } catch (error) {

            console.error(error);

            showChartsError();
        }
    }

    // -------------------------------------------------
    // 6. AI DATA REVIEW  (factual summary, no suggestions)
    // -------------------------------------------------

    // Builds the summary from the SAME data used by the charts,
    // right here in the browser. Used only as a fallback when Gemini is unavailable.
    function buildAIReview() {

        const data = analyticsData;
        const sections = [];

        // ---- Active users ----
        const labels = data.activeUsers.labels;
        const daily = data.activeUsers.daily;
        const monthly = data.activeUsers.monthly;

        const activeToday = daily[daily.length - 1];
        const lowest = Math.min(...daily);
        const highest = Math.max(...daily);
        const peakDay = labels[daily.indexOf(highest)];
        const average = (sum(daily) / daily.length).toFixed(1);

        sections.push({
            title: "Active Users",
            paragraphs: [
                `On ${labels[labels.length - 1]}, ${activeToday} of ${data.totalUsers} registered users (${percent(activeToday, data.totalUsers)}%) were active. ` +
                `Over the last ${daily.length} days, daily active users ranged from ${lowest} to ${highest} (average ${average}), with the highest count on ${peakDay}. ` +
                `Monthly active users moved from ${monthly[0]} to ${monthly[monthly.length - 1]}, ${describeChange(monthly[0], monthly[monthly.length - 1])}.`
            ]
        });

        // ---- Age demographics ----
        const ageTotal = sum(data.ageGroups.counts);

        if (ageTotal === 0) {

            sections.push({
                title: "Age Demographics",
                paragraphs: [
                    "No registered user has entered a date of birth yet."
                ]
            });

        } else {

            const ageSorted = data.ageGroups.labels
                .map((label, index) => ({
                    label: label,
                    count: data.ageGroups.counts[index]
                }))
                .sort((a, b) => b.count - a.count);

            const ageRest = ageSorted
                .slice(1)
                .map(item => `${item.label} with ${item.count} (${percent(item.count, ageTotal)}%)`)
                .join(", ");

            const unknownNote = data.ageGroups.unknown > 0
                ? ` ${data.ageGroups.unknown} registered user${data.ageGroups.unknown === 1 ? " has" : "s have"} no date of birth on file and ${data.ageGroups.unknown === 1 ? "is" : "are"} not counted.`
                : "";

            sections.push({
                title: "Age Demographics",
                paragraphs: [
                    `The ${ageSorted[0].label} group is the largest, with ${ageSorted[0].count} of ${ageTotal} users with a birth date (${percent(ageSorted[0].count, ageTotal)}%). ` +
                    `The other groups are ${ageRest}.` +
                    unknownNote
                ]
            });
        }

        // ---- Sex distribution ----
        const sexTotal = data.sexGroups.male + data.sexGroups.female;

        sections.push({
            title: "Sex Distribution",
            paragraphs: [
                sexTotal === 0
                    ? "No registered user has selected male or female yet."
                    : `Of ${sexTotal} users who have set their sex, ${data.sexGroups.male} are male (${percent(data.sexGroups.male, sexTotal)}%) and ${data.sexGroups.female} are female (${percent(data.sexGroups.female, sexTotal)}%).` +
                      (data.sexGroups.unknown > 0
                          ? ` ${data.sexGroups.unknown} registered user${data.sexGroups.unknown === 1 ? " has" : "s have"} not set it yet and ${data.sexGroups.unknown === 1 ? "is" : "are"} not counted.`
                          : "")
            ]
        });

        // ---- Adherence ----
        const adherence = data.adherence;

        sections.push({
            title: "App-Wide Adherence",
            paragraphs: [
                adherence.total
                    ? `Across all users, ${adherence.takenCount} of ${adherence.total} doses marked Taken or Missed were Taken (${adherence.taken}%) and ${adherence.missedCount} were Missed (${adherence.missed}%).`
                    : "No doses have been marked Taken or Missed yet."
            ]
        });

        // ---- Deletion reasons + written feedback ----
        const deletionTotal = sum(data.deletionReasons.map(item => item.count));

        const reasonsSorted = [...data.deletionReasons]
            .sort((a, b) => b.count - a.count);

        if (deletionTotal === 0) {

            sections.push({
                title: "Account Deletions",
                paragraphs: [
                    "No account deletion requests have been recorded."
                ]
            });

        } else {

            const reasonRest = reasonsSorted
                .slice(1)
                .map(item => `“${item.reason}” with ${item.count} (${percent(item.count, deletionTotal)}%)`)
                .join(", ");

            const feedbackLines = reasonsSorted
                .filter(item => item.feedback)
                .map(item => `Under “${item.reason}”, a user wrote: “${item.feedback}”`);

            sections.push({
                title: "Account Deletions",
                paragraphs: [
                    `${deletionTotal} account deletion request${deletionTotal === 1 ? " is" : "s are"} recorded. ` +
                    `“${reasonsSorted[0].reason}” is the most common reason, with ${reasonsSorted[0].count} request${reasonsSorted[0].count === 1 ? "" : "s"} (${percent(reasonsSorted[0].count, deletionTotal)}%). ` +
                    (reasonRest ? `The other reasons are ${reasonRest}.` : ""),
                    feedbackLines.join(" ")
                ]
            });
        }

        // ---- Overall (facts only) ----
        const overall = [
            `${percent(activeToday, data.totalUsers)}% of registered users were active on ${labels[labels.length - 1]}.`
        ];

        if (adherence.total) {
            overall.push(`${adherence.missed}% of doses marked Taken or Missed were Missed.`);
        }

        if (ageTotal > 0) {

            const largest = data.ageGroups.labels[
                data.ageGroups.counts.indexOf(Math.max(...data.ageGroups.counts))
            ];

            overall.push(`The ${largest} group is the largest age group.`);
        }

        if (deletionTotal > 0) {
            overall.push(`“${reasonsSorted[0].reason}” is the leading reason for account deletion.`);
        }

        // The overview goes first
        sections.unshift({
            title: "Overview",
            paragraphs: [overall.join(" ")]
        });

        return sections;
    }

    // One paragraph of takeaways, built in the browser from the same data
    // (used only when Gemini is not available)
    function buildTakeaways() {

        const data = analyticsData;
        const daily = data.activeUsers.daily;
        const monthly = data.activeUsers.monthly;
        const adherence = data.adherence;

        const parts = [];

        parts.push(
            `Activity: ${percent(daily[daily.length - 1], data.totalUsers)}% of ${data.totalUsers} registered users were active on the latest day, and monthly active users ${describeChange(monthly[0], monthly[monthly.length - 1])} over the period.`
        );

        if (adherence.total) {
            parts.push(
                `Adherence: ${adherence.taken}% of recorded doses were Taken and ${adherence.missed}% were Missed, so missed doses are worth watching.`
            );
        }

        const ageTotal = sum(data.ageGroups.counts);
        const sexTotal = data.sexGroups.male + data.sexGroups.female;

        if (ageTotal > 0 || sexTotal > 0) {

            const bits = [];

            if (ageTotal > 0) {
                const largest = data.ageGroups.labels[
                    data.ageGroups.counts.indexOf(Math.max(...data.ageGroups.counts))
                ];
                bits.push(`the ${largest} age group is the largest`);
            }

            if (sexTotal > 0) {
                bits.push(`${percent(data.sexGroups.male, sexTotal)}% of users who set their sex are male and ${percent(data.sexGroups.female, sexTotal)}% are female`);
            }

            parts.push(`Audience: ${bits.join(", and ")}.`);
        }

        const deletionTotal = sum(data.deletionReasons.map(item => item.count));

        if (deletionTotal > 0) {

            const top = [...data.deletionReasons].sort((a, b) => b.count - a.count)[0];

            parts.push(
                `Deletions: “${top.reason}” is the leading reason for leaving, with ${top.count} of ${deletionTotal} request${deletionTotal === 1 ? "" : "s"}.`
            );
        }

        return parts.join(" ");
    }

    function renderAIReview(sections, takeaways) {

        const takeawaysHTML = takeaways
            ? `<div class="an-ai-takeaways">
                   <h4>Key Takeaways</h4>
                   <p>${escapeHTML(takeaways)}</p>
               </div>`
            : "";

        aiContent.innerHTML = sections.map(section => `
            <div class="an-ai-section">
                <h4>${escapeHTML(section.title)}</h4>
                ${section.paragraphs
                    .filter(Boolean)
                    .map(text => `<p>${escapeHTML(text)}</p>`)
                    .join("")}
            </div>
        `).join("") + takeawaysHTML;

        if (aiTime) {
            aiTime.textContent = "Generated " + new Date().toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit"
            });
        }

        aiResult.hidden = false;

        aiResult.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function setButtonState(isLoading, hasResult) {

        const label = generateButton.querySelector("span");
        const icon = generateButton.querySelector("i");

        generateButton.disabled = isLoading;

        if (isLoading) {
            label.textContent = "Generating review...";
            icon.className = "fa-solid fa-spinner fa-spin";
            return;
        }

        label.textContent = hasResult
            ? "Regenerate AI Review"
            : "Generate AI Review";

        icon.className = "fa-solid fa-wand-magic-sparkles";
    }

    if (generateButton && aiResult && aiContent) {

        let hasReview = false;

        generateButton.addEventListener("click", async function () {

            setButtonState(true, hasReview);

            // Pull the latest numbers first, so the review matches the
            // charts and the database right now.
            const loaded = await loadData();

            if (loaded) {

                // Ask Gemini (through the server). If it is not available,
                // fall back to the summary built in the browser.
                let sections = null;
                let takeaways = "";
                let note = "This summary was written by Gemini from the live data shown on this page.";

                try {
                    const result = await apiFetch(
                        `/api/Admin/ai-review?tzOffsetMinutes=${tzOffsetMinutes()}`,
                        { method: "POST" }
                    );

                    sections = result.sections;
                    takeaways = result.takeaways || "";

                    if (result.model) {
                        note = `This summary was written by Gemini (${result.model}) from the live data shown on this page.`;
                    }

                } catch (error) {

                    sections = buildAIReview();
                    takeaways = buildTakeaways();
                    note = "Gemini could not be reached (" + (error.message || "unknown error") +
                        "), so this summary was generated in your browser from the live data shown on this page.";
                }

                renderAIReview(sections, takeaways);

                const noteEl = aiResult.querySelector(".an-ai-note");

                if (noteEl) {
                    noteEl.innerHTML = '<i class="fa-solid fa-circle-info"></i> ' + escapeHTML(note);
                }

                hasReview = true;
            }

            setButtonState(false, hasReview);
        });

    }

    // -------------------------------------------------
    // 7. LOAD FROM THE API
    // -------------------------------------------------

    // Returns true when the data was loaded and drawn
    async function loadData() {

        try {

            const api = await apiFetch(
                `/api/Admin/analytics?tzOffsetMinutes=${tzOffsetMinutes()}`
            );

            analyticsData = shapeData(api);

            fillChips();

            await buildCharts();

            return true;

        } catch (error) {

            // 401 / 403 already redirected to the login page
            if (error.status !== 401 && error.status !== 403) {
                showChartsError(error.message);
            }

            return false;
        }
    }

    root.reloadData = loadData;

    // -------------------------------------------------
    // 8. INITIAL DISPLAY
    // -------------------------------------------------

    loadData();

};
