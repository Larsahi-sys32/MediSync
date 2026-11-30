// =====================================================
// MEDISYNC ADMIN - ANALYTICS WITH AI REVIEW
// Separate JavaScript module (frontend demo only)
//
// dashboard.js loads analytics.html into #page-analytics,
// then calls window.initAnalytics().
//
// All numbers come from ONE sample data object below, so
// the charts, the chips, and the AI review always agree.
// Later, the backend will replace this sample data.
// =====================================================

window.initAnalytics = function (root) {

    // Prevent duplicate charts and event listeners
    if (!root || root.dataset.initialized === "true") return;

    root.dataset.initialized = "true";

    // -------------------------------------------------
    // 1. SAMPLE DATA  (frontend only)
    // -------------------------------------------------

    // Last 7 days, ending today (e.g. "Nov 23" ... "Nov 29")
    function getLastDays(count) {

        const labels = [];

        for (let i = count - 1; i >= 0; i--) {

            const day = new Date();
            day.setDate(day.getDate() - i);

            labels.push(
                day.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric"
                })
            );
        }

        return labels;
    }

    const analyticsData = {

        // Matches the "10 / 100" Active Users card
        totalUsers: 100,

        activeUsers: {
            labels: getLastDays(7),
            daily:   [6, 8, 7, 9, 8, 7, 10],
            monthly: [31, 32, 32, 34, 35, 35, 36]
        },

        // Counts add up to totalUsers
        ageGroups: {
            labels: ["18–24", "25–34", "35–44", "45+"],
            counts: [18, 42, 25, 15]
        },

        // Aggregated percentage of doses
        adherence: {
            taken: 78,
            missed: 22
        },

        // Reasons + written feedback samples
        deletionReasons: [
            {
                reason: "Not needed anymore",
                count: 7,
                feedback: "I no longer need to manage medication schedules here."
            },
            {
                reason: "Privacy concerns",
                count: 5,
                feedback: "I am not comfortable storing my health information online."
            },
            {
                reason: "Switched to another app",
                count: 4,
                feedback: "I found a different medication tracker."
            },
            {
                reason: "Technical issues",
                count: 3,
                feedback: "Reminders were not arriving on time."
            },
            {
                reason: "Other",
                count: 1,
                feedback: ""
            }
        ]
    };

    // -------------------------------------------------
    // 2. ELEMENTS
    // -------------------------------------------------

    const chartsError = root.querySelector("#anChartsError");

    const activeChip = root.querySelector("#anActiveChip");
    const ageChip = root.querySelector("#anAgeChip");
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

    function escapeHTML(text) {
        const div = document.createElement("div");
        div.textContent = text;
        return div.innerHTML;
    }

    function describeChange(from, to) {

        const difference = to - from;

        if (difference > 0) return `an increase of ${difference}`;
        if (difference < 0) return `a decrease of ${Math.abs(difference)}`;

        return "no change";
    }

    // -------------------------------------------------
    // 4. LABEL CHIPS
    // -------------------------------------------------

    function fillChips() {

        const daily = analyticsData.activeUsers.daily;
        const activeToday = daily[daily.length - 1];

        const totalDeletions = sum(
            analyticsData.deletionReasons.map(item => item.count)
        );

        if (activeChip) {
            activeChip.textContent =
                `${activeToday} / ${analyticsData.totalUsers} Active Today`;
        }

        if (ageChip) {
            ageChip.textContent =
                `${sum(analyticsData.ageGroups.counts)} Registered Users`;
        }

        if (adherenceChip) {
            adherenceChip.textContent =
                `${analyticsData.adherence.taken}% Taken`;
        }

        if (deletionChip) {
            deletionChip.textContent = `${totalDeletions} Requests`;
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

        new Chart(canvas, {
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
        });
    }

    // CHART 2: AGE DEMOGRAPHICS
    function createAgeChart() {

        const canvas = root.querySelector("#anAgeChart");

        if (!canvas) return;

        const counts = analyticsData.ageGroups.counts;
        const total = sum(counts);

        new Chart(canvas, {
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
                        COLORS.pale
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
        });
    }

    // CHART 3: APP-WIDE ADHERENCE (Taken vs. Missed)
    function createAdherenceChart() {

        const canvas = root.querySelector("#anAdherenceChart");

        if (!canvas) return;

        new Chart(canvas, {
            type: "doughnut",
            data: {
                labels: ["Taken", "Missed"],
                datasets: [{
                    data: [
                        analyticsData.adherence.taken,
                        analyticsData.adherence.missed
                    ],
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
                                `${context.label}: ${context.parsed}% of doses`
                        }
                    }
                }
            }
        });
    }

    // CHART 4: ACCOUNT DELETION REASONS
    function createDeletionChart() {

        const canvas = root.querySelector("#anDeletionChart");

        if (!canvas) return;

        const reasons = analyticsData.deletionReasons;
        const total = sum(reasons.map(item => item.count));

        new Chart(canvas, {
            type: "pie",
            data: {
                labels: reasons.map(item => item.reason),
                datasets: [{
                    data: reasons.map(item => item.count),
                    backgroundColor: [
                        COLORS.primary,
                        COLORS.medium,
                        COLORS.light,
                        COLORS.pale,
                        COLORS.paler
                    ],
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
        });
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

            createActiveUsersChart();
            createAgeChart();
            createAdherenceChart();
            createDeletionChart();

        } catch (error) {

            console.error(error);

            if (chartsError) {
                chartsError.hidden = false;
            }
        }
    }

    // -------------------------------------------------
    // 6. AI DATA REVIEW  (factual summary, no suggestions)
    // -------------------------------------------------

    // Builds the summary from the SAME data used by the charts.
    // Later, the backend will send this data to Gemini instead.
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

        sections.push({
            title: "Age Demographics",
            paragraphs: [
                `The ${ageSorted[0].label} group is the largest, with ${ageSorted[0].count} of ${ageTotal} registered users (${percent(ageSorted[0].count, ageTotal)}%). ` +
                `The other groups are ${ageRest}.`
            ]
        });

        // ---- Adherence ----
        sections.push({
            title: "App-Wide Adherence",
            paragraphs: [
                `Across all users, ${data.adherence.taken}% of scheduled doses were marked Taken and ${data.adherence.missed}% were marked Missed.`
            ]
        });

        // ---- Deletion reasons + written feedback ----
        const deletionTotal = sum(data.deletionReasons.map(item => item.count));

        const reasonsSorted = [...data.deletionReasons]
            .sort((a, b) => b.count - a.count);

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
                `${deletionTotal} account deletion requests are recorded. ` +
                `“${reasonsSorted[0].reason}” is the most common reason, with ${reasonsSorted[0].count} requests (${percent(reasonsSorted[0].count, deletionTotal)}%). ` +
                `The other reasons are ${reasonRest}.`,
                feedbackLines.join(" ")
            ]
        });

        // ---- Overall (facts only) ----
        sections.push({
            title: "Overall Findings",
            paragraphs: [
                `${percent(activeToday, data.totalUsers)}% of registered users were active on ${labels[labels.length - 1]}. ` +
                `${data.adherence.missed}% of scheduled doses were marked Missed. ` +
                `The ${ageSorted[0].label} group is the largest age group. ` +
                `“${reasonsSorted[0].reason}” is the leading reason for account deletion.`
            ]
        });

        return sections;
    }

    function renderAIReview(sections) {

        aiContent.innerHTML = sections.map(section => `
            <div class="an-ai-section">
                <h4>${escapeHTML(section.title)}</h4>
                ${section.paragraphs
                    .filter(Boolean)
                    .map(text => `<p>${escapeHTML(text)}</p>`)
                    .join("")}
            </div>
        `).join("");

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

        generateButton.addEventListener("click", function () {

            setButtonState(true, false);

            // Short delay so the loading state is visible in the demo.
            setTimeout(() => {
                renderAIReview(buildAIReview());
                setButtonState(false, true);
            }, 900);
        });

    }

    // -------------------------------------------------
    // 7. INITIAL DISPLAY
    // -------------------------------------------------

    fillChips();
    buildCharts();

};
