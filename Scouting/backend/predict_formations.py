"""
predict_formations.py
Formation suitability / compatibility prediction for football players.

Required model:
    models/modelC_formation_classifier.pkl

Train it by running:
    python train_models.py

Example usage:
    python predict_formations.py --player-name "Ousmane Dembélé" --top-n 8
    python predict_formations.py --player-name "Cole Palmer" --top-n 10 --ml-weight 0.8
    python predict_formations.py --player-name "Pedri" --top-n 10 --full-table

Interpretation:
    - Current dataset formation is shown as 100% observed tactical context.
    - Alternative formations are suitability scores, not guaranteed tactical facts.
    - Alternative scores combine model fit, tactical role fit, and similarity to the current formation.
"""

from __future__ import annotations

import argparse
import io
import os
import pickle
import re
from itertools import combinations
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.environ.get("FOOTBALL_DATA_PATH", os.path.join(BASE_DIR, "Football_Player_Data-Analysis_Fixed.csv"))
MODEL_PATH = os.environ.get("FOOTBALL_FORMATION_MODEL", os.path.join(BASE_DIR, "models", "modelC_formation_classifier.pkl"))
POSITION_MODEL_PATH = os.environ.get("FOOTBALL_POSITION_MODEL", os.path.join(BASE_DIR, "models", "modelB_position_classifier.pkl"))

ROLE_GROUPS = {
    "GK": ["GK"],
    "DEF": [
        "D(C)", "D(L)", "D(R)", "D(CL)", "D(CR)", "D(LR)", "D(CLR)",
        "LB", "RB", "CB",
    ],
    "MID": [
        "DMC", "DMC(L)", "DMC(R)",
        "M(C)", "M(L)", "M(R)", "M(CL)", "M(CR)", "M(LR)", "M(CLR)",
        "AM(C)",
    ],
    "FWD": [
        "FW", "FW(L)", "FW(R)", "FW(LR)",
        "AM(L)", "AM(R)", "AM(CL)", "AM(CR)", "AM(LR)", "AM(CLR)",
    ],
}
POS_TO_GROUP = {pos: grp for grp, positions in ROLE_GROUPS.items() for pos in positions}

POSITION_FAMILY_COLUMNS = ["fam_GK", "fam_CB", "fam_FB", "fam_WB", "fam_DM", "fam_CM", "fam_WM", "fam_AM", "fam_W", "fam_ST"]

FORMATION_ROLE_WEIGHTS: Dict[str, Dict[str, float]] = {
    "4-3-3": {
        "GK": 1.0, "CB": 1.0, "FB": 1.0, "DM": 0.85, "CM": 1.0,
        "AM": 0.75, "W": 1.0, "ST": 1.0, "WM": 0.75, "WB": 0.70,
    },
    "4-2-3-1": {
        "GK": 1.0, "CB": 1.0, "FB": 1.0, "DM": 1.0, "CM": 0.90,
        "AM": 1.0, "W": 1.0, "ST": 1.0, "WM": 0.80, "WB": 0.70,
    },
    "4-4-2": {
        "GK": 1.0, "CB": 1.0, "FB": 1.0, "DM": 0.70, "CM": 1.0,
        "AM": 0.65, "W": 0.80, "WM": 1.0, "ST": 1.0, "WB": 0.70,
    },
    "4-1-4-1": {
        "GK": 1.0, "CB": 1.0, "FB": 1.0, "DM": 1.0, "CM": 1.0,
        "AM": 0.70, "W": 0.80, "WM": 1.0, "ST": 1.0, "WB": 0.70,
    },
    "4-5-1": {
        "GK": 1.0, "CB": 1.0, "FB": 1.0, "DM": 0.85, "CM": 1.0,
        "AM": 0.75, "W": 0.85, "WM": 1.0, "ST": 1.0, "WB": 0.70,
    },
    "3-4-3": {
        "GK": 1.0, "CB": 1.0, "FB": 0.75, "WB": 1.0, "DM": 0.75,
        "CM": 1.0, "WM": 0.90, "AM": 0.80, "W": 1.0, "ST": 1.0,
    },
    "3-4-2-1": {
        "GK": 1.0, "CB": 1.0, "FB": 0.75, "WB": 1.0, "DM": 0.80,
        "CM": 1.0, "WM": 0.90, "AM": 1.0, "W": 0.90, "ST": 1.0,
    },
    "3-4-1-2": {
        "GK": 1.0, "CB": 1.0, "FB": 0.75, "WB": 1.0, "DM": 0.80,
        "CM": 1.0, "WM": 0.85, "AM": 1.0, "W": 0.75, "ST": 1.0,
    },
    "3-5-2": {
        "GK": 1.0, "CB": 1.0, "FB": 0.75, "WB": 1.0, "DM": 0.90,
        "CM": 1.0, "WM": 0.85, "AM": 0.75, "W": 0.65, "ST": 1.0,
    },
    "3-1-4-2": {
        "GK": 1.0, "CB": 1.0, "FB": 0.75, "WB": 1.0, "DM": 1.0,
        "CM": 1.0, "WM": 1.0, "AM": 0.70, "W": 0.70, "ST": 1.0,
    },
    "5-3-2": {
        "GK": 1.0, "CB": 1.0, "FB": 0.85, "WB": 1.0, "DM": 0.85,
        "CM": 1.0, "WM": 0.75, "AM": 0.70, "W": 0.60, "ST": 1.0,
    },
    "5-4-1": {
        "GK": 1.0, "CB": 1.0, "FB": 0.85, "WB": 1.0, "DM": 0.80,
        "CM": 1.0, "WM": 1.0, "AM": 0.65, "W": 0.75, "ST": 1.0,
    },
}

