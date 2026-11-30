/**
 * budget.js
 * Monthly Category Budgeting, Real-time Utilization, Visual Alerts, and CRUD.
 */

let allBudgets = [];
let budgetCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const monthPicker = document.getElementById("budgetMonthPicker");
  if (monthPicker) monthPicker.value = ym;

  // Set default modal month
  const mSelect = document.getElementById("b_month");
  if (mSelect) mSelect.value = String(today.getMonth() + 1);

  fetchBudgets();
});

async function fetchBudgets() {
  const pickerVal = document.getElementById("budgetMonthPicker").value;
  let year = new Date().getFullYear();
  let month = new Date().getMonth() + 1;

  if (pickerVal) {
    const [y, m] = pickerVal.split("-");
    year = parseInt(y, 10);
    month = parseInt(m, 10);
  }

  try {
    const res = await fetch(`/api/budgets?year=${year}&month=${month}`);
    if (!res.ok) throw new Error("Failed to load budgets");
    const data = await res.json();
    allBudgets = data.budgets || [];
    renderBudgets(data);
  } catch (err) {
    console.error("Budget fetch error:", err);
    showToast("Error loading budgets", "error");
  }
}

function handleBudgetMonthChange() {
  fetchBudgets();
}

function renderBudgets(data) {
  // Update Overview Cards
  document.getElementById("overviewTotalBudget").textContent = `${budgetCurrency}${formatMoney(data.total_budgeted)}`;
  document.getElementById("overviewTotalSpent").textContent = `${budgetCurrency}${formatMoney(data.total_spent)}`;
  
  const remElem = document.getElementById("overviewTotalRemaining");
  remElem.textContent = `${budgetCurrency}${formatMoney(data.total_remaining)}`;
  if (data.total_remaining < 0) {
    remElem.style.color = "var(--color-danger)";
  } else {
    remElem.style.color = "var(--color-income)";
  }

  document.getElementById("overviewOverallUtil").textContent = `${data.overall_utilization.toFixed(1)}%`;
  document.getElementById("budgetCategoriesCount").textContent = `${allBudgets.length} categories budgeted`;

  const container = document.getElementById("budgetsContainer");
  if (!container) return;

  if (allBudgets.length === 0) {
    container.innerHTML = `
      <div class="card" style="grid-column: 1 / -1;">
        <div class="empty-state">
          <div class="empty-state-icon">🎯</div>
          <h3>No Budgets Set For This Month</h3>
          <p>Establish category spending limits (e.g. Food, Transport, Rent) to monitor utilization and avoid overspending.</p>
          <button class="btn btn-primary btn-sm" onclick="openBudgetModal()">+ Set Category Budget</button>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = allBudgets.map(b => {
    let barClass = "progress-bar-success";
    if (b.status === "warning") barClass = "progress-bar-warning";
    if (b.status === "over") barClass = "progress-bar-danger";

    const isOver = b.spent > b.amount;
    const diff = Math.abs(b.remaining);
    const remLabel = isOver ? `Over by ${budgetCurrency}${formatMoney(diff)}` : `${budgetCurrency}${formatMoney(diff)} left`;
    const remColor = isOver ? "var(--color-danger)" : "var(--text-muted)";

    return `
      <div class="card" style="display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <div class="card-header" style="margin-bottom: 0.75rem;">
            <div>
              <div class="card-title">${escapeHtml(b.category)}</div>
              <div class="card-subtitle">Monthly Limit: ${budgetCurrency}${formatMoney(b.amount)}</div>
            </div>
            <span class="badge ${b.badge_class}">
              <span class="badge-dot"></span>${b.status_label}
            </span>
          </div>

          <div style="margin-bottom: 1rem;">
            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.4rem;">
              <span style="font-size: 1.25rem; font-weight: 800;" class="amount">${budgetCurrency}${formatMoney(b.spent)}</span>
              <span style="font-size: 0.8rem; font-weight: 600; color: ${remColor};">${remLabel}</span>
            </div>
            <div class="progress-wrap" style="height: 10px;">
              <div class="progress-bar ${barClass}" style="width: ${Math.min(100, b.utilization)}%;"></div>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-dim); margin-top: 0.35rem;">
              <span>Utilization: ${b.utilization.toFixed(1)}%</span>
              <span>Target: &lt;100%</span>
            </div>
          </div>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 0.5rem; border-top: 1px solid var(--border-subtle); padding-top: 0.75rem; margin-top: 0.5rem;">
          <button class="btn btn-sm btn-secondary" onclick="editBudget('${escapeHtml(b.category)}', ${b.amount})">
            Edit Limit
          </button>
          <button class="btn btn-sm btn-danger" onclick="confirmDeleteBudget(${b.id}, '${escapeHtml(b.category)}')">
            Delete
          </button>
        </div>
      </div>
    `;
  }).join("");
}

function openBudgetModal() {
  document.getElementById("budgetForm").reset();
  document.getElementById("budgetModalTitle").textContent = "Set Category Budget";

  const pickerVal = document.getElementById("budgetMonthPicker").value;
  if (pickerVal) {
    const [y, m] = pickerVal.split("-");
    document.getElementById("b_year").value = y;
    document.getElementById("b_month").value = String(parseInt(m, 10));
  }

  document.getElementById("budgetModal").classList.add("active");
}

function closeBudgetModal() {
  document.getElementById("budgetModal").classList.remove("active");
}

function editBudget(category, amount) {
  openBudgetModal();
  document.getElementById("budgetModalTitle").textContent = `Update Budget for ${category}`;
  document.getElementById("b_category").value = category;
  document.getElementById("b_amount").value = amount;
}

async function handleBudgetSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("b_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    category: document.getElementById("b_category").value,
    amount: parseFloat(document.getElementById("b_amount").value),
    month: parseInt(document.getElementById("b_month").value, 10),
    year: parseInt(document.getElementById("b_year").value, 10)
  };

  try {
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok) {
      showToast(result.message || "Budget saved!", "success");
      closeBudgetModal();
      fetchBudgets();
    } else {
      showToast(result.error || "Failed to save budget", "error");
    }
  } catch (err) {
    showToast("Network error while saving budget", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Budget";
  }
}

function confirmDeleteBudget(id, category) {
  openConfirmModal(
    "Delete Category Budget",
    `Are you sure you want to delete the budget limit for '${category}'?`,
    async () => {
      try {
        const res = await fetch(`/api/budgets/${id}`, { method: "DELETE" });
        if (res.ok) {
          showToast("Budget limit removed", "success");
          fetchBudgets();
        } else {
          showToast("Failed to delete budget", "error");
        }
      } catch (err) {
        showToast("Error deleting budget", "error");
      }
    }
  );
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
