"""Seller registration, provider approval, and prepaid bookings."""
from __future__ import annotations

import math
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import AuditEvent, Booking, Seller, get_db, utcnow
from ..domain.billing import CATALOGUES, normalise_catalogues
from ..domain.billing import quote as build_quote
from ..domain.billing import rate_card
from ..services.jobs import new_id

router = APIRouter()


class SellerIn(BaseModel):
    business_name: str = Field(min_length=2, max_length=200)
    contact_name: str = Field(min_length=2, max_length=200)
    email: str = Field(min_length=5, max_length=200)
    phone: str = Field(min_length=8, max_length=40)
    city: str = Field(min_length=2, max_length=80)
    catalogues: list[str] = Field(min_length=1)

    @field_validator("business_name", "contact_name", "city")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
            raise ValueError("Enter a valid email address.")
        return v

    @field_validator("catalogues")
    @classmethod
    def _cats(cls, v: list[str]) -> list[str]:
        try:
            return normalise_catalogues(v)
        except ValueError as e:
            raise ValueError(str(e)) from e


class LoginIn(BaseModel):
    business_name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=4, max_length=220)


class DecisionIn(BaseModel):
    approve: bool
    note: str = ""


class QuoteIn(BaseModel):
    days: int
    executions: int
    photographs: int
    catalogues: list[str] = []


class BookIn(QuoteIn):
    agreed: bool
    payer_name: str = Field(min_length=2, max_length=200)


def aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def days_remaining(ends: datetime, now: datetime) -> int:
    seconds = (ends - now).total_seconds()
    if seconds <= 0:
        return 0
    return math.ceil(seconds / 86400)


def line_kind(parameter: str) -> str:
    name = parameter.lower()
    if name.endswith("executions"):
        return "executions"
    if name.endswith("photographs"):
        return "photographs"
    if "duration" in name:
        return "days"
    return ""


def utilization(b: Booking, now: datetime, ends: datetime) -> dict:
    """Unused days, runs, photographs and rupees, taken from the prepaid quote."""
    days_left = days_remaining(ends, now) if b.status == "active" else 0
    days_left = min(days_left, b.days)
    executions_left = max(0, b.executions - b.executions_used)
    photographs_left = max(0, b.photographs - b.photographs_used)
    left = {"days": days_left, "executions": executions_left, "photographs": photographs_left}
    booked = {"days": b.days, "executions": b.executions, "photographs": b.photographs}
    lines = (b.quote or {}).get("lines") or []
    money_left = 0
    for line in lines:
        kind = line_kind(str(line.get("parameter", "")))
        total = booked.get(kind, 0)
        if not kind or total <= 0:
            continue
        money_left += int(round(int(line.get("amount_inr", 0)) * left[kind] / total))
    if not lines:
        money_left = b.amount_inr
    money_left = min(b.amount_inr, money_left)
    return {
        "days_left": days_left,
        "days_used": b.days - days_left,
        "executions_used": b.executions_used,
        "executions_remaining": executions_left,
        "photographs_used": b.photographs_used,
        "photographs_remaining": photographs_left,
        "money_left_inr": money_left,
        "money_used_inr": b.amount_inr - money_left,
    }


