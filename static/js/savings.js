/**
 * savings.js
 * Savings Goals Tracking, Monthly Contribution Pace, Deposits, and CRUD.
 */

let allGoals = [];
let savingsCurrency = "₹";

document.addEventListener("DOMContentLoaded", () => {
  fetchSavingsGoals();
});

async function fetchSavingsGoals() {
  try {
    const res = await fetch("/api/savings-goals");
    if (!res.ok) throw new Error("Failed to load savings goals");
    const data = await res.json();
    allGoals = data.goals || [];
    renderGoals(data);
  } catch (err) {
    console.error("Goals fetch error:", err);
    showToast("Error loading savings goals", "error");
  }
}

function renderGoals(data) {
  // Update Overview Metrics
  document.getElementById("overviewTotalGoalSaved").textContent = `${savingsCurrency}${formatMoney(data.total_saved)}`;
  document.getElementById("overviewTotalGoalTarget").textContent = `${savingsCurrency}${formatMoney(data.total_target)}`;
  document.getElementById("overviewOverallGoalProgress").textContent = `${data.overall_progress.toFixed(1)}%`;
  document.getElementById("activeGoalsCount").textContent = `${allGoals.length} goal${allGoals.length === 1 ? "" : "s"} tracked`;

  const container = document.getElementById("savingsGoalsContainer");
  if (!container) return;

  if (allGoals.length === 0) {
    container.innerHTML = `
      <div class="card" style="grid-column: 1 / -1;">
        <div class="empty-state">
          <div class="empty-state-icon">🏆</div>
          <h3>No Savings Goals Created</h3>
          <p>Create dedicated goals (such as an Emergency Fund or Travel Fund) to stay motivated and track your saving pace.</p>
          <button class="btn btn-primary btn-sm" onclick="openSavingsGoalModal()">+ Create Savings Goal</button>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = allGoals.map(g => {
    const isCompleted = g.progress >= 100;
    const badgeClass = isCompleted ? "badge-success" : (g.progress >= 50 ? "badge-info" : "badge-warning");
    const badgeText = isCompleted ? "Achieved! 🎉" : `${g.progress.toFixed(1)}% Reached`;

    let paceInfo = "";
    if (isCompleted) {
      paceInfo = `<div style="font-size: 0.8rem; color: var(--color-success); font-weight: 600;">Goal Successfully Funded!</div>`;
    } else if (g.monthly_required !== null && g.monthly_required !== undefined) {
      paceInfo = `
        <div style="font-size: 0.8rem; color: var(--text-muted);">
          Est. Required: <strong style="color: var(--primary);">${savingsCurrency}${formatMoney(g.monthly_required)}/month</strong>
        </div>
      `;
    } else {
      paceInfo = `<div style="font-size: 0.8rem; color: var(--text-dim);">No target date specified</div>`;
    }

    return `
      <div class="card" style="display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <div class="card-header" style="margin-bottom: 0.75rem;">
            <div>
              <div class="card-title">${escapeHtml(g.name)}</div>
              <div class="card-subtitle">${escapeHtml(g.description || "Milestone Target")}</div>
            </div>
            <span class="badge ${badgeClass}">${badgeText}</span>
          </div>

          <div style="margin-bottom: 1.25rem;">
            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.35rem;">
              <span style="font-size: 1.35rem; font-weight: 800; color: var(--text-main);" class="amount">
                ${savingsCurrency}${formatMoney(g.current_amount)}
              </span>
              <span style="font-size: 0.85rem; color: var(--text-dim);">
                of ${savingsCurrency}${formatMoney(g.target_amount)}
              </span>
            </div>

            <div class="progress-wrap" style="height: 10px; margin-bottom: 0.5rem;">
              <div class="progress-bar ${isCompleted ? 'progress-bar-success' : 'progress-bar-warning'}" style="width: ${g.progress}%;"></div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 0.5rem;">
              ${paceInfo}
              <div style="font-size: 0.78rem; color: var(--text-dim);">
                ${g.target_date ? `Due: ${g.target_date}` : "No deadline"}
              </div>
            </div>

            ${!isCompleted ? `
              <div style="font-size: 0.78rem; color: var(--text-dim); margin-top: 0.35rem;">
                Remaining: <strong>${savingsCurrency}${formatMoney(g.remaining_amount)}</strong>
              </div>
            ` : ""}
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-subtle); padding-top: 0.85rem; margin-top: 0.5rem;">
          <button class="btn btn-sm btn-primary" onclick="openDepositModal(${g.id}, '${escapeHtml(g.name)}')">
            + Contribute
          </button>
          <div style="display: flex; gap: 0.35rem;">
            <button class="btn-icon btn-secondary" title="Edit" onclick="editSavingsGoal(${g.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button class="btn-icon btn-danger" title="Delete" onclick="confirmDeleteSavingsGoal(${g.id}, '${escapeHtml(g.name)}')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function openSavingsGoalModal() {
  document.getElementById("savingsGoalForm").reset();
  document.getElementById("goalEditId").value = "";
  document.getElementById("savingsGoalModalTitle").textContent = "Create Savings Goal";
  document.getElementById("savingsGoalModal").classList.add("active");
}

function closeSavingsGoalModal() {
  document.getElementById("savingsGoalModal").classList.remove("active");
}

function editSavingsGoal(id) {
  const goal = allGoals.find(g => g.id === id);
  if (!goal) return;

  document.getElementById("goalEditId").value = goal.id;
  document.getElementById("savingsGoalModalTitle").textContent = "Edit Savings Goal";
  document.getElementById("g_name").value = goal.name;
  document.getElementById("g_target").value = goal.target_amount;
  document.getElementById("g_current").value = goal.current_amount;
  document.getElementById("g_target_date").value = goal.target_date || "";
  document.getElementById("g_description").value = goal.description || "";

  document.getElementById("savingsGoalModal").classList.add("active");
}

async function handleSavingsGoalSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("goalEditId").value;
  const isEdit = Boolean(id);
  const btn = document.getElementById("g_submit_btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    name: document.getElementById("g_name").value.trim(),
    target_amount: parseFloat(document.getElementById("g_target").value),
    current_amount: parseFloat(document.getElementById("g_current").value || 0),
    target_date: document.getElementById("g_target_date").value || null,
    description: document.getElementById("g_description").value.trim()
  };

  try {
    const url = isEdit ? `/api/savings-goals/${id}` : "/api/savings-goals";
    const method = isEdit ? "PUT" : "POST";

    const res = await fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok) {
      showToast(result.message || "Goal saved!", "success");
      closeSavingsGoalModal();
      fetchSavingsGoals();
    } else {
      showToast(result.error || "Failed to save goal", "error");
    }
  } catch (err) {
    showToast("Network error while saving savings goal", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Goal";
  }
}

