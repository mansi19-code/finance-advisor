/**
 * dashboard.js
 * Handles Dashboard data loading, Chart.js rendering, and quick transaction modals.
 */

let categoryChartInstance = null;
let incomeVsExpenseChartInstance = null;
let trendChartInstance = null;
let budgetVsActualChartInstance = null;
let globalCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  // Set default dates for modals
  const todayStr = new Date().toISOString().split("T")[0];
  const qeDate = document.getElementById("qe_date");
  const qiDate = document.getElementById("qi_date");
  if (qeDate) qeDate.value = todayStr;
  if (qiDate) qiDate.value = todayStr;

  loadDashboardData();
});

async function loadDashboardData() {
  try {
    const res = await fetch("/api/dashboard");
    if (!res.ok) throw new Error("Failed to load dashboard data");
    const data = await res.json();
    renderDashboard(data);
  } catch (err) {
    console.error("Dashboard load error:", err);
    showToast("Error loading dashboard metrics", "error");
  }
}

function renderDashboard(data) {
  const summary = data.summary;
  globalCurrency = summary.currency || "₹";

  // 1. Metric Cards
  document.getElementById("cardTotalIncome").textContent = `${globalCurrency}${formatMoney(summary.total_income)}`;
  document.getElementById("cardTotalExpenses").textContent = `${globalCurrency}${formatMoney(summary.total_expenses)}`;
  
  const savingsElem = document.getElementById("cardCurrentSavings");
  savingsElem.textContent = `${globalCurrency}${formatMoney(summary.savings)}`;
  if (summary.savings < 0) {
    savingsElem.style.color = "var(--color-danger)";
  } else {
    savingsElem.style.color = "var(--color-income)";
  }

  document.getElementById("cardRemainingBudget").textContent = `${globalCurrency}${formatMoney(summary.total_budget_remaining)}`;
  document.getElementById("cardSavingsRate").textContent = `${summary.savings_rate.toFixed(1)}%`;

  // 2. AI Insight Banner
  const insightElem = document.getElementById("aiQuickInsightText");
  if (insightElem && data.quick_insight) {
    insightElem.textContent = data.quick_insight;
  }

  // 3. Render Charts
  renderCategoryBreakdown(data.charts.category_breakdown);
  renderIncomeVsExpense(data.charts.income_vs_expense);
  renderSpendingTrend(data.charts.monthly_trend);
  renderBudgetVsActual(data.charts.budget_vs_actual);

  // 4. Recent Activity
  renderRecentActivity(data.recent_activity);

  // 5. Quick Budget Health
  renderQuickBudgets(summary.budgets);
}

function formatMoney(num) {
  return Number(num || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// ---------------- Chart 1: Expense Breakdown ----------------
function renderCategoryBreakdown(chartData) {
  const ctx = document.getElementById("categoryBreakdownChart");
  if (!ctx) return;

  if (categoryChartInstance) categoryChartInstance.destroy();

  const labels = chartData.labels || [];
  const values = chartData.data || [];

  if (labels.length === 0 || values.every(v => v === 0)) {
    categoryChartInstance = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["No Expenses Recorded"],
        datasets: [{ data: [1], backgroundColor: ["rgba(148, 163, 184, 0.2)"], borderWidth: 0 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" }, tooltip: { enabled: false } }
      }
    });
    return;
  }

  const palette = [
    "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
    "#06b6d4", "#ec4899", "#84cc16", "#14b8a6", "#64748b"
  ];

  categoryChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: palette.slice(0, labels.length),
        borderWidth: 2,
        borderColor: "rgba(17, 24, 39, 0.8)",
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { boxWidth: 12, padding: 14, color: "var(--text-muted)", font: { size: 11 } }
        },
        tooltip: {
          callbacks: {
            label: (item) => {
              const total = values.reduce((a, b) => a + b, 0);
              const val = item.raw || 0;
              const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
              return ` ${item.label}: ${globalCurrency}${formatMoney(val)} (${pct}%)`;
            }
          }
        }
      },
      cutout: "68%"
    }
  });
}

