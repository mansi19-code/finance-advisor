/**
 * income.js
 * Comprehensive Income Management CRUD, Filtering, and Search.
 */

let allIncomes = [];
let incomeCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  // Set current month filter as default
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const filterInput = document.getElementById("incomeMonthFilter");
  if (filterInput) filterInput.value = ym;

  fetchIncomes();
});

async function fetchIncomes() {
  const month = document.getElementById("incomeMonthFilter").value;
  const type = document.getElementById("incomeTypeFilter").value;
  const search = document.getElementById("incomeSearchInput").value;

  const params = new URLSearchParams();
  if (month) params.append("month", month);
  if (type) params.append("type", type);
  if (search) params.append("search", search);

  try {
    const res = await fetch(`/api/income?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to fetch incomes");
    const data = await res.json();
    allIncomes = data.incomes || [];
    renderIncomeTable(allIncomes, data.total_amount, data.count);
  } catch (err) {
    console.error("Income fetch error:", err);
    showToast("Error loading income records", "error");
  }
}

function handleIncomeFilter() {
  fetchIncomes();
}

function resetIncomeFilters() {
  document.getElementById("incomeSearchInput").value = "";
  document.getElementById("incomeTypeFilter").value = "";
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  document.getElementById("incomeMonthFilter").value = ym;
  fetchIncomes();
}

function renderIncomeTable(incomes, totalAmount, count) {
  const tbody = document.getElementById("incomeTableBody");
  const totalElem = document.getElementById("filteredIncomeTotal");
  const countElem = document.getElementById("incomeCountSubtitle");

  if (totalElem) {
    totalElem.textContent = `${incomeCurrency}${formatMoney(totalAmount)}`;
  }
  if (countElem) {
    countElem.textContent = `${count} transaction${count === 1 ? "" : "s"}`;
  }

  if (!incomes || incomes.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty-state">
            <div class="empty-state-icon">💰</div>
            <h3>No Income Entries Found</h3>
            <p>Try clearing your filters or record a new income source.</p>
            <button class="btn btn-sm btn-primary" onclick="openIncomeModal()">+ Add Income</button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = incomes.map(inc => {
    return `
      <tr>
        <td style="color: var(--text-muted); font-size: 0.85rem;">${inc.date}</td>
        <td style="font-weight: 600;">${escapeHtml(inc.source)}</td>
        <td><span class="badge badge-info">${escapeHtml(inc.income_type)}</span></td>
        <td style="color: var(--text-muted); font-size: 0.85rem;">${escapeHtml(inc.description || "—")}</td>
        <td style="text-align: right; font-weight: 700; color: var(--color-income);" class="amount">
          +${incomeCurrency}${formatMoney(inc.amount)}
        </td>
        <td style="text-align: center;">
          <div style="display: inline-flex; gap: 0.35rem;">
            <button class="btn-icon btn-secondary" title="Edit" onclick="editIncome(${inc.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button class="btn-icon btn-danger" title="Delete" onclick="confirmDeleteIncome(${inc.id}, '${escapeHtml(inc.source)}')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function openIncomeModal() {
  document.getElementById("incomeForm").reset();
  document.getElementById("incomeEditId").value = "";
  document.getElementById("incomeModalTitle").textContent = "Record Income";
  document.getElementById("inc_date").value = new Date().toISOString().split("T")[0];
  document.getElementById("incomeModal").classList.add("active");
}

function closeIncomeModal() {
  document.getElementById("incomeModal").classList.remove("active");
}

function editIncome(id) {
  const inc = allIncomes.find(i => i.id === id);
  if (!inc) return;

  document.getElementById("incomeEditId").value = inc.id;
  document.getElementById("incomeModalTitle").textContent = "Edit Income Record";
  document.getElementById("inc_amount").value = inc.amount;
  document.getElementById("inc_source").value = inc.source;
  document.getElementById("inc_type").value = inc.income_type;
  document.getElementById("inc_date").value = inc.date;
  document.getElementById("inc_description").value = inc.description || "";

  document.getElementById("incomeModal").classList.add("active");
}

async function handleIncomeSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("incomeEditId").value;
  const isEdit = Boolean(id);
  const btn = document.getElementById("inc_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    amount: parseFloat(document.getElementById("inc_amount").value),
    source: document.getElementById("inc_source").value.trim(),
    income_type: document.getElementById("inc_type").value,
    date: document.getElementById("inc_date").value,
    description: document.getElementById("inc_description").value.trim()
  };

  try {
    const url = isEdit ? `/api/income/${id}` : "/api/income";
    const method = isEdit ? "PUT" : "POST";

    const res = await fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok) {
      showToast(result.message || "Income saved!", "success");
      closeIncomeModal();
      fetchIncomes();
    } else {
      showToast(result.error || "Failed to save income", "error");
    }
  } catch (err) {
    showToast("Network error while saving income", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Income";
  }
}

function confirmDeleteIncome(id, source) {
  openConfirmModal(
    "Delete Income Entry",
    `Are you sure you want to permanently delete the income entry for '${source}'?`,
    async () => {
      try {
        const res = await fetch(`/api/income/${id}`, { method: "DELETE" });
        if (res.ok) {
          showToast("Income entry deleted", "success");
          fetchIncomes();
        } else {
          showToast("Failed to delete income", "error");
        }
      } catch (err) {
        showToast("Error deleting income", "error");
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
