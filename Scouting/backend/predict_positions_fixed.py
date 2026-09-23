"""
predict_positions.py / predict_positions_fixed.py
Balanced UI-friendly position familiarity prediction.

Main idea:
- Natural positions from the dataset are always 100%.
- Predicted alternatives are still ranked by Model B probabilities, so the order
  is based on player statistics learned by the model.
- The displayed percentage for predicted alternatives is a relative suitability
  score, not the raw classifier probability. This avoids confusing outputs like
  DMC 4%, RB 2%, M(C) 1% even when those are the best available alternatives.
- Every outfield player returns at least 2 and at most 3 predicted alternatives.
- Goalkeepers return only natural GK positions.
"""

from __future__ import annotations

import os
import pickle
from itertools import combinations
from typing import Any

import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.environ.get(
    "FOOTBALL_POSITION_MODEL",
    os.path.join(BASE_DIR, "models", "modelB_position_classifier.pkl"),
)
DATA_PATH = os.environ.get(
    "FOOTBALL_DATA_PATH",
    os.path.join(BASE_DIR, "Football_Player_Data-Analysis_Fixed.csv"),
)

OUTFIELD_POSITIONS = [
    "AM(C)", "AM(CL)", "AM(CLR)", "AM(CR)", "AM(L)", "AM(LR)", "AM(R)",
    "D(C)", "D(CL)", "D(CLR)", "D(CR)", "D(LR)",
    "DMC", "FW", "LB",
    "M(C)", "M(CL)", "M(CLR)", "M(CR)", "M(L)", "M(LR)", "M(R)",
    "RB",
]


def clean_position(pos: Any) -> str | None:
    if pos is None or pd.isna(pos):
        return None
    pos = str(pos).strip().replace('"', "").upper()
    if pos in {"", "-", "NAN", "NONE"}:
        return None
    return pos


def split_positions(pos_value: Any) -> list[str]:
    cleaned = clean_position(pos_value)
    if cleaned is None:
        return []
    return [p.strip() for p in cleaned.split(",") if p.strip()]


def unique_keep_order(items: list[str]) -> list[str]:
    seen = set()
    result = []
    for item in items:
        if not item:
            continue
        key = item.upper()
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result


def _bracket_letters(pos: str) -> tuple[str, set[str]]:
    """Return base and bracket letters: AM(CL) -> ('AM', {'C','L'})."""
    p = clean_position(pos) or ""
    if "(" not in p or ")" not in p:
        return p, set()
    base = p.split("(", 1)[0]
    letters = set(p.split("(", 1)[1].split(")", 1)[0])
    letters = {x for x in letters if x in {"C", "L", "R"}}
    return base, letters


def _all_side_variants(base: str) -> list[str]:
    variants = []
    for r in range(1, 4):
        for combo in combinations("CLR", r):
            variants.append(f"{base}({''.join(combo)})")
    return variants


def blocked_alternative_positions(natural_positions: list[str]) -> set[str]:
    """
    Blocks positions already covered by the player's natural positions.

    Example:
    - AM(CLR) blocks every AM(...) variant.
    - AM(CL) blocks AM(C), AM(L), AM(CL), and combination variants that overlap
      with C/L, so AM(R) is the clean remaining AM-side alternative.
    - LB blocks LB and D(L).
    """
    blocked: set[str] = set()

    for raw_pos in natural_positions:
        pos = clean_position(raw_pos)
        if not pos:
            continue

        blocked.add(pos)

        aliases = {
            "LB": {"LB", "D(L)"},
            "RB": {"RB", "D(R)"},
            "CB": {"CB", "D(C)"},
            "D(C)": {"D(C)", "CB"},
            "D(L)": {"D(L)", "LB"},
            "D(R)": {"D(R)", "RB"},
            "FW": {"FW", "FW(L)", "FW(R)", "FW(LR)"},
        }

        if pos in aliases:
            blocked.update(aliases[pos])

        base, letters = _bracket_letters(pos)
        if base in {"AM", "M", "D", "DMC", "FW"} and letters:
            for variant in _all_side_variants(base):
                _, variant_letters = _bracket_letters(variant)
                # Block variants that overlap the already-covered side(s).
                if variant_letters & letters:
                    blocked.add(variant)

            if base == "D":
                if "C" in letters:
                    blocked.add("CB")
                if "L" in letters:
                    blocked.add("LB")
                if "R" in letters:
                    blocked.add("RB")

    return blocked


def load_position_model(model_path: str = MODEL_PATH) -> dict:
    if not os.path.exists(model_path):
        raise FileNotFoundError(
            f"Model not found at {model_path}. Run train_models.py first."
        )

    with open(model_path, "rb") as f:
        model_data = pickle.load(f)

    if model_data.get("label_type") != "granular_position":
        raise ValueError(
            "Your modelB_position_classifier.pkl is still the old broad-position model. "
            "Run the fixed train_models.py again so Model B predicts granular positions."
        )

    return model_data


