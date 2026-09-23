import { useEffect, useMemo, useState } from "react";
import {
  fetchPositionFamiliarity,
  type PositionFamiliarityItem,
} from "../../lib/api";
import PositionPitch from "./PositionPitch";

type PositionFamiliarityProps = {
  playerId: string;
  fallbackPositions: {
    label: string;
    percentage: number;
  }[];
};

type DisplayPositionItem = {
  position: string;
  percentage: number;
  type: "natural" | "predicted";
};

function normalizePosition(value: string) {
  return String(value || "")
    .trim()
    .replaceAll('"', "")
    .toUpperCase();
}

export function PositionFamiliarity({
  playerId,
  fallbackPositions,
}: PositionFamiliarityProps) {
  const [items, setItems] = useState<PositionFamiliarityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setLoadError("");

    fetchPositionFamiliarity(playerId)
      .then((data) => {
        if (!cancelled) {
          setItems(data.items || []);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error);
          setItems([]);
          setLoadError(
            error instanceof Error
              ? error.message
              : "Failed to load position familiarity"
          );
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
  }, [playerId]);

  const displayItems = useMemo<DisplayPositionItem[]>(() => {
    const merged = new Map<string, DisplayPositionItem>();

    fallbackPositions.forEach((item) => {
      const position = normalizePosition(item.label);

      if (!position) return;

      merged.set(position, {
        position,
        percentage: 100,
        type: "natural",
      });
    });

    items.forEach((item) => {
      const position = normalizePosition(item.position);

      if (!position) return;

      const existing = merged.get(position);
      const isNatural = item.type === "natural" || existing?.type === "natural";

      merged.set(position, {
        position,
        percentage: isNatural
          ? 100
          : Math.max(0, Math.min(100, Number(item.percentage) || 0)),
        type: isNatural ? "natural" : "predicted",
      });
    });

    return [...merged.values()].sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === "natural" ? -1 : 1;
      }

      if (b.percentage !== a.percentage) {
        return b.percentage - a.percentage;
      }

      return a.position.localeCompare(b.position);
    });
  }, [items, fallbackPositions]);

  const pitchPositions = displayItems.map((item) => ({
    label: item.position,
    percentage: item.percentage,
    type: item.type,
  }));

  return (
    <div className="space-y-3">
      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-zinc-950/40 p-4">
          <p className="text-xs text-[#9f9fa9]">
            Loading position familiarity...
          </p>
        </div>
      ) : null}

      {loadError ? (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] leading-4 text-amber-100">
          The prediction service could not be loaded. Natural positions are
          still shown from the player dataset.
        </div>
      ) : null}

      <PositionPitch positions={pitchPositions} />

      <div className="grid grid-cols-1 gap-2">
        {displayItems.map((item) => (
          <div
            key={`${item.position}-${item.type}`}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-zinc-950/40 px-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold text-neutral-50">
                {item.position}
              </span>
              <span
                className={
                  item.type === "natural"
                    ? "rounded-full bg-[#f54900]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f54900]"
                    : "rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-[#9f9fa9]"
                }
              >
                {item.type === "natural" ? "Natural" : "Predicted"}
              </span>
            </div>

            <span className="font-bold text-[#f54900]">
              {Math.round(item.percentage)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