FORMATION_DESCRIPTIONS = {
    "4-3-3": "Back four with front three; strong fit for wide forwards and single striker profiles.",
    "4-2-3-1": "Back four with double pivot and three attacking midfielders behind one striker.",
    "4-4-2": "Back four with two central midfielders, wide midfielders, and two strikers.",
    "4-1-4-1": "Back four with one defensive midfielder, midfield four, and one striker.",
    "4-5-1": "Compact midfield-five structure with one striker.",
    "3-4-3": "Three centre-backs with wide wingbacks and a front three.",
    "3-4-2-1": "Three centre-backs, wingbacks, two attacking midfielders, and one striker.",
    "3-4-1-2": "Three centre-backs, wingbacks, one central attacking midfielder, and two strikers.",
    "3-5-2": "Three centre-backs, wingbacks, central midfield density, and two strikers.",
    "3-1-4-2": "Three centre-backs, one defensive midfielder, midfield four, and two strikers.",
    "5-3-2": "Five-defender structure with wingbacks, central midfield three, and two strikers.",
    "5-4-1": "Five-defender structure with midfield four and one striker.",
}

# ─── DATA HELPERS ────────────────────────────────────────────────────────────

def read_csv_robust(path: str) -> pd.DataFrame:
    with open(path, "rb") as f:
        raw = f.read()
    last_error = None
    for enc in ["utf-8-sig", "utf-8", "latin1"]:
        try:
            content = raw.replace(b"\r", b"\n").decode(enc)
            lines = [line.strip('"') for line in content.split("\n") if line.strip()]
            return pd.read_csv(io.StringIO("\n".join(lines)), on_bad_lines="skip")
        except Exception as exc:
            last_error = exc
    raise RuntimeError(f"Could not read CSV. Last error: {last_error}")


def clean_text(value: Any) -> str:
    if value is None or pd.isna(value):
        return ""
    return str(value).strip().replace('"', "")


def clean_position(value: Any) -> str:
    return clean_text(value).upper()


def split_positions(value: Any) -> List[str]:
    text = clean_position(value)
    if not text or text in {"NAN", "NONE", "-"}:
        return []
    return [p.strip().upper() for p in text.split(",") if p.strip()]


def normalize_formation(value: Any) -> str:
    text = clean_text(value).upper()
    return re.sub(r"\s+", "", text)


def infer_role_group(position_1: Any) -> str:
    p = clean_position(position_1)
    if p in POS_TO_GROUP:
        return POS_TO_GROUP[p]
    if p == "GK":
        return "GK"
    if p in {"LB", "RB", "CB"} or p.startswith("D("):
        return "DEF"
    if p.startswith("DMC") or p.startswith("M(") or p == "AM(C)":
        return "MID"
    if p == "FW" or p.startswith("FW") or p.startswith("AM("):
        return "FWD"
    return "OTHER"


def _bracket_combinations(letters: str) -> List[str]:
    letters = "".join([x for x in "CLR" if x in letters.upper()])
    combos: List[str] = []
    for r in range(1, len(letters) + 1):
        for combo in combinations(letters, r):
            combos.append("".join(combo))
    return combos


