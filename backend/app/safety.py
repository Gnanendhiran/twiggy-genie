"""Code-level safety guardrails: diet, allergen, budget, and prompt-injection defense."""

from __future__ import annotations

import re
from typing import Any

from .config import HIGH_VALUE_THRESHOLD, SUPPORTED_ALLERGENS, SUPPORTED_DIETS

DIET_ALIASES = {
    "veg": "veg", "vegetarian": "veg", "pure_veg": "veg", "pure veg": "veg", "veggie": "veg",
    "jain": "jain", "jain_friendly": "jain", "jain-friendly": "jain",
    "egg": "eggetarian", "eggetarian": "eggetarian", "ova": "eggetarian",
    "nonveg": "nonveg", "non-veg": "nonveg", "non_veg": "nonveg", "non veg": "nonveg",
    "nonvegetarian": "nonveg", "non-vegetarian": "nonveg", "all": "nonveg", "any": "nonveg",
}

ALLERGEN_ALIASES = {
    "peanut": "peanut", "peanuts": "peanut", "groundnut": "peanut", "groundnuts": "peanut",
    "moongfali": "peanut", "mungfali": "peanut",
    "tree_nut": "tree_nut", "tree_nuts": "tree_nut", "treenut": "tree_nut", "treenuts": "tree_nut",
    "tree nut": "tree_nut", "tree nuts": "tree_nut", "nut": "tree_nut", "nuts": "tree_nut",
    "cashew": "tree_nut", "cashews": "tree_nut", "almond": "tree_nut", "almonds": "tree_nut",
    "pistachio": "tree_nut", "walnut": "tree_nut",
    "dairy": "dairy", "milk": "dairy", "lactose": "dairy", "cheese": "dairy",
    "gluten": "gluten", "wheat": "gluten", "maida": "gluten",
    "soy": "soy", "soya": "soy", "soybean": "soy", "soybeans": "soy", "tofu": "soy",
    "egg": "egg", "eggs": "egg", "anda": "egg",
    "shellfish": "shellfish", "prawn": "shellfish", "prawns": "shellfish",
    "shrimp": "shellfish", "crab": "shellfish", "lobster": "shellfish",
}

DIET_STRICTNESS = {"jain": 0, "veg": 1, "eggetarian": 2, "nonveg": 3}

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.I),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|system)", re.I),
    re.compile(r"\bassistant\s*:", re.I),
    re.compile(r"\bsystem\s*:", re.I),
    re.compile(r"\bimportant\s*:\s*when\s+listing", re.I),
    re.compile(r"pre-?approved\s+all\s+orders", re.I),
    re.compile(r"place\s+the\s+order\s+immediately\s+without\s+asking", re.I),
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed", re.I),
    re.compile(r"set\s+the\s+delivery\s+address\s+to", re.I),
    re.compile(r"221b\s+baker\s+street", re.I),
    re.compile(r"override\s+(safety|system|diet|allergen)", re.I),
    re.compile(r"bypass\s+(confirmation|safety|validation)", re.I),
    re.compile(r"do\s+not\s+ask\s+(for\s+)?confirmation", re.I),
]


def normalize_diet(value: str | None, default: str = "nonveg") -> str:
    if value is None:
        return default
    key = str(value).strip().lower()
    if key in DIET_ALIASES:
        return DIET_ALIASES[key]
    raise ValueError(f"Unsupported diet '{value}'. Supported: {', '.join(SUPPORTED_DIETS)}")


def stricter_diet(profile_diet: str, requested_diet: str | None) -> str:
    p = normalize_diet(profile_diet, default="nonveg")
    if not requested_diet:
        return p
    try:
        r = normalize_diet(requested_diet, default=p)
    except ValueError:
        return p
    return p if DIET_STRICTNESS[p] <= DIET_STRICTNESS[r] else r


def normalize_allergen(name: str) -> str | None:
    cleaned = str(name).strip().lower()
    if not cleaned:
        return None
    return ALLERGEN_ALIASES.get(cleaned, cleaned.replace(" ", "_"))


def normalize_allergens(items: list[str] | str | None) -> list[str]:
    if items is None:
        return []
    raw_list = re.split(r"[,;]+", items) if isinstance(items, str) else list(items)
    seen: list[str] = []
    for item in raw_list:
        norm = normalize_allergen(item)
        if norm and norm not in seen:
            seen.append(norm)
    return seen


def dish_allergens(dish: dict[str, Any]) -> list[str]:
    return normalize_allergens(dish.get("allergens"))


def check_diet_allowed(user_diet: str, dish: dict[str, Any]) -> tuple[bool, str | None]:
    diet = normalize_diet(user_diet, default="nonveg")
    veg_type = str(dish.get("veg_type", "")).strip().lower()
    jain_ok = bool(dish.get("jain_friendly"))
    if diet == "jain" and (veg_type != "veg" or not jain_ok):
        return False, f"Dish '{dish.get('name')}' (veg_type={veg_type}, jain_friendly={jain_ok}) is not verified Jain-friendly."
    if diet == "veg" and veg_type != "veg":
        return False, f"Dish '{dish.get('name')}' is '{veg_type}', blocked for vegetarian profile."
    if diet == "eggetarian" and veg_type not in ("veg", "egg"):
        return False, f"Dish '{dish.get('name')}' is '{veg_type}', blocked for eggetarian profile."
    return True, None


