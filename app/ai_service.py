import os
import json
import logging
from typing import Dict, Any, Optional, List
import requests

logger = logging.getLogger(__name__)

DISCLAIMER_TEXT = (
    "Disclaimer: This guidance is informational and educational only. It is not professional, "
    "legal, or certified investment advice."
)


def get_gemini_api_key() -> str:
    """Retrieve Gemini API key from environment."""
    return os.getenv("GEMINI_API_KEY", "").strip()


def build_financial_context(financial_data: Dict[str, Any]) -> str:
    """
    Format user's real financial data into a clean, structured context string
    for the AI model.
    """
    currency = financial_data.get("currency", "₹")
    month_name = financial_data.get("month_name", "Current Month")
    year = financial_data.get("year", "")
    
    total_income = financial_data.get("total_income", 0.0)
    total_expenses = financial_data.get("total_expenses", 0.0)
    savings = financial_data.get("savings", 0.0)
    savings_rate = financial_data.get("savings_rate", 0.0)
    
    category_expenses = financial_data.get("category_expenses", {})
    budgets = financial_data.get("budgets", [])
    savings_goals = financial_data.get("savings_goals", [])
    previous_month = financial_data.get("previous_month", {})

    context_lines = [
        f"FINANCIAL PROFILE ({month_name} {year}):",
        f"- Currency: {currency}",
        f"- Total Monthly Income: {currency}{total_income:,.2f}",
        f"- Total Monthly Expenses: {currency}{total_expenses:,.2f}",
        f"- Current Net Savings: {currency}{savings:,.2f}",
        f"- Savings Rate: {savings_rate:.1f}%",
        "",
        "EXPENSES BY CATEGORY:"
    ]

    if category_expenses:
        for cat, amt in category_expenses.items():
            pct = (amt / total_expenses * 100) if total_expenses > 0 else 0
            context_lines.append(f"  • {cat}: {currency}{amt:,.2f} ({pct:.1f}% of total spend)")
    else:
        context_lines.append("  • No expenses recorded yet for this period.")

    context_lines.append("")
    context_lines.append("BUDGET STATUS:")
    if budgets:
        for b in budgets:
            cat = b.get("category", "General")
            limit = b.get("amount", 0.0)
            spent = b.get("spent", 0.0)
            remaining = b.get("remaining", limit - spent)
            util = b.get("utilization", 0.0)
            status_text = "OVER BUDGET" if util > 100 else ("NEAR LIMIT" if util >= 75 else "HEALTHY")
            context_lines.append(
                f"  • {cat}: Spent {currency}{spent:,.2f} of {currency}{limit:,.2f} "
                f"({util:.1f}% utilized - {status_text}, Remaining: {currency}{remaining:,.2f})"
            )
    else:
        context_lines.append("  • No category budgets configured yet.")

    context_lines.append("")
    context_lines.append("SAVINGS GOALS:")
    if savings_goals:
        for g in savings_goals:
            name = g.get("name", "Goal")
            target = g.get("target_amount", 0.0)
            curr = g.get("current_amount", 0.0)
            prog = g.get("progress", 0.0)
            target_date = g.get("target_date") or "No deadline"
            req_monthly = g.get("monthly_required")
            req_text = f", Est. Required/mo: {currency}{req_monthly:,.2f}" if req_monthly is not None else ""
            context_lines.append(
                f"  • {name}: Saved {currency}{curr:,.2f} / {currency}{target:,.2f} "
                f"({prog:.1f}% reached, Target Date: {target_date}{req_text})"
            )
    else:
        context_lines.append("  • No active savings goals set.")

    if previous_month:
        context_lines.append("")
        context_lines.append("PREVIOUS MONTH COMPARISON:")
        prev_inc = previous_month.get("total_income", 0.0)
        prev_exp = previous_month.get("total_expenses", 0.0)
        context_lines.append(f"  • Prev Income: {currency}{prev_inc:,.2f}")
        context_lines.append(f"  • Prev Expenses: {currency}{prev_exp:,.2f}")
        if prev_exp > 0 and total_expenses > 0:
            diff_pct = ((total_expenses - prev_exp) / prev_exp) * 100
            trend_word = "increased" if diff_pct > 0 else "decreased"
            context_lines.append(f"  • MoM Expense Shift: {trend_word} by {abs(diff_pct):.1f}%")

    return "\n".join(context_lines)


