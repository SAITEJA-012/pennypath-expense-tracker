import sys
import os
from decimal import Decimal
from datetime import datetime, timezone, timedelta, date

# Add parent directory to path so app modules can be imported
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal, engine, Base
from app.models.user import User
from app.models.group import Group, GroupMember
from app.models.trip import Trip, TripParticipant
from app.models.expense import Expense, ExpenseCategory, ExpenseSplit
from app.models.settlement import Settlement
from app.models.budget import Budget
from app.models.notification import Notification
from app.models.activity import ActivityLog
from app.services.auth import get_password_hash
from app.services.split_engine import calculate_splits

def run_seed():
    print("Starting database seed...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Seed Categories if empty
        defaults = [
            ("Food & Dining", "utensils", "#f97316"),
            ("Transportation", "car", "#0284c7"),
            ("Groceries", "shopping-cart", "#16a34a"),
            ("Shopping", "shopping-bag", "#9333ea"),
            ("Entertainment", "film", "#ec4899"),
            ("Utilities & Bills", "zap", "#eab308"),
            ("Travel & Stays", "plane", "#0d9488"),
            ("Health & Medical", "heart-pulse", "#ef4444"),
            ("Salary & Income", "trending_up", "#10b981"),
            ("Freelance & Business", "payments", "#06b6d4"),
            ("Investments & Dividends", "account_balance", "#8b5cf6"),
            ("Other", "more-horizontal", "#64748b")
        ]
        cat_map = {}
        for name, icon, color in defaults:
            cat = db.query(ExpenseCategory).filter(ExpenseCategory.name == name).first()
            if not cat:
                cat = ExpenseCategory(name=name, icon=icon, color=color, is_default=True)
                db.add(cat)
                db.flush()
            cat_map[name] = cat
        db.commit()

        # 2. Seed Users
        users_data = [
            ("saiteja", "saiteja.athmakuri@gmail.com", "Saiteja Athmakuri", "INR"),
            ("rakesh", "rakesh@example.com", "Rakesh (Rocky)", "INR"),
            ("manohar", "manohar@example.com", "Manohar (Manu)", "INR"),
            ("alice", "alice@example.com", "Alice Sharma", "INR"),
            ("bob", "bob@example.com", "Bob Verma", "INR"),
            ("charlie", "charlie@example.com", "Charlie Patel", "INR"),
            ("david", "david@example.com", "David Fernandes", "INR"),
            ("emma", "emma@example.com", "Emma D'Souza", "INR")
        ]
        user_objs = {}
        default_pwd_hash = get_password_hash("Password123!")

        for username, email, full_name, cur in users_data:
            u = db.query(User).filter(User.username == username).first()
            if not u:
                u = User(
                    username=username,
                    email=email,
                    full_name=full_name,
                    hashed_password=default_pwd_hash,
                    currency_code=cur,
                    is_active=True
                )
                db.add(u)
                db.flush()
            user_objs[username] = u
        db.commit()

        alice = user_objs["alice"]
        bob = user_objs["bob"]
        charlie = user_objs["charlie"]
        david = user_objs["david"]
        emma = user_objs["emma"]

        # 3. Seed Groups
        group1 = db.query(Group).filter(Group.name == "Goa Road Trip 2025").first()
        if not group1:
            group1 = Group(
                name="Goa Road Trip 2025",
                description="Shared expenses for 5 friends road trip to North & South Goa",
                created_by_id=alice.id,
                invite_code="GOA2025"
            )
            db.add(group1)
            db.flush()

            for u, role in [(alice, "admin"), (bob, "member"), (charlie, "member"), (david, "member"), (emma, "member")]:
                gm = GroupMember(group_id=group1.id, user_id=u.id, role=role)
                db.add(gm)

        apt_group = db.query(Group).filter(Group.name == "Apartment 402 Roommates").first()
        if not apt_group:
            apt_group = Group(
                name="Apartment 402 Roommates",
                description="Flat rent, groceries, electricity, wifi, and maid bills",
                created_by_id=bob.id,
                invite_code="APT402"
            )
            db.add(apt_group)
            db.flush()

            for u, role in [(bob, "admin"), (alice, "member"), (charlie, "member")]:
                gm = GroupMember(group_id=apt_group.id, user_id=u.id, role=role)
                db.add(gm)
        db.commit()

        # 4. Seed Trip
        trip1 = db.query(Trip).filter(Trip.name == "Goa Beach Getaway").first()
        if not trip1:
            trip1 = Trip(
                group_id=group1.id,
                name="Goa Beach Getaway",
                destination="Goa, India",
                start_date=date.today() - timedelta(days=5),
                end_date=date.today() + timedelta(days=2),
                budget=Decimal("35000.00"),
                currency="INR",
                created_by_id=alice.id
            )
            db.add(trip1)
            db.flush()

            for u in [alice, bob, charlie, david, emma]:
                tp = TripParticipant(trip_id=trip1.id, user_id=u.id)
                db.add(tp)
        db.commit()

        # 5. Shared Expenses (Matching Scenario from Prompt)
        # Scenario:
        # - Alice pays ₹5,000 for Accommodation
        # - Bob pays ₹2,000 for Food
        # - Charlie pays ₹1,500 for Transport
        all_trip_members = [alice.id, bob.id, charlie.id, david.id, emma.id]

        if db.query(Expense).filter(Expense.group_id == group1.id).count() == 0:
            now = datetime.now(timezone.utc)

            # Expense 1: ₹5,000 Accommodation (Paid by Alice, split 5 ways equally: ₹1,000 each)
            exp1 = Expense(
                title="Beach Resort Villa Accommodation",
                amount=Decimal("5000.00"),
                currency="INR",
                date=now - timedelta(days=4),
                category_id=cat_map["Travel & Stays"].id,
                payer_id=alice.id,
                creator_id=alice.id,
                group_id=group1.id,
                trip_id=trip1.id,
                split_method="EQUAL",
                merchant="Goa Heritage Villa",
                notes="Booked for 3 nights"
            )
            db.add(exp1)
            db.flush()
            s1_data = calculate_splits(Decimal("5000.00"), "EQUAL", all_trip_members)
            for s in s1_data:
                db.add(ExpenseSplit(expense_id=exp1.id, user_id=s["user_id"], allocated_amount=s["allocated_amount"], split_value=Decimal("1.0")))

            # Expense 2: ₹2,000 Food (Paid by Bob, split 5 ways equally: ₹400 each)
            exp2 = Expense(
                title="Seafood & Drinks at Curlies Shack",
                amount=Decimal("2000.00"),
                currency="INR",
                date=now - timedelta(days=3),
                category_id=cat_map["Food & Dining"].id,
                payer_id=bob.id,
                creator_id=bob.id,
                group_id=group1.id,
                trip_id=trip1.id,
                split_method="EQUAL",
                merchant="Curlies Beach Shack",
                notes="Dinner on Day 2"
            )
            db.add(exp2)
            db.flush()
            s2_data = calculate_splits(Decimal("2000.00"), "EQUAL", all_trip_members)
            for s in s2_data:
                db.add(ExpenseSplit(expense_id=exp2.id, user_id=s["user_id"], allocated_amount=s["allocated_amount"], split_value=Decimal("1.0")))

            # Expense 3: ₹1,500 Transport (Paid by Charlie, split 5 ways equally: ₹300 each)
            exp3 = Expense(
                title="Rental Thar Jeep & Fuel",
                amount=Decimal("1500.00"),
                currency="INR",
                date=now - timedelta(days=2),
                category_id=cat_map["Transportation"].id,
                payer_id=charlie.id,
                creator_id=charlie.id,
                group_id=group1.id,
                trip_id=trip1.id,
                split_method="EQUAL",
                merchant="Goa Self Drive Cars",
                notes="Fuel and toll"
            )
            db.add(exp3)
            db.flush()
            s3_data = calculate_splits(Decimal("1500.00"), "EQUAL", all_trip_members)
            for s in s3_data:
                db.add(ExpenseSplit(expense_id=exp3.id, user_id=s["user_id"], allocated_amount=s["allocated_amount"], split_value=Decimal("1.0")))

            # Expense 4: Scuba diving & Water sports ₹3,000 (Paid by David, split equally among Alice, Bob, David)
            exp4 = Expense(
                title="Water Sports & Parasailing",
                amount=Decimal("3000.00"),
                currency="INR",
                date=now - timedelta(days=1),
                category_id=cat_map["Entertainment"].id,
                payer_id=david.id,
                creator_id=david.id,
                group_id=group1.id,
                trip_id=trip1.id,
                split_method="EQUAL",
                merchant="Baga Watersports",
                notes="Parasailing package for 3 people"
            )
            db.add(exp4)
            db.flush()
            s4_data = calculate_splits(Decimal("3000.00"), "EQUAL", [alice.id, bob.id, david.id])
            for s in s4_data:
                db.add(ExpenseSplit(expense_id=exp4.id, user_id=s["user_id"], allocated_amount=s["allocated_amount"], split_value=Decimal("1.0")))

            db.commit()

        # 6. Personal Expenses for Alice
        if db.query(Expense).filter(Expense.payer_id == alice.id, Expense.group_id.is_(None)).count() == 0:
            now = datetime.now(timezone.utc)
            personal_items = [
                ("Weekly Groceries at Nature's Basket", Decimal("2450.00"), cat_map["Groceries"], "Nature's Basket", now - timedelta(days=2)),
                ("Espresso & Croissant", Decimal("380.00"), cat_map["Food & Dining"], "Blue Tokai Coffee", now - timedelta(days=1)),
                ("Electricity Bill payment", Decimal("1820.00"), cat_map["Utilities & Bills"], "State Electricity Board", now - timedelta(days=6)),
                ("Monthly Gym Membership", Decimal("2000.00"), cat_map["Health & Medical"], "Cult Fit", now - timedelta(days=12)),
                ("Books & Stationery", Decimal("750.00"), cat_map["Shopping"], "Crossword Bookstore", now - timedelta(days=9))
            ]
            for title, amt, cat, merch, exp_date in personal_items:
                exp = Expense(
                    title=title,
                    amount=amt,
                    currency="INR",
                    date=exp_date,
                    category_id=cat.id,
                    payer_id=alice.id,
                    creator_id=alice.id,
                    split_method="EQUAL",
                    merchant=merch
                )
                db.add(exp)
                db.flush()
                db.add(ExpenseSplit(expense_id=exp.id, user_id=alice.id, allocated_amount=amt, split_value=Decimal("1.0")))
            db.commit()

        # 7. Budgets for Alice
        current_m = datetime.now(timezone.utc).strftime("%Y-%m")
        if db.query(Budget).filter(Budget.user_id == alice.id).count() == 0:
            b_overall = Budget(
                user_id=alice.id,
                category_id=None,
                month_year=current_m,
                amount_limit=Decimal("25000.00"),
                alert_threshold=80
            )
            b_food = Budget(
                user_id=alice.id,
                category_id=cat_map["Food & Dining"].id,
                month_year=current_m,
                amount_limit=Decimal("6000.00"),
                alert_threshold=80
            )
            b_groceries = Budget(
                user_id=alice.id,
                category_id=cat_map["Groceries"].id,
                month_year=current_m,
                amount_limit=Decimal("8000.00"),
                alert_threshold=85
            )
            db.add_all([b_overall, b_food, b_groceries])
            db.commit()

        # 8. Sample Notifications for Alice
        if db.query(Notification).filter(Notification.user_id == alice.id).count() == 0:
            n1 = Notification(
                user_id=alice.id,
                title="Welcome to PennyPath!",
                message="Start tracking personal expenses or create shared groups with friends.",
                type="INFO"
            )
            n2 = Notification(
                user_id=alice.id,
                title="Trip Balance Updated",
                message="Charlie recorded ₹1,500 for Rental Thar Jeep in Goa Road Trip 2025.",
                type="EXPENSE",
                link=f"/groups/{group1.id}"
            )
            db.add_all([n1, n2])
            db.commit()

        print("Database seed completed successfully!")
        print("Demo accounts created:")
        print(" - alice@example.com / Password123!")
        print(" - bob@example.com / Password123!")
        print(" - charlie@example.com / Password123!")
        print(" - david@example.com / Password123!")
        print(" - emma@example.com / Password123!")

    except Exception as e:
        print(f"Error seeding database: {e}")
        db.rollback()
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    run_seed()
