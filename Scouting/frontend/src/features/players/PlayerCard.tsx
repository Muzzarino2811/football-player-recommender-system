import { Link } from "react-router-dom";
import { PlayerImage } from "../../components/common/PlayerImage";
import type { PlayerCardData } from "../../lib/api";

type PlayerCardProps = {
  player: PlayerCardData;
  showQueryScore?: boolean;
};

function formatNumber(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  return value.toFixed(digits);
}

function formatMarketValue(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";

  return `€${value.toLocaleString(undefined, {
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

export function PlayerCard({
  player,
  showQueryScore = false,
}: PlayerCardProps) {
  const positions = splitPositions(player.position1, player.position2).slice(
    0,
    3
  );

  const hasQueryScore =
    showQueryScore &&
    player.s_final_query !== null &&
    player.s_final_query !== undefined;

  const playerDetailUrl = `/players/${player.id}${
    hasQueryScore
      ? `?query_score=${encodeURIComponent(String(player.s_final_query))}`
      : ""
  }`;

  return (
    <Link
      to={playerDetailUrl}
      className="group overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 transition hover:-translate-y-1 hover:border-[#f54900]/50 hover:bg-zinc-900/90"
    >
      <div className="relative h-40 overflow-hidden">
        <PlayerImage name={player.name} src={player.image_url} />

        <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/10 to-transparent" />

        <div className="absolute left-3 top-3 flex size-8 items-center justify-center rounded-full bg-[#f54900] text-xs font-bold text-orange-50">
          {player.rank}
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="line-clamp-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-semibold text-neutral-50 backdrop-blur">
            {player.team || "Unknown Team"}
          </span>

          <span className="rounded-full bg-[#f54900]/90 px-2.5 py-1 text-[11px] font-semibold text-orange-50">
            {player.role_group || "N/A"}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 p-4">
        <div>
          <h3 className="line-clamp-1 text-sm font-bold leading-5 text-neutral-50">
            {player.name || "Unknown Player"}
          </h3>

          <div className="mt-2 flex flex-wrap gap-1">
            {positions.length > 0 ? (
              positions.map((position) => (
                <span
                  key={position}
                  className="rounded-full bg-[#f54900]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f54900]"
                >
                  {position}
                </span>
              ))
            ) : (
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-[#9f9fa9]">
                No Position
              </span>
            )}
          </div>

          <p className="mt-2 text-[11px] text-[#9f9fa9]">
            {player.age ?? "-"} yrs ·{" "}
            {player.minutes?.toLocaleString() ?? "-"} mins ·{" "}
            {player.formation || "No formation"}
          </p>
        </div>

        <div className="space-y-1 border-t border-white/10 pt-3 text-[11px]">
          <div className="flex justify-between gap-3">
            <span className="text-[#9f9fa9]">Market Value</span>
            <span className="font-bold text-neutral-50">
              {formatMarketValue(player.market_value)}
            </span>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-[#9f9fa9]">Season Avg. Rating</span>
            <span className="font-bold text-neutral-50">
              {formatNumber(player.rating, 2)}
            </span>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-[#9f9fa9]">Archetype</span>
            <span className="line-clamp-1 text-right font-medium text-neutral-50">
              {player.archetype || "-"}
            </span>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-[#9f9fa9]">Primary Position</span>
            <span className="font-medium text-neutral-50">
              {positions[0] || "-"}
            </span>
          </div>
        </div>

        <div
          className={`grid gap-2 pt-1 ${
            hasQueryScore ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <div className="rounded-xl bg-zinc-800/50 p-2 text-center">
            <p className="text-[10px] text-[#9f9fa9]">Scouting Score</p>
            <p className="text-sm font-bold text-[#f54900]">
              {formatNumber(player.s_final, 1)}
            </p>
          </div>

          {hasQueryScore ? (
            <div className="rounded-xl bg-[#f54900]/10 p-2 text-center ring-1 ring-[#f54900]/25">
              <p className="text-[10px] text-orange-100/80">Query Score</p>
              <p className="text-sm font-bold text-[#f54900]">
                {formatNumber(player.s_final_query, 1)}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