def generate_fallback_quick_insight(financial_data: Dict[str, Any]) -> str:
    """
    Generate an intelligent, data-driven quick insight when Gemini is offline
    or for instant dashboard loading without API latency.
    """
    total_income = financial_data.get("total_income", 0.0)
    total_expenses = financial_data.get("total_expenses", 0.0)
    currency = financial_data.get("currency", "₹")
    category_expenses = financial_data.get("category_expenses", {})
    budgets = financial_data.get("budgets", [])
    previous_month = financial_data.get("previous_month", {})

    # Case 1: Insufficient data
    if total_income == 0 and total_expenses == 0:
        return "Welcome! Add your monthly income and track your first few expenses to unlock personalized AI financial insights."

    # Case 2: Check for over-budget categories
    over_budgets = [b for b in budgets if b.get("utilization", 0) > 100]
    if over_budgets:
        worst = max(over_budgets, key=lambda b: b.get("utilization", 0))
        cat = worst.get("category")
        spent = worst.get("spent", 0)
        limit = worst.get("amount", 0)
        return (
            f"Alert: You have exceeded your {cat} budget by {currency}{spent - limit:,.2f} "
            f"({worst.get('utilization', 0):.0f}% spent). Consider pausing non-essential {cat.lower()} purchases."
        )

    # Case 3: MoM trend if available
    prev_exp = previous_month.get("total_expenses", 0.0)
    if prev_exp > 0 and total_expenses > 0:
        diff_pct = ((total_expenses - prev_exp) / prev_exp) * 100
        if diff_pct > 15:
            # Find largest category
            top_cat = max(category_expenses.items(), key=lambda x: x[1])[0] if category_expenses else "general"
            return (
                f"Your total spending increased by {diff_pct:.0f}% compared to last month, driven mainly by "
                f"{top_cat}. Review your recent transactions to keep spending on track."
            )
        elif diff_pct < -10:
            return (
                f"Great progress! Your spending is down {abs(diff_pct):.0f}% compared to last month. "
                f"Consider allocating the extra surplus toward your savings goals."
            )

    # Case 4: Category concentration
    if category_expenses and total_expenses > 0:
        top_cat, top_amt = max(category_expenses.items(), key=lambda x: x[1])
        top_pct = (top_amt / total_expenses) * 100
        if top_pct >= 40:
            return (
                f"{top_cat} accounts for {top_pct:.0f}% of your total expenses ({currency}{top_amt:,.2f}). "
                f"Setting a tighter weekly cap for {top_cat.lower()} could boost your monthly savings rate."
            )

    # Case 5: Savings rate reflection
    savings_rate = financial_data.get("savings_rate", 0.0)
    if savings_rate >= 20:
        return (
            f"Excellent job! Your savings rate of {savings_rate:.1f}% exceeds the recommended 20% benchmark. "
            f"You are well-positioned to fund your financial goals."
        )
    elif savings_rate > 0:
        return (
            f"Your current savings rate is {savings_rate:.1f}%. Aiming for 20% by shaving 5-10% from discretionary "
            f"categories will accelerate your emergency fund."
        )
    else:
        return (
            "Your monthly expenses currently equal or exceed your income. "
            "Review your discretionary spending categories to eliminate any unnecessary subscriptions or purchases."
        )


