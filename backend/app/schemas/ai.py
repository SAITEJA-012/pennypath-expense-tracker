from datetime import datetime, date as dt_date
from decimal import Decimal
from pydantic import BaseModel
from typing import Optional, List

class NaturalLanguageParseRequest(BaseModel):
    text: str

class NaturalLanguageParseResult(BaseModel):
    title: str
    amount: Optional[Decimal] = None
    currency: str = "INR"
    date: Optional[dt_date] = None
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    merchant: Optional[str] = None
    notes: Optional[str] = None
    confidence: float = 0.9
    scope: str = "PERSONAL"  # PERSONAL or GROUP
    group_id: Optional[int] = None
    group_name: Optional[str] = None

class CategorizeRequest(BaseModel):
    title: str
    merchant: Optional[str] = None
    amount: Optional[Decimal] = None

class CategorizeResult(BaseModel):
    category_id: int
    category_name: str
    confidence: float
    explanation: Optional[str] = None

class SpendingInsightItem(BaseModel):
    title: str
    description: str
    type: str  # WARNING, TIP, PRAISE, ANOMALY
    category: Optional[str] = None

class SpendingInsightsResponse(BaseModel):
    summary: str
    monthly_health_score: int  # 1-100
    insights: List[SpendingInsightItem] = []
    budget_recommendations: List[dict] = []

class DuplicateCheckRequest(BaseModel):
    title: str
    amount: Decimal
    date: datetime
    merchant: Optional[str] = None

class DuplicateCheckResult(BaseModel):
    is_duplicate: bool
    potential_matches: List[dict] = []
    reason: Optional[str] = None

class ReceiptItem(BaseModel):
    name: str
    amount: Optional[Decimal] = None
    quantity: Optional[int] = 1

class ReceiptTextParseRequest(BaseModel):
    text: str

class ReceiptScanResult(BaseModel):
    merchant: Optional[str] = None
    title: Optional[str] = None
    amount: Optional[Decimal] = None
    currency: str = "INR"
    date: Optional[dt_date] = None
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    tax_amount: Optional[Decimal] = None
    items: List[ReceiptItem] = []
    confidence: float = 0.85
    raw_text: Optional[str] = None
    engine_used: str = "HEURISTIC"  # "GEMINI_VISION" or "TESSERACT_OCR" or "HEURISTIC"

