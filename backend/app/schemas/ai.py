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
