type RawPosition = Record<string, unknown> | [string, unknown];

type PositionPitchProps = {
  positions?: RawPosition[] | Record<string, unknown>;
  data?: RawPosition[] | Record<string, unknown>;
  items?: RawPosition[] | Record<string, unknown>;
  className?: string;
};

type PositionKind = "natural" | "predicted";

type PitchMarker = {
  role: string;
  percent: number;
  kind: PositionKind;
  x: number;
  y: number;
};

type SeparatedMarker = PitchMarker & {
  displayX: number;
  displayY: number;
};

const POSITION_COORDS: Record<string, { x: number; y: number }> = {
  // Goalkeeper
  GK: { x: 50, y: 91 },
  GOALKEEPER: { x: 50, y: 91 },

  // Defensive broad role
  DEF: { x: 50, y: 78 },

  // Defensive line from dataset
  LB: { x: 14, y: 76 },
  LEFTBACK: { x: 14, y: 76 },
  "D(L)": { x: 14, y: 76 },
  DL: { x: 14, y: 76 },

  "D(CL)": { x: 32, y: 78 },
  LCB: { x: 32, y: 78 },

  "D(C)": { x: 50, y: 80 },
  DC: { x: 50, y: 80 },
  CB: { x: 50, y: 80 },
  CENTREBACK: { x: 50, y: 80 },
  CENTERBACK: { x: 50, y: 80 },

  "D(CR)": { x: 68, y: 78 },
  RCB: { x: 68, y: 78 },

  RB: { x: 86, y: 76 },
  RIGHTBACK: { x: 86, y: 76 },
  "D(R)": { x: 86, y: 76 },
  DR: { x: 86, y: 76 },

  "D(LR)": { x: 50, y: 73 },
  "D(CLR)": { x: 50, y: 70 },

  // Wing back aliases, just in case
  LWB: { x: 10, y: 62 },
  "WB(L)": { x: 10, y: 62 },
  WBL: { x: 10, y: 62 },

  RWB: { x: 90, y: 62 },
  "WB(R)": { x: 90, y: 62 },
  WBR: { x: 90, y: 62 },

  "WB(LR)": { x: 50, y: 60 },

  // Defensive midfielder
  DMC: { x: 50, y: 65 },
  DM: { x: 50, y: 65 },
  CDM: { x: 50, y: 65 },
  "DM(C)": { x: 50, y: 65 },

  "DMC(L)": { x: 32, y: 63 },
  "DM(L)": { x: 32, y: 63 },
  "DM(CL)": { x: 32, y: 63 },
  LDM: { x: 32, y: 63 },

  "DMC(R)": { x: 68, y: 63 },
  "DM(R)": { x: 68, y: 63 },
  "DM(CR)": { x: 68, y: 63 },
  RDM: { x: 68, y: 63 },

  "DM(LR)": { x: 50, y: 60 },
  "DM(CLR)": { x: 50, y: 56 },

  // Midfield broad role
  MID: { x: 50, y: 46 },
  MF: { x: 50, y: 46 },

  // Midfield from dataset
  "M(L)": { x: 12, y: 48 },
  ML: { x: 12, y: 48 },
  LM: { x: 12, y: 48 },

  "M(CL)": { x: 30, y: 49 },
  LCM: { x: 30, y: 49 },

  "M(C)": { x: 50, y: 46 },
  MC: { x: 50, y: 46 },
  CM: { x: 50, y: 46 },

  "M(CR)": { x: 70, y: 49 },
  RCM: { x: 70, y: 49 },

  "M(R)": { x: 88, y: 48 },
  MR: { x: 88, y: 48 },
  RM: { x: 88, y: 48 },

  "M(LR)": { x: 50, y: 43 },
  "M(CLR)": { x: 50, y: 36 },

  // Attacking midfield broad role
  AM: { x: 50, y: 26 },
  ATT: { x: 50, y: 12 },

  // Attacking midfield from dataset
  "AM(L)": { x: 12, y: 30 },
  AML: { x: 12, y: 30 },
  LW: { x: 12, y: 30 },

  "AM(CL)": { x: 30, y: 29 },
  LAM: { x: 30, y: 29 },

  "AM(C)": { x: 50, y: 26 },
  AMC: { x: 50, y: 26 },
  CAM: { x: 50, y: 26 },

  "AM(CR)": { x: 70, y: 29 },
  RAM: { x: 70, y: 29 },

  "AM(R)": { x: 88, y: 30 },
  AMR: { x: 88, y: 30 },
  RW: { x: 88, y: 30 },

  "AM(LR)": { x: 50, y: 27 },
  "AM(CLR)": { x: 50, y: 17 },

  // Forward from dataset
  FW: { x: 50, y: 8 },
  FWD: { x: 50, y: 8 },
  FORWARD: { x: 50, y: 8 },

  "FW(L)": { x: 30, y: 12 },
  "FW(R)": { x: 70, y: 12 },
  "FW(LR)": { x: 50, y: 10 },

  // Striker / forward aliases
  ST: { x: 50, y: 9 },
  STRIKER: { x: 50, y: 9 },
  "ST(C)": { x: 50, y: 9 },

  CF: { x: 50, y: 9 },
  FC: { x: 50, y: 9 },
  "F(C)": { x: 50, y: 9 },

  "ST(L)": { x: 35, y: 12 },
  LS: { x: 35, y: 12 },

  "ST(R)": { x: 65, y: 12 },
  RS: { x: 65, y: 12 },

  "F(L)": { x: 30, y: 13 },
  FL: { x: 30, y: 13 },
  LF: { x: 30, y: 13 },

  "F(R)": { x: 70, y: 13 },
  FR: { x: 70, y: 13 },
  RF: { x: 70, y: 13 },

  "F(LR)": { x: 50, y: 11 },
};


