from __future__ import annotations

import math
import os
import re
import unicodedata
from pathlib import Path
from functools import lru_cache
from typing import Any, Optional

import numpy as np
import pandas as pd
import predict_formations as formation_engine
import predict_positions_fixed as position_engine
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_PATH = BASE_DIR / "data" / "players_scored.csv"
POSITION_MODEL_PATH = BASE_DIR / "models" / "modelB_position_classifier.pkl"


@lru_cache(maxsize=1)
def load_position_resources():
    model_data = position_engine.load_position_model(str(POSITION_MODEL_PATH))
    return model_data

app = FastAPI(title="ScoutAI API", version="1.0.0")

DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "SCOUTAI_ALLOWED_ORIGINS",
        ",".join(DEFAULT_ALLOWED_ORIGINS),
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def normalize_text(value: Any) -> str:
    if not isinstance(value, str):
        return ""

    value = unicodedata.normalize("NFKD", value)
    value = "".join(char for char in value if not unicodedata.combining(char))
    return value.lower().strip()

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


MARKET_VALUE_COLUMNS = [
    "Market Value",
    "market_value",
    "market_value_m",
    "Market Value (€M)",
    "Market Value (M)",
    "Market Value M",
    "marketValue",
    "Value",
]


def find_existing_column(df: pd.DataFrame, candidates: list[str]) -> Optional[str]:
    normalized_columns = {
        normalize_text(column): column
        for column in df.columns
    }

    for candidate in candidates:
        key = normalize_text(candidate)

        if key in normalized_columns:
            return normalized_columns[key]

    return None


def parse_market_value_million(value: Any) -> Optional[float]:
    """Return market value in million euros."""

    if value is None:
        return None

    if isinstance(value, (int, float, np.integer, np.floating)):
        if pd.isna(value):
            return None
        return float(value)

    text = str(value).strip().lower()

    if not text or text in {"-", "nan", "none"}:
        return None

    normalized = (
        text.replace("€", "")
        .replace("eur", "")
        .replace("million", "m")
        .replace("billion", "bn")
        .replace(",", "")
        .strip()
    )

    match = re.search(r"([-+]?\d*\.?\d+)\s*(bn|b|m|k)?", normalized)

    if not match:
        return None

    number = float(match.group(1))
    suffix = (match.group(2) or "m").lower()

    if suffix in {"bn", "b"}:
        return number * 1000.0

    if suffix == "k":
        return number / 1000.0

    return number


def get_market_value_from_row(row: pd.Series) -> Optional[float]:
    for column in MARKET_VALUE_COLUMNS:
        if column in row.index:
            return parse_market_value_million(row.get(column))

    normalized_index = {
        normalize_text(column): column
        for column in row.index
    }

    for column in MARKET_VALUE_COLUMNS:
        key = normalize_text(column)

        if key in normalized_index:
            return parse_market_value_million(row.get(normalized_index[key]))

    return None


def clean_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: clean_value(val) for key, val in value.items()}

    if isinstance(value, list):
        return [clean_value(item) for item in value]

    if isinstance(value, tuple):
        return [clean_value(item) for item in value]

    if value is None:
        return None

    if isinstance(value, (np.integer,)):
        return int(value)

    if isinstance(value, (np.floating,)):
        if math.isnan(float(value)):
            return None
        return float(value)

    if isinstance(value, float):
        if math.isnan(value):
            return None
        return value

    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass

    return value


def clean_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{key: clean_value(value) for key, value in row.items()} for row in records]


def split_positions(value: Any) -> list[str]:
    if not isinstance(value, str):
        return []

    return [
        position.strip().upper()
        for position in value.replace('"', "").split(",")
        if position.strip()
    ]


def clean_position(position: Any) -> str:
    if not isinstance(position, str):
        return ""

    return position.strip().upper().replace('"', "")


def bracket_combinations(letters: str) -> list[str]:
    letters = "".join([x for x in "CLR" if x in letters.upper()])
    combos: list[str] = []

    from itertools import combinations

    for r in range(1, len(letters) + 1):
        for combo in combinations(letters, r):
            combos.append("".join(combo))

    return combos


