/**
 * advisor.js
 * Interactive AI Financial Advisor, Preset Queries, Gemini Query Handler, and Fallback Rendering.
 */

document.addEventListener("DOMContentLoaded", () => {
  // If user navigated with a query parameter in URL, automatically run it
  const urlParams = new URLSearchParams(window.location.search);
  const q = urlParams.get("q");
  if (q) {
    document.getElementById("advisorUserQuery").value = q;
    executeAdvisorQuery(q);
  }
});

function askPresetQuery(queryText) {
  document.getElementById("advisorUserQuery").value = queryText;
  executeAdvisorQuery(queryText);
}

function handleAdvisorQuery(e) {
  e.preventDefault();
  const query = document.getElementById("advisorUserQuery").value.trim();
  executeAdvisorQuery(query);
}

async function executeAdvisorQuery(userQuery) {
  const submitBtn = document.getElementById("advisorSubmitBtn");
  const loadingElem = document.getElementById("adviceLoading");
  const contentElem = document.getElementById("adviceContent");
  const initialElem = document.getElementById("adviceInitial");
  const statusBadge = document.getElementById("adviceStatusBadge");

  // Update UI to Loading State
  submitBtn.disabled = true;
  submitBtn.innerHTML = `
    <span class="spinner" style="width: 14px; height: 14px; border-width: 2px;"></span>
    Analyzing...
  `;
  if (initialElem) initialElem.style.display = "none";
  if (contentElem) contentElem.style.display = "none";
  if (loadingElem) loadingElem.style.display = "block";

  try {
    const res = await fetch("/api/ai/advice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: userQuery })
    });

    if (!res.ok) throw new Error("Advisor API failed to respond");
    const result = await res.json();

    renderAdvice(result);
  } catch (err) {
    console.error("AI Advisor error:", err);
    showToast("Failed to generate AI advice", "error");
    if (loadingElem) loadingElem.style.display = "none";
    if (initialElem) initialElem.style.display = "block";
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>
      </svg>
      Generate AI Advice
    `;
  }
}

function renderAdvice(data) {
  const loadingElem = document.getElementById("adviceLoading");
  const contentElem = document.getElementById("adviceContent");
  const statusBadge = document.getElementById("adviceStatusBadge");

  if (loadingElem) loadingElem.style.display = "none";
  if (contentElem) contentElem.style.display = "block";

  // Engine source tags
  const source = data.source || "Financial Engine";
  document.getElementById("adviceSourceSub").textContent = `Generated via ${source}`;
  document.getElementById("advisorSourceTag").textContent = source;

  if (statusBadge) {
    statusBadge.style.display = "inline-flex";
    statusBadge.textContent = source.includes("Gemini") ? "Live Gemini AI" : "Local Analytics";
    statusBadge.className = source.includes("Gemini") ? "badge badge-success" : "badge badge-info";
  }

  // Summary
  document.getElementById("adviceSummaryText").textContent = data.summary || "Summary generated.";

  // Insights / Observations
  const insightsList = document.getElementById("adviceInsightsList");
  const insights = data.insights || [];
  if (insights.length > 0) {
    insightsList.innerHTML = insights.map(i => `<li>${escapeHtml(i)}</li>`).join("");
  } else {
    insightsList.innerHTML = `<li>Financial patterns are currently balanced without anomalous shifts.</li>`;
  }

  // Recommendations
  const recsList = document.getElementById("adviceRecommendationsList");
  const recs = data.recommendations || [];
  if (recs.length > 0) {
    recsList.innerHTML = recs.map(r => `<li>${escapeHtml(r)}</li>`).join("");
  } else {
    recsList.innerHTML = `<li>Maintain consistent daily transaction logging.</li>`;
  }

  // Action Items
  const actionsList = document.getElementById("adviceActionItemsList");
  const actions = data.action_items || [];
  if (actions.length > 0) {
    actionsList.innerHTML = actions.map(a => `<li>${escapeHtml(a)}</li>`).join("");
  } else {
    actionsList.innerHTML = `<li>Review your monthly budget targets next week.</li>`;
  }

  // Disclaimer
  if (data.disclaimer) {
    document.getElementById("adviceDisclaimer").textContent = data.disclaimer;
  }

  // Scroll smoothly to advice card
  document.getElementById("adviceResultCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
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
