import os
from pydantic_settings import BaseSettings
from typing import List

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "expense_mate.db").replace("\\", "/")

class Settings(BaseSettings):
    PROJECT_NAME: str = "ExpenseMate"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = "expensemate-super-secret-key-change-in-production-2025"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    DATABASE_URL: str = f"sqlite:///{DB_PATH}"
    CORS_ORIGINS: List[str] = ["http://localhost:4200", "http://127.0.0.1:4200", "http://localhost:8000", "*"]
    UPLOAD_DIR: str = "uploads"
    GEMINI_API_KEY: str = ""
    AI_ENABLED: bool = True

    model_config = {
        "env_file": ".env",
        "case_sensitive": True,
        "extra": "ignore"
    }

settings = Settings()

# Ensure uploads directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
