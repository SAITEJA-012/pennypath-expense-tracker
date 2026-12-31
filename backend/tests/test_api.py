def test_register_and_login(client):
    reg_payload = {
        "email": "testuser@example.com",
        "username": "testuser",
        "full_name": "Test User",
        "password": "SecurePassword123!",
        "currency_code": "INR"
    }
    r = client.post("/api/auth/register", json=reg_payload)
    assert r.status_code == 201
    data = r.json()
    assert "access_token" in data
    assert data["user"]["email"] == "testuser@example.com"
    token = data["access_token"]

    # Verify login
    login_payload = {
        "username": "testuser",
        "password": "SecurePassword123!"
    }
    r_login = client.post("/api/auth/login", json=login_payload)
    assert r_login.status_code == 200
    assert "access_token" in r_login.json()

    # Verify /me endpoint
    headers = {"Authorization": f"Bearer {token}"}
    r_me = client.get("/api/auth/me", headers=headers)
    assert r_me.status_code == 200
    assert r_me.json()["username"] == "testuser"

def test_personal_expense_crud(client):
    # Register user
    client.post("/api/auth/register", json={
        "email": "expenseuser@example.com",
        "username": "expenseuser",
        "full_name": "Expense User",
        "password": "Password123!"
    })
    r_login = client.post("/api/auth/login", json={"username": "expenseuser", "password": "Password123!"})
    token = r_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Fetch categories
    cats_resp = client.get("/api/expenses/categories", headers=headers)
    assert cats_resp.status_code == 200
    cats = cats_resp.json()
    assert len(cats) > 0
    cat_id = cats[0]["id"]

    # Create personal expense
    exp_payload = {
        "title": "Grocery Run",
        "amount": 450.50,
        "currency": "INR",
        "category_id": cat_id,
        "merchant": "Supermarket",
        "notes": "Milk and bread"
    }
    r_exp = client.post("/api/expenses", json=exp_payload, headers=headers)
    assert r_exp.status_code == 201
    exp_data = r_exp.json()
    assert exp_data["title"] == "Grocery Run"
    assert float(exp_data["amount"]) == 450.50
    exp_id = exp_data["id"]

    # List expenses
    r_list = client.get("/api/expenses", headers=headers)
    assert r_list.status_code == 200
    assert len(r_list.json()) >= 1

    # Delete expense
    r_del = client.delete(f"/api/expenses/{exp_id}", headers=headers)
    assert r_del.status_code == 200

def test_natural_language_ai_parser(client):
    client.post("/api/auth/register", json={
        "email": "aiuser@example.com",
        "username": "aiuser",
        "full_name": "AI User",
        "password": "Password123!"
    })
    r_login = client.post("/api/auth/login", json={"username": "aiuser", "password": "Password123!"})
    token = r_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Parse natural language text
    nl_payload = {"text": "Spent ₹850 on dinner yesterday at KFC"}
    r_parse = client.post("/api/ai/parse", json=nl_payload, headers=headers)
    assert r_parse.status_code == 200
    res = r_parse.json()
    assert float(res["amount"]) == 850.00
    assert res["category_name"] == "Food & Dining"
    assert res["merchant"] == "KFC"

def test_receipt_text_parser(client):
    client.post("/api/auth/register", json={
        "email": "receiptuser@example.com",
        "username": "receiptuser",
        "full_name": "Receipt User",
        "password": "Password123!"
    })
    r_login = client.post("/api/auth/login", json={"username": "receiptuser", "password": "Password123!"})
    token = r_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    sample_receipt_text = """
    STARBUCKS COFFEE
    Store #4512 Bangalore
    Tax Invoice
    Date: 19/10/2026
    
    1  Caffe Latte     280.00
    1  Butter Croissant 160.00
    ----------------------------
    CGST 2.5%           11.00
    SGST 2.5%           11.00
    TOTAL AMOUNT:      ₹462.00
    ----------------------------
    Thank you for visiting!
    """

    r_scan = client.post("/api/ai/parse-receipt-text", json={"text": sample_receipt_text}, headers=headers)
    assert r_scan.status_code == 200
    data = r_scan.json()
    assert "STARBUCKS" in data["merchant"].upper()
    assert float(data["amount"]) == 462.00
    assert data["category_name"] == "Food & Dining"
    assert str(data["date"]) == "2026-10-19"


