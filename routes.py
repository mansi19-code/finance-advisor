import calendar
from datetime import datetime, date
from typing import Dict, Any, List

from flask import (
    Blueprint,
    render_template,
    request,
    jsonify,
    redirect,
    url_for,
    flash,
    session,
    current_app,
)
from flask_login import (
    login_user,
    logout_user,
    login_required,
    current_user,
)
from sqlalchemy import func, extract, desc

from . import db
from .models import User, Income, Expense, Budget, SavingsGoal
from .utils import (
    DEFAULT_CATEGORIES,
    DEFAULT_INCOME_TYPES,
    DEFAULT_PAYMENT_METHODS,
    calculate_savings,
    calculate_savings_rate,
    calculate_budget_remaining,
    calculate_budget_utilization,
    calculate_goal_progress,
    calculate_monthly_saving_requirement,
    get_month_date_range,
    get_previous_month,
    parse_date,
    sanitize_monetary_value,
    get_budget_status,
)
from .ai_service import (
    get_ai_financial_advice,
    generate_fallback_quick_insight,
)

main_bp = Blueprint("main", __name__)
api_bp = Blueprint("api", __name__)


# -------------------------------------------------------------------------
# Helper Functions
# -------------------------------------------------------------------------

def get_user_month_financial_summary(user_id: int, year: int, month: int) -> Dict[str, Any]:
    """Calculate complete financial summary for a user in a given month."""
    start_date, end_date = get_month_date_range(year, month)
    user = db.session.get(User, user_id)
    currency = user.currency if user else "₹"

    # Total Income
    income_sum = (
        db.session.query(func.coalesce(func.sum(Income.amount), 0.0))
        .filter(Income.user_id == user_id, Income.date >= start_date, Income.date <= end_date)
        .scalar()
    )
    total_income = round(float(income_sum), 2)

    # Total Expenses
    expense_sum = (
        db.session.query(func.coalesce(func.sum(Expense.amount), 0.0))
        .filter(Expense.user_id == user_id, Expense.date >= start_date, Expense.date <= end_date)
        .scalar()
    )
    total_expenses = round(float(expense_sum), 2)

    # Category Expenses
    cat_rows = (
        db.session.query(Expense.category, func.sum(Expense.amount))
        .filter(Expense.user_id == user_id, Expense.date >= start_date, Expense.date <= end_date)
        .group_by(Expense.category)
        .all()
    )
    category_expenses = {row[0]: round(float(row[1]), 2) for row in cat_rows}

    # Budgets for this month
    budgets = Budget.query.filter_by(user_id=user_id, month=month, year=year).all()
    budget_data = []
    total_budget_limit = 0.0

    for b in budgets:
        spent = category_expenses.get(b.category, 0.0)
        remaining = calculate_budget_remaining(b.amount, spent)
        util = calculate_budget_utilization(b.amount, spent)
        status = get_budget_status(util)
        total_budget_limit += b.amount
        budget_data.append({
            "id": b.id,
            "category": b.category,
            "amount": round(b.amount, 2),
            "spent": spent,
            "remaining": remaining,
            "utilization": util,
            "status": status["status"],
            "status_label": status["label"],
            "badge_class": status["badge_class"],
            "color": status["color"],
        })

    # Savings Goals
    goals = SavingsGoal.query.filter_by(user_id=user_id).all()
    goals_data = []
    for g in goals:
        progress = calculate_goal_progress(g.target_amount, g.current_amount)
        monthly_req = calculate_monthly_saving_requirement(g.target_amount, g.current_amount, g.target_date)
        goals_data.append({
            "id": g.id,
            "name": g.name,
            "target_amount": round(g.target_amount, 2),
            "current_amount": round(g.current_amount, 2),
            "remaining_amount": round(max(0.0, g.target_amount - g.current_amount), 2),
            "progress": progress,
            "target_date": g.target_date.strftime("%Y-%m-%d") if g.target_date else None,
            "monthly_required": monthly_req,
            "description": g.description or "",
        })

    # Previous Month data for comparison
    prev_year, prev_month = get_previous_month(year, month)
    p_start, p_end = get_month_date_range(prev_year, prev_month)
    prev_inc = (
        db.session.query(func.coalesce(func.sum(Income.amount), 0.0))
        .filter(Income.user_id == user_id, Income.date >= p_start, Income.date <= p_end)
        .scalar()
    )
    prev_exp = (
        db.session.query(func.coalesce(func.sum(Expense.amount), 0.0))
        .filter(Expense.user_id == user_id, Expense.date >= p_start, Expense.date <= p_end)
        .scalar()
    )
    prev_income = round(float(prev_inc), 2)
    prev_expenses = round(float(prev_exp), 2)

    savings = calculate_savings(total_income, total_expenses)
    savings_rate = calculate_savings_rate(total_income, total_expenses)
    total_budget_spent = sum(category_expenses.values())
    total_budget_remaining = round(total_budget_limit - total_budget_spent, 2) if total_budget_limit > 0 else 0.0

    return {
        "currency": currency,
        "year": year,
        "month": month,
        "month_name": calendar.month_name[month],
        "total_income": total_income,
        "total_expenses": total_expenses,
        "savings": savings,
        "savings_rate": savings_rate,
        "total_budget_limit": round(total_budget_limit, 2),
        "total_budget_remaining": total_budget_remaining,
        "category_expenses": category_expenses,
        "budgets": budget_data,
        "savings_goals": goals_data,
        "previous_month": {
            "year": prev_year,
            "month": prev_month,
            "month_name": calendar.month_name[prev_month],
            "total_income": prev_income,
            "total_expenses": prev_expenses,
            "savings": calculate_savings(prev_income, prev_expenses),
            "savings_rate": calculate_savings_rate(prev_income, prev_expenses),
        },
    }


