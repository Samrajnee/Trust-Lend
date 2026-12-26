
import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, BeforeValidator, Field, StrictInt

from features import UnsortedTransactionsError, compute_features

app = FastAPI(title="TrustLend scoring service")


class Features(BaseModel):
    avgMonthlyIncomePaise: StrictInt = Field(ge=0)
    incomeStability: float = Field(ge=0, le=1)
    surplusRatio: float
    lowBalanceDays: StrictInt = Field(ge=0)


class ScoreRequest(BaseModel):
    applicantId: UUID
    features: Features


class Reason(BaseModel):
    feature: str
    direction: Literal["up", "down"]
    impact: float


class ScoreResponse(BaseModel):
    applicantId: UUID
    score: int
    riskBand: Literal["low", "medium", "high"]
    confidence: float
    reasons: list[Reason]

def _to_date(value):
    """Accept YYYY-MM-DD or a full ISO timestamp such as 2026-06-01T09:30:00Z."""
    if isinstance(value, str):
        try:
            return datetime.date.fromisoformat(value)
        except ValueError:
            pass
        try:
            parsed = datetime.datetime.fromisoformat(value)
        except ValueError:
            return value  # not a date or timestamp: pydantic raises the usual 422
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(datetime.timezone.utc)
        return parsed.date()
    return value


IsoDate = Annotated[datetime.date, BeforeValidator(_to_date)]


class Transaction(BaseModel):
    date: IsoDate
    amountPaise: StrictInt
    balancePaise: StrictInt
    category: str


class FeaturesRequest(BaseModel):
    transactions: list[Transaction]


@app.get("/health")
def health():
    return {"status": "ok", "service": "scoring"}


@app.post("/features", response_model=Features)
def features_from_transactions(request: FeaturesRequest):
    transactions = [tx.model_dump(mode="json") for tx in request.transactions]
    try:
        return compute_features(transactions)
    except UnsortedTransactionsError as error:
        raise HTTPException(status_code=422, detail=str(error))


@app.post("/score", response_model=ScoreResponse)
def score(request: ScoreRequest):
    # Stub: hard-coded answer in the final shape. The real model replaces this later.
    return ScoreResponse(
        applicantId=request.applicantId,
        score=720,
        riskBand="medium",
        confidence=0.82,
        reasons=[
            Reason(feature="incomeStability", direction="up", impact=0.18),
            Reason(feature="lowBalanceDays", direction="down", impact=0.07),
        ],
    )
