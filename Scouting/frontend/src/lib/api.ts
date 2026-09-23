const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "";

const normalizedApiBaseUrl = String(rawApiBaseUrl).replace(/\/+$/, "");

export const API_BASE_URL = normalizedApiBaseUrl
  ? normalizedApiBaseUrl.endsWith("/api")
    ? normalizedApiBaseUrl
    : `${normalizedApiBaseUrl}/api`
  : "/api";

export type PlayerCardData = {
  id: string;
  rank: number;
  name: string | null;
  team: string | null;
  formation: string | null;
  age: number | null;
  height: number | null;
  position1: string | null;
  position2: string | null;
  positions: string[];
  role_group: string | null;
  minutes: number | null;
  rating: number | null;
  predicted_rating: number | null;
  market_value: number | null;
  archetype: string | null;
  archetype_desc: string | null;
  s_ml: number | null;
  s_fit: number | null;
  s_final: number | null;
  s_final_query: number | null;
  low_minutes_flag: boolean | number | null;
  image_url: string | null;
};

export type PlayersResponse = {
  items: PlayerCardData[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
};

export type MetaResponse = {
  total_players: number;
  total_teams: number;
  total_positions: number;
  total_formations: number;
  total_role_groups: number;
  total_archetypes: number;
  teams: string[];
  positions: string[];
  formations: string[];
  role_groups: string[];
  position1: string[];
  position2: string[];
  archetypes: string[];
  market_value_min: number | null;
  market_value_max: number | null;
};

export type PlayerQuery = {
  q?: string;
  position?: string;
  role_group?: string;
  team?: string;
  formation?: string;
  archetype?: string;
  age_min?: number;
  age_max?: number;
  min_mins?: number;
  market_value_min?: number;
  market_value_max?: number;
  page?: number;
  page_size?: number;
};

function buildQuery(params: PlayerQuery) {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    searchParams.set(key, String(value));
  });

  return searchParams.toString();
}

async function readJson<T>(response: Response, fallbackMessage: string) {
  if (!response.ok) {
    let message = fallbackMessage;

    try {
      const payload = (await response.json()) as { message?: string };
      message = payload.message || fallbackMessage;
    } catch {
      // Keep the fallback message when the response body is not JSON.
    }

    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export async function fetchPlayers(params: PlayerQuery) {
  const query = buildQuery(params);
  const suffix = query ? `?${query}` : "";
  const response = await fetch(`${API_BASE_URL}/players${suffix}`);

  return readJson<PlayersResponse>(response, "Failed to fetch players");
}

export async function fetchMeta() {
  const response = await fetch(`${API_BASE_URL}/meta`);

  return readJson<MetaResponse>(response, "Failed to fetch metadata");
}

export type PlayerStatsGroup = Record<string, number | string | null>;

export type PlayerDetailData = PlayerCardData & {
  stats: {
    attacking?: PlayerStatsGroup;
    passing?: PlayerStatsGroup;
    defensive?: PlayerStatsGroup;
    goalkeeping?: PlayerStatsGroup;
    possession?: PlayerStatsGroup;
  };
};

export async function fetchPlayerDetail(playerId: string) {
  const response = await fetch(
    `${API_BASE_URL}/players/${encodeURIComponent(playerId)}`
  );

  return readJson<PlayerDetailData>(
    response,
    "Failed to fetch player detail"
  );
}

export type FormationItem = {
  rank: number;
  formation: string;
  status: string;
  is_current?: boolean;
  final_pct: number;
  base_final_pct?: number;
  alt_rank_pct: number | null;
  ml_pct: number;
  raw_ml_pct?: number;
  role_fit_pct: number;
  shape_similarity_pct?: number;
  observed_bonus_pct?: number;
  current_familiarity_pct?: number | null;
  suitability_pct?: number | null;
  description: string;
};

export type FormationSuitabilityResponse = {
  player_id: string;
  player_name: string;
  team: string;
  current_formation: string;
  natural_families: string[];
  predicted_positions_used: Array<[string, number]>;
  items: FormationItem[];
};

export async function fetchFormationSuitability(playerId: string) {
  const response = await fetch(
    `${API_BASE_URL}/players/${encodeURIComponent(playerId)}/formations`
  );

  return readJson<FormationSuitabilityResponse>(
    response,
    "Failed to fetch formation suitability"
  );
}

export type PositionFamiliarityItem = {
  position: string;
  percentage: number;
  type: "natural" | "predicted";
};

export type PositionFamiliarityResponse = {
  player_id: string;
  player_name: string;
  team: string;
  items: PositionFamiliarityItem[];
  prediction_note?: string;
};

export async function fetchPositionFamiliarity(playerId: string) {
  const response = await fetch(
    `${API_BASE_URL}/players/${encodeURIComponent(playerId)}/positions`
  );

  return readJson<PositionFamiliarityResponse>(
    response,
    "Failed to fetch position familiarity"
  );
}