def expand_position(position: Any) -> set[str]:
    position = clean_position(position)

    if not position:
        return set()

    covered = {position}

    aliases = {
        "LB": {"LB", "D(L)"},
        "RB": {"RB", "D(R)"},
        "CB": {"CB", "D(C)"},
        "D(C)": {"D(C)", "CB"},
        "D(L)": {"D(L)", "LB"},
        "D(R)": {"D(R)", "RB"},
    }

    if position in aliases:
        return aliases[position]

    if "(" in position and ")" in position:
        base = position.split("(", 1)[0]
        letters = position.split("(", 1)[1].split(")", 1)[0]

        for combo in bracket_combinations(letters):
            covered.add(f"{base}({combo})")

        if base == "D":
            if "C" in letters:
                covered.add("CB")
            if "L" in letters:
                covered.add("LB")
            if "R" in letters:
                covered.add("RB")

    return covered


def player_position_set(row: pd.Series) -> set[str]:
    positions: set[str] = set()

    for position in split_positions(row.get("Position 1", "")):
        positions.update(expand_position(position))

    for position in split_positions(row.get("Position 2", "")):
        positions.update(expand_position(position))

    return positions

def round_number(value: Any, digits: int = 1) -> Any:
    """
    Safely rounds numeric values for cleaner frontend display.
    """
    if value is None:
        return None

    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass

    if isinstance(value, (int, float, np.integer, np.floating)):
        return round(float(value), digits)

    return value


def add_stable_query_score(
    df: pd.DataFrame,
    score_col: str = "S_final",
) -> pd.DataFrame:
    """
    Add a query-relative score while preserving the global Scouting Score.

    Equal global scores receive the same Query Score through dense ranking.
    Rank 1 receives 100.0 and the lowest distinct score receives 1.0.
    """

    if df is None or df.empty:
        return df

    ranked = df.copy()

    if score_col not in ranked.columns:
        ranked["S_final_query"] = 100.0
        return ranked

    ranked[score_col] = pd.to_numeric(
        ranked[score_col],
        errors="coerce",
    ).fillna(0.0)

    ranked = ranked.sort_values(
        [score_col, "Player Name"],
        ascending=[False, True],
        kind="stable",
    ).reset_index(drop=True)

    dense_rank = ranked[score_col].rank(
        method="dense",
        ascending=False,
    )

    distinct_score_count = int(dense_rank.max())

    if distinct_score_count <= 1:
        ranked["S_final_query"] = 100.0
    else:
        ranked["S_final_query"] = (
            100.0
            - ((dense_rank - 1.0) * 99.0 / (distinct_score_count - 1.0))
        ).round(1)

    return ranked


def make_id(index: int) -> str:
    return str(index)


def load_players() -> pd.DataFrame:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Missing data file: {DATA_PATH}")

    try:
        df = pd.read_csv(DATA_PATH, encoding="utf-8-sig")
    except UnicodeDecodeError:
        df = pd.read_csv(DATA_PATH, encoding="latin1")

    df = df.reset_index(drop=True)
    df.insert(0, "id", [make_id(index) for index in df.index])

    if "S_final" in df.columns:
        df["S_final"] = pd.to_numeric(df["S_final"], errors="coerce").fillna(0)

    if "predicted_rating" in df.columns:
        df["predicted_rating"] = pd.to_numeric(
            df["predicted_rating"], errors="coerce"
        ).fillna(0)

    return df


FORMATION_DATA_PATH = BASE_DIR / "Football_Player_Data-Analysis_Fixed.csv"
FORMATION_MODEL_PATH = BASE_DIR / "models" / "modelC_formation_classifier.pkl"


@lru_cache(maxsize=1)
def load_formation_resources():
    df = formation_engine.load_data(str(FORMATION_DATA_PATH))
    model_data = formation_engine.load_formation_model(str(FORMATION_MODEL_PATH))
    return df, model_data