# -------------------------------------------------------------------------
# Web Template Routes (main_bp)
# -------------------------------------------------------------------------

@main_bp.route("/")
def index():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard_page"))
    return redirect(url_for("main.login_page"))


@main_bp.route("/login", methods=["GET", "POST"])
def login_page():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard_page"))

    if request.method == "POST":
        email_or_user = request.form.get("email_or_user", "").strip()
        password = request.form.get("password", "")

        if not email_or_user or not password:
            flash("Please enter both username/email and password.", "danger")
            return render_template("login.html")

        user = User.query.filter(
            (User.email.ilike(email_or_user)) | (User.username.ilike(email_or_user))
        ).first()

        if user and user.check_password(password):
            login_user(user, remember=True)
            flash(f"Welcome back, {user.username}!", "success")
            next_url = request.args.get("next")
            return redirect(next_url or url_for("main.dashboard_page"))
        else:
            flash("Invalid credentials. Please verify your email/username and password.", "danger")

    return render_template("login.html")


@main_bp.route("/register", methods=["GET", "POST"])
def register_page():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard_page"))

    if request.method == "POST":
        username = request.form.get("username", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        confirm_password = request.form.get("confirm_password", "")
        currency = request.form.get("currency", "₹").strip()

        if not username or not email or not password:
            flash("All fields are required.", "danger")
            return render_template("register.html")

        if len(password) < 6:
            flash("Password must be at least 6 characters long.", "danger")
            return render_template("register.html")

        if password != confirm_password:
            flash("Passwords do not match.", "danger")
            return render_template("register.html")

        if User.query.filter_by(username=username).first():
            flash("Username is already taken. Please choose another.", "warning")
            return render_template("register.html")

        if User.query.filter_by(email=email).first():
            flash("An account with that email already exists.", "warning")
            return render_template("register.html")

        new_user = User(username=username, email=email, currency=currency)
        new_user.set_password(password)
        db.session.add(new_user)
        db.session.commit()

        login_user(new_user)
        flash("Registration successful! Welcome to Personal Finance Advisor Bot.", "success")
        return redirect(url_for("main.dashboard_page"))

    return render_template("register.html")


@main_bp.route("/logout")
@login_required
def logout():
    logout_user()
    flash("You have been successfully logged out.", "info")
    return redirect(url_for("main.login_page"))


@main_bp.route("/dashboard")
@login_required
def dashboard_page():
    today = date.today()
    return render_template(
        "dashboard.html",
        active_page="dashboard",
        current_year=today.year,
        current_month=today.month,
        current_month_name=calendar.month_name[today.month],
        categories=DEFAULT_CATEGORIES,
        income_types=DEFAULT_INCOME_TYPES,
        payment_methods=DEFAULT_PAYMENT_METHODS,
    )


@main_bp.route("/expenses")
@login_required
def expenses_page():
    today = date.today()
    return render_template(
        "expenses.html",
        active_page="expenses",
        categories=DEFAULT_CATEGORIES,
        payment_methods=DEFAULT_PAYMENT_METHODS,
        current_date=today.strftime("%Y-%m-%d"),
    )


@main_bp.route("/income")
@login_required
def income_page():
    today = date.today()
    return render_template(
        "income.html",
        active_page="income",
        income_types=DEFAULT_INCOME_TYPES,
        current_date=today.strftime("%Y-%m-%d"),
    )


@main_bp.route("/budget")
@login_required
def budget_page():
    today = date.today()
    return render_template(
        "budget.html",
        active_page="budget",
        categories=DEFAULT_CATEGORIES,
        current_year=today.year,
        current_month=today.month,
    )


@main_bp.route("/savings")
@login_required
def savings_page():
    today = date.today()
    return render_template(
        "savings.html",
        active_page="savings",
        current_date=today.strftime("%Y-%m-%d"),
    )


@main_bp.route("/reports")
@login_required
def reports_page():
    today = date.today()
    return render_template(
        "reports.html",
        active_page="reports",
        current_year=today.year,
        current_month=today.month,
    )


@main_bp.route("/advisor")
@login_required
def advisor_page():
    return render_template(
        "ai_advisor.html",
        active_page="advisor",
    )


# -------------------------------------------------------------------------
# REST API Endpoints (api_bp)
# -------------------------------------------------------------------------

# --- Auth APIs ---

@api_bp.route("/auth/register", methods=["POST"])
def api_register():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    currency = data.get("currency", "₹").strip()

    if not username or not email or not password:
        return jsonify({"error": "Username, email, and password are required."}), 400

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username is already taken."}), 409

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email is already registered."}), 409

    user = User(username=username, email=email, currency=currency)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    login_user(user)
    return jsonify({"message": "User registered successfully.", "user": user.to_dict()}), 201


@api_bp.route("/auth/login", methods=["POST"])
def api_login():
    data = request.get_json() or {}
    email_or_user = data.get("email_or_user", "").strip()
    password = data.get("password", "")

    if not email_or_user or not password:
        return jsonify({"error": "Username/email and password are required."}), 400

    user = User.query.filter(
        (User.email.ilike(email_or_user)) | (User.username.ilike(email_or_user))
    ).first()

    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email/username or password."}), 401

    login_user(user, remember=True)
    return jsonify({"message": "Logged in successfully.", "user": user.to_dict()}), 200


@api_bp.route("/auth/logout", methods=["POST", "GET"])
@login_required
def api_logout():
    logout_user()
    return jsonify({"message": "Logged out successfully."}), 200


@api_bp.route("/auth/me", methods=["GET"])
@login_required
def api_me():
    return jsonify({"user": current_user.to_dict()}), 200


@api_bp.route("/auth/currency", methods=["PUT"])
@login_required
def api_update_currency():
    data = request.get_json() or {}
    new_currency = data.get("currency", "").strip()
    if not new_currency:
        return jsonify({"error": "Currency symbol cannot be empty."}), 400

    current_user.currency = new_currency[:5]
    db.session.commit()
    return jsonify({"message": "Currency updated successfully.", "currency": current_user.currency}), 200


# --- Income APIs ---

@api_bp.route("/income", methods=["GET"])
@login_required
def get_incomes():
    month_str = request.args.get("month")  # Format: YYYY-MM
    income_type = request.args.get("type")
    search = request.args.get("search", "").strip()

    query = Income.query.filter_by(user_id=current_user.id)

    if month_str:
        try:
            yr, mo = map(int, month_str.split("-"))
            start_date, end_date = get_month_date_range(yr, mo)
            query = query.filter(Income.date >= start_date, Income.date <= end_date)
        except ValueError:
            return jsonify({"error": "Invalid month format. Expected YYYY-MM."}), 400

    if income_type:
        query = query.filter(Income.income_type == income_type)

    if search:
        query = query.filter(
            (Income.source.ilike(f"%{search}%")) | (Income.description.ilike(f"%{search}%"))
        )

    incomes = query.order_by(desc(Income.date), desc(Income.id)).all()
    total_amount = sum(inc.amount for inc in incomes)

    return jsonify({
        "incomes": [inc.to_dict() for inc in incomes],
        "count": len(incomes),
        "total_amount": round(total_amount, 2),
    }), 200


@api_bp.route("/income", methods=["POST"])
@login_required
def create_income():
    data = request.get_json() or {}
    try:
        amount = sanitize_monetary_value(data.get("amount"))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    source = data.get("source", "").strip()
    if not source:
        return jsonify({"error": "Source is required."}), 400

    income_type = data.get("income_type", "Salary").strip()
    date_val = parse_date(data.get("date")) or date.today()
    description = data.get("description", "").strip()

    income = Income(
        user_id=current_user.id,
        amount=amount,
        source=source,
        income_type=income_type,
        date=date_val,
        description=description,
    )
    db.session.add(income)
    db.session.commit()

    return jsonify({"message": "Income recorded successfully.", "income": income.to_dict()}), 201


@api_bp.route("/income/<int:id>", methods=["GET"])
@login_required
def get_income_by_id(id):
    income = Income.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    return jsonify({"income": income.to_dict()}), 200


@api_bp.route("/income/<int:id>", methods=["PUT"])
@login_required
def update_income(id):
    income = Income.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    data = request.get_json() or {}

    if "amount" in data:
        try:
            income.amount = sanitize_monetary_value(data["amount"])
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    if "source" in data:
        src = data["source"].strip()
        if not src:
            return jsonify({"error": "Source cannot be empty."}), 400
        income.source = src

    if "income_type" in data:
        income.income_type = data["income_type"].strip()

    if "date" in data:
        parsed_dt = parse_date(data["date"])
        if not parsed_dt:
            return jsonify({"error": "Invalid date format. Expected YYYY-MM-DD."}), 400
        income.date = parsed_dt

    if "description" in data:
        income.description = data["description"].strip()

    db.session.commit()
    return jsonify({"message": "Income updated successfully.", "income": income.to_dict()}), 200


@api_bp.route("/income/<int:id>", methods=["DELETE"])
@login_required
def delete_income(id):
    income = Income.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    db.session.delete(income)
    db.session.commit()
    return jsonify({"message": "Income deleted successfully."}), 200


# --- Expense APIs ---

@api_bp.route("/expenses", methods=["GET"])
@login_required
def get_expenses():
    month_str = request.args.get("month")  # Format: YYYY-MM
    category = request.args.get("category")
    payment_method = request.args.get("payment_method")
    search = request.args.get("search", "").strip()
    sort_by = request.args.get("sort_by", "date")  # 'date' or 'amount'
    sort_order = request.args.get("sort_order", "desc")  # 'asc' or 'desc'

    query = Expense.query.filter_by(user_id=current_user.id)

    if month_str:
        try:
            yr, mo = map(int, month_str.split("-"))
            start_date, end_date = get_month_date_range(yr, mo)
            query = query.filter(Expense.date >= start_date, Expense.date <= end_date)
        except ValueError:
            return jsonify({"error": "Invalid month format. Expected YYYY-MM."}), 400

    if category:
        query = query.filter(Expense.category == category)

    if payment_method:
        query = query.filter(Expense.payment_method == payment_method)

    if search:
        query = query.filter(
            (Expense.category.ilike(f"%{search}%"))
            | (Expense.description.ilike(f"%{search}%"))
            | (Expense.payment_method.ilike(f"%{search}%"))
        )

    # Sorting
    sort_column = Expense.amount if sort_by == "amount" else Expense.date
    if sort_order == "asc":
        query = query.order_by(sort_column.asc(), Expense.id.asc())
    else:
        query = query.order_by(sort_column.desc(), Expense.id.desc())

    expenses = query.all()
    total_amount = sum(exp.amount for exp in expenses)

    return jsonify({
        "expenses": [exp.to_dict() for exp in expenses],
        "count": len(expenses),
        "total_amount": round(total_amount, 2),
    }), 200


@api_bp.route("/expenses", methods=["POST"])
@login_required
def create_expense():
    data = request.get_json() or {}
    try:
        amount = sanitize_monetary_value(data.get("amount"))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    category = data.get("category", "").strip()
    if not category:
        return jsonify({"error": "Category is required."}), 400

    payment_method = data.get("payment_method", "UPI / Net Banking").strip()
    date_val = parse_date(data.get("date")) or date.today()
    description = data.get("description", "").strip()

    expense = Expense(
        user_id=current_user.id,
        amount=amount,
        category=category,
        payment_method=payment_method,
        date=date_val,
        description=description,
    )
    db.session.add(expense)
    db.session.commit()

    return jsonify({"message": "Expense recorded successfully.", "expense": expense.to_dict()}), 201


@api_bp.route("/expenses/<int:id>", methods=["GET"])
@login_required
def get_expense_by_id(id):
    expense = Expense.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    return jsonify({"expense": expense.to_dict()}), 200


@api_bp.route("/expenses/<int:id>", methods=["PUT"])
@login_required
def update_expense(id):
    expense = Expense.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    data = request.get_json() or {}

    if "amount" in data:
        try:
            expense.amount = sanitize_monetary_value(data["amount"])
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    if "category" in data:
        cat = data["category"].strip()
        if not cat:
            return jsonify({"error": "Category cannot be empty."}), 400
        expense.category = cat

    if "payment_method" in data:
        expense.payment_method = data["payment_method"].strip()

    if "date" in data:
        parsed_dt = parse_date(data["date"])
        if not parsed_dt:
            return jsonify({"error": "Invalid date format. Expected YYYY-MM-DD."}), 400
        expense.date = parsed_dt

    if "description" in data:
        expense.description = data["description"].strip()

    db.session.commit()
    return jsonify({"message": "Expense updated successfully.", "expense": expense.to_dict()}), 200


@api_bp.route("/expenses/<int:id>", methods=["DELETE"])
@login_required
def delete_expense(id):
    expense = Expense.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    db.session.delete(expense)
    db.session.commit()
    return jsonify({"message": "Expense deleted successfully."}), 200


# --- Budget APIs ---

@api_bp.route("/budgets", methods=["GET"])
@login_required
def get_budgets():
    today = date.today()
    try:
        month = int(request.args.get("month", today.month))
        year = int(request.args.get("year", today.year))
    except (ValueError, TypeError):
        month = today.month
        year = today.year

    start_date, end_date = get_month_date_range(year, month)

    # Fetch user budgets
    budgets = Budget.query.filter_by(user_id=current_user.id, month=month, year=year).all()

    # Calculate actual spend per category for this month
    cat_rows = (
        db.session.query(Expense.category, func.sum(Expense.amount))
        .filter(Expense.user_id == current_user.id, Expense.date >= start_date, Expense.date <= end_date)
        .group_by(Expense.category)
        .all()
    )
    spent_map = {row[0]: round(float(row[1]), 2) for row in cat_rows}

    items = []
    total_budgeted = 0.0
    total_spent = sum(spent_map.values())

    for b in budgets:
        spent = spent_map.get(b.category, 0.0)
        remaining = calculate_budget_remaining(b.amount, spent)
        util = calculate_budget_utilization(b.amount, spent)
        status_info = get_budget_status(util)
        total_budgeted += b.amount

        items.append({
            "id": b.id,
            "category": b.category,
            "amount": round(b.amount, 2),
            "spent": spent,
            "remaining": remaining,
            "utilization": util,
            "status": status_info["status"],
            "status_label": status_info["label"],
            "badge_class": status_info["badge_class"],
            "color": status_info["color"],
        })

    return jsonify({
        "month": month,
        "year": year,
        "budgets": items,
        "total_budgeted": round(total_budgeted, 2),
        "total_spent": round(total_spent, 2),
        "total_remaining": round(total_budgeted - total_spent, 2) if total_budgeted > 0 else 0.0,
        "overall_utilization": calculate_budget_utilization(total_budgeted, total_spent),
    }), 200


@api_bp.route("/budgets", methods=["POST"])
@login_required
def create_or_update_budget():
    data = request.get_json() or {}
    category = data.get("category", "").strip()
    if not category:
        return jsonify({"error": "Category is required."}), 400

    try:
        amount = sanitize_monetary_value(data.get("amount"))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    today = date.today()
    try:
        month = int(data.get("month", today.month))
        year = int(data.get("year", today.year))
        if not (1 <= month <= 12 and 2000 <= year <= 2100):
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid month or year."}), 400

    # Upsert logic: If budget exists for user + category + month + year, update it
    budget = Budget.query.filter_by(
        user_id=current_user.id, category=category, month=month, year=year
    ).first()

    if budget:
        budget.amount = amount
        message = "Budget updated successfully."
    else:
        budget = Budget(
            user_id=current_user.id, category=category, amount=amount, month=month, year=year
        )
        db.session.add(budget)
        message = "Budget created successfully."

    db.session.commit()
    return jsonify({"message": message, "budget": budget.to_dict()}), 200


@api_bp.route("/budgets/<int:id>", methods=["DELETE"])
@login_required
def delete_budget(id):
    budget = Budget.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    db.session.delete(budget)
    db.session.commit()
    return jsonify({"message": "Budget deleted successfully."}), 200


# --- Savings Goals APIs ---

@api_bp.route("/savings-goals", methods=["GET"])
@login_required
def get_savings_goals():
    goals = SavingsGoal.query.filter_by(user_id=current_user.id).order_by(SavingsGoal.id.asc()).all()
    results = []
    total_saved = 0.0
    total_target = 0.0

    for g in goals:
        progress = calculate_goal_progress(g.target_amount, g.current_amount)
        monthly_req = calculate_monthly_saving_requirement(g.target_amount, g.current_amount, g.target_date)
        total_saved += g.current_amount
        total_target += g.target_amount

        results.append({
            "id": g.id,
            "name": g.name,
            "target_amount": round(g.target_amount, 2),
            "current_amount": round(g.current_amount, 2),
            "remaining_amount": round(max(0.0, g.target_amount - g.current_amount), 2),
            "progress": progress,
            "target_date": g.target_date.strftime("%Y-%m-%d") if g.target_date else None,
            "monthly_required": monthly_req,
            "description": g.description or "",
        })

    return jsonify({
        "goals": results,
        "count": len(results),
        "total_saved": round(total_saved, 2),
        "total_target": round(total_target, 2),
        "overall_progress": calculate_goal_progress(total_target, total_saved),
    }), 200


@api_bp.route("/savings-goals", methods=["POST"])
@login_required
def create_savings_goal():
    data = request.get_json() or {}
    name = data.get("name", "").strip()
    if not name:
        return jsonify({"error": "Goal name is required."}), 400

    try:
        target_amount = sanitize_monetary_value(data.get("target_amount"))
        if target_amount <= 0:
            return jsonify({"error": "Target amount must be greater than zero."}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    current_amount = 0.0
    if "current_amount" in data and data["current_amount"] is not None:
        try:
            current_amount = sanitize_monetary_value(data["current_amount"])
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    target_date = parse_date(data.get("target_date"))
    description = data.get("description", "").strip()

    goal = SavingsGoal(
        user_id=current_user.id,
        name=name,
        target_amount=target_amount,
        current_amount=current_amount,
        target_date=target_date,
        description=description,
    )
    db.session.add(goal)
    db.session.commit()

    return jsonify({"message": "Savings goal created successfully.", "goal": goal.to_dict()}), 201


@api_bp.route("/savings-goals/<int:id>", methods=["GET"])
@login_required
def get_savings_goal_by_id(id):
    goal = SavingsGoal.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    data = goal.to_dict()
    data["progress"] = calculate_goal_progress(goal.target_amount, goal.current_amount)
    data["monthly_required"] = calculate_monthly_saving_requirement(
        goal.target_amount, goal.current_amount, goal.target_date
    )
    return jsonify({"goal": data}), 200


@api_bp.route("/savings-goals/<int:id>", methods=["PUT"])
@login_required
def update_savings_goal(id):
    goal = SavingsGoal.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    data = request.get_json() or {}

    if "name" in data:
        name = data["name"].strip()
        if not name:
            return jsonify({"error": "Goal name cannot be empty."}), 400
        goal.name = name

    if "target_amount" in data:
        try:
            amt = sanitize_monetary_value(data["target_amount"])
            if amt <= 0:
                return jsonify({"error": "Target amount must be greater than zero."}), 400
            goal.target_amount = amt
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    if "current_amount" in data:
        try:
            goal.current_amount = sanitize_monetary_value(data["current_amount"])
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    if "target_date" in data:
        goal.target_date = parse_date(data["target_date"])

    if "description" in data:
        goal.description = data["description"].strip()

    db.session.commit()
    return jsonify({"message": "Savings goal updated successfully.", "goal": goal.to_dict()}), 200


@api_bp.route("/savings-goals/<int:id>/deposit", methods=["POST"])
@login_required
def deposit_to_savings_goal(id):
    goal = SavingsGoal.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    data = request.get_json() or {}

    try:
        deposit_amount = sanitize_monetary_value(data.get("amount"))
        if deposit_amount <= 0:
            return jsonify({"error": "Deposit amount must be greater than zero."}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    goal.current_amount = round(goal.current_amount + deposit_amount, 2)
    db.session.commit()

    return jsonify({
        "message": f"Successfully added {current_user.currency}{deposit_amount:,.2f} to {goal.name}!",
        "goal": goal.to_dict(),
        "new_progress": calculate_goal_progress(goal.target_amount, goal.current_amount),
    }), 200


@api_bp.route("/savings-goals/<int:id>", methods=["DELETE"])
@login_required
def delete_savings_goal(id):
    goal = SavingsGoal.query.filter_by(id=id, user_id=current_user.id).first_or_404()
    db.session.delete(goal)
    db.session.commit()
    return jsonify({"message": "Savings goal deleted successfully."}), 200


# --- Dashboard API ---

@api_bp.route("/dashboard", methods=["GET"])
@login_required
def api_dashboard_data():
    today = date.today()
    try:
        month = int(request.args.get("month", today.month))
        year = int(request.args.get("year", today.year))
    except (ValueError, TypeError):
        month = today.month
        year = today.year

    summary = get_user_month_financial_summary(current_user.id, year, month)

    # 1. Monthly Spending Trend (Last 6 months)
    trend_labels = []
    trend_expenses = []
    trend_incomes = []

    for i in range(5, -1, -1):
        target_m = month - i
        target_y = year
        while target_m <= 0:
            target_m += 12
            target_y -= 1

        s_dt, e_dt = get_month_date_range(target_y, target_m)
        m_inc = (
            db.session.query(func.coalesce(func.sum(Income.amount), 0.0))
            .filter(Income.user_id == current_user.id, Income.date >= s_dt, Income.date <= e_dt)
            .scalar()
        )
        m_exp = (
            db.session.query(func.coalesce(func.sum(Expense.amount), 0.0))
            .filter(Expense.user_id == current_user.id, Expense.date >= s_dt, Expense.date <= e_dt)
            .scalar()
        )
        trend_labels.append(f"{calendar.month_abbr[target_m]} {str(target_y)[2:]}")
        trend_incomes.append(round(float(m_inc), 2))
        trend_expenses.append(round(float(m_exp), 2))

    # 2. Recent Activity: Latest 5 Incomes and Latest 5 Expenses combined
    recent_incomes = (
        Income.query.filter_by(user_id=current_user.id)
        .order_by(desc(Income.date), desc(Income.id))
        .limit(5)
        .all()
    )
    recent_expenses = (
        Expense.query.filter_by(user_id=current_user.id)
        .order_by(desc(Expense.date), desc(Expense.id))
        .limit(5)
        .all()
    )

    activities = []
    for inc in recent_incomes:
        activities.append({
            "type": "income",
            "title": inc.source,
            "subtitle": inc.income_type,
            "amount": inc.amount,
            "date": inc.date.strftime("%Y-%m-%d"),
            "created_at": inc.created_at.isoformat() if inc.created_at else None,
        })
    for exp in recent_expenses:
        activities.append({
            "type": "expense",
            "title": exp.category,
            "subtitle": exp.description or exp.payment_method,
            "amount": exp.amount,
            "date": exp.date.strftime("%Y-%m-%d"),
            "created_at": exp.created_at.isoformat() if exp.created_at else None,
        })

    activities.sort(key=lambda a: (a["date"], a.get("created_at") or ""), reverse=True)
    recent_activity = activities[:8]

    # 3. Quick AI Insight
    quick_insight = generate_fallback_quick_insight(summary)

    # 4. Budget vs Actual charts data
    budget_chart_categories = []
    budget_chart_limits = []
    budget_chart_actuals = []
    for b in summary["budgets"]:
        budget_chart_categories.append(b["category"])
        budget_chart_limits.append(b["amount"])
        budget_chart_actuals.append(b["spent"])

    return jsonify({
        "summary": summary,
        "charts": {
            "category_breakdown": {
                "labels": list(summary["category_expenses"].keys()),
                "data": list(summary["category_expenses"].values()),
            },
            "income_vs_expense": {
                "labels": ["Total Income", "Total Expenses", "Net Savings"],
                "data": [
                    summary["total_income"],
                    summary["total_expenses"],
                    max(0.0, summary["savings"]),
                ],
            },
            "monthly_trend": {
                "labels": trend_labels,
                "incomes": trend_incomes,
                "expenses": trend_expenses,
            },
            "budget_vs_actual": {
                "labels": budget_chart_categories,
                "budgets": budget_chart_limits,
                "actuals": budget_chart_actuals,
            },
        },
        "recent_activity": recent_activity,
        "quick_insight": quick_insight,
    }), 200


# --- Reports API ---

@api_bp.route("/reports/<int:year>/<int:month>", methods=["GET"])
@login_required
def api_monthly_report(year, month):
    if not (1 <= month <= 12 and 2000 <= year <= 2100):
        return jsonify({"error": "Invalid month or year parameters."}), 400

    summary = get_user_month_financial_summary(current_user.id, year, month)
    start_date, end_date = get_month_date_range(year, month)

    # Highest and Lowest spending categories
    cat_expenses = summary["category_expenses"]
    if cat_expenses:
        sorted_cats = sorted(cat_expenses.items(), key=lambda x: x[1], reverse=True)
        highest_category = {"category": sorted_cats[0][0], "amount": sorted_cats[0][1]}
        lowest_category = {"category": sorted_cats[-1][0], "amount": sorted_cats[-1][1]}
    else:
        highest_category = None
        lowest_category = None

    # Daily spending curve for this month
    daily_rows = (
        db.session.query(Expense.date, func.sum(Expense.amount))
        .filter(Expense.user_id == current_user.id, Expense.date >= start_date, Expense.date <= end_date)
        .group_by(Expense.date)
        .order_by(Expense.date.asc())
        .all()
    )
    daily_spend = {row[0].strftime("%d %b"): round(float(row[1]), 2) for row in daily_rows}

    # Month over Month calculations
    prev = summary["previous_month"]
    prev_exp = prev["total_expenses"]
    prev_inc = prev["total_income"]

    exp_change_pct = (
        round(((summary["total_expenses"] - prev_exp) / prev_exp) * 100, 2)
        if prev_exp > 0
        else (100.0 if summary["total_expenses"] > 0 else 0.0)
    )
    inc_change_pct = (
        round(((summary["total_income"] - prev_inc) / prev_inc) * 100, 2)
        if prev_inc > 0
        else (100.0 if summary["total_income"] > 0 else 0.0)
    )

    return jsonify({
        "year": year,
        "month": month,
        "month_name": summary["month_name"],
        "currency": summary["currency"],
        "total_income": summary["total_income"],
        "total_expenses": summary["total_expenses"],
        "total_savings": summary["savings"],
        "savings_rate": summary["savings_rate"],
        "highest_spending_category": highest_category,
        "lowest_spending_category": lowest_category,
        "budget_utilization": calculate_budget_utilization(
            summary["total_budget_limit"], sum(summary["category_expenses"].values())
        ),
        "total_budget_limit": summary["total_budget_limit"],
        "category_breakdown": summary["category_expenses"],
        "budgets": summary["budgets"],
        "savings_goals": summary["savings_goals"],
        "daily_spend": daily_spend,
        "mom_comparison": {
            "previous_month_name": prev["month_name"],
            "income_change_pct": inc_change_pct,
            "expense_change_pct": exp_change_pct,
            "prev_total_income": prev_inc,
            "prev_total_expenses": prev_exp,
        },
    }), 200


# --- AI Advisor APIs ---

@api_bp.route("/ai/advice", methods=["POST"])
@login_required
def api_get_ai_advice():
    data = request.get_json() or {}
    user_query = data.get("query", "").strip()

    today = date.today()
    try:
        month = int(data.get("month", today.month))
        year = int(data.get("year", today.year))
    except (ValueError, TypeError):
        month = today.month
        year = today.year

    summary = get_user_month_financial_summary(current_user.id, year, month)
    advice_result = get_ai_financial_advice(summary, user_query)

    return jsonify(advice_result), 200


@api_bp.route("/ai/quick-insight", methods=["GET"])
@login_required
def api_get_quick_insight():
    today = date.today()
    summary = get_user_month_financial_summary(current_user.id, today.year, today.month)
    insight = generate_fallback_quick_insight(summary)
    return jsonify({"insight": insight}), 200
