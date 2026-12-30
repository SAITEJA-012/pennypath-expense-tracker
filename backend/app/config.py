import os
import tempfile
from pydantic_settings import BaseSettings
from typing import List

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IS_VERCEL = bool(os.environ.get("VERCEL"))
TEMP_DIR = tempfile.gettempdir()
DB_PATH = os.path.join(BASE_DIR, "pennypath.db").replace("\\", "/")
VERCEL_TMP_DB = os.path.join(TEMP_DIR, "pennypath.db").replace("\\", "/")
DEFAULT_DATABASE_URL = f"sqlite:///{VERCEL_TMP_DB}" if IS_VERCEL else f"sqlite:///{DB_PATH}"


def _resolve_database_url(raw_url: str) -> str:
    url = raw_url or os.environ.get("POSTGRES_URL") or DEFAULT_DATABASE_URL
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


class Settings(BaseSettings):
    PROJECT_NAME: str = "PennyPath"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = "pennypath-super-secret-key-change-in-production-2025"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    DATABASE_URL: str = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or DEFAULT_DATABASE_URL
    CORS_ORIGINS: List[str] = ["http://localhost:4200", "http://127.0.0.1:4200", "http://localhost:8000", "*"]
    UPLOAD_DIR: str = os.path.join(TEMP_DIR, "uploads") if IS_VERCEL else "uploads"
    GEMINI_API_KEY: str = ""
    AI_ENABLED: bool = True

    # Welcome Email Configuration (Optional: Resend API or SMTP)
    APP_URL: str = "https://pennypath-expense-tracker.vercel.app"
    EMAIL_FROM: str = ""
    RESEND_API_KEY: str = ""
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""

    model_config = {
        "env_file": ".env",
        "case_sensitive": True,
        "extra": "ignore"
    }


settings = Settings()
settings.DATABASE_URL = _resolve_database_url(settings.DATABASE_URL)
if IS_VERCEL and settings.UPLOAD_DIR == "uploads":
    settings.UPLOAD_DIR = os.path.join(TEMP_DIR, "uploads")

# Ensure uploads directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
