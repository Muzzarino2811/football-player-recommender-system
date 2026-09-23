import { useEffect, useMemo, useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  fetchMeta,
  fetchPlayers,
  type MetaResponse,
  type PlayerCardData,
} from "../../lib/api";
import { PlayerCard } from "./PlayerCard";

const PAGE_SIZE = 25;
const FILTER_STORAGE_KEY = "scoutai_player_filters";
const PAGE_STORAGE_KEY = "scoutai_player_page";

let hasHandledPlayerSearchReload = false;

function clearSavedSearchStateOnReload() {
  if (hasHandledPlayerSearchReload) return;

  hasHandledPlayerSearchReload = true;

  const navigation = performance.getEntriesByType(
    "navigation"
  )[0] as PerformanceNavigationTiming | undefined;

  if (navigation?.type === "reload") {
    sessionStorage.removeItem(FILTER_STORAGE_KEY);
    sessionStorage.removeItem(PAGE_STORAGE_KEY);
  }
}

type NumberFilterValue = number | "";

type SearchFilters = {
  q: string;
  position: string;
  roleGroup: string;
  archetype: string;
  ageMin: NumberFilterValue;
  ageMax: NumberFilterValue;
  marketValueMin: NumberFilterValue;
  marketValueMax: NumberFilterValue;
};

const DEFAULT_FILTERS: SearchFilters = {
  q: "",
  position: "",
  roleGroup: "",
  archetype: "",
  ageMin: 15,
  ageMax: 45,
  marketValueMin: "",
  marketValueMax: "",
};

const ROLE_GROUP_ORDER = ["GK", "DEF", "MID", "FWD"];

const POSITION_ORDER = [
  "GK",

  "D(C)",
  "D(CL)",
  "D(CR)",
  "D(CLR)",
  "CB",
  "LB",
  "D(L)",
  "RB",
  "D(R)",
  "D(LR)",

  "LWB",
  "WB(L)",
  "RWB",
  "WB(R)",
  "WB(LR)",

  "DMC",
  "DMC(L)",
  "DMC(R)",
  "DM",
  "CDM",
  "DM(C)",
  "DM(CL)",
  "DM(CR)",
  "DM(CLR)",
  "DM(LR)",

  "M(C)",
  "M(CL)",
  "M(CR)",
  "M(CLR)",
  "CM",
  "M(L)",
  "LM",
  "M(R)",
  "RM",
  "M(LR)",

  "AM(C)",
  "AM(CL)",
  "AM(CR)",
  "AM(CLR)",
  "CAM",
  "AM(L)",
  "LW",
  "AM(R)",
  "RW",
  "AM(LR)",

  "FW",
  "FWD",
  "FORWARD",
  "FW(L)",
  "FW(R)",
  "FW(LR)",
  "ST",
  "ST(C)",
  "ST(L)",
  "ST(R)",
  "CF",
  "F(C)",
  "F(L)",
  "F(R)",
  "F(LR)",
];

const ARCHETYPE_ORDER = [
  "Build-up GK",
  "Shot-stopper GK",

  "Ball-playing defender",
  "Defensive defender",
  "Defensive wide defender",
  "Attacking wide defender",

  "Deep playmaker",
  "Defensive midfielder",
  "Box-to-box midfielder",
  "Creative midfielder",

  "Dynamic winger",

  "Link-up forward",
  "Support forward",
  "Pure striker",
];

function getSavedFilters() {
  try {
    const saved = sessionStorage.getItem(FILTER_STORAGE_KEY);

    if (!saved) return DEFAULT_FILTERS;

    return {
      ...DEFAULT_FILTERS,
      ...JSON.parse(saved),
    } as SearchFilters;
  } catch {
    return DEFAULT_FILTERS;
  }
}

function getSavedPage() {
  try {
    const saved = sessionStorage.getItem(PAGE_STORAGE_KEY);
    const parsed = Number(saved);

    if (!Number.isFinite(parsed) || parsed < 1) return 1;

    return parsed;
  } catch {
    return 1;
  }
}

function cleanOption(value: string) {
  return String(value || "").trim().replaceAll('"', "");
}

