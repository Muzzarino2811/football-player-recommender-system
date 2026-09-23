import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  GitCompare,
  Search,
} from "lucide-react";
import { PlayerImage } from "../../components/common/PlayerImage";
import {
  fetchPlayerDetail,
  fetchPlayers,
  type PlayerCardData,
  type PlayerDetailData,
} from "../../lib/api";

type MetricFormat = "number" | "currency" | "integer" | "percentage";

type Metric = {
  label: string;
  left: number | string | null | undefined;
  right: number | string | null | undefined;
  digits?: number;
  format?: MetricFormat;
  higherIsBetter?: boolean;
  highlight?: boolean;
};

function toNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;

  const numberValue = Number(value);
  return Number.isNaN(numberValue) ? null : numberValue;
}

function formatNumber(value: number | string | null | undefined, digits = 2) {
  const numberValue = toNumber(value);

  if (numberValue === null) {
    if (value === null || value === undefined || value === "") return "-";
    return String(value);
  }

  return numberValue.toFixed(digits);
}

function formatMarketValue(value: number | string | null | undefined) {
  const numberValue = toNumber(value);

  if (numberValue === null) return "-";

  return `€${numberValue.toLocaleString(undefined, {
    maximumFractionDigits: 1,
  })}M`;
}

function formatValue(
  value: number | string | null | undefined,
  digits = 2,
  format: MetricFormat = "number"
) {
  if (format === "currency") return formatMarketValue(value);

  if (format === "integer") return formatNumber(value, 0);

  if (format === "percentage") {
    const formatted = formatNumber(value, digits);
    return formatted === "-" ? formatted : `${formatted}%`;
  }

  return formatNumber(value, digits);
}

function getBarPercent(
  value: number | string | null | undefined,
  other: number | string | null | undefined
) {
  const current = toNumber(value);
  const opponent = toNumber(other);

  if (current === null || opponent === null) return 50;

  const total = Math.abs(current) + Math.abs(opponent);
  if (total === 0) return 50;

  return Math.max(5, Math.min(95, (Math.abs(current) / total) * 100));
}