def generate_fallback_advice(financial_data: Dict[str, Any], user_query: str = "") -> Dict[str, Any]:
    """
    Local rule-based financial analysis engine when Gemini API is unavailable.
    Provides rigorous, comprehensive analysis based entirely on actual user data.
    """
    currency = financial_data.get("currency", "₹")
    total_income = financial_data.get("total_income", 0.0)
    total_expenses = financial_data.get("total_expenses", 0.0)
    savings = financial_data.get("savings", 0.0)
    savings_rate = financial_data.get("savings_rate", 0.0)
    category_expenses = financial_data.get("category_expenses", {})
    budgets = financial_data.get("budgets", [])
    savings_goals = financial_data.get("savings_goals", [])
    previous_month = financial_data.get("previous_month", {})

    # Check for empty data
    if total_income == 0 and total_expenses == 0:
        return {
            "source": "Local Financial Engine (Fallback)",
            "summary": "Insufficient financial records found for this period.",
            "recommendations": [
                "Start by logging your fixed and variable income under Income Management.",
                "Record daily expenses with categories like Food, Transport, and Utilities.",
                "Set monthly budget limits for each category to activate real-time tracking.",
                "Create at least one savings goal (e.g., Emergency Fund) with a target date."
            ],
            "insights": [
                "Without income and expense records, financial pattern analysis cannot be generated."
            ],
            "action_items": [
                "Add your monthly salary or primary income source.",
                "Log your last 5 transactions to start seeing spending trends."
            ],
            "disclaimer": DISCLAIMER_TEXT
        }

    insights: List[str] = []
    recommendations: List[str] = []
    action_items: List[str] = []

    # 1. Savings Rate Analysis (50/30/20 Rule)
    if total_income > 0:
        if savings_rate >= 20.0:
            insights.append(
                f"Healthy Savings Rate: You are saving {savings_rate:.1f}% ({currency}{savings:,.2f}) of your income, "
                f"which meets or exceeds the traditional 20% savings rule."
            )
        elif savings_rate > 0.0:
            deficit_to_20 = round((total_income * 0.20) - savings, 2)
            insights.append(
                f"Moderate Savings Rate: You are saving {savings_rate:.1f}% ({currency}{savings:,.2f}). "
                f"Saving an additional {currency}{deficit_to_20:,.2f} would elevate your savings rate to the optimal 20% mark."
            )
            recommendations.append(
                f"Look for non-essential subscriptions or dining expenses totaling {currency}{deficit_to_20:,.2f} to redirect into savings."
            )
        else:
            insights.append(
                f"Negative or Zero Cashflow: You have spent {currency}{abs(savings):,.2f} more than your recorded income this period."
            )
            recommendations.append(
                "Prioritize a budget freeze on non-discretionary purchases until your cashflow turns positive."
            )
            action_items.append("Identify top 2 discretionary spending categories and cut spending by 25%.")

    # 2. Category Concentration
    if category_expenses and total_expenses > 0:
        sorted_cats = sorted(category_expenses.items(), key=lambda x: x[1], reverse=True)
        top_cat, top_amt = sorted_cats[0]
        top_pct = (top_amt / total_expenses) * 100
        insights.append(
            f"Top Expense Driver: '{top_cat}' represents {top_pct:.1f}% ({currency}{top_amt:,.2f}) of your total monthly expenditures."
        )

        if top_pct > 35 and top_cat in ["Food", "Entertainment", "Shopping"]:
            recommendations.append(
                f"Discretionary spending in '{top_cat}' is unusually high ({top_pct:.1f}% of total). "
                f"Instituting a weekly spending envelope for {top_cat.lower()} can yield immediate savings."
            )
            action_items.append(f"Set a weekly budget cap of {currency}{round(top_amt / 4 * 0.8, 2)} for {top_cat}.")

    # 3. Budget Utilization Analysis
    if budgets:
        over_list = [b for b in budgets if b.get("utilization", 0) > 100]
        warning_list = [b for b in budgets if 75 <= b.get("utilization", 0) <= 100]

        if over_list:
            over_cats = ", ".join([f"{b['category']} (+{currency}{b['spent'] - b['amount']:,.2f})" for b in over_list])
            insights.append(f"Budget Overruns: The following categories exceeded their limits: {over_cats}.")
            recommendations.append("Reallocate unused budget from lower-spend categories or pause discretionary purchases.")
            action_items.append("Adjust budget thresholds or review itemized receipts for over-budget categories.")
        elif warning_list:
            warn_cats = ", ".join([f"{b['category']} ({b['utilization']:.0f}%)" for b in warning_list])
            insights.append(f"Approaching Limit: You have consumed over 75% of your allocated budget in: {warn_cats}.")
        else:
            insights.append("All category budgets are currently operating within healthy boundaries (<75% utilization).")
    else:
        recommendations.append(
            "You have not set any category budgets yet. Creating budgets for your top 3 categories prevents overspending."
        )
        action_items.append("Go to the Budget page and establish monthly limits for Food, Transport, and Utilities.")

    # 4. Savings Goals Evaluation
    if savings_goals:
        active_goals = len(savings_goals)
        completed_goals = sum(1 for g in savings_goals if g.get("progress", 0) >= 100)
        insights.append(f"Savings Goals: Tracking {active_goals} goal(s), with {completed_goals} fully achieved.")

        for g in savings_goals:
            req = g.get("monthly_required")
            if req and req > 0:
                if savings >= req:
                    recommendations.append(
                        f"Goal on track: Your current monthly savings ({currency}{savings:,.2f}) comfortably covers the "
                        f"required monthly allocation of {currency}{req:,.2f} for '{g['name']}'."
                    )
                else:
                    deficit = req - max(0.0, savings)
                    recommendations.append(
                        f"Goal at risk: '{g['name']}' requires {currency}{req:,.2f}/month, leaving a monthly shortfall "
                        f"of {currency}{deficit:,.2f} based on current savings rate."
                    )
                    action_items.append(f"Transfer at least {currency}{min(savings, req):,.2f} towards '{g['name']}'.")
    else:
        recommendations.append(
            "Define at least one milestone goal (such as a 3-month emergency fund) to give your savings a clear target."
        )

    # 5. Month over Month Analysis
    prev_exp = previous_month.get("total_expenses", 0.0)
    if prev_exp > 0 and total_expenses > 0:
        diff_amt = total_expenses - prev_exp
        diff_pct = (diff_amt / prev_exp) * 100
        if diff_pct > 10:
            insights.append(
                f"Spending Velocity: Expenses increased by {diff_pct:.1f}% (+{currency}{diff_amt:,.2f}) compared to last month."
            )
        elif diff_pct < -10:
            insights.append(
                f"Spending Discipline: Expenses decreased by {abs(diff_pct):.1f}% (-{currency}{abs(diff_amt):,.2f}) compared to last month."
            )

    summary = (
        f"For this period, you have recorded {currency}{total_income:,.2f} in income and "
        f"{currency}{total_expenses:,.2f} in expenses, leaving a net savings balance of {currency}{savings:,.2f} "
        f"({savings_rate:.1f}% savings rate)."
    )

    if user_query:
        summary = f"In response to: '{user_query}' — " + summary

    return {
        "source": "Local Financial Engine (Intelligent Fallback)",
        "summary": summary,
        "insights": insights,
        "recommendations": recommendations,
        "action_items": action_items if action_items else ["Continue tracking daily expenses to maintain accurate forecasts."],
        "disclaimer": DISCLAIMER_TEXT
    }