// Deposit Modal
function openDepositModal(id, name) {
  document.getElementById("depositGoalId").value = id;
  document.getElementById("depositGoalName").textContent = name;
  document.getElementById("deposit_amount").value = "";
  document.getElementById("depositGoalModal").classList.add("active");
}

function closeDepositGoalModal() {
  document.getElementById("depositGoalModal").classList.remove("active");
}

async function handleDepositSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("depositGoalId").value;
  const btn = document.getElementById("deposit_submit_btn");
  btn.disabled = true;
  btn.textContent = "Depositing...";

  const amount = parseFloat(document.getElementById("deposit_amount").value);

  try {
    const res = await fetch(`/api/savings-goals/${id}/deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount })
    });
    const result = await res.json();

    if (res.ok) {
      showToast(result.message || "Deposit added!", "success");
      closeDepositGoalModal();
      fetchSavingsGoals();
    } else {
      showToast(result.error || "Failed to deposit", "error");
    }
  } catch (err) {
    showToast("Network error while making deposit", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Add Deposit";
  }
}

function confirmDeleteSavingsGoal(id, name) {
  openConfirmModal(
    "Delete Savings Goal",
    `Are you sure you want to permanently delete '${name}'?`,
    async () => {
      try {
        const res = await fetch(`/api/savings-goals/${id}`, { method: "DELETE" });
        if (res.ok) {
          showToast("Savings goal deleted", "success");
          fetchSavingsGoals();
        } else {
          showToast("Failed to delete goal", "error");
        }
      } catch (err) {
        showToast("Error deleting savings goal", "error");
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