def expand_position(pos: Any) -> Set[str]:
    p = clean_position(pos)
    if not p:
        return set()
    aliases = {
        "LB": {"LB", "D(L)"},
        "RB": {"RB", "D(R)"},
        "CB": {"CB", "D(C)"},
        "D(C)": {"D(C)", "CB"},
        "D(L)": {"D(L)", "LB"},
        "D(R)": {"D(R)", "RB"},
    }
    if p in aliases:
        return aliases[p]
    covered = {p}
    if "(" in p and ")" in p:
        base = p.split("(", 1)[0]
        letters = p.split("(", 1)[1].split(")", 1)[0]
        for combo in _bracket_combinations(letters):
            covered.add(f"{base}({combo})")
        if base == "D":
            if "C" in letters:
                covered.add("CB")
            if "L" in letters:
                covered.add("LB")
            if "R" in letters:
                covered.add("RB")
    return covered


def player_position_set(row: pd.Series) -> Set[str]:
    positions: Set[str] = set()
    for p in split_positions(row.get("Position 1", "")):
        positions.update(expand_position(p))
    for p in split_positions(row.get("Position 2", "")):
        positions.update(expand_position(p))
    return positions


def position_families_from_positions(positions: Set[str]) -> Set[str]:
    families: Set[str] = set()
    for pos in positions:
        p = clean_position(pos)
        if not p:
            continue
        if p == "GK":
            families.add("GK")
        if p in {"CB", "D(C)"} or p.startswith("D(C"):
            families.add("CB")
        if p in {"LB", "RB", "D(L)", "D(R)", "D(LR)", "D(CL)", "D(CR)", "D(CLR)"}:
            families.add("FB")
            families.add("WB")
        if p.startswith("DMC"):
            families.add("DM")
        if p.startswith("M("):
            if "C" in p:
                families.add("CM")
            if "L" in p or "R" in p:
                families.add("WM")
                families.add("WB")
        if p.startswith("AM("):
            if "C" in p:
                families.add("AM")
            if "L" in p or "R" in p:
                families.add("W")
        if p == "FW" or p.startswith("FW"):
            families.add("ST")
    return families


def load_data(path: str = DATA_PATH) -> pd.DataFrame:
    df = read_csv_robust(path)
    for col in ["Player Name", "Player Team", "Team Formation", "Position 1", "Position 2"]:
        if col in df.columns:
            df[col] = df[col].apply(clean_text)
    df["Team Formation"] = df["Team Formation"].apply(normalize_formation)
    df["Position 1"] = df["Position 1"].apply(clean_position)
    df["Position 2"] = df["Position 2"].apply(lambda x: ",".join(split_positions(x)))
    df["role_group"] = df["Position 1"].apply(infer_role_group)

    skip_cols = {"Player Name", "Player Team", "Team Formation", "Position 1", "Position 2", "role_group"}
    for col in df.columns:
        if col not in skip_cols:
            df[col] = pd.to_numeric(df[col].astype(str).str.strip().replace("-", np.nan), errors="coerce")
    df = df.fillna(0.0)
    return df

# ─── MODEL LOADING ───────────────────────────────────────────────────────────

def load_formation_model(model_path: str = MODEL_PATH) -> Dict[str, Any]:
    if not os.path.exists(model_path):
        raise FileNotFoundError(
            f"Formation model not found: {model_path}\n"
            "Run: python train_models.py first."
        )
    with open(model_path, "rb") as f:
        model_data = pickle.load(f)
    if model_data.get("model_tag") != "modelC_formation_suitability":
        raise ValueError("This is not a Model C formation suitability pickle. Re-run the updated train_models.py.")
    return model_data


def load_position_model(model_path: str = POSITION_MODEL_PATH) -> Optional[Dict[str, Any]]:
    if not os.path.exists(model_path):
        return None
    try:
        with open(model_path, "rb") as f:
            model_data = pickle.load(f)
        if model_data.get("label_type") != "granular_position":
            return None
        return model_data
    except Exception:
        return None

# ─── FEATURE BUILDING ────────────────────────────────────────────────────────