function getOrderedIndex(value: string, order: string[]) {
  const cleaned = cleanOption(value).toUpperCase();
  const index = order.findIndex((item) => item.toUpperCase() === cleaned);

  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function uniqueOptions(values: string[]) {
  return values
    .map(cleanOption)
    .filter(Boolean)
    .filter((value, index, array) => array.indexOf(value) === index);
}

function sortByCustomOrder(values: string[], order: string[]) {
  return uniqueOptions(values).sort((a, b) => {
    const aIndex = getOrderedIndex(a, order);
    const bIndex = getOrderedIndex(b, order);

    if (aIndex !== bIndex) return aIndex - bIndex;

    return a.localeCompare(b);
  });
}

function getArchetypeOrder(value: string) {
  const exactIndex = ARCHETYPE_ORDER.findIndex(
    (item) => item.toLowerCase() === value.toLowerCase()
  );

  if (exactIndex !== -1) return exactIndex;

  const text = value.toLowerCase();

  if (
    text.includes("gk") ||
    text.includes("goalkeeper") ||
    text.includes("keeper")
  ) {
    return 10;
  }

  if (
    text.includes("defender") ||
    text.includes("centre back") ||
    text.includes("center back")
  ) {
    return 20;
  }

  if (
    text.includes("fullback") ||
    text.includes("full back") ||
    text.includes("wingback") ||
    text.includes("wing back")
  ) {
    return 30;
  }

  if (
    text.includes("defensive midfielder") ||
    text.includes("holding midfielder") ||
    text.includes("anchor")
  ) {
    return 40;
  }

  if (
    text.includes("playmaker") ||
    text.includes("box-to-box") ||
    text.includes("box to box") ||
    text.includes("midfielder")
  ) {
    return 50;
  }

  if (
    text.includes("winger") ||
    text.includes("wide") ||
    text.includes("inside forward")
  ) {
    return 70;
  }

  if (
    text.includes("forward") ||
    text.includes("striker") ||
    text.includes("poacher") ||
    text.includes("target man")
  ) {
    return 80;
  }

  return 999;
}

function sortArchetypes(values: string[]) {
  return uniqueOptions(values).sort((a, b) => {
    const aIndex = getArchetypeOrder(a);
    const bIndex = getArchetypeOrder(b);

    if (aIndex !== bIndex) return aIndex - bIndex;

    return a.localeCompare(b);
  });
}

function splitPositionOptions(values: string[]) {
  const positions = values.flatMap((value) =>
    String(value || "")
      .replaceAll('"', "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );

  return sortByCustomOrder(positions, POSITION_ORDER);
}

function isNumberFilterActive(value: NumberFilterValue) {
  return value !== "";
}

function countActiveFilters(filters: SearchFilters) {
  let count = 0;

  if (filters.q.trim()) count += 1;
  if (filters.position) count += 1;
  if (filters.roleGroup) count += 1;
  if (filters.archetype) count += 1;

  if (
    filters.ageMin !== DEFAULT_FILTERS.ageMin ||
    filters.ageMax !== DEFAULT_FILTERS.ageMax
  ) {
    count += 1;
  }

  if (
    isNumberFilterActive(filters.marketValueMin) ||
    isNumberFilterActive(filters.marketValueMax)
  ) {
    count += 1;
  }

  return count;
}

function toQueryNumber(value: NumberFilterValue) {
  return value === "" ? undefined : value;
}

export function PlayerSearchPage() {
  clearSavedSearchStateOnReload();

  const [players, setPlayers] = useState<PlayerCardData[]>([]);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [appliedFilters, setAppliedFilters] =
    useState<SearchFilters>(getSavedFilters);
  const [draftFilters, setDraftFilters] =
    useState<SearchFilters>(getSavedFilters);
  const [filterOpen, setFilterOpen] = useState(false);

  const [page, setPage] = useState(getSavedPage);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const positionOptions = useMemo(() => {
    if (meta?.positions?.length) {
      return sortByCustomOrder(meta.positions, POSITION_ORDER);
    }

    return splitPositionOptions([
      ...(meta?.position1 || []),
      ...(meta?.position2 || []),
    ]);
  }, [meta]);

  const roleGroupOptions = useMemo(
    () => sortByCustomOrder(meta?.role_groups || [], ROLE_GROUP_ORDER),
    [meta]
  );

  const archetypeOptions = useMemo(
    () => sortArchetypes(meta?.archetypes || []),
    [meta]
  );

  const activeFilterCount = useMemo(
    () => countActiveFilters(appliedFilters),
    [appliedFilters]
  );

  const hasAppliedFilters = activeFilterCount > 0;

  useEffect(() => {
    sessionStorage.setItem(
      FILTER_STORAGE_KEY,
      JSON.stringify(appliedFilters)
    );
  }, [appliedFilters]);

  useEffect(() => {
    sessionStorage.setItem(PAGE_STORAGE_KEY, String(page));
  }, [page]);

  useEffect(() => {
    fetchMeta()
      .then(setMeta)
      .catch((error) => console.error(error));
  }, []);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setLoadError("");

    fetchPlayers({
      q: appliedFilters.q.trim(),
      position: appliedFilters.position,
      role_group: appliedFilters.roleGroup,
      archetype: appliedFilters.archetype,
      age_min: toQueryNumber(appliedFilters.ageMin),
      age_max: toQueryNumber(appliedFilters.ageMax),
      market_value_min: toQueryNumber(appliedFilters.marketValueMin),
      market_value_max: toQueryNumber(appliedFilters.marketValueMax),
      page,
      page_size: PAGE_SIZE,
    })
      .then((data) => {
        if (cancelled) return;

        setPlayers(data.items);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.total_pages);

        if (data.pagination.page !== page) {
          setPage(data.pagination.page);
        }
      })
      .catch((error) => {
        if (cancelled) return;

        console.error(error);
        setPlayers([]);
        setTotal(0);
        setTotalPages(1);
        setLoadError(
          error instanceof Error ? error.message : "Failed to load players"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page]);

  function openFilterModal() {
    setDraftFilters(appliedFilters);
    setFilterOpen(true);
  }

  function applyFilters() {
    setAppliedFilters({
      ...draftFilters,
      q: draftFilters.q.trim(),
    });
    setPage(1);
    setFilterOpen(false);
  }

  function resetFilters() {
    setAppliedFilters(DEFAULT_FILTERS);
    setDraftFilters(DEFAULT_FILTERS);
    setPage(1);
    setFilterOpen(false);
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#f54900]">
            Player Search
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-neutral-50">
            Player Search
          </h1>
          <p className="mt-2 text-sm text-[#9f9fa9]">
            Apply core scouting criteria, then let the system rank matching
            players by Scouting Score.
          </p>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-medium text-[#9f9fa9] transition hover:bg-white/10 hover:text-neutral-50"
        >
          <RotateCcw className="size-4" />
          Reset Filters
        </button>
      </div>

      <section className="rounded-3xl border border-white/10 bg-zinc-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-lg font-semibold text-neutral-50">
              Player List
            </p>
            <p className="mt-1 text-sm text-[#9f9fa9]">
              Filter by name, position, role group, archetype, age, and market
              value.
            </p>
          </div>

          <button
            type="button"
            onClick={openFilterModal}
            className="inline-flex h-12 items-center justify-center gap-3 rounded-2xl bg-[#f54900] px-6 text-sm font-bold text-orange-50 shadow-lg shadow-orange-950/30 transition hover:bg-[#ff6422]"
          >
            <SlidersHorizontal className="size-5" />
            Filter Players
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#f54900]">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {!hasAppliedFilters ? (
            <span className="rounded-full border border-white/10 bg-zinc-950/50 px-3 py-1 text-xs text-[#9f9fa9]">
              Showing all players
            </span>
          ) : (
            <>
              {appliedFilters.q ? (
                <FilterChip label={`Name: ${appliedFilters.q}`} />
              ) : null}

              {appliedFilters.position ? (
                <FilterChip label={`Position: ${appliedFilters.position}`} />
              ) : null}

              {appliedFilters.roleGroup ? (
                <FilterChip label={`Role: ${appliedFilters.roleGroup}`} />
              ) : null}

              {appliedFilters.archetype ? (
                <FilterChip label={`Archetype: ${appliedFilters.archetype}`} />
              ) : null}

              {appliedFilters.ageMin !== DEFAULT_FILTERS.ageMin ||
              appliedFilters.ageMax !== DEFAULT_FILTERS.ageMax ? (
                <FilterChip
                  label={`Age: ${appliedFilters.ageMin || "Any"}–${
                    appliedFilters.ageMax || "Any"
                  }`}
                />
              ) : null}

              {isNumberFilterActive(appliedFilters.marketValueMin) ||
              isNumberFilterActive(appliedFilters.marketValueMax) ? (
                <FilterChip
                  label={`Market Value: €${
                    appliedFilters.marketValueMin || "Any"
                  }M–€${appliedFilters.marketValueMax || "Any"}M`}
                />
              ) : null}
            </>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#9f9fa9]">
          Showing{" "}
          <span className="font-semibold text-neutral-50">
            {players.length}
          </span>{" "}
          of <span className="font-semibold text-neutral-50">{total}</span>{" "}
          players
        </p>

        <div className="rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-[#9f9fa9]">
          Sort by:{" "}
          <span className="font-semibold text-neutral-50">
            Scouting Score
          </span>{" "}
          High to Low
        </div>
      </div>

      {loadError ? (
        <section className="rounded-3xl border border-red-500/30 bg-red-500/10 p-6 text-center">
          <p className="text-sm text-red-200">{loadError}</p>
        </section>
      ) : loading ? (
        <section className="rounded-3xl border border-white/10 bg-zinc-900 p-10 text-center">
          <p className="text-sm text-[#9f9fa9]">Loading players...</p>
        </section>
      ) : players.length > 0 ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
          {players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              showQueryScore={hasAppliedFilters}
            />
          ))}
        </section>
      ) : (
        <section className="rounded-3xl border border-white/10 bg-zinc-900 p-10 text-center">
          <p className="text-lg font-semibold text-neutral-50">
            No players found
          </p>
          <p className="mt-2 text-sm text-[#9f9fa9]">
            Try changing the filters or resetting the search.
          </p>
        </section>
      )}

      <div className="flex justify-center gap-2 pt-2">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => setPage((value) => Math.max(1, value - 1))}
          className="flex size-9 items-center justify-center rounded-xl border border-white/10 text-[#9f9fa9] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>

        <div className="flex h-9 items-center rounded-xl bg-[#f54900] px-4 text-sm font-semibold text-orange-50">
          Page {page} / {totalPages}
        </div>

        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          className="flex size-9 items-center justify-center rounded-xl border border-white/10 text-[#9f9fa9] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      {filterOpen ? (
        <FilterModal
          filters={draftFilters}
          setFilters={setDraftFilters}
          roleGroups={roleGroupOptions}
          positions={positionOptions}
          archetypes={archetypeOptions}
          onClose={() => setFilterOpen(false)}
          onReset={() => setDraftFilters(DEFAULT_FILTERS)}
          onApply={applyFilters}
        />
      ) : null}
    </>
  );
}

