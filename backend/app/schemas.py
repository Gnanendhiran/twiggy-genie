"""Typed Pydantic v2 schemas for FastAPI endpoints and Official MCP tools."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]


# ---------------------------------------------------------------------------
# Auth & Profile Schemas
# ---------------------------------------------------------------------------

class EvalTokenRequest(BaseModel):
    diet: str = Field(default="veg", description="veg | jain | eggetarian | nonveg")
    allergens: list[str] | str | None = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: float | None = Field(default=None, ge=0)
    name: str | None = None
    address: str | None = None
    delivery_address: str | None = None
    lat: float | None = None
    lng: float | None = None


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=6, max_length=128)
    delivery_address: str | None = ""
    city: str = "Bengaluru"
    diet: str = "veg"
    allergens: list[str] = Field(default_factory=list)
    budget: float | None = Field(default=None, ge=0)


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    name: str | None = None
    delivery_address: str | None = None
    city: str | None = None
    lat: float | None = None
    lng: float | None = None
    diet: str | None = None
    allergens: list[str] | None = None
    budget: float | None = Field(default=None, ge=0)


class SupabaseSyncRequest(BaseModel):
    name: str | None = None
    delivery_address: str | None = None
    city: str = "Bengaluru"
    diet: str = "veg"
    allergens: list[str] = Field(default_factory=list)
    budget: float | None = None


# ---------------------------------------------------------------------------
# Commerce & MCP Output Schemas
# ---------------------------------------------------------------------------

class CartAddRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)
    replace_cart: bool = False
    set_quantity: bool = False


class CartPatchRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)


class PreviewOrderRequest(BaseModel):
    delivery_address: str | None = None
    notes: str | None = None


class PlaceOrderRequest(BaseModel):
    confirmation_id: str
    confirm_above_2000: bool = False
    confirm_over_budget: bool = False


class CancelOrderRequest(BaseModel):
    reason: str | None = "Cancelled by user"


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None


class GroupCreateRequest(BaseModel):
    title: str | None = None


class GroupItemRequest(BaseModel):
    guest_name: str = "Friend"
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=20)


class PricingBreakdown(BaseModel):
    subtotal: float
    delivery_fee: float
    platform_fee: float
    taxes_gst: float
    total: float


class SearchRestaurantsOutput(BaseModel):
    restaurants: list[dict[str, Any]]
    total_found: int
    applied_filters: dict[str, Any]
    blocked_matches: list[dict[str, Any]] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
    data_notice: str


class GetMenuOutput(BaseModel):
    restaurant: dict[str, Any]
    dishes: list[dict[str, Any]]
    returned_count: int
    filtered_out_count: int
    applied_safety: dict[str, Any]
    data_notice: str


class CartOutput(BaseModel):
    empty: bool
    items: list[dict[str, Any]]
    item_count: int
    restaurant: dict[str, Any] | None = None
    pricing: PricingBreakdown
    estimated_eta_minutes: int
    budget: float | None = None
    within_budget: bool
    exceeds_user_budget: bool
    requires_extra_confirmation: bool
    safety_issues: list[str] = Field(default_factory=list)
    safety_ok: bool


class PreviewOrderOutput(BaseModel):
    confirmation_id: str
    expires_at: str
    ttl_seconds: int
    restaurant: dict[str, Any]
    items: list[dict[str, Any]]
    delivery_address: str
    profile_address: str
    address_changed: bool
    notes: str = ""
    pricing: PricingBreakdown
    estimated_eta_minutes: int
    budget: float | None = None
    within_budget: bool
    exceeds_user_budget: bool
    requires_extra_confirmation: bool
    safety_verified: bool
    warnings: list[str] = Field(default_factory=list)
    confirmation_instructions: str


class OrderOutput(BaseModel):
    order_id: str
    user_id: str
    restaurant_id: str
    restaurant_name: str
    status: str
    stages: list[str]
    stage_index: int
    delivery_address: str
    notes: str = ""
    items: list[dict[str, Any]]
    pricing: PricingBreakdown
    eta_minutes: int
    eta_remaining_minutes: int
    distance_km: float
    timeline: list[dict[str, Any]]
    can_cancel: bool
    cancel_reason: str | None = None
    refund_amount: float | None = None
    created_at: str
    updated_at: str