def build_base_formation_input(player_row: pd.Series, model_data: Dict[str, Any]) -> pd.DataFrame:
    input_data: Dict[str, float] = {}

    # Numeric/stat columns.
    for col in model_data.get("stats_cols", []):
        value = player_row.get(col, 0.0)
        input_data[col] = float(value) if pd.notna(value) else 0.0

    # One-hot columns are reconstructed from feature names.
    pos1 = clean_position(player_row.get("Position 1", ""))
    pos2_items = split_positions(player_row.get("Position 2", ""))
    role = infer_role_group(pos1)
    families = position_families_from_positions(player_position_set(player_row))

    for feature in model_data["features"]:
        if feature.startswith("pos1_"):
            input_data[feature] = 1.0 if feature == f"pos1_{pos1}" else 0.0
        elif feature.startswith("pos2_"):
            wanted = feature.replace("pos2_", "")
            input_data[feature] = 1.0 if wanted in pos2_items else 0.0
        elif feature.startswith("role_"):
            input_data[feature] = 1.0 if feature == f"role_{role}" else 0.0
        elif feature.startswith("fam_"):
            wanted = feature.replace("fam_", "")
            input_data[feature] = 1.0 if wanted in families else 0.0
        elif feature not in input_data:
            input_data[feature] = 0.0

    X = pd.DataFrame([input_data])
    return X[model_data["features"]]


def get_predicted_position_families(
    player_row: pd.Series,
    min_position_pct: float = 5.0,
    top_n: int = 8,
) -> Tuple[Set[str], List[Tuple[str, float]]]:
    """Optionally use Model B predicted positions to enrich formation role compatibility."""
    model_data = load_position_model()
    if model_data is None:
        return set(), []

    model = model_data["model"]
    le = model_data["label_encoder"]

    input_data: Dict[str, float] = {}
    for col in model_data.get("stats_cols", []):
        value = player_row.get(col, 0.0)
        input_data[col] = float(value) if pd.notna(value) else 0.0

    current_form = normalize_formation(player_row.get("Team Formation", ""))
    for form_col in model_data.get("formations", []):
        target = form_col.replace("form_", "")
        input_data[form_col] = 1.0 if current_form == target else 0.0

    X = pd.DataFrame([input_data])
    for feature in model_data["features"]:
        if feature not in X.columns:
            X[feature] = 0.0
    X = X[model_data["features"]]

    proba = model.predict_proba(X)[0]
    pairs = sorted(
        [(str(le.classes_[i]).upper(), float(p) * 100.0) for i, p in enumerate(proba)],
        key=lambda x: x[1],
        reverse=True,
    )

    natural = player_position_set(player_row)
    predicted_positions: List[Tuple[str, float]] = []
    families: Set[str] = set()

    for pos, pct in pairs:
        if len(predicted_positions) >= top_n:
            break
        if pct < min_position_pct:
            continue
        if pos in natural:
            continue
        predicted_positions.append((pos, round(pct, 1)))
        families.update(position_families_from_positions(expand_position(pos)))

    return families, predicted_positions


# ─── SCORING ─────────────────────────────────────────────────────────────────


def _stat_value(row: pd.Series, col: str, default: float = 0.0) -> float:
    try:
        value = row.get(col, default)
        if pd.isna(value):
            return default
        return float(value)
    except Exception:
        return default


def _attacking_wide_profile(row: pd.Series) -> float:
    """
    Rough 0-1 estimate of wide attacking contribution using columns available
    in the dataset. It is intentionally simple and transparent.
    """
    crosses = min(_stat_value(row, "accurateCrossesPerGame") / 1.2, 1.0)
    dribbles = min(_stat_value(row, "dribbleWonPerGame") / 2.0, 1.0)
    assists = min(_stat_value(row, "assistTotal") / 8.0, 1.0)
    key_pass = min(_stat_value(row, "keyPassPerGame") / 2.0, 1.0)
    return float(np.clip(0.30 * crosses + 0.30 * dribbles + 0.20 * assists + 0.20 * key_pass, 0, 1))


def _defensive_profile(row: pd.Series) -> float:
    tackles = min(_stat_value(row, "tacklePerGame") / 3.0, 1.0)
    interceptions = min(_stat_value(row, "interceptionPerGame") / 2.5, 1.0)
    clearances = min(_stat_value(row, "clearancePerGame") / 4.0, 1.0)
    return float(np.clip(0.35 * tackles + 0.35 * interceptions + 0.30 * clearances, 0, 1))


def _central_creation_profile(row: pd.Series) -> float:
    key_pass = min(_stat_value(row, "keyPassPerGame") / 2.5, 1.0)
    through = min(_stat_value(row, "accurateThroughBallPerGame") / 0.5, 1.0)
    passes = min(_stat_value(row, "totalPassesPerGame") / 70.0, 1.0)
    assists = min(_stat_value(row, "assistTotal") / 8.0, 1.0)
    return float(np.clip(0.35 * key_pass + 0.25 * through + 0.20 * passes + 0.20 * assists, 0, 1))


