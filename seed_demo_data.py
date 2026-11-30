"""
Seed script to create a realistic sample user and financial dataset
for immediate demonstration and evaluation.
"""
from datetime import date, timedelta
from app import create_app, db
from app.models import User, Income, Expense, Budget, SavingsGoal

app = create_app()

def seed():
    with app.app_context():
        # Check if demo user already exists
        demo = User.query.filter_by(username="demouser").first()
        if demo:
            print("Demo user 'demouser' already exists.")
            return

        print("Creating demo user: demouser (password: demo123)...")
        demo = User(username="demouser", email="demo@personalfinance.ai", currency="₹")
        demo.set_password("demo123")
        db.session.add(demo)
        db.session.commit()

        today = date.today()
        # Seed Incomes for current month
        incomes = [
            Income(user_id=demo.id, amount=75000.0, source="TechCorp Salary", income_type="Salary", date=date(today.year, today.month, 1), description="Primary monthly payroll"),
            Income(user_id=demo.id, amount=18000.0, source="Web Design Consulting", income_type="Freelance", date=date(today.year, today.month, 10), description="Client website redesign project"),
            Income(user_id=demo.id, amount=4500.0, source="Mutual Fund Dividend", income_type="Other", date=date(today.year, today.month, 15), description="Quarterly equity dividend"),
        ]
        db.session.add_all(incomes)

        # Seed Expenses for current month
        expenses = [
            Expense(user_id=demo.id, amount=22000.0, category="Rent", payment_method="Bank Transfer", date=date(today.year, today.month, 2), description="Apartment rent"),
            Expense(user_id=demo.id, amount=5400.0, category="Food", payment_method="Credit Card", date=date(today.year, today.month, 3), description="Supermarket bulk grocery run"),
            Expense(user_id=demo.id, amount=1850.0, category="Food", payment_method="UPI / Net Banking", date=date(today.year, today.month, 7), description="Dinner at Italian bistro"),
            Expense(user_id=demo.id, amount=3200.0, category="Bills & Utilities", payment_method="UPI / Net Banking", date=date(today.year, today.month, 5), description="High-speed fiber internet and electric bill"),
            Expense(user_id=demo.id, amount=2800.0, category="Transport", payment_method="Debit Card", date=date(today.year, today.month, 8), description="Monthly metro card and fuel"),
            Expense(user_id=demo.id, amount=4200.0, category="Entertainment", payment_method="Credit Card", date=date(today.year, today.month, 12), description="Concert tickets and streaming subs"),
            Expense(user_id=demo.id, amount=3500.0, category="Shopping", payment_method="UPI / Net Banking", date=date(today.year, today.month, 14), description="Work wardrobe update"),
            Expense(user_id=demo.id, amount=1500.0, category="Healthcare", payment_method="Cash", date=date(today.year, today.month, 16), description="Annual routine dental cleaning"),
        ]
        db.session.add_all(expenses)

        # Seed Category Budgets for current month
        budgets = [
            Budget(user_id=demo.id, category="Rent", amount=22000.0, month=today.month, year=today.year),
            Budget(user_id=demo.id, category="Food", amount=8000.0, month=today.month, year=today.year),
            Budget(user_id=demo.id, category="Bills & Utilities", amount=4000.0, month=today.month, year=today.year),
            Budget(user_id=demo.id, category="Transport", amount=3500.0, month=today.month, year=today.year),
            Budget(user_id=demo.id, category="Entertainment", amount=3000.0, month=today.month, year=today.year),
            Budget(user_id=demo.id, category="Shopping", amount=5000.0, month=today.month, year=today.year),
        ]
        db.session.add_all(budgets)

        # Seed Savings Goals
        target_emergency = date(today.year, 12, 31) if today.month <= 10 else date(today.year + 1, 6, 30)
        target_laptop = date(today.year, today.month, 28) + timedelta(days=90)

        goals = [
            SavingsGoal(user_id=demo.id, name="Emergency Fund (6 Months)", target_amount=150000.0, current_amount=95000.0, target_date=target_emergency, description="Liquid high-yield reserve for contingencies"),
            SavingsGoal(user_id=demo.id, name="Apple MacBook Pro M3", target_amount=85000.0, current_amount=42000.0, target_date=target_laptop, description="Upgrade development workstation"),
            SavingsGoal(user_id=demo.id, name="Japan Autumn Trip", target_amount=120000.0, current_amount=35000.0, target_date=date(today.year + 1, 10, 15), description="Flight, stays, and travel budget"),
        ]
        db.session.add_all(goals)

        db.session.commit()
        print("Demo dataset seeded successfully!")
        print("Username: demouser")
        print("Password: demo123")

if __name__ == "__main__":
    seed()