def test_register_triggers_welcome_email_and_handles_smtp_send(client, monkeypatch):
    from app.config import settings
    from app.services import email as email_service

    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=5):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def starttls(self):
            pass

        def login(self, user, password):
            pass

        def send_message(self, msg):
            sent_messages.append(msg)

    monkeypatch.setattr(settings, "RESEND_API_KEY", "")
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setattr(settings, "SMTP_PORT", 587)
    monkeypatch.setattr(settings, "SMTP_USER", "sender@example.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "app-password")
    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)

    r = client.post("/api/auth/register", json={
        "email": "welcomeuser@example.com",
        "username": "welcomeuser",
        "full_name": "Welcome User",
        "password": "Password123!",
        "currency_code": "INR"
    })
    assert r.status_code == 201
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "welcomeuser@example.com"
    assert "Welcome to PennyPath" in sent_messages[0]["Subject"]


def test_register_without_email_and_add_later_in_profile(client, monkeypatch):
    from app.routers import auth as auth_router
    from app.routers import users as users_router

    sent_calls = []

    def fake_send_welcome(to_email, full_name):
        sent_calls.append((to_email, full_name))
        return True

    monkeypatch.setattr(auth_router, "send_welcome_email", fake_send_welcome)
    monkeypatch.setattr(users_router, "send_welcome_email", fake_send_welcome)

    # 1. Register without providing an email -> succeeds, no welcome email sent
    r1 = client.post("/api/auth/register", json={
        "email": "",
        "username": "noemailuser1",
        "full_name": "No Email One",
        "password": "Password123!",
        "currency_code": "INR"
    })
    assert r1.status_code == 201
    assert r1.json()["user"]["email"] is None
    assert sent_calls == []

    # 2. Second user without email also succeeds (multiple NULL emails allowed)
    r2 = client.post("/api/auth/register", json={
        "username": "noemailuser2",
        "full_name": "No Email Two",
        "password": "Password123!"
    })
    assert r2.status_code == 201
    assert r2.json()["user"]["email"] is None
    assert sent_calls == []

    # 3. User 1 adds an email later in Profile Settings -> saves email and sends welcome email
    headers = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    r_upd = client.put("/api/users/profile", json={
        "email": "addedlater@example.com"
    }, headers=headers)
    assert r_upd.status_code == 200
    assert r_upd.json()["email"] == "addedlater@example.com"
    assert sent_calls == [("addedlater@example.com", "No Email One")]

    # 4. Updating another field does not re-send welcome email
    r_upd2 = client.put("/api/users/profile", json={
        "full_name": "No Email Updated",
        "email": "addedlater@example.com"
    }, headers=headers)
    assert r_upd2.status_code == 200
    assert len(sent_calls) == 1


def test_dashboard_and_ai_insights(client):
    r_reg = client.post("/api/auth/register", json={
        "email": "dashuser@example.com",
        "username": "dashuser",
        "full_name": "Dash User",
        "password": "Password123!"
    })
    assert r_reg.status_code == 201
    headers = {"Authorization": f"Bearer {r_reg.json()['access_token']}"}

    cats = client.get("/api/expenses/categories", headers=headers).json()
    cat_id = cats[0]["id"]
    client.post("/api/expenses", json={
        "title": "Lunch Bowl",
        "amount": 350.0,
        "currency": "INR",
        "category_id": cat_id,
        "merchant": "FreshMenu"
    }, headers=headers)

    r_dash = client.get("/api/analytics/dashboard", headers=headers)
    assert r_dash.status_code == 200
    dash = r_dash.json()
    assert float(dash["total_personal_spending_this_month"]) >= 350.0
    assert len(dash["spending_trend"]) == 6
    assert len(dash["recent_expenses"]) >= 1

    r_ins = client.get("/api/ai/insights", headers=headers)
    assert r_ins.status_code == 200
    ins = r_ins.json()
    assert "monthly_health_score" in ins
    assert len(ins["budget_recommendations"]) >= 1