def call_gemini_api(prompt: str, api_key: str) -> Optional[str]:
    """
    Execute request to Gemini API. Uses Google GenAI client if available,
    falling back to standard REST API via requests.
    """
    if not api_key:
        return None

    # Method 1: Try google-genai SDK
    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        if response and response.text:
            return response.text
    except Exception as e:
        logger.warning("google-genai SDK call failed, trying direct REST endpoint: %s", e)

    # Method 2: Direct REST API call (compatible and reliable)
    models_to_try = ["gemini-2.5-flash", "gemini-1.5-flash"]
    for model in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        headers = {"Content-Type": "application/json"}
        payload = {
            "contents": [
                {
                    "parts": [{"text": prompt}]
                }
            ],
            "generationConfig": {
                "temperature": 0.3,
                "maxOutputTokens": 1024,
            }
        }
        try:
            res = requests.post(url, headers=headers, json=payload, timeout=12)
            if res.status_code == 200:
                data = res.json()
                candidates = data.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts and "text" in parts[0]:
                        return parts[0]["text"]
            else:
                logger.warning("Gemini REST API error with %s: HTTP %s %s", model, res.status_code, res.text)
        except Exception as err:
            logger.warning("Gemini REST API call attempt exception: %s", err)

    return None


def get_ai_financial_advice(financial_data: Dict[str, Any], user_query: str = "") -> Dict[str, Any]:
    """
    Main interface for retrieving AI financial advice.
    Synthesizes the financial data, prepares strict prompt guidelines,
    queries Gemini, and falls back gracefully to local analysis if needed.
    """
    api_key = get_gemini_api_key()
    context = build_financial_context(financial_data)

    if not api_key:
        fallback = generate_fallback_advice(financial_data, user_query)
        fallback["note"] = "Running in Local Engine mode. Provide a GEMINI_API_KEY in .env to activate Google Gemini AI."
        return fallback

    # Construct strict, educational prompt
    system_instructions = (
        "You are 'Personal Finance Advisor Bot', an intelligent, encouraging, and highly analytical "
        "personal finance assistant. Analyze the user's REAL financial records provided below.\n"
        "STRICT GUIDELINES:\n"
        "1. Never claim certainty about future financial outcomes.\n"
        "2. Never provide personalized investment instructions, stock picks, or legal/tax advice.\n"
        "3. Never fabricate transactions or statistics not in the provided data.\n"
        "4. Clearly emphasize that all guidance is educational and informational only.\n"
        "5. Keep recommendations concise, practical, and free of unnecessary technical jargon.\n"
        "6. Return your response as a valid JSON object matching this schema:\n"
        "{\n"
        '  "summary": "Brief 1-2 sentence overview of their financial health this period",\n'
        '  "insights": ["List of 2-3 specific observations based on their data"],\n'
        '  "recommendations": ["List of 2-4 actionable, realistic suggestions"],\n'
        '  "action_items": ["List of 1-3 immediate next steps for the user"],\n'
        f'  "disclaimer": "{DISCLAIMER_TEXT}"\n'
        "}\n"
    )

    user_prompt = f"{system_instructions}\n\nUSER FINANCIAL DATA:\n{context}\n\n"
    if user_query:
        user_prompt += f"USER QUESTION/REQUEST: {user_query}\n"
    else:
        user_prompt += "USER REQUEST: Provide a comprehensive monthly financial health review with spending insights, budget suggestions, and savings advice.\n"

    try:
        raw_response = call_gemini_api(user_prompt, api_key)
        if raw_response:
            # Strip markdown code blocks if wrapped
            clean_text = raw_response.strip()
            if clean_text.startswith("```json"):
                clean_text = clean_text[7:]
            elif clean_text.startswith("```"):
                clean_text = clean_text[3:]
            if clean_text.endswith("```"):
                clean_text = clean_text[:-3]
            clean_text = clean_text.strip()

            parsed = json.loads(clean_text)
            parsed["source"] = "Google Gemini AI (Live)"
            if "disclaimer" not in parsed:
                parsed["disclaimer"] = DISCLAIMER_TEXT
            return parsed
    except Exception as e:
        logger.error("Gemini advice generation error or parse failure: %s", e)

    # Graceful fallback on any failure
    fallback = generate_fallback_advice(financial_data, user_query)
    fallback["note"] = "Gemini service temporarily unreachable. Generated via built-in Financial Engine."
    return fallback
