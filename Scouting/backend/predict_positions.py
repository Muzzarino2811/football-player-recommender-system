"""
predict_positions.py
Inference logic for generating natural + alternative position percentages.

Natural positions from the dataset are always 100%.
Alternative positions are predicted from the player's stats using Model B.

Important position-coverage rule:
    AM(CLR) already covers AM(C), AM(L), AM(R), AM(CL), AM(CR), AM(LR), AM(CLR),
    so those AM variants are not returned as alternatives.

    AM(CL) covers only AM(C), AM(L), AM(CL), so AM(R) can still be returned,
    but AM(CR), AM(LR), and AM(CLR) are blocked because they overlap with
    already-covered C or L AM zones.

The same bracket logic is applied to M(...), D(...), and wide defender labels
LB/RB/CB. GK is never returned as an alternative.

Required model:
    models/modelB_position_classifier.pkl trained by the fixed train_models.py,
    where Model B target is exact granular Position 1 labels, not Position 1_Base.
"""

from __future__ import annotations

import os
import pickle
import re
from dataclasses import dataclass

import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.environ.get(
    'FOOTBALL_POSITION_MODEL',
    os.path.join(BASE_DIR, 'models', 'modelB_position_classifier.pkl')
)
DATA_PATH = os.environ.get(
    'FOOTBALL_DATA_PATH',
    os.path.join(BASE_DIR, 'Football_Player_Data-Analysis_Fixed.csv')
)

# Fallback list. The actual valid labels are taken from the trained LabelEncoder
# when possible, so this still works if your dataset/model has more labels later.
OUTFIELD_POSITIONS = [
    'AM(C)', 'AM(CL)', 'AM(CLR)', 'AM(CR)', 'AM(L)', 'AM(LR)', 'AM(R)',
    'D(C)', 'D(CL)', 'D(CLR)', 'D(CR)', 'D(LR)',
    'DMC', 'FW', 'LB',
    'M(C)', 'M(CL)', 'M(CLR)', 'M(CR)', 'M(L)', 'M(LR)', 'M(R)',
    'RB',
]

SIDE_LETTERS = frozenset({'C', 'L', 'R'})
SIDE_FAMILIES = {'AM', 'M', 'D', 'FW', 'DMC'}


@dataclass(frozen=True)
class ParsedPosition:
    original: str
    family: str
    sides: frozenset[str] | None


def clean_position(pos: object) -> str | None:
    """Return a clean uppercase position string or None."""
    if pos is None or pd.isna(pos):
        return None
    pos = str(pos).strip().replace('"', '').upper()
    if pos in {'', '-', 'NAN', 'NONE'}:
        return None
    return pos


def split_positions(pos_value: object) -> list[str]:
    """
    Split Position 2 values safely.
    Example: 'DMC,M(R)' -> ['DMC', 'M(R)']
    """
    cleaned = clean_position(pos_value)
    if cleaned is None:
        return []
    return [p.strip() for p in cleaned.split(',') if p.strip()]


def unique_keep_order(items: list[str]) -> list[str]:
    seen = set()
    result = []
    for item in items:
        key = item.upper()
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result


def parse_position(pos: object) -> ParsedPosition | None:
    """
    Convert a position label into a family + bracket-side coverage.

    Examples:
        AM(CLR) -> family='AM', sides={'C','L','R'}
        AM(CL)  -> family='AM', sides={'C','L'}
        M(R)    -> family='M',  sides={'R'}
        LB      -> family='D',  sides={'L'}
        RB      -> family='D',  sides={'R'}
        CB      -> family='D',  sides={'C'}
        DMC     -> family='DMC', sides=None
        FW      -> family='FW', sides=None
        GK      -> family='GK', sides=None
    """
    cleaned = clean_position(pos)
    if cleaned is None:
        return None

    # Common football aliases used in the dataset/model.
    alias_map = {
        'LB': ('D', frozenset({'L'})),
        'RB': ('D', frozenset({'R'})),
        'CB': ('D', frozenset({'C'})),
        'GK': ('GK', None),
        'FW': ('FW', None),
        'DMC': ('DMC', None),
    }
    if cleaned in alias_map:
        family, sides = alias_map[cleaned]
        return ParsedPosition(cleaned, family, sides)

    # Bracketed labels: AM(CLR), M(CL), D(CR), FW(L), DMC(R), etc.
    match = re.fullmatch(r'([A-Z]+)\(([CLR]+)\)', cleaned)
    if match:
        family = match.group(1)
        sides = frozenset(ch for ch in match.group(2) if ch in SIDE_LETTERS)
        return ParsedPosition(cleaned, family, sides if sides else None)

    # Any other non-bracket label.
    return ParsedPosition(cleaned, cleaned, None)