def find_player_for_formation(player_id: str) -> pd.Series:
    scored_df = load_players()
    scored_match = scored_df[scored_df["id"] == player_id]

    if scored_match.empty:
        raise ValueError("Player not found in scored dataset")

    scored_player = scored_match.iloc[0]
    player_name = scored_player.get("Player Name", "")
    player_team = scored_player.get("Player Team", "")

    formation_df, _ = load_formation_resources()

    name_key = normalize_text(player_name)
    team_key = normalize_text(player_team)

    exact_match = formation_df[
        (formation_df["Player Name"].apply(normalize_text) == name_key)
        & (formation_df["Player Team"].apply(normalize_text) == team_key)
    ]

    if not exact_match.empty:
        return exact_match.iloc[0]

    name_only_match = formation_df[
        formation_df["Player Name"].apply(normalize_text) == name_key
    ]

    if not name_only_match.empty:
        return name_only_match.iloc[0]

    contains_match = formation_df[
        formation_df["Player Name"]
        .fillna("")
        .apply(lambda value: name_key in normalize_text(value))
    ]

    if not contains_match.empty:
        return contains_match.iloc[0]

    raise ValueError(f"Player not found in formation source: {player_name}")


def to_player_card(row: pd.Series, rank: int) -> dict[str, Any]:
    return {
        "id": row.get("id"),
        "rank": rank,
        "name": row.get("Player Name"),
        "team": row.get("Player Team"),
        "formation": row.get("Team Formation"),
        "age": clean_value(row.get("Player Age")),
        "height": clean_value(row.get("Player Height")),
        "position1": row.get("Position 1"),
        "position2": row.get("Position 2"),
        "positions": sorted(list(player_position_set(row))),
        "role_group": row.get("role_group"),
        "minutes": clean_value(row.get("Mins Played")),
        "rating": round_number(row.get("rating"), 2),
        "predicted_rating": round_number(row.get("predicted_rating"), 2),
        "archetype": row.get("archetype"),
        "archetype_desc": row.get("archetype_desc"),
        "market_value": round_number(get_market_value_from_row(row), 1),
        "s_ml": round_number(row.get("S_ML"), 3),
        "s_fit": round_number(row.get("S_Fit"), 3),
        "s_final": round_number(row.get("S_final"), 1),
        "s_final_query": round_number(row.get("S_final_query"), 1),
        "low_minutes_flag": clean_value(row.get("low_minutes_flag")),
        "image_url": None,
    }


def to_player_detail(row: pd.Series) -> dict[str, Any]:
    base = to_player_card(row, rank=0)

    stats = {
        "attacking": {
            "goals": row.get("goal"),
            "assists": row.get("assistTotal"),
            "xg": row.get("xG"),
            "xg_per_90": row.get("xGPerNinety"),
            "shots_per_game": row.get("shotsPerGame"),
            "total_shots": row.get("totalShots"),
            "xg_per_shot": row.get("xGPerShot"),
            "dribbles_won_per_game": row.get("dribbleWonPerGame"),
        },
        "passing": {
            "key_pass_per_game": row.get("keyPassPerGame"),
            "total_passes_per_game": row.get("totalPassesPerGame"),
            "pass_success": row.get("passSuccess"),
            "accurate_crosses_per_game": row.get("accurateCrossesPerGame"),
            "accurate_long_pass_per_game": row.get("accurateLongPassPerGame"),
            "accurate_through_ball_per_game": row.get("accurateThroughBallPerGame"),
        },
        "defensive": {
            "tackle_per_game": row.get("tacklePerGame"),
            "interception_per_game": row.get("interceptionPerGame"),
            "fouls_per_game": row.get("foulsPerGame"),
            "clearance_per_game": row.get("clearancePerGame"),
            "was_dribbled_per_game": row.get("wasDribbledPerGame"),
        },
        "goalkeeping": {
            "saves_per_game": row.get("savesPerGame"),
        },
        "possession": {
            "foul_given_per_game": row.get("foulGivenPerGame"),
            "offside_given_per_game": row.get("offsideGivenPerGame"),
            "dispossessed_per_game": row.get("dispossessedPerGame"),
            "turnover_per_game": row.get("turnoverPerGame"),
        },
    }

    base["stats"] = stats
    return base