function isWinner(
  current: number | string | null | undefined,
  opponent: number | string | null | undefined,
  higherIsBetter = true
) {
  const currentNumber = toNumber(current);
  const opponentNumber = toNumber(opponent);

  if (currentNumber === null || opponentNumber === null) return false;

  return higherIsBetter
    ? currentNumber >= opponentNumber
    : currentNumber <= opponentNumber;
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

function PlayerSearchBox({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: PlayerCardData | null;
  onSelect: (player: PlayerCardData) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PlayerCardData[]>([]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      fetchPlayers({
        q: query,
        min_mins: 0,
        page: 1,
        page_size: 8,
      })
        .then((data) => setResults(data.items))
        .catch(() => setResults([]));
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [query]);

  return (
    <div className="relative flex w-full flex-col gap-1 sm:w-auto">
      <span className="text-[10px] text-[#9f9fa9]">{label}</span>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-900 px-3 text-left text-sm text-neutral-50 sm:w-64"
      >
        <span className="line-clamp-1">
          {selected?.name || "Select player"}
        </span>
        <ChevronDown className="size-4 shrink-0 text-[#9f9fa9]" />
      </button>

      {open ? (
        <div className="absolute left-0 right-auto top-[62px] z-50 w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl sm:left-auto sm:right-0 sm:w-80">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <Search className="size-4 text-[#9f9fa9]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search player..."
              className="h-9 min-w-0 flex-1 bg-transparent text-sm text-neutral-50 outline-none placeholder:text-[#9f9fa9]"
              autoFocus
            />
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {results.length > 0 ? (
              results.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => {
                    onSelect(player);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/5"
                >
                  <div className="size-10 shrink-0 overflow-hidden rounded-full bg-zinc-900">
                    <PlayerImage name={player.name} src={player.image_url} />
                  </div>

                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-semibold text-neutral-50">
                      {player.name}
                    </p>
                    <p className="line-clamp-1 text-xs text-[#9f9fa9]">
                      {player.team || "-"} · {player.position1 || "-"}
                    </p>
                  </div>
                </button>
              ))
            ) : (
              <p className="p-4 text-center text-xs text-[#9f9fa9]">
                No players found.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PlayerHeader({
  player,
  align = "left",
}: {
  player: PlayerDetailData | null;
  align?: "left" | "right";
}) {
  if (!player) {
    return (
      <div className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
        <p className="text-sm text-[#9f9fa9]">Select a player</p>
      </div>
    );
  }

  const positions = splitPositions(player.position1, player.position2).slice(
    0,
    3
  );

  return (
    <div
      className={[
        "flex items-center gap-4",
        align === "right"
          ? "justify-start text-left lg:justify-end lg:text-right"
          : "",
      ].join(" ")}
    >
      <div className="size-16 shrink-0 overflow-hidden rounded-full border border-white/10 bg-zinc-950">
        <PlayerImage name={player.name} src={player.image_url} />
      </div>

      <div className="min-w-0">
        <p className="line-clamp-1 text-lg font-bold text-neutral-50">
          {player.name || "Unknown Player"}
        </p>

        <p className="line-clamp-1 text-xs text-[#9f9fa9]">
          {player.team || "-"} · {player.formation || "-"}
        </p>

        <div
          className={[
            "mt-2 flex flex-wrap gap-1",
            align === "right" ? "lg:justify-end" : "",
          ].join(" ")}
        >
          {positions.map((position) => (
            <span
              key={position}
              className="rounded-full bg-[#f54900]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f54900]"
            >
              {position}
            </span>
          ))}

          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-neutral-50">
            {player.role_group || "N/A"}
          </span>
        </div>

        <div
          className={[
            "mt-3 grid gap-2 text-[11px]",
            align === "right" ? "lg:justify-items-end" : "",
          ].join(" ")}
        >
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg bg-zinc-950/70 px-2 py-1 text-[#9f9fa9]">
              Market:{" "}
              <strong className="text-neutral-50">
                {formatMarketValue(player.market_value)}
              </strong>
            </span>

            <span className="rounded-lg bg-zinc-950/70 px-2 py-1 text-[#9f9fa9]">
              Rating:{" "}
              <strong className="text-neutral-50">
                {formatNumber(player.rating, 2)}
              </strong>
            </span>

            <span className="rounded-lg bg-zinc-950/70 px-2 py-1 text-[#9f9fa9]">
              Score:{" "}
              <strong className="text-[#f54900]">
                {formatNumber(player.s_final, 1)}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricRow({ metric }: { metric: Metric }) {
  const higherIsBetter = metric.higherIsBetter ?? true;
  const highlight = metric.highlight ?? true;

  const leftPercent = getBarPercent(metric.left, metric.right);
  const rightPercent = 100 - leftPercent;

  const leftWins =
    highlight && isWinner(metric.left, metric.right, higherIsBetter);

  const rightWins =
    highlight && isWinner(metric.right, metric.left, higherIsBetter);

  return (
    <div className="grid grid-cols-[160px_1fr_160px] items-center gap-4 px-6 py-3 text-sm even:bg-zinc-800/25">
      <div className="text-left">
        <p
          className={
            leftWins
              ? "font-bold text-[#f54900]"
              : "font-semibold text-neutral-50"
          }
        >
          {formatValue(metric.left, metric.digits, metric.format)}
        </p>
      </div>

      <div className="flex flex-col items-center gap-1">
        <p className="text-center text-xs font-medium text-[#9f9fa9]">
          {metric.label}
        </p>

        <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className={leftWins ? "bg-[#f54900]" : "bg-zinc-600"}
            style={{ width: `${leftPercent}%` }}
          />

          <div
            className={rightWins ? "bg-[#f54900]" : "bg-zinc-600"}
            style={{ width: `${rightPercent}%` }}
          />
        </div>
      </div>

      <div className="text-right">
        <p
          className={
            rightWins
              ? "font-bold text-[#f54900]"
              : "font-semibold text-neutral-50"
          }
        >
          {formatValue(metric.right, metric.digits, metric.format)}
        </p>
      </div>
    </div>
  );
}

function MetricSection({
  title,
  metrics,
}: {
  title: string;
  metrics: Metric[];
}) {
  return (
    <>
      <div className="bg-[#f54900]/10 px-6 py-2 text-xs font-semibold text-[#f54900]">
        {title}
      </div>

      {metrics.map((metric) => (
        <MetricRow key={`${title}-${metric.label}`} metric={metric} />
      ))}
    </>
  );
}

export function ComparePage() {
  const [leftCandidate, setLeftCandidate] = useState<PlayerCardData | null>(
    null
  );
  const [rightCandidate, setRightCandidate] = useState<PlayerCardData | null>(
    null
  );
  const [leftPlayer, setLeftPlayer] = useState<PlayerDetailData | null>(null);
  const [rightPlayer, setRightPlayer] = useState<PlayerDetailData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPlayers({
      min_mins: 0,
      page: 1,
      page_size: 2,
    })
      .then((data) => {
        setLeftCandidate(data.items[0] || null);
        setRightCandidate(data.items[1] || null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!leftCandidate) {
      setLeftPlayer(null);
      return;
    }

    fetchPlayerDetail(leftCandidate.id)
      .then(setLeftPlayer)
      .catch(() => setLeftPlayer(null));
  }, [leftCandidate]);

  useEffect(() => {
    if (!rightCandidate) {
      setRightPlayer(null);
      return;
    }

    fetchPlayerDetail(rightCandidate.id)
      .then(setRightPlayer)
      .catch(() => setRightPlayer(null));
  }, [rightCandidate]);

  const sections = useMemo(() => {
    if (!leftPlayer || !rightPlayer) return [];

    return [
      {
        title: "Overview",
        metrics: [
          {
            label: "Season Average Rating",
            left: leftPlayer.rating,
            right: rightPlayer.rating,
            digits: 2,
          },
          {
            label: "Scouting Score",
            left: leftPlayer.s_final,
            right: rightPlayer.s_final,
            digits: 1,
          },
          {
            label: "Market Value",
            left: leftPlayer.market_value,
            right: rightPlayer.market_value,
            format: "currency" as const,
            highlight: false,
          },
          {
            label: "Age",
            left: leftPlayer.age,
            right: rightPlayer.age,
            format: "integer" as const,
            highlight: false,
          },
          {
            label: "Minutes Played",
            left: leftPlayer.minutes,
            right: rightPlayer.minutes,
            format: "integer" as const,
            highlight: false,
          },
        ],
      },
      {
        title: "Attacking",
        metrics: [
          {
            label: "Goals",
            left: leftPlayer.stats.attacking?.goals,
            right: rightPlayer.stats.attacking?.goals,
          },
          {
            label: "Assists",
            left: leftPlayer.stats.attacking?.assists,
            right: rightPlayer.stats.attacking?.assists,
          },
          {
            label: "xG",
            left: leftPlayer.stats.attacking?.xg,
            right: rightPlayer.stats.attacking?.xg,
          },
          {
            label: "xG per 90",
            left: leftPlayer.stats.attacking?.xg_per_90,
            right: rightPlayer.stats.attacking?.xg_per_90,
          },
          {
            label: "Shots per Game",
            left: leftPlayer.stats.attacking?.shots_per_game,
            right: rightPlayer.stats.attacking?.shots_per_game,
          },
          {
            label: "Dribbles Won per Game",
            left: leftPlayer.stats.attacking?.dribbles_won_per_game,
            right: rightPlayer.stats.attacking?.dribbles_won_per_game,
          },
        ],
      },
      {
        title: "Passing",
        metrics: [
          {
            label: "Key Pass per Game",
            left: leftPlayer.stats.passing?.key_pass_per_game,
            right: rightPlayer.stats.passing?.key_pass_per_game,
          },
          {
            label: "Total Passes per Game",
            left: leftPlayer.stats.passing?.total_passes_per_game,
            right: rightPlayer.stats.passing?.total_passes_per_game,
          },
          {
            label: "Pass Success",
            left: leftPlayer.stats.passing?.pass_success,
            right: rightPlayer.stats.passing?.pass_success,
            format: "percentage" as const,
            digits: 1,
          },
          {
            label: "Accurate Crosses per Game",
            left: leftPlayer.stats.passing?.accurate_crosses_per_game,
            right: rightPlayer.stats.passing?.accurate_crosses_per_game,
          },
          {
            label: "Accurate Long Pass per Game",
            left: leftPlayer.stats.passing?.accurate_long_pass_per_game,
            right: rightPlayer.stats.passing?.accurate_long_pass_per_game,
          },
        ],
      },
      {
        title: "Defensive",
        metrics: [
          {
            label: "Tackle per Game",
            left: leftPlayer.stats.defensive?.tackle_per_game,
            right: rightPlayer.stats.defensive?.tackle_per_game,
          },
          {
            label: "Interception per Game",
            left: leftPlayer.stats.defensive?.interception_per_game,
            right: rightPlayer.stats.defensive?.interception_per_game,
          },
          {
            label: "Clearance per Game",
            left: leftPlayer.stats.defensive?.clearance_per_game,
            right: rightPlayer.stats.defensive?.clearance_per_game,
          },
          {
            label: "Fouls per Game",
            left: leftPlayer.stats.defensive?.fouls_per_game,
            right: rightPlayer.stats.defensive?.fouls_per_game,
            higherIsBetter: false,
          },
        ],
      },
      {
        title: "Goalkeeping",
        metrics: [
          {
            label: "Saves per Game",
            left: leftPlayer.stats.goalkeeping?.saves_per_game,
            right: rightPlayer.stats.goalkeeping?.saves_per_game,
          },
        ],
      },
    ];
  }, [leftPlayer, rightPlayer]);

  function swapPlayers() {
    setLeftCandidate(rightCandidate);
    setRightCandidate(leftCandidate);
  }

  return (
    <>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#f54900]">
            Compare Players
          </p>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-neutral-50 sm:text-3xl">
            Compare Players
          </h1>

          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#9f9fa9]">
            Compare two players side by side using observed rating, market
            value, scouting score, and performance statistics.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end lg:w-auto">
          <PlayerSearchBox
            label="Player 1"
            selected={leftCandidate}
            onSelect={setLeftCandidate}
          />

          <PlayerSearchBox
            label="Player 2"
            selected={rightCandidate}
            onSelect={setRightCandidate}
          />

          <button
            type="button"
            onClick={swapPlayers}
            className="flex h-10 w-full items-center justify-center rounded-xl bg-[#f54900] text-orange-50 transition hover:bg-[#ff6422] sm:size-10"
          >
            <ArrowLeftRight className="size-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-10 text-center">
          <p className="text-sm text-[#9f9fa9]">Loading comparison...</p>
        </div>
      ) : (
        <>
          <section className="rounded-3xl border border-white/10 bg-zinc-900 p-4 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-[1fr_auto_1fr] lg:items-center">
              <PlayerHeader player={leftPlayer} />

              <div className="flex flex-col items-center gap-2 px-4">
                <GitCompare className="size-5 text-[#f54900]" />
                <span className="text-2xl font-bold text-[#f54900]">VS</span>
              </div>

              <PlayerHeader player={rightPlayer} align="right" />
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
            <div className="w-full overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="grid grid-cols-[160px_1fr_160px] items-center border-b border-white/10 px-6 py-3 text-xs font-semibold text-[#9f9fa9]">
                  <span className="text-left">Player 1</span>
                  <span className="text-center">Comparison Metrics</span>
                  <span className="text-right">Player 2</span>
                </div>

                {sections.length > 0 ? (
                  sections.map((section) => (
                    <MetricSection
                      key={section.title}
                      title={section.title}
                      metrics={section.metrics}
                    />
                  ))
                ) : (
                  <div className="p-8 text-center text-sm text-[#9f9fa9]">
                    Select two players to compare.
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="rounded-2xl border border-white/10 bg-zinc-900 p-4 text-xs leading-5 text-[#9f9fa9]">
            Observed Rating comes from the player statistics dataset. Scouting
            Score is the global model-based recommendation score. Market Value
            is displayed in million euros. Age, minutes played, and market value
            are shown neutrally because a higher value is not automatically better.
          </div>
        </>
      )}
    </>
  );
}