const labelKeys = [
  "position",
  "Position",
  "position_code",
  "positionCode",
  "role",
  "Role",
  "label",
  "Label",
  "name",
  "Name",
];

const valueKeys = [
  "percentage",
  "percent",
  "familiarity",
  "score",
  "probability",
  "value",
  "rating",
];

const typeKeys = ["type", "Type", "kind", "Kind"];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalizeRole(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase();
}

function getNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;

  const parsed =
    typeof value === "number"
      ? value
      : Number(String(value).replace("%", "").trim());

  if (!Number.isFinite(parsed)) return null;

  const percent = parsed <= 1 ? parsed * 100 : parsed;
  return Math.max(0, Math.min(100, percent));
}

function normalizeKind(value: unknown, percent: number): PositionKind {
  const normalized = String(value ?? "").trim().toLowerCase();

  if (normalized === "natural") return "natural";
  if (normalized === "predicted") return "predicted";

  return percent >= 99.5 ? "natural" : "predicted";
}

function normalizeRows(
  input?: RawPosition[] | Record<string, unknown>
): Array<{ role: string; percent: number; kind: PositionKind }> {
  if (!input) return [];

  if (!Array.isArray(input) && typeof input === "object") {
    return Object.entries(input)
      .map(([role, value]) => {
        const percent = getNumber(value) ?? 0;

        return {
          role: normalizeRole(role),
          percent,
          kind: normalizeKind(undefined, percent),
        };
      })
      .filter((item) => item.role);
  }

  return input
    .map((row) => {
      if (Array.isArray(row)) {
        const percent = getNumber(row[1]) ?? 0;

        return {
          role: normalizeRole(row[0]),
          percent,
          kind: normalizeKind(undefined, percent),
        };
      }

      const roleValue = labelKeys
        .map((key) => row[key])
        .find((value) => value !== undefined && value !== null && value !== "");

      const percentValue = valueKeys
        .map((key) => row[key])
        .find((value) => value !== undefined && value !== null && value !== "");

      const typeValue = typeKeys
        .map((key) => row[key])
        .find((value) => value !== undefined && value !== null && value !== "");

      const percent = getNumber(percentValue) ?? 0;

      return {
        role: normalizeRole(roleValue),
        percent,
        kind: normalizeKind(typeValue, percent),
      };
    })
    .filter((item) => item.role);
}

function inferPositionCoords(role: string): { x: number; y: number } | null {
  if (role === "GK" || role.includes("GOALKEEPER")) {
    return { x: 50, y: 91 };
  }

  const hasLeft = role.includes("L");
  const hasRight = role.includes("R");
  const isCentral = role.includes("C");

  const sideX = hasLeft && !hasRight ? 18 : hasRight && !hasLeft ? 82 : 50;
  const centralX = isCentral && !hasLeft && !hasRight ? 50 : sideX;

  if (role.startsWith("DMC") || role.startsWith("DM") || role === "CDM") {
    return { x: centralX, y: 64 };
  }

  if (
    role.startsWith("D(") ||
    ["LB", "RB", "CB", "LCB", "RCB", "DEF"].includes(role)
  ) {
    return { x: centralX, y: 77 };
  }

  if (role.startsWith("WB") || ["LWB", "RWB", "WBL", "WBR"].includes(role)) {
    return { x: sideX, y: 62 };
  }

  if (role.startsWith("AM") || ["CAM", "AML", "AMR", "LW", "RW"].includes(role)) {
    return { x: centralX, y: 27 };
  }

  if (
    role.startsWith("M(") ||
    ["CM", "LM", "RM", "MC", "ML", "MR", "MID", "MF"].includes(role)
  ) {
    return { x: centralX, y: 47 };
  }

  if (
    role.startsWith("FW") ||
    role.startsWith("ST") ||
    role.startsWith("F(") ||
    ["FWD", "FORWARD", "CF", "FC", "LF", "RF", "LS", "RS"].includes(role)
  ) {
    return { x: centralX, y: 10 };
  }

  return null;
}