@app.get("/api/health")
def health():
    return {"status": "ok", "data_file": str(DATA_PATH)}



@app.get("/api/meta")
def get_meta():
    df = load_players()

    def unique_clean_values(column: str) -> list[str]:
        if column not in df.columns:
            return []

        values = {
            str(value).strip()
            for value in df[column].dropna().tolist()
            if str(value).strip()
        }

        return sorted(values)

    positions: set[str] = set()

    for column in ["Position 1", "Position 2"]:
        if column not in df.columns:
            continue

        for value in df[column].dropna():
            positions.update(split_positions(value))

    formations = {
        str(value).strip()
        for value in df.get("Team Formation", pd.Series(dtype=str)).dropna()
        if str(value).strip()
    }

    role_groups = unique_clean_values("role_group")
    archetypes = unique_clean_values("archetype")
    teams = unique_clean_values("Player Team")

    market_column = find_existing_column(df, MARKET_VALUE_COLUMNS)
    market_values = pd.Series(dtype=float)

    if market_column:
        market_values = (
            df[market_column]
            .apply(parse_market_value_million)
            .dropna()
        )

    return {
        "total_players": int(len(df)),
        "total_teams": int(len(teams)),
        "total_positions": int(len(positions)),
        "total_formations": int(len(formations)),
        "total_role_groups": int(len(role_groups)),
        "total_archetypes": int(len(archetypes)),
        "teams": teams,
        "positions": sorted(positions),
        "formations": sorted(formations),
        "role_groups": role_groups,
        "position1": unique_clean_values("Position 1"),
        "position2": unique_clean_values("Position 2"),
        "archetypes": archetypes,
        "market_value_min": (
            float(market_values.min())
            if not market_values.empty
            else None
        ),
        "market_value_max": (
            float(market_values.max())
            if not market_values.empty
            else None
        ),
    }


@app.get("/api/players")
def get_players(
    q: str = "",
    position: str = "",
    role_group: str = "",
    team: str = "",
    formation: str = "",
    archetype: str = "",
    age_min: int = 15,
    age_max: int = 45,
    min_mins: int = 0,
    market_value_min: Optional[float] = None,
    market_value_max: Optional[float] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    df = load_players()

    if q:
        normalized_query = normalize_text(q)

        df = df[
            df["Player Name"]
            .fillna("")
            .apply(lambda name: normalized_query in normalize_text(name))
        ]

    if role_group:
        df = df[df["role_group"].astype(str).str.upper() == role_group.upper()]

    if position:
        pos = clean_position(position)

        if pos in ROLE_GROUPS:
            df = df[df["role_group"].astype(str).str.upper() == pos]
        else:
            df = df[df.apply(lambda row: pos in player_position_set(row), axis=1)]

    if team:
        df = df[df["Player Team"].str.contains(team, case=False, na=False)]

    if formation:
        df = df[df["Team Formation"].astype(str).str.upper() == formation.upper()]

    if archetype:
        df = df[df["archetype"].astype(str).str.lower() == archetype.lower()]

    df = df[
        (pd.to_numeric(df["Player Age"], errors="coerce") >= age_min)
        & (pd.to_numeric(df["Player Age"], errors="coerce") <= age_max)
        & (pd.to_numeric(df["Mins Played"], errors="coerce") >= min_mins)
    ]

    market_column = find_existing_column(df, MARKET_VALUE_COLUMNS)

    if market_column and (
        market_value_min is not None or market_value_max is not None
    ):
        df = df.copy()
        df["_market_value_m"] = df[market_column].apply(parse_market_value_million)

        if market_value_min is not None:
            df = df[df["_market_value_m"] >= market_value_min]

        if market_value_max is not None:
            df = df[df["_market_value_m"] <= market_value_max]

    df = add_stable_query_score(df, score_col="S_final")

    total = int(len(df))
    total_pages = max(1, math.ceil(total / page_size))

    page = min(page, total_pages)
    start = (page - 1) * page_size
    end = start + page_size

    page_df = df.iloc[start:end]

    items = [
        to_player_card(row, rank=start + index + 1)
        for index, (_, row) in enumerate(page_df.iterrows())
    ]

    return JSONResponse(
        content={
            "items": clean_records(items),
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": total_pages,
            },
        }
    )
    