def player_family_strengths(player_row: pd.Series, include_predicted: bool = True, predicted_families: Optional[Set[str]] = None) -> Dict[str, float]:
    """
    Builds role-family strengths from natural positions and available stats.
    Values are 0-1. They indicate how strongly this player can satisfy a
    formation role family.
    """
    positions = player_position_set(player_row)
    strengths: Dict[str, float] = {}

    def add(fam: str, value: float) -> None:
        strengths[fam] = max(strengths.get(fam, 0.0), float(np.clip(value, 0.0, 1.0)))

    wide_attack = _attacking_wide_profile(player_row)
    defensive = _defensive_profile(player_row)
    central_creation = _central_creation_profile(player_row)

    for pos in positions:
        p = clean_position(pos)
        if not p:
            continue

        if p == "GK":
            add("GK", 1.0)

        if p in {"CB", "D(C)"} or p.startswith("D(C"):
            add("CB", 1.0)
            add("FB", 0.35)

        if p in {"LB", "RB", "D(L)", "D(R)"}:
            add("FB", 1.0)
            add("WB", 0.70 + 0.25 * wide_attack)
            add("WM", 0.45 + 0.20 * wide_attack)
            add("CB", 0.25 + 0.20 * defensive)

        if p in {"D(CL)", "D(CR)"}:
            add("CB", 0.85)
            add("FB", 0.80)
            add("WB", 0.60 + 0.25 * wide_attack)

        if p in {"D(LR)", "D(CLR)"}:
            add("FB", 0.90)
            add("WB", 0.70 + 0.25 * wide_attack)
            add("CB", 0.55 + 0.30 * defensive)

        if p.startswith("DMC"):
            add("DM", 1.0)
            add("CM", 0.75)
            add("CB", 0.35 + 0.25 * defensive)

        if p.startswith("M("):
            if "C" in p:
                add("CM", 1.0)
                add("DM", 0.55 + 0.25 * defensive)
                add("AM", 0.45 + 0.30 * central_creation)
            if "L" in p or "R" in p:
                add("WM", 1.0)
                add("WB", 0.60 + 0.25 * defensive)
                add("W", 0.55 + 0.35 * wide_attack)

        if p.startswith("AM("):
            if "C" in p:
                add("AM", 1.0)
                add("CM", 0.45 + 0.25 * central_creation)
                add("ST", 0.35)
            if "L" in p or "R" in p:
                add("W", 1.0)
                add("WM", 0.65 + 0.25 * wide_attack)
                add("AM", 0.55 + 0.25 * central_creation)

        if p == "FW" or p.startswith("FW"):
            add("ST", 1.0)
            add("AM", 0.35 + 0.25 * central_creation)
            add("W", 0.30 + 0.30 * wide_attack)

    if include_predicted and predicted_families:
        for fam in predicted_families:
            add(fam, 0.55)

    return strengths


def formation_role_fit_pct(
    formation: str,
    natural_families: Set[str],
    predicted_families: Optional[Set[str]] = None,
    use_predicted_positions: bool = True,
    player_row: Optional[pd.Series] = None,
) -> float:
    """Return 0-100 tactical role compatibility for a formation."""
    form = normalize_formation(formation)
    formation_weights = FORMATION_ROLE_WEIGHTS.get(form)
    if not formation_weights:
        return 65.0

    if player_row is not None:
        strengths = player_family_strengths(
            player_row,
            include_predicted=use_predicted_positions,
            predicted_families=predicted_families,
        )
    else:
        strengths = {fam: 1.0 for fam in natural_families}
        if use_predicted_positions and predicted_families:
            for fam in predicted_families:
                strengths[fam] = max(strengths.get(fam, 0.0), 0.55)

    if not strengths:
        return 60.0

    best = 0.0
    for fam, player_strength in strengths.items():
        formation_fit = formation_weights.get(fam, 0.50)
        best = max(best, player_strength * formation_fit)

    # Keep the score readable but still differentiated.
    return round(float(np.clip(45.0 + 55.0 * best, 45.0, 100.0)), 1)


def _formation_digits(formation: str) -> List[int]:
    form = normalize_formation(formation)
    return [int(x) for x in re.findall(r"\d+", form)]


