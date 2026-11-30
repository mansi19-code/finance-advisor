import calendar
from datetime import datetime, date
from typing import Optional, Tuple, Dict, Any, List

DEFAULT_CATEGORIES: List[str] = [
    "Food",
    "Rent",
    "Transport",
    "Education",
    "Healthcare",
    "Entertainment",
    "Shopping",
    "Bills & Utilities",
    "Travel",
    "Other"
]

DEFAULT_INCOME_TYPES: List[str] = [
    "Salary",
    "Freelance",
    "Allowance",
    "Business",
    "Other"
]

DEFAULT_PAYMENT_METHODS: List[str] = [
    "UPI / Net Banking",
    "Credit Card",
    "Debit Card",
    "Cash",
    "Bank Transfer",
    "Other"
]


def calculate_savings(total_income: float, total_expenses: float) -> float:
    """Savings = Total Income - Total Expenses"""
    return round(float(total_income) - float(total_expenses), 2)


def calculate_savings_rate(total_income: float, total_expenses: float) -> float:
    """Savings Rate = (Savings / Total Income) * 100, safe against zero division."""
    income = float(total_income)
    expenses = float(total_expenses)
    if income <= 0:
        return 0.0
    savings = income - expenses
    return round((savings / income) * 100.0, 2)


def calculate_budget_remaining(budget_amount: float, actual_spending: float) -> float:
    """Budget Remaining = Budget - Actual Spending"""
    return round(float(budget_amount) - float(actual_spending), 2)


def calculate_budget_utilization(budget_amount: float, actual_spending: float) -> float:
    """Budget Utilization = (Actual Spending / Budget) * 100, safe against zero division."""
    b_amt = float(budget_amount)
    spent = float(actual_spending)
    if b_amt <= 0:
        return 0.0
    return round((spent / b_amt) * 100.0, 2)


def calculate_goal_progress(target_amount: float, current_amount: float) -> float:
    """Goal Progress = (Current Savings / Target Amount) * 100, safe against zero division."""
    target = float(target_amount)
    current = float(current_amount)
    if target <= 0:
        return 100.0 if current > 0 else 0.0
    progress = (current / target) * 100.0
    return round(max(0.0, min(100.0, progress)), 2)


def calculate_monthly_saving_requirement(
    target_amount: float,
    current_amount: float,
    target_date: Optional[date],
    from_date: Optional[date] = None
) -> Optional[float]:
    """Calculate the estimated monthly savings required to meet the goal by target_date."""
    if not target_date:
        return None

    if from_date is None:
        from_date = date.today()

    target = float(target_amount)
    current = float(current_amount)
    remaining = max(0.0, target - current)

    if remaining <= 0:
        return 0.0

    # Calculate month difference
    months = (target_date.year - from_date.year) * 12 + (target_date.month - from_date.month)

    # If target date is same month or past, full remaining is due now
    if months <= 0:
        return round(remaining, 2)

    return round(remaining / months, 2)


def get_month_date_range(year: int, month: int) -> Tuple[date, date]:
    """Return the start and end dates for a given year and month."""
    _, last_day = calendar.monthrange(year, month)
    start_date = date(year, month, 1)
    end_date = date(year, month, last_day)
    return start_date, end_date


def get_previous_month(year: int, month: int) -> Tuple[int, int]:
    """Return (prev_year, prev_month)."""
    if month == 1:
        return year - 1, 12
    return year, month - 1


def parse_date(date_str: str) -> Optional[date]:
    """Safely parse YYYY-MM-DD string into a date object."""
    if not date_str:
        return None
    try:
        return datetime.strptime(date_str.strip(), "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return None


def sanitize_monetary_value(val: Any) -> float:
    """Convert input to a non-negative float. Raises ValueError if invalid or negative."""
    try:
        num = float(val)
    except (ValueError, TypeError):
        raise ValueError("Amount must be a valid number.")

    if num < 0:
        raise ValueError("Amount cannot be negative.")
    if num > 1_000_000_000:
        raise ValueError("Amount exceeds maximum allowed limit.")

    return round(num, 2)


def get_budget_status(utilization: float) -> Dict[str, str]:
    """
    Get accessible visual and textual status for budget utilization:
    - Healthy spending (< 75%)
    - Near budget limit (75% - 100%)
    - Over budget (> 100%)
    """
    if utilization > 100.0:
        return {
            "status": "over",
            "label": "Over Budget",
            "badge_class": "badge-danger",
            "color": "#ef4444"
        }
    elif utilization >= 75.0:
        return {
            "status": "warning",
            "label": "Near Budget Limit",
            "badge_class": "badge-warning",
            "color": "#f59e0b"
        }
    else:
        return {
            "status": "healthy",
            "label": "Healthy Spending",
            "badge_class": "badge-success",
            "color": "#10b981"
        }
