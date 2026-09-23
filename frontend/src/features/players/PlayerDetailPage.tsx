import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Bird,
  Clock,
  Flag,
  Shield,
  UserRound,
  X,
} from "lucide-react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { PlayerImage } from "../../components/common/PlayerImage";
import {
  fetchPlayerDetail,
  type PlayerDetailData,
  type PlayerStatsGroup,
} from "../../lib/api";
import { FormationSuitability } from "./FormationSuitability";
import { PositionFamiliarity } from "./PositionFamiliarity";

function formatNumber(value: number | string | null | undefined, digits = 2) {
  if (value === null || value === undefined || value === "") return "-";

  const numberValue = Number(value);

  if (Number.isNaN(numberValue)) return String(value);

  return numberValue.toFixed(digits);
}

function formatMarketValue(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return "-";

  const numberValue = Number(value);

  if (Number.isNaN(numberValue)) return String(value);

  return `€${numberValue.toLocaleString(undefined, {
    maximumFractionDigits: 1,
  })}M`;
}

function splitPositions(...values: Array<string | null | undefined>) {
  return values
    .flatMap((value) => {
      if (!value) return [];

      return value
        .replaceAll('"', "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    })
    .filter((value, index, array) => array.indexOf(value) === index);
}

function makePositionItems(player: PlayerDetailData) {
  const naturalPositions = splitPositions(player.position1, player.position2);

  if (naturalPositions.length > 0) {
    return naturalPositions.slice(0, 6).map((position) => ({
      label: position,
      percentage: 100,
    }));
  }

  return (player.positions || []).slice(0, 6).map((position) => ({
    label: position,
    percentage: 100,
  }));
}

function formatStatLabel(key: string) {
  const specialLabels: Record<string, string> = {
    xg: "xG",
    xg_per_90: "xG per 90",
    xg_per_shot: "xG per Shot",
    pass_success: "Pass Success (%)",
  };

  if (specialLabels[key]) return specialLabels[key];

  return key
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatList({ stats }: { stats?: PlayerStatsGroup }) {
  if (!stats) {
    return (
      <p className="text-sm text-[#9f9fa9]">
        No statistics available for this category.
      </p>
    );
  }

  const entries = Object.entries(stats).filter(
    ([, value]) => value !== null && value !== undefined
  );

  if (entries.length === 0) {
    return (
      <p className="text-sm text-[#9f9fa9]">
        No statistics available for this category.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {entries.map(([key, value]) => (
        <div
          key={key}
          className="flex items-center justify-between gap-4 border-b border-white/10 pb-2 text-sm"
        >
          <span className="text-[#9f9fa9]">{formatStatLabel(key)}</span>
          <span className="font-semibold text-neutral-50">
            {formatNumber(value, 2)}
          </span>
        </div>
      ))}
    </div>
  );
}

const DIOGO_JOTA_ACHIEVEMENT_KEY =
  "scoutai_diogo_jota_achievement_seen";
const ACHIEVEMENT_DURATION_MS = 4000;

function normalizePlayerName(value: string | null | undefined) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function AchievementPopup({
  onClose,
}: {
  onClose: () => void;
}) {
  return (
    <div className="fixed left-1/2 top-5 z-[100] w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/95 p-5 shadow-2xl shadow-black/60 backdrop-blur-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close achievement"
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full text-[#9f9fa9] transition hover:bg-white/5 hover:text-neutral-50"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-4 pr-8">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5">
            <Bird className="size-9 text-neutral-50" strokeWidth={1.5} />
          </div>

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#f54900]">
              Hidden Achievement
            </p>
            <p className="mt-1 text-lg font-semibold italic text-neutral-50">
              Maybe in another life...
            </p>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/5">
          <div className="h-full w-full bg-[#f54900]" />
        </div>
      </div>
    </div>
  );
}

export function PlayerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const queryScoreParam =
    searchParams.get("query_score") ?? searchParams.get("query_fit");

  const [player, setPlayer] = useState<PlayerDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAchievement, setShowAchievement] = useState(false);
  const achievementTimeoutRef = useRef<number | null>(null);

  const isDiogoJota = useMemo(
    () => normalizePlayerName(player?.name) === "diogo jota",
    [player?.name]
  );

  const closeAchievementPopup = useCallback(() => {
    if (achievementTimeoutRef.current !== null) {
      window.clearTimeout(achievementTimeoutRef.current);
      achievementTimeoutRef.current = null;
    }

    setShowAchievement(false);
  }, []);

  const openAchievementPopup = useCallback(() => {
    if (achievementTimeoutRef.current !== null) {
      window.clearTimeout(achievementTimeoutRef.current);
    }

    setShowAchievement(true);

    achievementTimeoutRef.current = window.setTimeout(() => {
      setShowAchievement(false);
      achievementTimeoutRef.current = null;
    }, ACHIEVEMENT_DURATION_MS);
  }, []);

  const positionItems = useMemo(() => {
    if (!player) return [];
    return makePositionItems(player);
  }, [player]);

  const naturalPositions = useMemo(() => {
    if (!player) return [];
    return splitPositions(player.position1, player.position2);
  }, [player]);

  const queryScore = useMemo(() => {
    if (
      queryScoreParam !== null &&
      queryScoreParam !== "" &&
      !Number.isNaN(Number(queryScoreParam))
    ) {
      return Number(queryScoreParam);
    }

    return null;
  }, [queryScoreParam]);

  useEffect(() => {
    if (!id) {
      setPlayer(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    setLoading(true);

    fetchPlayerDetail(id)
      .then((data) => {
        if (!cancelled) {
          setPlayer(data);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error);
          setPlayer(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!isDiogoJota) {
      closeAchievementPopup();
      return;
    }

    const hasSeenAchievement = localStorage.getItem(
      DIOGO_JOTA_ACHIEVEMENT_KEY
    );

    if (!hasSeenAchievement) {
      localStorage.setItem(DIOGO_JOTA_ACHIEVEMENT_KEY, "true");
      openAchievementPopup();
    }
  }, [isDiogoJota, closeAchievementPopup, openAchievementPopup]);

  useEffect(() => {
    return () => {
      if (achievementTimeoutRef.current !== null) {
        window.clearTimeout(achievementTimeoutRef.current);
      }
    };
  }, []);

  function handleBack() {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate("/players");
  }

  if (loading) {
    return (
      <div className="rounded-3xl border border-white/10 bg-zinc-900 p-10 text-center">
        <p className="text-sm text-[#9f9fa9]">Loading player detail...</p>
      </div>
    );
  }

  if (!player) {
    return (
      <div className="rounded-3xl border border-white/10 bg-zinc-900 p-10 text-center">
        <p className="text-lg font-semibold text-neutral-50">
          Player not found
        </p>
        <Link
          to="/players"
          className="mt-4 inline-flex text-sm font-semibold text-[#f54900]"
        >
          Back to Player Search
        </Link>
      </div>
    );
  }

  return (
    <>
      {isDiogoJota && showAchievement ? (
        <AchievementPopup onClose={closeAchievementPopup} />
      ) : null}

      <button
        type="button"
        onClick={handleBack}
        className="inline-flex items-center gap-2 text-sm text-[#9f9fa9] transition hover:text-neutral-50"
      >
        <ArrowLeft className="size-4" />
        Back
      </button>

      <section className="grid gap-6 rounded-3xl border border-white/10 bg-zinc-900 p-6 lg:grid-cols-[180px_1fr_360px]">
        <div className="h-56 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950">
          <PlayerImage name={player.name} src={player.image_url} />
        </div>

        <div className="flex flex-col justify-center">
          <h1 className="text-4xl font-bold tracking-tight text-neutral-50">
            {player.name || "Unknown Player"}
          </h1>

          <div className="mt-4 flex flex-wrap gap-4 text-sm text-neutral-50/80">
            <span className="inline-flex items-center gap-2">
              <Shield className="size-4 text-[#f54900]" />
              {player.team || "Unknown Team"}
            </span>

            <span className="inline-flex items-center gap-2">
              <Flag className="size-4 text-blue-500" />
              Formation: {player.formation || "-"}
            </span>

            <span className="inline-flex items-center gap-2">
              <Clock className="size-4 text-[#9f9fa9]" />
              {player.minutes?.toLocaleString() || "-"} mins played
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {naturalPositions.map((position) => (
              <span
                key={position}
                className="rounded-full bg-[#f54900]/15 px-3 py-1 text-xs font-semibold text-[#f54900]"
              >
                {position}
              </span>
            ))}

            <span className="rounded-full bg-zinc-800 px-3 py-1 text-xs font-semibold text-neutral-50">
              {player.role_group || "N/A"}
            </span>

            {isDiogoJota ? (
              <button
                type="button"
                onClick={openAchievementPopup}
                title="Replay hidden achievement"
                aria-label="Replay hidden achievement"
                className="flex size-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-neutral-50 transition hover:border-[#f54900]/40 hover:bg-[#f54900]/10 hover:text-[#f54900]"
              >
                <Bird className="size-3.5" strokeWidth={1.7} />
              </button>
            ) : null}
          </div>

          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#9f9fa9]">
            {player.archetype_desc ||
              "Player profile generated from the scored scouting dataset."}
          </p>
        </div>

        <div className="grid gap-3">
          <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-4 text-center">
            <p className="text-xs text-[#9f9fa9]">Season Average Rating</p>
            <p className="mt-1 text-4xl font-bold text-[#f54900]">
              {formatNumber(player.rating, 2)}
            </p>
          </div>

          <div
            className={`grid gap-3 ${
              queryScore !== null ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-4 text-center">
              <p className="text-xs text-[#9f9fa9]">Market Value</p>
              <p className="mt-1 text-xl font-bold text-neutral-50">
                {formatMarketValue(player.market_value)}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-4 text-center">
              <p className="text-xs text-[#9f9fa9]">Scouting Score</p>
              <p className="mt-1 text-xl font-bold text-[#f54900]">
                {formatNumber(player.s_final, 1)}
              </p>
            </div>

            {queryScore !== null ? (
              <div className="rounded-2xl border border-[#f54900]/30 bg-[#f54900]/10 p-4 text-center">
                <p className="text-xs text-orange-100/80">Query Score</p>
                <p className="mt-1 text-xl font-bold text-[#f54900]">
                  {formatNumber(queryScore, 1)}
                </p>
              </div>
            ) : null}
          </div>

          <p className="rounded-2xl border border-white/10 bg-zinc-950/40 p-3 text-xs leading-5 text-[#9f9fa9]">
            Scouting Score is the player&apos;s global recommendation score.
            {queryScore !== null
              ? " Query Score shows the player's relative rank within the filtered candidate set."
              : ""}
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
          <h2 className="text-sm font-semibold text-neutral-50">
            Key Information
          </h2>

          <div className="mt-4 space-y-3 text-sm">
            <InfoRow label="Age" value={player.age} />
            <InfoRow label="Height" value={player.height} />
            <InfoRow
              label="Market Value"
              value={formatMarketValue(player.market_value)}
            />
            <InfoRow label="Team" value={player.team} />
            <InfoRow label="Role Group" value={player.role_group} />
            <InfoRow label="Archetype" value={player.archetype} />
            <InfoRow label="Current Formation" value={player.formation} />
            <InfoRow
              label="Observed Rating"
              value={formatNumber(player.rating, 2)}
            />
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
          <h2 className="text-sm font-semibold text-neutral-50">
            Position Familiarity
          </h2>
          <p className="mt-1 text-xs text-[#9f9fa9]">
            Natural positions are fixed at 100%. Predicted alternatives are
            relative model-ranked suitability scores, not raw probabilities.
          </p>

          <div className="mt-4">
            <PositionFamiliarity
              playerId={player.id}
              fallbackPositions={positionItems}
            />
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
          <h2 className="text-sm font-semibold text-neutral-50">
            Top Formation Suitability
          </h2>
          <p className="mt-1 text-xs text-[#9f9fa9]">
            The current formation is observed data. Alternatives combine model
            fit, role compatibility, and formation-shape similarity.
          </p>

          <div className="mt-4">
            <FormationSuitability
              playerId={player.id}
              fallbackFormation={player.formation}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <StatsCard title="Attacking" stats={player.stats.attacking} />
        <StatsCard title="Passing" stats={player.stats.passing} />
        <StatsCard title="Defensive" stats={player.stats.defensive} />
        <StatsCard title="Goalkeeping" stats={player.stats.goalkeeping} />
      </section>
    </>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  return (
    <div className="flex justify-between gap-4 border-b border-white/10 pb-2">
      <span className="text-[#9f9fa9]">{label}</span>
      <span className="text-right font-semibold text-neutral-50">
        {value === null || value === undefined || value === "" ? "-" : value}
      </span>
    </div>
  );
}

function StatsCard({
  title,
  stats,
}: {
  title: string;
  stats?: PlayerStatsGroup;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
      <div className="mb-4 flex items-center gap-2">
        <UserRound className="size-4 text-[#f54900]" />
        <h2 className="text-sm font-semibold text-neutral-50">{title}</h2>
      </div>

      <StatList stats={stats} />
    </div>
  );
}