def formation_similarity_pct(current_formation: str, candidate_formation: str) -> float:
    """
    Similarity to the player's observed formation.
    This makes the original stated formation participate in alternative scoring.
    """
    current = normalize_formation(current_formation)
    candidate = normalize_formation(candidate_formation)

    if not current or not candidate:
        return 60.0
    if current == candidate:
        return 100.0

    c = _formation_digits(current)
    f = _formation_digits(candidate)
    if not c or not f:
        return 60.0

    score = 35.0

    # Same defensive line is a major tactical similarity.
    if c[0] == f[0]:
        score += 30.0
    elif {c[0], f[0]} <= {3, 5}:
        score += 20.0
    elif abs(c[0] - f[0]) == 1:
        score += 10.0

    # Similar striker/front-line count.
    if c[-1] == f[-1]:
        score += 15.0
    elif abs(c[-1] - f[-1]) == 1:
        score += 7.5

    # Similar total midfield line shape.
    c_mid = sum(c[1:-1]) if len(c) > 2 else 0
    f_mid = sum(f[1:-1]) if len(f) > 2 else 0
    if c_mid and f_mid:
        diff = abs(c_mid - f_mid)
        score += max(0.0, 15.0 - diff * 5.0)

    # Same number of lines, e.g. 4-2-3-1 and 3-4-2-1 are both four-line systems.
    if len(c) == len(f):
        score += 5.0

    return round(float(np.clip(score, 35.0, 95.0)), 1)


def _scaled_model_scores(raw_ml: Dict[str, float], current_formation: str) -> Dict[str, float]:
    """
    Converts raw classifier probabilities to readable model-fit scores.
    The ordering still comes from the classifier probabilities.
    """
    alternatives = {f: p for f, p in raw_ml.items() if normalize_formation(f) != normalize_formation(current_formation)}
    max_alt = max(alternatives.values()) if alternatives else max(raw_ml.values()) if raw_ml else 0.0
    max_alt = max(max_alt, 1e-9)

    scaled: Dict[str, float] = {}
    for form, pct in raw_ml.items():
        ratio = max(0.0, min(1.0, pct / max_alt))
        scaled[form] = round(float(35.0 + 65.0 * (ratio ** 0.55)), 1)
    return scaled


