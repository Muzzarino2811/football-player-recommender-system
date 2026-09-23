import { useEffect, useState } from "react";
import {
  fetchFormationSuitability,
  type FormationItem,
} from "../../lib/api";

type FormationSuitabilityProps = {
  playerId: string;
  fallbackFormation?: string | null;
};

function getFormationRows(formation?: string | null) {
  if (!formation) return [4, 3, 3];

  const rows = formation
    .trim()
    .split("-")
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);

  return rows.length > 0 ? rows : [4, 3, 3];
}

function clampPercentage(value: number) {
  return Math.min(100, Math.max(0, value));
}

function roundPercentage(value?: number | null) {
  if (value === null || value === undefined || Number.isNaN(value)) return 0;
  return Math.round(value);
}

function isCurrentFormation(item: FormationItem) {
  return (
    item.is_current === true ||
    item.status.toLowerCase().includes("current")
  );
}

function isFallbackItem(item: FormationItem) {
  return item.status.toLowerCase().includes("fallback");
}

function MiniFormationPitch({
  formation,
  percentage,
  isCurrent,
}: {
  formation: string;
  percentage: number;
  isCurrent: boolean;
}) {
  const rows = getFormationRows(formation).reverse();
  const safePercentage = clampPercentage(percentage);

  return (
    <div className="relative h-24 w-16 overflow-hidden rounded-lg border border-white/10 bg-[linear-gradient(180deg,#1f4d32,#173522)] px-2 py-2">
      <div className="absolute inset-1 rounded-md border border-white/15" />
      <div className="absolute left-1/2 top-1 h-[calc(100%-0.5rem)] w-px -translate-x-1/2 bg-white/10" />
      <div className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />

      <div className="absolute left-1/2 top-1 h-3 w-7 -translate-x-1/2 rounded-b border-x border-b border-white/15" />
      <div className="absolute bottom-1 left-1/2 h-3 w-7 -translate-x-1/2 rounded-t border-x border-t border-white/15" />

      <div className="relative z-10 flex h-full flex-col justify-between py-1">
        {rows.map((count, rowIndex) => (
          <div
            key={`${formation}-${count}-${rowIndex}`}
            className="flex justify-center gap-1"
          >
            {Array.from({ length: count }).map((_, circleIndex) => (
              <span
                key={circleIndex}
                className="size-1.5 rounded-full bg-[#f54900] shadow-[0_0_6px_rgba(245,73,0,0.75)]"
              />
            ))}
          </div>
        ))}

        <div className="flex justify-center">
          <span className="size-1.5 rounded-full bg-neutral-50/80" />
        </div>
      </div>

      <div
        className={
          isCurrent
            ? "pointer-events-none absolute inset-0 bg-[#f54900]/15"
            : "pointer-events-none absolute inset-0 bg-[#f54900]/10"
        }
        style={{
          opacity: Math.min(0.35, safePercentage / 300),
        }}
      />
    </div>
  );
}