def _alternative_display_pct(raw_pct: float, top_raw_pct: float, rank_index: int) -> float:
    """
    Converts raw classifier probability into a UI-friendly relative suitability score.

    The ranking still comes from the model probability. The display score is made
    less tiny because it represents 'best alternative suitability', not the raw
    probability of the model class.
    """
    if top_raw_pct <= 0:
        return max(45.0, 70.0 - rank_index * 6.0)

    ratio = max(0.0, min(1.0, raw_pct / top_raw_pct))

    # If the classifier is very confident, the best alternative can approach 92.
    # If raw probabilities are weak, the best alternative still stays readable.
    absolute_confidence = max(0.0, min(1.0, top_raw_pct / 25.0))
    top_cap = 78.0 + (14.0 * absolute_confidence)  # 78 → 92

    pct = 50.0 + ((top_cap - 50.0) * (ratio ** 0.45))
    pct -= rank_index * 4.5

    return round(float(max(45.0, min(92.0, pct))), 1)


def get_position_familiarity(
    player_row: pd.Series,
    model_data: dict,
    top_n: int = 3,
    min_threshold: float = 0.0,
    include_all_above_threshold: bool = False,
    min_predicted: int = 2,
    max_predicted: int = 3,
    use_relative_display_score: bool = True,
) -> dict[str, float]:
    """
    Return natural + predicted alternative position familiarity.

    Parameters
    ----------
    top_n:
        Maximum number of predicted alternatives requested by the caller.
    min_predicted:
        Minimum predicted alternatives for outfield players.
    max_predicted:
        Maximum predicted alternatives for outfield players.
    min_threshold:
        Raw model-probability threshold. The function will still return
        min_predicted alternatives even if they are below this threshold.
    use_relative_display_score:
        If True, predicted percentages are relative suitability scores.
        If False, predicted percentages are raw model probabilities * 100.
    """
    pos1 = clean_position(player_row.get("Position 1"))
    pos2_items = split_positions(player_row.get("Position 2"))

    natural_positions = unique_keep_order(([pos1] if pos1 else []) + pos2_items)
    familiarity: dict[str, float] = {pos: 100.0 for pos in natural_positions}

    if pos1 == "GK":
        return familiarity

    min_predicted = max(0, int(min_predicted))
    max_predicted = max(min_predicted, int(max_predicted))
    requested_n = max(min_predicted, min(max_predicted, int(top_n) if top_n else max_predicted))

    clf = model_data["model"]
    le = model_data["label_encoder"]
    expected_features = model_data["features"]

    input_data: dict[str, float] = {}
    for col in model_data.get("stats_cols", []):
        val = player_row.get(col, 0.0)
        input_data[col] = float(val) if pd.notna(val) else 0.0

    player_formation = str(player_row.get("Team Formation", "")).strip()
    for form_col in model_data.get("formations", []):
        target_form = form_col.replace("form_", "")
        input_data[form_col] = 1.0 if player_formation == target_form else 0.0

    X_pred = pd.DataFrame([input_data])
    for col in expected_features:
        if col not in X_pred.columns:
            X_pred[col] = 0.0
    X_pred = X_pred[expected_features]

    probabilities = clf.predict_proba(X_pred)[0]
    raw_probs = {
        str(le.classes_[i]).upper(): float(prob) * 100.0
        for i, prob in enumerate(probabilities)
    }

    blocked = blocked_alternative_positions(natural_positions)

    alternatives = [
        (pos, pct)
        for pos, pct in raw_probs.items()
        if pos in OUTFIELD_POSITIONS and pos not in blocked
    ]
    alternatives.sort(key=lambda x: x[1], reverse=True)

    if not alternatives:
        return familiarity

    # First take alternatives that pass threshold, then backfill until min_predicted.
    selected: list[tuple[str, float]] = []
    for pos, raw_pct in alternatives:
        if len(selected) >= requested_n:
            break
        if raw_pct >= min_threshold:
            selected.append((pos, raw_pct))

    if len(selected) < min_predicted:
        selected_positions = {pos for pos, _ in selected}
        for pos, raw_pct in alternatives:
            if len(selected) >= min_predicted:
                break
            if pos not in selected_positions:
                selected.append((pos, raw_pct))
                selected_positions.add(pos)

    selected = selected[:requested_n]
    top_raw = selected[0][1] if selected else 0.0

    for rank_index, (pos, raw_pct) in enumerate(selected):
        if use_relative_display_score:
            pct = _alternative_display_pct(raw_pct, top_raw, rank_index)
        else:
            pct = round(raw_pct, 1)
        familiarity[pos] = pct

    natural_part = {p: familiarity[p] for p in natural_positions if p in familiarity}
    alt_part = {p: familiarity[p] for p, _ in selected if p in familiarity}
    return {**natural_part, **alt_part}


if __name__ == "__main__":
    df = pd.read_csv(DATA_PATH, encoding="utf-8-sig")
    model_dict = load_position_model()

    player_name = "Demb"
    test_player = df[df["Player Name"].str.contains(player_name, case=False, na=False)].iloc[0]

    scores = get_position_familiarity(
        test_player,
        model_dict,
        top_n=3,
        min_threshold=0.0,
        min_predicted=2,
        max_predicted=3,
    )

    print(f"\nFamiliarity for {test_player['Player Name']}:")
    for pos, pct in scores.items():
        print(f"  {pos}: {pct}%")