def predict_formation_suitability(
    player_row: pd.Series,
    model_data: Dict[str, Any],
    top_n: int = 8,
    min_threshold: float = 0.0,
    ml_weight: float = 0.40,
    use_predicted_positions: bool = True,
    position_threshold: float = 5.0,
    current_prior_weight: float = 0.25,
) -> pd.DataFrame:
    """
    Returns formation suitability scores.

    Display logic:
    - The current dataset formation is shown as 100% because it is the observed
      tactical context in the dataset.
    - Alternative formations are scored by three components:
        1) model_fit: learned formation pattern from player stats and position profile,
        2) role_fit: whether the player's role exists in that formation,
        3) shape_similarity: similarity to the observed/current formation.
    - ml_weight controls model fit and current_prior_weight controls shape
      similarity. The remaining weight is assigned to role compatibility.
    - This keeps the current formation important while still making alternatives
      more realistic and readable.
    """
    ml_weight = max(0.0, min(1.0, ml_weight))
    current_prior_weight = max(0.0, min(1.0, current_prior_weight))

    if ml_weight + current_prior_weight > 1.0:
        total = ml_weight + current_prior_weight
        ml_weight = ml_weight / total
        current_prior_weight = current_prior_weight / total

    shape_weight = current_prior_weight
    role_weight = 1.0 - ml_weight - shape_weight

    X = build_base_formation_input(player_row, model_data)
    proba = model_data["model"].predict_proba(X)[0]
    le = model_data["label_encoder"]

    current_formation = normalize_formation(player_row.get("Team Formation", ""))
    natural_positions = player_position_set(player_row)
    natural_families = position_families_from_positions(natural_positions)

    predicted_families: Set[str] = set()
    predicted_positions: List[Tuple[str, float]] = []
    if use_predicted_positions:
        predicted_families, predicted_positions = get_predicted_position_families(
            player_row,
            min_position_pct=position_threshold,
            top_n=8,
        )

    raw_ml = {normalize_formation(cls): float(proba[i]) * 100.0 for i, cls in enumerate(le.classes_)}
    model_fit_scores = _scaled_model_scores(raw_ml, current_formation)

    rows: List[Dict[str, Any]] = []

    for formation in sorted(raw_ml.keys()):
        is_current = formation == current_formation
        model_fit = model_fit_scores.get(formation, 35.0)
        raw_ml_pct = raw_ml.get(formation, 0.0)
        role_fit = formation_role_fit_pct(
            formation,
            natural_families=natural_families,
            predicted_families=predicted_families,
            use_predicted_positions=use_predicted_positions,
            player_row=player_row,
        )
        shape_similarity = formation_similarity_pct(current_formation, formation)

        if is_current:
            final_pct = 100.0
            base_final_pct = (ml_weight * model_fit) + (role_weight * role_fit) + (shape_weight * shape_similarity)
            observed_bonus = 100.0 - base_final_pct
        else:
            final_pct = (ml_weight * model_fit) + (role_weight * role_fit) + (shape_weight * shape_similarity)
            # Alternatives should not visually equal the observed formation.
            final_pct = min(95.0, final_pct)
            observed_bonus = 0.0
            base_final_pct = final_pct

        if final_pct < min_threshold and not is_current:
            continue

        rows.append({
            "rank": 0 if is_current else None,
            "formation": formation,
            "status": "current dataset formation" if is_current else "alternative",
            "is_current": is_current,
            "final_pct": round(float(final_pct), 1),
            "base_final_pct": round(float(base_final_pct), 1),
            "alt_rank_pct": None,
            "ml_pct": round(float(model_fit), 1),
            "raw_ml_pct": round(float(raw_ml_pct), 2),
            "role_fit_pct": round(float(role_fit), 1),
            "shape_similarity_pct": round(float(shape_similarity), 1),
            "observed_bonus_pct": round(float(observed_bonus), 1),
            "current_familiarity_pct": 100.0 if is_current else None,
            "description": FORMATION_DESCRIPTIONS.get(formation, "Alternative formation."),
        })

    # If the current formation is not present in the classifier classes, add it manually.
    if current_formation and not any(row["is_current"] for row in rows):
        role_fit = formation_role_fit_pct(
            current_formation,
            natural_families=natural_families,
            predicted_families=predicted_families,
            use_predicted_positions=use_predicted_positions,
            player_row=player_row,
        )
        rows.append({
            "rank": 0,
            "formation": current_formation,
            "status": "current dataset formation",
            "is_current": True,
            "final_pct": 100.0,
            "base_final_pct": round(role_fit, 1),
            "alt_rank_pct": None,
            "ml_pct": 0.0,
            "raw_ml_pct": 0.0,
            "role_fit_pct": round(role_fit, 1),
            "shape_similarity_pct": 100.0,
            "observed_bonus_pct": round(100.0 - role_fit, 1),
            "current_familiarity_pct": 100.0,
            "description": FORMATION_DESCRIPTIONS.get(current_formation, "Current formation from dataset."),
        })

    current_rows = [row for row in rows if row["is_current"]]
    alternatives = [row for row in rows if not row["is_current"]]
    alternatives.sort(key=lambda row: row["final_pct"], reverse=True)
    alternatives = alternatives[:top_n]

    if alternatives:
        n_alt = len(alternatives)
        if n_alt == 1:
            alternatives[0]["alt_rank_pct"] = 100.0
        else:
            for idx, row in enumerate(alternatives):
                row["alt_rank_pct"] = round(100 - (idx * 99 / (n_alt - 1)), 1)
        for idx, row in enumerate(alternatives, start=1):
            row["rank"] = idx

    out = pd.DataFrame(current_rows + alternatives)
    out.attrs["natural_families"] = sorted(natural_families)
    out.attrs["predicted_positions_used"] = predicted_positions
    return out

# ─── DISPLAY ─────────────────────────────────────────────────────────────────

def fmt_cell(value: Any, width: int, align: str = "left") -> str:
    text = "" if value is None else str(value)
    if len(text) > width:
        text = text[: max(0, width - 1)] + "…"
    if align == "right":
        return text.rjust(width)
    if align == "center":
        return text.center(width)
    return text.ljust(width)


