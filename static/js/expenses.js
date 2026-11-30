/**
 * expenses.js
 * Comprehensive Expense Tracking CRUD, Multi-parameter Filtering, and Sorting.
 */

let allExpenses = [];
let expenseCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  // Set current month filter as default
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const filterInput = document.getElementById("expenseMonthFilter");
  if (filterInput) filterInput.value = ym;

  fetchExpenses();
});

async function fetchExpenses() {
  const month = document.getElementById("expenseMonthFilter").value;
  const category = document.getElementById("expenseCategoryFilter").value;
  const search = document.getElementById("expenseSearchInput").value;
  const sortVal = document.getElementById("expenseSortBy").value; // e.g., 'date-desc'

  const [sortBy, sortOrder] = sortVal.split("-");

  const params = new URLSearchParams();
  if (month) params.append("month", month);
  if (category) params.append("category", category);
  if (search) params.append("search", search);
  if (sortBy) params.append("sort_by", sortBy);
  if (sortOrder) params.append("sort_order", sortOrder);

  try {
    const res = await fetch(`/api/expenses?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to fetch expenses");
    const data = await res.json();
    allExpenses = data.expenses || [];
    renderExpensesTable(allExpenses, data.total_amount, data.count);
  } catch (err) {
    console.error("Expense fetch error:", err);
    showToast("Error loading expenses", "error");
  }
}

function handleExpenseFilter() {
  fetchExpenses();
}

function resetExpenseFilters() {
  document.getElementById("expenseSearchInput").value = "";
  document.getElementById("expenseCategoryFilter").value = "";
  document.getElementById("expenseSortBy").value = "date-desc";
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  document.getElementById("expenseMonthFilter").value = ym;
  fetchExpenses();
}

function renderExpensesTable(expenses, totalAmount, count) {
  const tbody = document.getElementById("expensesTableBody");
  const totalElem = document.getElementById("filteredExpenseTotal");
  const countElem = document.getElementById("expenseCountSubtitle");

  if (totalElem) {
    totalElem.textContent = `${expenseCurrency}${formatMoney(totalAmount)}`;
  }
  if (countElem) {
    countElem.textContent = `${count} transaction${count === 1 ? "" : "s"}`;
  }

  if (!expenses || expenses.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty-state">
            <div class="empty-state-icon">🧾</div>
            <h3>No Expenses Recorded</h3>
            <p>No matching expenses found for this selection. Record a new expense to get started.</p>
            <button class="btn btn-sm btn-primary" onclick="openExpenseModal()">+ Add Expense</button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = expenses.map(exp => {
    return `
      <tr>
        <td style="color: var(--text-muted); font-size: 0.85rem;">${exp.date}</td>
        <td style="font-weight: 600;">
          <span class="badge badge-info" style="font-size: 0.78rem;">${escapeHtml(exp.category)}</span>
        </td>
        <td>
          <div style="font-weight: 500;">${escapeHtml(exp.description || "—")}</div>
        </td>
        <td style="color: var(--text-dim); font-size: 0.82rem;">${escapeHtml(exp.payment_method)}</td>
        <td style="text-align: right; font-weight: 700; color: var(--color-expense);" class="amount">
          -${expenseCurrency}${formatMoney(exp.amount)}
        </td>
        <td style="text-align: center;">
          <div style="display: inline-flex; gap: 0.35rem;">
            <button class="btn-icon btn-secondary" title="Edit" onclick="editExpense(${exp.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button class="btn-icon btn-danger" title="Delete" onclick="confirmDeleteExpense(${exp.id}, '${escapeHtml(exp.category)}', ${exp.amount})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function openExpenseModal() {
  document.getElementById("expenseForm").reset();
  document.getElementById("expenseEditId").value = "";
  document.getElementById("expenseModalTitle").textContent = "Record Expense";
  document.getElementById("exp_date").value = new Date().toISOString().split("T")[0];
  document.getElementById("expenseModal").classList.add("active");
}

function closeExpenseModal() {
  document.getElementById("expenseModal").classList.remove("active");
}

function editExpense(id) {
  const exp = allExpenses.find(e => e.id === id);
  if (!exp) return;

  document.getElementById("expenseEditId").value = exp.id;
  document.getElementById("expenseModalTitle").textContent = "Edit Expense";
  document.getElementById("exp_amount").value = exp.amount;
  document.getElementById("exp_category").value = exp.category;
  document.getElementById("exp_payment").value = exp.payment_method;
  document.getElementById("exp_date").value = exp.date;
  document.getElementById("exp_description").value = exp.description || "";

  document.getElementById("expenseModal").classList.add("active");
}

async function handleExpenseSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("expenseEditId").value;
  const isEdit = Boolean(id);
  const btn = document.getElementById("exp_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    amount: parseFloat(document.getElementById("exp_amount").value),
    category: document.getElementById("exp_category").value,
    payment_method: document.getElementById("exp_payment").value,
    date: document.getElementById("exp_date").value,
    description: document.getElementById("exp_description").value.trim()
  };

  try {
    const url = isEdit ? `/api/expenses/${id}` : "/api/expenses";
    const method = isEdit ? "PUT" : "POST";

    const res = await fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok) {
      showToast(result.message || "Expense saved!", "success");
      closeExpenseModal();
      fetchExpenses();
    } else {
      showToast(result.error || "Failed to save expense", "error");
    }
  } catch (err) {
    showToast("Network error while saving expense", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Expense";
  }
}

function confirmDeleteExpense(id, category, amount) {
  openConfirmModal(
    "Delete Expense Entry",
    `Are you sure you want to permanently delete this ${category} expense of ${expenseCurrency}${formatMoney(amount)}?`,
    async () => {
      try {
        const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
        if (res.ok) {
          showToast("Expense entry deleted", "success");
          fetchExpenses();
        } else {
          showToast("Failed to delete expense", "error");
        }
      } catch (err) {
        showToast("Error deleting expense", "error");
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
