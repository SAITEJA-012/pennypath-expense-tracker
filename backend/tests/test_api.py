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