def booking_view(b: Booking, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    ends = aware(b.ends_at)
    status = b.status
    if status == "active" and ends <= now:
        status = "expired"
    return {
        "id": b.id,
        "status": status,
        "days": b.days,
        "executions": b.executions,
        "photographs": b.photographs,
        "executions_used": b.executions_used,
        "photographs_used": b.photographs_used,
        "catalogues": list(b.catalogues or []),
        "executions_remaining": max(0, b.executions - b.executions_used),
        "photographs_remaining": max(0, b.photographs - b.photographs_used),
        "amount_inr": b.amount_inr,
        "payer_name": b.payer_name,
        "payment_ref": b.payment_ref,
        "quote": b.quote,
        "starts_at": aware(b.starts_at).isoformat(),
        "ends_at": ends.isoformat(),
        "utilization": utilization(b, now, ends),
    }


def latest_booking(db: Session, seller_id: str) -> Booking | None:
    return db.scalar(select(Booking).where(Booking.seller_id == seller_id).order_by(Booking.created_at.desc()))


def seller_view(db: Session, seller: Seller) -> dict:
    booking = latest_booking(db, seller.id)
    if booking and booking.status == "active" and aware(booking.ends_at) <= datetime.now(timezone.utc):
        booking.status = "expired"
        db.commit()
    return {
        "id": seller.id,
        "business_name": seller.business_name,
        "contact_name": seller.contact_name,
        "email": seller.email,
        "phone": seller.phone,
        "city": seller.city,
        "category": seller.category,
        "catalogues": list(seller.catalogues or [seller.category]),
        "status": seller.status,
        "decision_note": seller.decision_note,
        "created_at": seller.created_at.isoformat(),
        "decided_at": seller.decided_at.isoformat() if seller.decided_at else None,
        "booking": booking_view(booking) if booking else None,
        "log": usage_log(db, seller.id),
    }


def open_booking(db: Session, seller_id: str) -> Booking:
    seller = db.get(Seller, seller_id)
    if not seller:
        raise HTTPException(404, "Seller not found")
    if seller.status != "approved":
        raise HTTPException(403, "The provider has not approved this seller.")
    booking = latest_booking(db, seller_id)
    if not booking or booking.status != "active":
        raise HTTPException(402, "Pay for a booking before uploading photographs or running a style.")
    if aware(booking.ends_at) <= datetime.now(timezone.utc):
        booking.status = "expired"
        db.commit()
        raise HTTPException(402, "This booking period has ended. Book and pay for another period.")
    return booking


def password_matches(business_name: str, password: str) -> bool:
    """The password is the company name followed by 123. Capital letters do not matter."""
    expected = f"{business_name.strip()}123".casefold()
    return password.strip().casefold() == expected


def find_by_name(db: Session, business_name: str) -> Seller | None:
    return db.scalar(select(Seller).where(func.lower(Seller.business_name) == business_name.strip().lower()))


def priced_for(seller: Seller, body: QuoteIn) -> dict:
    """A house may change the departments it chose at registration before it pays."""
    chosen = body.catalogues or list(seller.catalogues or [])
    try:
        return build_quote(body.days, body.executions, body.photographs, chosen)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


def usage_log(db: Session, seller_id: str) -> list[dict]:
    rows = db.scalars(select(AuditEvent).where(AuditEvent.tenant_id == seller_id).order_by(AuditEvent.id.desc())).all()
    return [
        {"ts": aware(row.ts).isoformat(), "actor": row.actor, "action": row.action}
        for row in rows[:100]
    ]


def consume_allowance(db: Session, seller_id: str, *, photographs: int = 0, executions: int = 0, note: str = "") -> None:
    booking = open_booking(db, seller_id)
    if photographs and booking.photographs_used + photographs > booking.photographs:
        raise HTTPException(402, "The prepaid photograph allowance is used. Book another period to upload more.")
    if executions and booking.executions_used + executions > booking.executions:
        raise HTTPException(402, "The prepaid execution allowance is used. Book another period to run another style.")
    detail = f" · {note}" if note else ""
    if photographs:
        booking.photographs_used += photographs
        db.add(AuditEvent(
            tenant_id=seller_id, actor="house",
            action=f"Photograph counted{detail}. {booking.photographs_used} of {booking.photographs} photographs used.",
        ))
    if executions:
        booking.executions_used += executions
        db.add(AuditEvent(
            tenant_id=seller_id, actor="house",
            action=f"Execution started{detail}. {booking.executions_used} of {booking.executions} executions used.",
        ))


@router.get("/billing/rate-card")
def get_rate_card():
    return rate_card()


@router.post("/sellers", status_code=201)
def register_seller(body: SellerIn, db: Session = Depends(get_db)):
    if db.scalar(select(Seller).where(Seller.email == body.email)):
        raise HTTPException(409, "A house with this email is already registered.")
    if find_by_name(db, body.business_name):
        raise HTTPException(409, "A house with this company name is already registered. Sign in with the company name and its password.")
    seller = Seller(
        id=new_id("sel"), status="pending", decision_note="",
        business_name=body.business_name, contact_name=body.contact_name, email=body.email,
        phone=body.phone.strip(), city=body.city, category=body.catalogues[0], catalogues=body.catalogues,
    )
    db.add(seller)
    labels = ", ".join(CATALOGUES[k]["label"] for k in body.catalogues)
    db.add(AuditEvent(tenant_id=seller.id, actor="seller", action=f"Registered {seller.business_name} for {labels}"))
    db.commit()
    return seller_view(db, seller)


@router.post("/sellers/login")
def login_seller(body: LoginIn, db: Session = Depends(get_db)):
    seller = find_by_name(db, body.business_name)
    if not seller or not password_matches(seller.business_name, body.password):
        raise HTTPException(401, "The company name or the password does not match. The password is the company name followed by 123.")
    return seller_view(db, seller)


@router.get("/sellers")
def list_sellers(db: Session = Depends(get_db)):
    rows = db.scalars(select(Seller).order_by(Seller.created_at.desc())).all()
    return [seller_view(db, row) for row in rows]


@router.get("/sellers/{seller_id}")
def get_seller(seller_id: str, db: Session = Depends(get_db)):
    seller = db.get(Seller, seller_id)
    if not seller:
        raise HTTPException(404, "Seller not found")
    return seller_view(db, seller)


@router.post("/sellers/{seller_id}/decision")
def decide_seller(seller_id: str, body: DecisionIn, db: Session = Depends(get_db)):
    seller = db.get(Seller, seller_id)
    if not seller:
        raise HTTPException(404, "Seller not found")
    if seller.status != "pending":
        raise HTTPException(409, "This seller has already been decided.")
    seller.status = "approved" if body.approve else "rejected"
    seller.decision_note = body.note.strip()
    seller.decided_at = utcnow()
    verb = "Approved" if body.approve else "Rejected"
    db.add(AuditEvent(tenant_id=seller.id, actor="provider", action=f"{verb} {seller.business_name}. {seller.decision_note}".strip()))
    db.commit()
    return seller_view(db, seller)


@router.post("/sellers/{seller_id}/quote")
def quote_seller(seller_id: str, body: QuoteIn, db: Session = Depends(get_db)):
    seller = db.get(Seller, seller_id)
    if not seller:
        raise HTTPException(404, "Seller not found")
    return priced_for(seller, body)


@router.post("/sellers/{seller_id}/bookings", status_code=201)
def book_seller(seller_id: str, body: BookIn, db: Session = Depends(get_db)):
    seller = db.get(Seller, seller_id)
    if not seller:
        raise HTTPException(404, "Seller not found")
    if seller.status != "approved":
        raise HTTPException(403, "The provider has to approve this seller before a booking can be paid.")
    if not body.agreed:
        raise HTTPException(422, "Agree the rate card before paying.")
    current = latest_booking(db, seller.id)
    if current and current.status == "active" and aware(current.ends_at) > datetime.now(timezone.utc):
        raise HTTPException(409, "A prepaid booking is already open for this seller.")
    priced = priced_for(seller, body)
    seller.catalogues = [c["id"] for c in priced["catalogues"]]
    seller.category = seller.catalogues[0]
    now = utcnow()
    payment_ref = "pay_" + secrets.token_hex(5)
    priced["method"] = "prepaid"
    priced["payer_name"] = body.payer_name.strip()
    booking = Booking(
        id=new_id("bok"),
        seller_id=seller.id,
        status="active",
        days=priced["days"],
        executions=priced["executions"],
        photographs=priced["photographs"],
        catalogues=[c["id"] for c in priced["catalogues"]],
        amount_inr=priced["amount_inr"],
        payer_name=body.payer_name.strip(),
        payment_ref=payment_ref,
        quote=priced,
        starts_at=now,
        ends_at=now + timedelta(days=priced["days"]),
    )
    db.add(booking)
    db.add(AuditEvent(tenant_id=seller.id, actor="seller", action=f"Prepaid {payment_ref} for ₹{priced['amount_inr']} covering {priced['days']} days"))
    db.commit()
    return seller_view(db, seller)
