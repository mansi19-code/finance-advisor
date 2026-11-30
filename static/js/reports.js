/**
 * reports.js
 * Monthly Financial Statements, Performance Metrics, MoM Audits, and Chart Visualizations.
 */

let reportDailyChartInstance = null;
let reportCategoryChartInstance = null;
let reportCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const picker = document.getElementById("reportMonthPicker");
  if (picker) picker.value = ym;

  loadMonthlyReport();
});

async function loadMonthlyReport() {
  const pickerVal = document.getElementById("reportMonthPicker").value;
  let year = new Date().getFullYear();
  let month = new Date().getMonth() + 1;

  if (pickerVal) {
    const [y, m] = pickerVal.split("-");
    year = parseInt(y, 10);
    month = parseInt(m, 10);
  }

  try {
    const res = await fetch(`/api/reports/${year}/${month}`);
    if (!res.ok) throw new Error("Failed to load monthly report");
    const data = await res.json();
    renderReport(data);
  } catch (err) {
    console.error("Report load error:", err);
    showToast("Error loading financial report", "error");
  }
}

function renderReport(data) {
  reportCurrency = data.currency || "₹";

  // Titles
  document.getElementById("reportPeriodTitle").textContent =
    `Financial Statement — ${data.month_name} ${data.year}`;

  // Key Metrics
  document.getElementById("repIncome").textContent = `${reportCurrency}${formatMoney(data.total_income)}`;
  document.getElementById("repExpenses").textContent = `${reportCurrency}${formatMoney(data.total_expenses)}`;

  const savElem = document.getElementById("repSavings");
  savElem.textContent = `${reportCurrency}${formatMoney(data.total_savings)}`;
  savElem.style.color = data.total_savings < 0 ? "var(--color-danger)" : "var(--color-income)";

  document.getElementById("repSavingsRate").textContent = `${data.savings_rate.toFixed(1)}%`;
  document.getElementById("repBudgetUtil").textContent = `${data.budget_utilization.toFixed(1)}%`;
  document.getElementById("repBudgetLimit").textContent = `Pool Limit: ${reportCurrency}${formatMoney(data.total_budget_limit)}`;

  // MoM Subtitles
  const mom = data.mom_comparison;
  const incMomText = mom.income_change_pct >= 0 ? `+${mom.income_change_pct.toFixed(1)}%` : `${mom.income_change_pct.toFixed(1)}%`;
  const expMomText = mom.expense_change_pct >= 0 ? `+${mom.expense_change_pct.toFixed(1)}%` : `${mom.expense_change_pct.toFixed(1)}%`;
  document.getElementById("repIncomeMom").textContent = `MoM vs ${mom.previous_month_name}: ${incMomText}`;
  document.getElementById("repExpenseMom").textContent = `MoM vs ${mom.previous_month_name}: ${expMomText}`;

  // Extremes Cards
  if (data.highest_spending_category) {
    document.getElementById("repHighestCat").textContent = data.highest_spending_category.category;
    document.getElementById("repHighestAmt").textContent = `${reportCurrency}${formatMoney(data.highest_spending_category.amount)}`;
  } else {
    document.getElementById("repHighestCat").textContent = "None";
    document.getElementById("repHighestAmt").textContent = `${reportCurrency}0.00`;
  }

  if (data.lowest_spending_category) {
    document.getElementById("repLowestCat").textContent = data.lowest_spending_category.category;
    document.getElementById("repLowestAmt").textContent = `${reportCurrency}${formatMoney(data.lowest_spending_category.amount)}`;
  } else {
    document.getElementById("repLowestCat").textContent = "None";
    document.getElementById("repLowestAmt").textContent = `${reportCurrency}0.00`;
  }

  // MoM Narrative Summary
  const momBox = document.getElementById("repMomSummaryText");
  const diffExp = data.total_expenses - mom.prev_total_expenses;
  const expDirection = diffExp >= 0 ? "increased" : "decreased";
  momBox.textContent =
    `Outflows ${expDirection} by ${Math.abs(mom.expense_change_pct).toFixed(1)}% ` +
    `(${reportCurrency}${formatMoney(Math.abs(diffExp))}) compared with ${mom.previous_month_name}. ` +
    `Previous period recorded ${reportCurrency}${formatMoney(mom.prev_total_income)} income and ` +
    `${reportCurrency}${formatMoney(mom.prev_total_expenses)} in spending.`;

  // Render Daily Spend Chart
  renderReportDailyChart(data.daily_spend);

  // Render Category Breakdown Chart
  renderReportCategoryChart(data.category_breakdown, data.total_expenses);

  // Render Category Table
  renderCategoryTable(data.category_breakdown, data.total_expenses, data.budgets);

  // Render Savings Goals Table
  renderGoalsTable(data.savings_goals);
}