// ---------------- Chart 2: Income vs Expense ----------------
function renderIncomeVsExpense(chartData) {
  const ctx = document.getElementById("incomeVsExpenseChart");
  if (!ctx) return;
  if (incomeVsExpenseChartInstance) incomeVsExpenseChartInstance.destroy();

  incomeVsExpenseChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: chartData.labels,
      datasets: [{
        data: chartData.data,
        backgroundColor: ["#10b981", "#f43f5e", "#06b6d4"],
        borderRadius: 8,
        barThickness: 38
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => ` ${globalCurrency}${formatMoney(item.raw)}`
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: "rgba(255, 255, 255, 0.05)" },
          ticks: {
            color: "var(--text-dim)",
            callback: (val) => `${globalCurrency}${val}`
          }
        },
        x: {
          grid: { display: false },
          ticks: { color: "var(--text-muted)" }
        }
      }
    }
  });
}

// ---------------- Chart 3: Monthly Spending Trend ----------------
function renderSpendingTrend(trendData) {
  const ctx = document.getElementById("spendingTrendChart");
  if (!ctx) return;
  if (trendChartInstance) trendChartInstance.destroy();

  trendChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: trendData.labels,
      datasets: [
        {
          label: "Income",
          data: trendData.incomes,
          borderColor: "#10b981",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5
        },
        {
          label: "Expenses",
          data: trendData.expenses,
          borderColor: "#f43f5e",
          backgroundColor: "rgba(244, 63, 94, 0.1)",
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
          labels: { color: "var(--text-muted)", boxWidth: 12 }
        },
        tooltip: {
          callbacks: {
            label: (item) => ` ${item.dataset.label}: ${globalCurrency}${formatMoney(item.raw)}`
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: "rgba(255, 255, 255, 0.05)" },
          ticks: {
            color: "var(--text-dim)",
            callback: (val) => `${globalCurrency}${val}`
          }
        },
        x: {
          grid: { display: false },
          ticks: { color: "var(--text-muted)" }
        }
      }
    }
  });
}

// ---------------- Chart 4: Budget vs Actual ----------------
function renderBudgetVsActual(bData) {
  const ctx = document.getElementById("budgetVsActualChart");
  if (!ctx) return;
  if (budgetVsActualChartInstance) budgetVsActualChartInstance.destroy();

  const labels = bData.labels || [];
  if (labels.length === 0) {
    budgetVsActualChartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: ["No Budgets Configured"],
        datasets: [{ data: [0], backgroundColor: "rgba(148, 163, 184, 0.2)" }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } }
      }
    });
    return;
  }

  budgetVsActualChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Budget Limit",
          data: bData.budgets,
          backgroundColor: "rgba(99, 102, 241, 0.6)",
          borderRadius: 6
        },
        {
          label: "Actual Spent",
          data: bData.actuals,
          backgroundColor: (ctx) => {
            const idx = ctx.dataIndex;
            const spent = bData.actuals[idx] || 0;
            const limit = bData.budgets[idx] || 0;
            return spent > limit ? "#ef4444" : "#10b981";
          },
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
          labels: { color: "var(--text-muted)", boxWidth: 12 }
        },
        tooltip: {
          callbacks: {
            label: (item) => ` ${item.dataset.label}: ${globalCurrency}${formatMoney(item.raw)}`
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: "rgba(255, 255, 255, 0.05)" },
          ticks: {
            color: "var(--text-dim)",
            callback: (val) => `${globalCurrency}${val}`
          }
        },
        x: {
          grid: { display: false },
          ticks: { color: "var(--text-muted)" }
        }
      }
    }
  });
}