function toMarker(row: {
  role: string;
  percent: number;
  kind: PositionKind;
}): PitchMarker | null {
  const coords = POSITION_COORDS[row.role] ?? inferPositionCoords(row.role);

  if (!coords) return null;

  return {
    role: row.role,
    percent: row.percent,
    kind: row.kind,
    x: coords.x,
    y: coords.y,
  };
}

function distance(
  a: { displayX: number; displayY: number },
  b: { displayX: number; displayY: number }
) {
  const dx = a.displayX - b.displayX;
  const dy = a.displayY - b.displayY;

  return Math.sqrt(dx * dx + dy * dy);
}

function separateMarkers(markers: PitchMarker[]): SeparatedMarker[] {
  const placed: SeparatedMarker[] = [];

  const sorted = [...markers].sort((a, b) => {
    if (b.percent !== a.percent) return b.percent - a.percent;
    return a.role.localeCompare(b.role);
  });

  for (const marker of sorted) {
    let best: SeparatedMarker = {
      ...marker,
      displayX: marker.x,
      displayY: marker.y,
    };

    const hasCollision = () =>
      placed.some((existing) => distance(best, existing) < 13);

    if (hasCollision()) {
      const angles = [
        -90, 90, 0, 180, -45, 45, -135, 135,
        -70, 70, -20, 20, -110, 110, 160, -160,
      ];

      let resolved = false;

      for (const radius of [10, 14, 18, 22, 26, 30]) {
        for (const angle of angles) {
          const rad = (angle * Math.PI) / 180;

          best = {
            ...marker,
            displayX: clamp(marker.x + Math.cos(rad) * radius, 8, 92),
            displayY: clamp(marker.y + Math.sin(rad) * radius, 7, 93),
          };

          if (!hasCollision()) {
            resolved = true;
            break;
          }
        }

        if (resolved) break;
      }
    }

    placed.push(best);
  }

  return placed;
}

function getMarkerTone(kind: PositionKind, percent: number) {
  if (kind === "natural") {
    return "border-orange-300 bg-orange-500/95 text-white shadow-orange-500/40";
  }

  if (percent >= 75) {
    return "border-orange-500/80 bg-zinc-950 text-orange-100 shadow-orange-500/25";
  }

  return "border-zinc-600 bg-zinc-950 text-zinc-200 shadow-black/30";
}

export default function PositionPitch({
  positions,
  data,
  items,
  className = "",
}: PositionPitchProps) {
  const source = positions ?? data ?? items;

  const markers = normalizeRows(source)
    .map(toMarker)
    .filter((marker): marker is PitchMarker => Boolean(marker));

  const visibleMarkers = separateMarkers(markers);

  return (
    <div
      className={`relative min-h-[560px] w-full overflow-hidden rounded-[28px] border border-zinc-800 bg-emerald-950/70 shadow-inner ${className}`}
    >
      <div className="absolute inset-0">
        <div className="h-1/6 bg-white/[0.025]" />
        <div className="h-1/6 bg-black/[0.06]" />
        <div className="h-1/6 bg-white/[0.025]" />
        <div className="h-1/6 bg-black/[0.06]" />
        <div className="h-1/6 bg-white/[0.025]" />
        <div className="h-1/6 bg-black/[0.06]" />
      </div>

      <div className="absolute inset-5 rounded-[22px] border border-white/20" />
      <div className="absolute left-5 right-5 top-1/2 border-t border-white/20" />
      <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />
      <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/30" />

      <div className="absolute left-1/2 top-5 h-24 w-48 -translate-x-1/2 rounded-b-2xl border-x border-b border-white/20" />
      <div className="absolute left-1/2 top-5 h-12 w-24 -translate-x-1/2 rounded-b-xl border-x border-b border-white/20" />

      <div className="absolute bottom-5 left-1/2 h-24 w-48 -translate-x-1/2 rounded-t-2xl border-x border-t border-white/20" />
      <div className="absolute bottom-5 left-1/2 h-12 w-24 -translate-x-1/2 rounded-t-xl border-x border-t border-white/20" />

      {visibleMarkers.length === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-zinc-400">
          No position familiarity data available.
        </div>
      ) : (
        visibleMarkers.map((marker, index) => (
          <div
            key={`${marker.role}-${Math.round(marker.percent)}-${index}`}
            className={`absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border text-center shadow-lg backdrop-blur ${getMarkerTone(
              marker.kind,
              marker.percent
            )}`}
            style={{
              left: `${marker.displayX}%`,
              top: `${marker.displayY}%`,
            }}
            title={`${marker.role}: ${marker.percent.toFixed(1)}% (${marker.kind})`}
          >
            <span className="max-w-[34px] truncate text-[8px] font-semibold leading-none">
              {marker.role}
            </span>
            <span className="mt-0.5 text-[9px] font-bold leading-none">
              {Math.round(marker.percent)}%
            </span>
          </div>
        ))
      )}
    </div>
  );
}