function FilterChip({ label }: { label: string }) {
  return (
    <span className="rounded-full border border-[#f54900]/25 bg-[#f54900]/10 px-3 py-1 text-xs font-medium text-[#f54900]">
      {label}
    </span>
  );
}

function FilterModal({
  filters,
  setFilters,
  roleGroups,
  positions,
  archetypes,
  onClose,
  onReset,
  onApply,
}: {
  filters: SearchFilters;
  setFilters: Dispatch<SetStateAction<SearchFilters>>;
  roleGroups: string[];
  positions: string[];
  archetypes: string[];
  onClose: () => void;
  onReset: () => void;
  onApply: () => void;
}) {
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function updateFilter<Key extends keyof SearchFilters>(
    key: Key,
    value: SearchFilters[Key]
  ) {
    setValidationError("");
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (
      filters.ageMin !== "" &&
      filters.ageMax !== "" &&
      filters.ageMin > filters.ageMax
    ) {
      setValidationError("Age Min cannot be greater than Age Max.");
      return;
    }

    if (
      filters.marketValueMin !== "" &&
      filters.marketValueMax !== "" &&
      filters.marketValueMin > filters.marketValueMax
    ) {
      setValidationError(
        "Market Value Min cannot be greater than Market Value Max."
      );
      return;
    }

    onApply();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#f54900]">
              <Search className="size-4" />
              Scout Search
            </div>
            <h2 className="mt-2 text-2xl font-bold text-neutral-50">
              Filter Players
            </h2>
            <p className="mt-1 text-sm text-[#9f9fa9]">
              Keep the query focused and let the scoring system rank the
              matching candidates.
            </p>
          </div>

          <button
            type="button"
            aria-label="Close filters"
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#9f9fa9] transition hover:bg-white/10 hover:text-neutral-50"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <FilterText
            label="Name"
            value={filters.q}
            onChange={(value) => updateFilter("q", value)}
            placeholder="Search player name..."
          />

          <FilterSelect
            label="Position"
            value={filters.position}
            options={positions}
            onChange={(value) => updateFilter("position", value)}
          />

          <FilterSelect
            label="Role Group"
            value={filters.roleGroup}
            options={roleGroups}
            onChange={(value) => updateFilter("roleGroup", value)}
          />

          <FilterSelect
            label="Archetype"
            value={filters.archetype}
            options={archetypes}
            onChange={(value) => updateFilter("archetype", value)}
          />

          <FilterNumber
            label="Age Min"
            value={filters.ageMin}
            min={0}
            step={1}
            onChange={(value) => updateFilter("ageMin", value)}
          />

          <FilterNumber
            label="Age Max"
            value={filters.ageMax}
            min={0}
            step={1}
            onChange={(value) => updateFilter("ageMax", value)}
          />

          <FilterNumber
            label="Market Value Min (€M)"
            value={filters.marketValueMin}
            min={0}
            step={0.1}
            onChange={(value) => updateFilter("marketValueMin", value)}
            placeholder="Example: 20"
          />

          <FilterNumber
            label="Market Value Max (€M)"
            value={filters.marketValueMax}
            min={0}
            step={0.1}
            onChange={(value) => updateFilter("marketValueMax", value)}
            placeholder="Example: 100"
          />
        </div>

        {validationError ? (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {validationError}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={() => {
              setValidationError("");
              onReset();
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 text-sm font-semibold text-[#9f9fa9] transition hover:bg-white/10 hover:text-neutral-50"
          >
            <RotateCcw className="size-4" />
            Clear
          </button>

          <button
            type="submit"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#f54900] px-6 text-sm font-bold text-orange-50 transition hover:bg-[#ff6422]"
          >
            <Search className="size-4" />
            Search
          </button>
        </div>
      </form>
    </div>
  );
}

function FilterText({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-[#9f9fa9]">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-xl border border-white/10 bg-zinc-800/50 px-3 text-sm text-neutral-50 outline-none transition placeholder:text-[#9f9fa9] focus:border-[#f54900]/60"
      />
    </label>
  );
}

function FilterNumber({
  label,
  value,
  onChange,
  placeholder,
  min,
  step,
}: {
  label: string;
  value: NumberFilterValue;
  onChange: (value: NumberFilterValue) => void;
  placeholder?: string;
  min?: number;
  step?: number;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-[#9f9fa9]">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        step={step}
        placeholder={placeholder}
        onChange={(event) =>
          onChange(event.target.value === "" ? "" : Number(event.target.value))
        }
        className="h-11 rounded-xl border border-white/10 bg-zinc-800/50 px-3 text-sm text-neutral-50 outline-none transition placeholder:text-[#9f9fa9] focus:border-[#f54900]/60"
      />
    </label>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-[#9f9fa9]">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-xl border border-white/10 bg-zinc-800/50 px-3 text-sm text-neutral-50 outline-none transition focus:border-[#f54900]/60"
      >
        <option value="" className="bg-zinc-900">
          All
        </option>

        {options.map((option) => (
          <option key={option} value={option} className="bg-zinc-900">
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