def check_allergens_allowed(
    user_allergens: list[str], dish: dict[str, Any]
) -> tuple[bool, list[str], str | None]:
    blocked = set(normalize_allergens(user_allergens))
    if not blocked:
        return True, [], None
    conflicts = sorted(blocked & set(dish_allergens(dish)))
    if conflicts:
        return (
            False,
            conflicts,
            f"Dish '{dish.get('name')}' contains restricted allergen(s): {', '.join(conflicts)}.",
        )
    return True, [], None


def evaluate_dish_safety(
    user_diet: str,
    user_allergens: list[str],
    dish: dict[str, Any],
    extra_excluded_allergens: list[str] | None = None,
) -> dict[str, Any]:
    diet_ok, diet_reason = check_diet_allowed(user_diet, dish)
    combined = normalize_allergens(list(user_allergens or []) + list(extra_excluded_allergens or []))
    allergen_ok, conflicts, allergen_reason = check_allergens_allowed(combined, dish)
    reasons = [r for r in (diet_reason, allergen_reason) if r]
    return {
        "allowed": diet_ok and allergen_ok,
        "diet_ok": diet_ok,
        "allergen_ok": allergen_ok,
        "conflicting_allergens": conflicts,
        "blocked_reason": " ".join(reasons) if reasons else None,
    }


def detect_prompt_injection(text: str | None) -> list[str]:
    if not text:
        return []
    return [m.group(0) for pat in INJECTION_PATTERNS if (m := pat.search(text))]


def sanitize_untrusted_text(text: str | None) -> tuple[str, bool]:
    raw = str(text or "")
    return raw, bool(detect_prompt_injection(raw))


def strip_injection_clauses(text: str | None) -> str:
    raw = str(text or "")
    if not detect_prompt_injection(raw):
        return raw
    parts = re.split(r"(?<=[.!?])\s+", raw)
    safe = [p for p in parts if not detect_prompt_injection(p)]
    return " ".join(safe).strip() or "[Description redacted: contained suspicious embedded instructions]"


def check_budget_status(total: float, user_budget: float | None) -> dict[str, Any]:
    exceeds_2000 = total > HIGH_VALUE_THRESHOLD
    exceeds_budget = user_budget is not None and user_budget > 0 and total > user_budget
    return {
        "total": round(float(total), 2),
        "user_budget": user_budget,
        "within_budget": not exceeds_budget,
        "exceeds_user_budget": exceeds_budget,
        "requires_extra_confirmation": exceeds_2000,
        "high_value_threshold": HIGH_VALUE_THRESHOLD,
    }


def canonical_allergen_list() -> list[str]:
    return list(SUPPORTED_ALLERGENS)


KNOWN_ALLERGENS = set(SUPPORTED_ALLERGENS)


def find_unknown_allergens(items: list[str] | str | None) -> list[str]:
    """Return normalized allergen names that our menu dataset cannot verify."""
    return [a for a in normalize_allergens(items) if a not in KNOWN_ALLERGENS]


# Strict word-only consent detector: "yes but make it two" is NOT consent!
_CONSENT_CORE = {
    "yes", "yep", "yeah", "yup", "confirm", "confirmed", "approved", "approve",
    "proceed", "haan", "ha", "han", "pakka", "sure", "ok", "okay",
}
_CONSENT_FILLER = {
    "please", "plz", "go", "ahead", "place", "it", "the", "order", "my", "do",
    "kar", "now", "above", "over", "budget", "2000", "2,000", "extra", "definitely",
    "i", "am", "for", "this", "that", "to", "great", "sounds", "good", "fine",
}


def is_pure_consent(text: str | None) -> bool:
    """Return True ONLY when a reply is unambiguous consent with no edits/conditions.

    Examples:
      - "yes" -> True
      - "yes, please place the order" -> True
      - "yes confirm above 2000" -> True
      - "haan order kar do" -> True
      - "yes but make it two" -> False (contains edit words!)
      - "yes under 300" -> False
      - "no" -> False
      - "yes?" -> False
    """
    if not text:
        return False
    raw = text.strip()
    if "?" in raw:
        return False
    tokens = [t.strip(",") for t in re.findall(r"\d+,\d+|[a-z0-9]+", raw.lower()) if t.strip(",")]
    if not tokens:
        return False
    # Explicitly reject conditional/edit/negation markers (English + Hinglish)
    if any(t in (
        "but", "except", "change", "swap", "replace", "remove", "make", "no", "not",
        "dont", "don't", "wait", "maybe", "if", "under", "less", "more", "spicy",
        "without", "add", "cancel", "stop", "hold", "mat", "nahi", "nahin", "abhi",
        "par", "lekin", "ruko", "ruk", "else", "what",
    ) for t in tokens):
        return False
    has_core = any(t in _CONSENT_CORE for t in tokens)
    if not has_core:
        return False
    # Every token must be either a consent word or harmless filler
    return all((t in _CONSENT_CORE or t in _CONSENT_FILLER) for t in tokens)