// ---------------- Recent Activity ----------------
function renderRecentActivity(activities) {
  const tbody = document.getElementById("recentActivityBody");
  if (!tbody) return;

  if (!activities || activities.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--text-dim); padding: 2rem;">
          No transactions recorded yet. Click '+ Add Expense' or '+ Add Income' to begin.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = activities.map(item => {
    const isInc = item.type === "income";
    const sign = isInc ? "+" : "-";
    const color = isInc ? "var(--color-income)" : "var(--color-expense)";
    const badgeClass = isInc ? "badge-success" : "badge-danger";

    return `
      <tr>
        <td><span class="badge ${badgeClass}"><span class="badge-dot"></span>${item.type.toUpperCase()}</span></td>
        <td>
          <div style="font-weight: 600;">${escapeHtml(item.title)}</div>
          <div style="font-size: 0.75rem; color: var(--text-dim);">${escapeHtml(item.subtitle)}</div>
        </td>
        <td style="color: var(--text-muted); font-size: 0.82rem;">${item.date}</td>
        <td style="text-align: right; font-weight: 700; color: ${color};" class="amount">
          ${sign}${globalCurrency}${formatMoney(item.amount)}
        </td>
      </tr>
    `;
  }).join("");
}

// ---------------- Category Budgets List ----------------
function renderQuickBudgets(budgets) {
  const container = document.getElementById("quickBudgetList");
  if (!container) return;

  if (!budgets || budgets.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 1.5rem 0;">
        No budgets set for this month.<br>
        <a href="/budget" style="color: var(--primary); font-size: 0.85rem; font-weight: 600;">+ Set category budgets</a>
      </div>
    `;
    return;
  }

  container.innerHTML = budgets.map(b => {
    let barClass = "progress-bar-success";
    if (b.status === "warning") barClass = "progress-bar-warning";
    if (b.status === "over") barClass = "progress-bar-danger";

    return `
      <div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem; font-size: 0.85rem;">
          <span style="font-weight: 600;">${escapeHtml(b.category)}</span>
          <span>
            <strong>${globalCurrency}${formatMoney(b.spent)}</strong> / ${globalCurrency}${formatMoney(b.amount)}
            <span class="badge ${b.badge_class}" style="margin-left: 0.4rem;">${b.status_label}</span>
          </span>
        </div>
        <div class="progress-wrap">
          <div class="progress-bar ${barClass}" style="width: ${Math.min(100, b.utilization)}%;"></div>
        </div>
      </div>
    `;
  }).join("");
}

// ---------------- Modal Controls ----------------
function openQuickExpenseModal() {
  document.getElementById("quickExpenseModal").classList.add("active");
}
function closeQuickExpenseModal() {
  document.getElementById("quickExpenseModal").classList.remove("active");
}

function openQuickIncomeModal() {
  document.getElementById("quickIncomeModal").classList.add("active");
}
function closeQuickIncomeModal() {
  document.getElementById("quickIncomeModal").classList.remove("active");
}

async function handleQuickExpenseSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("qe_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    amount: parseFloat(document.getElementById("qe_amount").value),
    category: document.getElementById("qe_category").value,
    payment_method: document.getElementById("qe_payment").value,
    date: document.getElementById("qe_date").value,
    description: document.getElementById("qe_description").value
  };

  try {
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (res.ok) {
      showToast("Expense recorded successfully!", "success");
      closeQuickExpenseModal();
      document.getElementById("quickExpenseForm").reset();
      document.getElementById("qe_date").value = new Date().toISOString().split("T")[0];
      loadDashboardData();
    } else {
      showToast(result.error || "Failed to record expense", "error");
    }
  } catch (err) {
    showToast("Network error saving expense", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Expense";
  }
}

async function handleQuickIncomeSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("qi_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    amount: parseFloat(document.getElementById("qi_amount").value),
    source: document.getElementById("qi_source").value,
    income_type: document.getElementById("qi_type").value,
    date: document.getElementById("qi_date").value,
    description: document.getElementById("qi_description").value
  };

  try {
    const res = await fetch("/api/income", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (res.ok) {
      showToast("Income recorded successfully!", "success");
      closeQuickIncomeModal();
      document.getElementById("quickIncomeForm").reset();
      document.getElementById("qi_date").value = new Date().toISOString().split("T")[0];
      loadDashboardData();
    } else {
      showToast(result.error || "Failed to record income", "error");
    }
  } catch (err) {
    showToast("Network error saving income", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Income";
  }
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