def print_pretty_result(player: pd.Series, result: pd.DataFrame, full_table: bool = False) -> None:
    name = player.get("Player Name", "Unknown")
    team = player.get("Player Team", "")
    pos1 = player.get("Position 1", "")
    pos2 = player.get("Position 2", "")
    current = normalize_formation(player.get("Team Formation", ""))

    print("\n" + "=" * 92)
    print("FORMATION SUITABILITY RESULT")
    print("=" * 92)
    print(f"Player       : {name} ({team})")
    print(f"Positions    : {pos1}" + (f" / {pos2}" if pos2 else ""))
    print(f"Current form : {current}")
    print(f"Role families: {', '.join(result.attrs.get('natural_families', [])) or '-'}")

    predicted_positions = result.attrs.get("predicted_positions_used", [])
    if predicted_positions:
        pred_text = ", ".join([f"{p} {pct}%" for p, pct in predicted_positions[:6]])
        print(f"Pred. pos used: {pred_text}")

    print("Score meaning: Final = suitability | Current familiarity is a separate 100% observed-context marker")

    if result.empty:
        print("\nNo formation result.")
        return

    if full_table:
        pd.set_option("display.max_columns", None)
        pd.set_option("display.width", 220)
        pd.set_option("display.max_colwidth", 80)
        print("\nFull table:")
        print(result.to_string(index=False))
        return

    print("\nCompact table:")
    headers = ["#", "Formation", "Status", "Final", "AltRank", "ML", "Role", "Meaning"]
    widths = [4, 12, 27, 8, 8, 8, 8, 40]
    aligns = ["right", "left", "left", "right", "right", "right", "right", "left"]

    sep = "+" + "+".join("-" * (w + 2) for w in widths) + "+"
    print(sep)
    print("|" + "|".join(f" {fmt_cell(h, w, 'center')} " for h, w in zip(headers, widths)) + "|")
    print(sep)

    for _, row in result.iterrows():
        rank = "—" if int(row["rank"]) == 0 else int(row["rank"])
        alt_rank = "—" if pd.isna(row.get("alt_rank_pct")) else f"{row['alt_rank_pct']:.1f}"
        values = [
            rank,
            row["formation"],
            row["status"],
            f"{row['final_pct']:.1f}",
            alt_rank,
            f"{row['ml_pct']:.1f}",
            f"{row['role_fit_pct']:.1f}",
            row["description"],
        ]
        print("|" + "|".join(
            f" {fmt_cell(v, w, a)} " for v, w, a in zip(values, widths, aligns)
        ) + "|")
    print(sep)


def find_player(df: pd.DataFrame, name: str) -> pd.Series:
    mask = df["Player Name"].astype(str).str.contains(name, case=False, na=False)
    matches = df[mask].copy()
    if matches.empty:
        raise ValueError(f"No player found containing name: {name}")
    if len(matches) > 1:
        print(f"Found {len(matches)} matches. Using first match: {matches.iloc[0]['Player Name']} ({matches.iloc[0]['Player Team']})")
    return matches.iloc[0]

# ─── CLI ─────────────────────────────────────────────────────────────────────

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Predict alternative formation suitability for a football player.")
    parser.add_argument("--player-name", required=True, help="Partial player name, e.g. 'Dembélé', 'Salah', 'Pedri'")
    parser.add_argument("--data-path", default=DATA_PATH)
    parser.add_argument("--model-path", default=MODEL_PATH)
    parser.add_argument("--top-n", type=int, default=8)
    parser.add_argument("--min-threshold", type=float, default=0.0)
    parser.add_argument(
        "--ml-weight",
        type=float,
        default=0.45,
        help="Weight for Model C formation fit.",
    )
    parser.add_argument(
        "--current-prior-weight",
        type=float,
        default=0.25,
        help="Weight for similarity to the player's observed formation.",
    )
    parser.add_argument("--position-threshold", type=float, default=5.0, help="Minimum Model B predicted-position percentage used for compatibility.")
    parser.add_argument("--no-predicted-positions", action="store_true", help="Use only natural positions for role compatibility.")
    parser.add_argument("--full-table", action="store_true")
    parser.add_argument("--save-csv", default=None)
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    df = load_data(args.data_path)
    model_data = load_formation_model(args.model_path)
    player = find_player(df, args.player_name)

    result = predict_formation_suitability(
        player,
        model_data,
        top_n=args.top_n,
        min_threshold=args.min_threshold,
        ml_weight=args.ml_weight,
        use_predicted_positions=not args.no_predicted_positions,
        current_prior_weight=args.current_prior_weight,
        position_threshold=args.position_threshold,
    )

    print_pretty_result(player, result, full_table=args.full_table)

    if args.save_csv:
        output_path = Path(args.save_csv)
        result.to_csv(output_path, index=False, encoding="utf-8-sig")
        print(f"\nSaved CSV: {output_path}")


if __name__ == "__main__":
    main()