def build_natural_position_profile(natural_positions: list[str]) -> tuple[set[str], dict[str, set[str]], set[str]]:
    """
    Build natural-position coverage.

    Returns:
        exact_natural:
            Exact dataset labels, for example {'AM(CL)', 'FW'}.

        covered_sides_by_family:
            Side coverage by family, for example {'AM': {'C','L'}}.

        full_family_block:
            Families where the natural label has no bracket and should block the
            whole family, for example FW. This prevents FW(L)/FW(R) alternatives
            if the player is already listed as FW.
    """
    exact_natural: set[str] = set()
    covered_sides_by_family: dict[str, set[str]] = {}
    full_family_block: set[str] = set()

    for pos in natural_positions:
        parsed = parse_position(pos)
        if parsed is None:
            continue

        exact_natural.add(parsed.original)

        if parsed.family == 'GK':
            full_family_block.add('GK')
            continue

        if parsed.sides is None:
            # FW and DMC are treated as full-family natural positions.
            # Example: if natural is FW, do not suggest FW variants.
            if parsed.family in SIDE_FAMILIES:
                full_family_block.add(parsed.family)
            continue

        covered_sides_by_family.setdefault(parsed.family, set()).update(parsed.sides)

    return exact_natural, covered_sides_by_family, full_family_block


def is_allowed_alternative(candidate_pos: str, exact_natural: set[str], covered_sides_by_family: dict[str, set[str]], full_family_block: set[str]) -> bool:
    """
    Decide whether a predicted label should be shown as an alternative.

    Same-family rule:
        A candidate is blocked if it overlaps with natural side coverage.

        Natural AM(CLR): block every AM variant.
        Natural AM(CL):  block AM(C), AM(L), AM(CL), AM(CR), AM(LR), AM(CLR),
                         but allow AM(R).
        Natural AM(C):   allow AM(L), AM(R), and AM(LR), because they are
                         fully outside the natural C side.
    """
    parsed = parse_position(candidate_pos)
    if parsed is None:
        return False

    # Never predict goalkeeper as an alternative.
    if parsed.family == 'GK':
        return False

    # Do not return exact dataset positions as alternatives.
    if parsed.original in exact_natural:
        return False

    # If natural position is a full-family label, block same-family alternatives.
    # Example: natural FW blocks FW, FW(L), FW(R), etc.
    if parsed.family in full_family_block:
        return False

    # If the same family has covered sides, allow only candidates whose sides are
    # fully outside those covered sides.
    covered_sides = covered_sides_by_family.get(parsed.family)
    if covered_sides:
        if parsed.sides is None:
            return False
        if set(parsed.sides).intersection(covered_sides):
            return False

    return True


# ─── MODEL LOADER ─────────────────────────────────────────────────────────────

def load_position_model(model_path: str = MODEL_PATH) -> dict:
    if not os.path.exists(model_path):
        raise FileNotFoundError(
            f"Model not found at {model_path}. Run train_models.py first."
        )
    with open(model_path, 'rb') as f:
        model_data = pickle.load(f)

    # The fixed model must be trained on granular Position 1 labels.
    # If this error appears, you are still using the old modelB pickle.
    if model_data.get('label_type') != 'granular_position':
        raise ValueError(
            "Your modelB_position_classifier.pkl is still the old broad-position model. "
            "Run the fixed train_models.py again so Model B predicts granular positions "
            "like M(L), M(R), AM(CR), D(C), LB, RB, etc."
        )

    return model_data


# ─── MAIN INFERENCE ──────────────────────────────────────────────────────────

