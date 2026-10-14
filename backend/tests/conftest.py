import os
import sys
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

# Add backend directory to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base, get_db
from app.main import app
from app.models.expense import ExpenseCategory

SQLALCHEMY_DATABASE_URL = "sqlite:///./test_expense_mate.db"

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    # Seed default categories
    db = TestingSessionLocal()
    if db.query(ExpenseCategory).count() == 0:
        for name, icon, color in [
            ("Food & Dining", "utensils", "#f97316"),
            ("Transportation", "car", "#0284c7"),
            ("Groceries", "shopping-cart", "#16a34a"),
            ("Shopping", "shopping-bag", "#9333ea"),
            ("Entertainment", "film", "#ec4899"),
            ("Utilities & Bills", "zap", "#eab308"),
            ("Travel & Stays", "plane", "#0d9488"),
            ("Health & Medical", "heart-pulse", "#ef4444"),
            ("Other", "more-horizontal", "#64748b")
        ]:
            db.add(ExpenseCategory(name=name, icon=icon, color=color, is_default=True))
        db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    if os.path.exists("./test_expense_mate.db"):
        try:
            os.remove("./test_expense_mate.db")
        except Exception:
            pass

@pytest.fixture
def db_session():
    connection = engine.connect()
    transaction = connection.begin()
    session = TestingSessionLocal(bind=connection)
    yield session
    session.close()
    transaction.rollback()
    connection.close()

@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