// ---------------- Daily Spend Chart ----------------
function renderReportDailyChart(dailySpend) {
  const ctx = document.getElementById("reportDailyChart");
  if (!ctx) return;
  if (reportDailyChartInstance) reportDailyChartInstance.destroy();

  const labels = Object.keys(dailySpend || {});
  const values = Object.values(dailySpend || {});

  if (labels.length === 0) {
    reportDailyChartInstance = new Chart(ctx, {
      type: "line",
      data: {
        labels: ["No Daily Expenses"],
        datasets: [{ data: [0], borderColor: "rgba(148, 163, 184, 0.4)" }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
    return;
  }

  reportDailyChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels,
      datasets: [{
        label: "Daily Spend",
        data: values,
        borderColor: "#f43f5e",
        backgroundColor: "rgba(244, 63, 94, 0.15)",
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => ` Spend: ${reportCurrency}${formatMoney(item.raw)}`
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: "rgba(255, 255, 255, 0.05)" },
          ticks: { color: "var(--text-dim)", callback: (v) => `${reportCurrency}${v}` }
        },
        x: {
          grid: { display: false },
          ticks: { color: "var(--text-muted)", maxRotation: 45 }
        }
      }
    }
  });
}

// ---------------- Category Donut Chart ----------------
function renderReportCategoryChart(catBreakdown, totalExp) {
  const ctx = document.getElementById("reportCategoryChart");
  if (!ctx) return;
  if (reportCategoryChartInstance) reportCategoryChartInstance.destroy();

  const labels = Object.keys(catBreakdown || {});
  const values = Object.values(catBreakdown || {});

  if (labels.length === 0) {
    reportCategoryChartInstance = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["No Outflows"],
        datasets: [{ data: [1], backgroundColor: ["rgba(148, 163, 184, 0.2)"] }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
    return;
  }

  const palette = [
    "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
    "#06b6d4", "#ec4899", "#84cc16", "#14b8a6", "#64748b"
  ];

  reportCategoryChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: palette.slice(0, labels.length),
        borderWidth: 2,
        borderColor: "rgba(17, 24, 39, 0.8)"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "right", labels: { boxWidth: 12, color: "var(--text-muted)" } },
        tooltip: {
          callbacks: {
            label: (item) => {
              const val = item.raw || 0;
              const pct = totalExp > 0 ? ((val / totalExp) * 100).toFixed(1) : 0;
              return ` ${item.label}: ${reportCurrency}${formatMoney(val)} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

// ---------------- Category Table ----------------
function renderCategoryTable(catBreakdown, totalExp, budgets) {
  const tbody = document.getElementById("reportCategoryTableBody");
  if (!tbody) return;

  const entries = Object.entries(catBreakdown || {});
  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim); padding: 1.5rem;">No expenditures recorded for this period.</td></tr>`;
    return;
  }

  // Sort descending by amount
  entries.sort((a, b) => b[1] - a[1]);

  const budgetMap = {};
  (budgets || []).forEach(b => {
    budgetMap[b.category] = b;
  });

  tbody.innerHTML = entries.map(([cat, amt]) => {
    const sharePct = totalExp > 0 ? ((amt / totalExp) * 100).toFixed(1) : "0.0";
    const b = budgetMap[cat];
    let budgetText = "—";
    let statusBadge = `<span class="badge badge-info">Unbudgeted</span>`;

    if (b) {
      budgetText = `${reportCurrency}${formatMoney(b.amount)}`;
      statusBadge = `<span class="badge ${b.badge_class}"><span class="badge-dot"></span>${b.status_label}</span>`;
    }

    return `
      <tr>
        <td style="font-weight: 600;">${escapeHtml(cat)}</td>
        <td style="text-align: right; font-weight: 700; color: var(--color-expense);" class="amount">
          ${reportCurrency}${formatMoney(amt)}
        </td>
        <td style="text-align: right; color: var(--text-muted);">${sharePct}%</td>
        <td>${budgetText}</td>
        <td>${statusBadge}</td>
      </tr>
    `;
  }).join("");
}

// ---------------- Savings Goals Table ----------------
function renderGoalsTable(goals) {
  const tbody = document.getElementById("reportGoalsTableBody");
  if (!tbody) return;

  if (!goals || goals.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim); padding: 1.5rem;">No active savings goals found.</td></tr>`;
    return;
  }

  tbody.innerHTML = goals.map(g => {
    const isCompleted = g.progress >= 100;
    const reqText = isCompleted
      ? `<span style="color: var(--color-success); font-weight: 600;">Funded!</span>`
      : (g.monthly_required ? `${reportCurrency}${formatMoney(g.monthly_required)}/mo` : "—");

    return `
      <tr>
        <td style="font-weight: 600;">${escapeHtml(g.name)}</td>
        <td style="color: var(--text-muted); font-size: 0.85rem;">${g.target_date || "—"}</td>
        <td style="text-align: right; font-weight: 600;" class="amount">
          ${reportCurrency}${formatMoney(g.current_amount)} / ${reportCurrency}${formatMoney(g.target_amount)}
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div class="progress-wrap" style="flex: 1; height: 8px;">
              <div class="progress-bar ${isCompleted ? 'progress-bar-success' : 'progress-bar-warning'}" style="width: ${g.progress}%;"></div>
            </div>
            <span style="font-size: 0.75rem; font-weight: 600; min-width: 45px;">${g.progress.toFixed(0)}%</span>
          </div>
        </td>
        <td style="text-align: right; font-weight: 600;">${reqText}</td>
      </tr>
    `;
  }).join("");
}

function formatMoney(num) {
  return Number(num || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(text) {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