def get_position_familiarity(
    player_row: pd.Series,
    model_data: dict,
    top_n: int = 15,
    min_threshold: float = 0.0,
    include_all_above_threshold: bool = False,
) -> dict:
    """
    Return position suitability/familiarity percentages.

    Rules:
    1. Exact Position 1 and Position 2 from the dataset are shown at 100%.
    2. The model predicts exact granular alternative positions.
    3. Bracket coverage is respected:
       - AM(CLR) blocks all AM alternatives.
       - AM(CL) blocks AM(C), AM(L), AM(CL), and overlapping combinations,
         but still allows AM(R).
       - The same logic applies to M(...), D(...), LB/RB/CB aliases, FW(...),
         and DMC(...) if those labels exist in your model.
    4. GK is never shown as an alternative.
    5. Alternative percentages use raw model probability * 100, not re-normalized.
       This prevents weak alternatives from becoming fake 90%-100% scores.
    """

    pos1 = clean_position(player_row.get('Position 1'))
    pos2_items = split_positions(player_row.get('Position 2'))

    natural_positions = unique_keep_order(([pos1] if pos1 else []) + pos2_items)
    familiarity = {pos: 100.0 for pos in natural_positions}

    # Goalkeepers: keep only natural GK output.
    if pos1 == 'GK':
        return familiarity

    exact_natural, covered_sides_by_family, full_family_block = build_natural_position_profile(natural_positions)

    clf = model_data['model']
    le = model_data['label_encoder']
    expected_features = model_data['features']

    input_data = {}
    for col in model_data['stats_cols']:
        val = player_row.get(col, 0.0)
        input_data[col] = float(val) if pd.notna(val) else 0.0

    player_formation = str(player_row.get('Team Formation', '')).strip()
    for form_col in model_data['formations']:
        target_form = form_col.replace('form_', '')
        input_data[form_col] = 1 if player_formation == target_form else 0

    X_pred = pd.DataFrame([input_data])

    # Add any missing expected columns with 0, then order exactly like training.
    for col in expected_features:
        if col not in X_pred.columns:
            X_pred[col] = 0
    X_pred = X_pred[expected_features]

    probabilities = clf.predict_proba(X_pred)[0]
    raw_probs = {
        str(le.classes_[i]).upper(): float(prob) * 100.0
        for i, prob in enumerate(probabilities)
    }

    valid_model_positions = {str(cls).upper() for cls in le.classes_}
    valid_positions = valid_model_positions if valid_model_positions else set(OUTFIELD_POSITIONS)

    alternative_probs = {
        pos: pct
        for pos, pct in raw_probs.items()
        if pos in valid_positions
        and is_allowed_alternative(pos, exact_natural, covered_sides_by_family, full_family_block)
    }

    sorted_alts = sorted(alternative_probs.items(), key=lambda x: x[1], reverse=True)

    # If all alternatives are below the threshold, still show the best one.
    if sorted_alts and sorted_alts[0][1] < min_threshold:
        effective_threshold = 0.0
    else:
        effective_threshold = min_threshold

    added = 0
    for pos, pct in sorted_alts:
        if not include_all_above_threshold and added >= top_n:
            break
        if pct >= effective_threshold:
            familiarity[pos] = round(pct, 1)
            added += 1
            effective_threshold = min_threshold

    # Keep natural 100% first, then alternatives from highest to lowest.
    natural_part = {p: familiarity[p] for p in natural_positions if p in familiarity}
    alt_part = {
        p: v for p, v in sorted(
            familiarity.items(), key=lambda x: x[1], reverse=True
        )
        if p not in natural_part
    }
    return {**natural_part, **alt_part}


# ─── STANDALONE TEST ─────────────────────────────────────────────────────────

if __name__ == '__main__':
    df = pd.read_csv(DATA_PATH, encoding='latin1')
    model_dict = load_position_model()

    # Change this name to test another player.
    player_name = 'Valverde'
    test_player = df[df['Player Name'].str.contains(player_name, case=False, na=False)].iloc[0]

    familiarity_scores = get_position_familiarity(
        test_player,
        model_dict,
        top_n=15,
        min_threshold=0.0,
    )

    print(f"\nFamiliarity for {test_player['Player Name']}:")
    for pos, pct in familiarity_scores.items():
        print(f"  {pos}: {pct}%")