function FormationRow({ item }: { item: FormationItem }) {
  const isCurrent = isCurrentFormation(item);
  const isFallback = isFallbackItem(item);

  const suitabilityPercentage = roundPercentage(
    item.suitability_pct ?? item.final_pct
  );

  const displayPercentage = isCurrent
    ? roundPercentage(item.current_familiarity_pct ?? 100)
    : suitabilityPercentage;

  const progressPercentage = isCurrent ? 100 : suitabilityPercentage;

  const modelPercentage = roundPercentage(item.ml_pct);
  const roleFitPercentage = roundPercentage(item.role_fit_pct);
  const shapeSimilarityPercentage = roundPercentage(
    item.shape_similarity_pct
  );

  return (
    <div
      className={
        isCurrent
          ? "flex items-center gap-3 rounded-2xl border border-[#f54900]/25 bg-[#f54900]/5 p-3"
          : "flex items-center gap-3 rounded-2xl border border-white/10 bg-zinc-950/40 p-3"
      }
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-neutral-50">
              {item.formation}
            </span>

            <span
              className={
                isCurrent
                  ? "rounded-full bg-[#f54900]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f54900]"
                  : "rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-[#9f9fa9]"
              }
            >
              {isCurrent ? "Current / Observed" : "Alternative"}
            </span>
          </div>

          <div className="text-right">
            <span className="block font-bold text-[#f54900]">
              {displayPercentage}%
            </span>
            <span className="text-[9px] font-medium text-[#9f9fa9]">
              {isCurrent ? "Observed context" : "Suitability"}
            </span>
          </div>
        </div>

        <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-[#f54900]"
            style={{
              width: `${clampPercentage(progressPercentage)}%`,
            }}
          />
        </div>

        {isCurrent ? (
          <p className="mt-2 rounded-lg border border-[#f54900]/15 bg-[#f54900]/5 px-2 py-1.5 text-[10px] leading-4 text-[#c9c9d3]">
            This is the formation recorded for the player in the dataset. The
            100% value represents observed context, not model certainty.
          </p>
        ) : (
          <p className="mt-2 text-[10px] leading-4 text-[#9f9fa9]">
            Alternative suitability combines Model C fit, tactical-role
            compatibility, and similarity to the observed formation.
          </p>
        )}

        {!isFallback ? (
          <div className="mt-2 grid grid-cols-3 gap-2 text-[10px]">
            <MetricBox label="Model Fit" value={modelPercentage} />
            <MetricBox label="Role Fit" value={roleFitPercentage} />
            <MetricBox
              label="Shape Similarity"
              value={shapeSimilarityPercentage}
            />
          </div>
        ) : (
          <p className="mt-2 text-[10px] leading-4 text-amber-100">
            The model result could not be loaded, so only the observed
            formation is shown.
          </p>
        )}

        {item.description ? (
          <p className="mt-2 line-clamp-2 text-[10px] leading-4 text-[#9f9fa9]">
            {item.description}
          </p>
        ) : null}
      </div>

      <MiniFormationPitch
        formation={item.formation}
        percentage={displayPercentage}
        isCurrent={isCurrent}
      />
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-zinc-900/80 px-2 py-1.5">
      <span className="block text-[#9f9fa9]">{label}</span>
      <span className="font-semibold text-neutral-50">{value}%</span>
    </div>
  );
}

export function FormationSuitability({
  playerId,
  fallbackFormation,
}: FormationSuitabilityProps) {
  const [items, setItems] = useState<FormationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);

    fetchFormationSuitability(playerId)
      .then((data) => {
        if (!cancelled) {
          setItems(data.items || []);
        }
      })
      .catch((error) => {
        if (cancelled) return;

        console.error(error);

        if (fallbackFormation) {
          setItems([
            {
              rank: 0,
              formation: fallbackFormation.trim(),
              status: "current fallback formation",
              is_current: true,
              final_pct: 100,
              alt_rank_pct: null,
              ml_pct: 0,
              role_fit_pct: 0,
              shape_similarity_pct: 0,
              current_familiarity_pct: 100,
              description: "Observed formation from the player dataset.",
            },
          ]);
        } else {
          setItems([]);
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
  }, [playerId, fallbackFormation]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/10 bg-zinc-950/40 p-4">
        <p className="text-xs text-[#9f9fa9]">
          Loading formation suitability...
        </p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-zinc-950/40 p-4">
        <p className="text-xs text-[#9f9fa9]">
          No formation suitability result available.
        </p>
      </div>
    );
  }

  const orderedItems = [...items].sort((a, b) => {
    const aCurrent = isCurrentFormation(a);
    const bCurrent = isCurrentFormation(b);

    if (aCurrent !== bCurrent) return aCurrent ? -1 : 1;

    return (b.final_pct || 0) - (a.final_pct || 0);
  });

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-white/10 bg-zinc-950/40 px-3 py-2 text-[10px] leading-4 text-[#9f9fa9]">
        <span className="font-semibold text-neutral-100">
          Interpretation:
        </span>{" "}
        Current / Observed identifies the formation recorded in the dataset.
        Alternative entries are model-assisted suitability estimates.
      </div>

      {orderedItems.slice(0, 4).map((item, index) => (
        <FormationRow
          key={`${item.formation}-${item.status}-${item.rank}-${index}`}
          item={item}
        />
      ))}
    </div>
  );
}