@app.get("/api/players/{player_id}/formations")
def get_player_formations(
    player_id: str,
    top_n: int = Query(3, ge=1, le=10),
    ml_weight: float = Query(0.45, ge=0.0, le=1.0),
    current_prior_weight: float = Query(0.25, ge=0.0, le=1.0),
):
    try:
        player_row = find_player_for_formation(player_id)
        _, model_data = load_formation_resources()

        result = formation_engine.predict_formation_suitability(
            player_row=player_row,
            model_data=model_data,
            top_n=top_n,
            ml_weight=ml_weight,
            use_predicted_positions=True,
            position_threshold=5.0,
            current_prior_weight=current_prior_weight,
        )

        records = result.to_dict(orient="records")

        response = {
            "player_id": player_id,
            "player_name": player_row.get("Player Name"),
            "team": player_row.get("Player Team"),
            "current_formation": formation_engine.normalize_formation(
                player_row.get("Team Formation", "")
            ),
            "natural_families": result.attrs.get("natural_families", []),
            "predicted_positions_used": result.attrs.get(
                "predicted_positions_used", []
            ),
            "items": records,
        }

        return JSONResponse(content=clean_value(response))

    except Exception as exc:
        return JSONResponse(
            status_code=500,
            content={"message": str(exc)},
        )
        

@app.get("/api/players/{player_id}/positions")
def get_player_positions(
    player_id: str,
    top_n: int = Query(3, ge=2, le=3),
    min_threshold: float = Query(0.0, ge=0.0, le=100.0),
):
    """
    Returns natural + predicted position familiarity.

    UI rule:
    - Natural positions are always 100%.
    - Every outfield player gets at least 2 and at most 3 predicted alternatives.
    - Predicted percentages are relative alternative suitability scores based on
      Model B ranking, not raw probability values.
    """
    try:
        player_row = find_player_for_formation(player_id)
        model_data = load_position_resources()

        familiarity = position_engine.get_position_familiarity(
            player_row=player_row,
            model_data=model_data,
            top_n=top_n,
            min_threshold=min_threshold,
            include_all_above_threshold=False,
            min_predicted=2,
            max_predicted=3,
            use_relative_display_score=True,
        )

        natural_positions = {
            clean_position(position)
            for position in (
                split_positions(player_row.get("Position 1", ""))
                + split_positions(player_row.get("Position 2", ""))
            )
            if clean_position(position)
        }

        items = []

        for position, percentage in familiarity.items():
            normalized_position = clean_position(position)
            item_type = (
                "natural"
                if normalized_position in natural_positions
                else "predicted"
            )

            items.append(
                {
                    "position": normalized_position,
                    "percentage": round_number(percentage, 1),
                    "type": item_type,
                }
            )

        response = {
            "player_id": player_id,
            "player_name": player_row.get("Player Name"),
            "team": player_row.get("Player Team"),
            "items": items,
            "prediction_note": (
                "Natural positions are fixed at 100%. Predicted alternatives are "
                "relative suitability scores based on model ranking and player statistics."
            ),
        }

        return JSONResponse(content=clean_value(response))

    except ValueError as exc:
        return JSONResponse(
            status_code=404,
            content={"message": str(exc)},
        )
    except Exception as exc:
        return JSONResponse(
            status_code=500,
            content={"message": str(exc)},
        )


@app.get("/api/players/{player_id}")
def get_player_detail(player_id: str):
    df = load_players()

    match = df[df["id"] == player_id]

    if match.empty:
        return JSONResponse(
            status_code=404,
            content={"message": "Player not found"},
        )

    player = to_player_detail(match.iloc[0])

    return JSONResponse(content=clean_records([player])[0])