def test_category_scoping_personal_and_group(client):
    # User 1 & User 2 register
    u1_tok = client.post("/api/auth/register", json={
        "email": "catu1@example.com",
        "username": "catu1",
        "full_name": "Cat User 1",
        "password": "Password123!"
    }).json()["access_token"]
    u2_tok = client.post("/api/auth/register", json={
        "email": "catu2@example.com",
        "username": "catu2",
        "full_name": "Cat User 2",
        "password": "Password123!"
    }).json()["access_token"]
    h1 = {"Authorization": f"Bearer {u1_tok}"}
    h2 = {"Authorization": f"Bearer {u2_tok}"}

    # Default categories have single Transportation (no Travel & Commute duplicate)
    defaults = [c["name"] for c in client.get("/api/expenses/categories", headers=h1).json()]
    assert "Transportation" in defaults
    assert "Travel & Commute" not in defaults

    # User 1 creates a personal category -> visible to User 1 personal only, NOT User 2
    r_pcat = client.post("/api/expenses/categories", json={
        "name": "U1 Personal Hobby",
        "color": "#10b981"
    }, headers=h1)
    assert r_pcat.status_code == 201
    pcat_id = r_pcat.json()["id"]
    assert r_pcat.json()["group_id"] is None

    u1_personal_names = [c["name"] for c in client.get("/api/expenses/categories", headers=h1).json()]
    u2_personal_names = [c["name"] for c in client.get("/api/expenses/categories", headers=h2).json()]
    assert "U1 Personal Hobby" in u1_personal_names
    assert "U1 Personal Hobby" not in u2_personal_names

    # User 1 creates Group 1 & Group 2, adds a custom category in Group 1
    g1 = client.post("/api/groups", json={"name": "Group One"}, headers=h1).json()
    g2 = client.post("/api/groups", json={"name": "Group Two"}, headers=h1).json()

    r_gcat = client.post("/api/expenses/categories", json={
        "name": "Group1 Cleaning",
        "group_id": g1["id"]
    }, headers=h1)
    assert r_gcat.status_code == 201
    gcat_id = r_gcat.json()["id"]
    assert r_gcat.json()["group_id"] == g1["id"]

    # Group1 category appears in Group 1 ONLY (not Group 2 and not personal)
    g1_cats = [c["name"] for c in client.get(f"/api/expenses/categories?group_id={g1['id']}", headers=h1).json()]
    g2_cats = [c["name"] for c in client.get(f"/api/expenses/categories?group_id={g2['id']}", headers=h1).json()]
    u1_personal_after = [c["name"] for c in client.get("/api/expenses/categories", headers=h1).json()]
    assert "Group1 Cleaning" in g1_cats
    assert "U1 Personal Hobby" not in g1_cats
    assert "Group1 Cleaning" not in g2_cats
    assert "Group1 Cleaning" not in u1_personal_after

    # Cross-scope expense creation with Group1 category in personal/Group2 is rejected
    r_bad = client.post("/api/expenses", json={
        "title": "Bad Cross Scope",
        "amount": 100.0,
        "category_id": gcat_id
    }, headers=h1)
    assert r_bad.status_code == 403

    # Using U1 Personal Hobby for U2 personal expense is rejected
    r_bad2 = client.post("/api/expenses", json={
        "title": "Steal Personal Cat",
        "amount": 50.0,
        "category_id": pcat_id
    }, headers=h2)
    assert r_bad2.status_code == 403





