import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  //BarChart3,
  Database,
  GitCompare,
  Layers3,
  LayoutGrid,
  MapPin,
  Search,
  Shield,
  //Target,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fetchMeta, type MetaResponse } from "../../lib/api";

const dataSources = [
  {
    name: "Transfermarkt",
    description: "Player profiles and market-related metadata.",
    icon: Database,
    color: "text-neutral-50",
  },
  {
    name: "WhoScored",
    description: "Player ratings and match statistics.",
    icon: Activity,
    color: "text-emerald-400",
  },
];

export function DashboardPage() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetchMeta()
      .then((data) => {
        if (!cancelled) {
          setMeta(data);
          setMetaError("");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setMetaError(
            error instanceof Error
              ? error.message
              : "Failed to load dashboard metadata"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingMeta(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const summaryCards = useMemo(
    () => [
      {
        label: "Players",
        value: meta?.total_players ?? 0,
        icon: Users,
      },
      {
        label: "Teams",
        value: meta?.total_teams ?? 0,
        icon: Shield,
      },
      {
        label: "Role Groups",
        value: meta?.total_role_groups ?? 0,
        icon: Layers3,
      },
      {
        label: "Positions",
        value: meta?.total_positions ?? 0,
        icon: MapPin,
      },
      {
        label: "Formations",
        value: meta?.total_formations ?? 0,
        icon: LayoutGrid,
      },
    ],
    [meta]
  );

  return (
    <>
      <section className="relative min-h-[330px] overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
        <img
          src="/images/barthelona.jpg"
          alt="Football dashboard background"
          className="absolute inset-0 h-full w-full object-cover object-[center_26%] opacity-60"
        />

        <div className="absolute inset-0 bg-[linear-gradient(90deg,#09090bf5_0%,#09090bcc_46%,transparent_100%)]" />

        <div className="relative z-10 flex max-w-2xl flex-col justify-center gap-4 p-8 md:p-10">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#f54900]">
            Welcome to
          </p>

          <div>
            <h1 className="text-4xl font-bold tracking-tight text-neutral-50">
              ScoutAI Football Dashboard
            </h1>
            <p className="mt-3 text-sm leading-6 text-neutral-50/90">
              Intelligent player scouting and recommendation system powered by
              machine learning.
            </p>
          </div>

          <p className="max-w-xl text-sm leading-6 text-[#9f9fa9]">
            Find, analyze, and compare football players based on performance,
            role fit, position familiarity, and tactical formation suitability.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/players"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#f54900] px-5 text-sm font-semibold text-orange-50 transition hover:bg-[#ff6422]"
            >
              <Search className="size-4" />
              Search Players
            </Link>

            <Link
              to="/compare"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 text-sm font-semibold text-neutral-50 transition hover:bg-white/10"
            >
              <GitCompare className="size-4" />
              Compare Players
            </Link>
          </div>
        </div>
      </section>

      {metaError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {metaError}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="rounded-2xl border border-white/10 bg-zinc-900 p-6 text-center"
            >
              <Icon className="mx-auto size-6 text-[#f54900]" />
              <p className="mt-3 text-3xl font-bold text-neutral-50">
                {loadingMeta ? "..." : card.value.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-[#9f9fa9]">{card.label}</p>
            </div>
          );
        })}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-8">
          <div>
            <p className="text-lg font-semibold text-[#f54900]">
              Data Sources
            </p>
            <p className="mt-1 text-sm text-[#9f9fa9]">
              Data is collected and processed from public football-statistics
              platforms for academic and research purposes.
            </p>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {dataSources.map((source) => {
              const Icon = source.icon;

              return (
                <div key={source.name} className="flex gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-950">
                    <Icon className={`size-5 ${source.color}`} />
                  </div>

                  <div>
                    <p className="text-sm font-bold text-neutral-50">
                      {source.name}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#9f9fa9]">
                      {source.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-zinc-900 p-8">
          <p className="text-lg font-semibold text-neutral-50">
            System Purpose
          </p>

          <div className="mt-5 space-y-4">
            <PurposeItem
              title="Player Recommendation"
              description="Rank players using role-aware scoring and machine-learning output."
            />
            <PurposeItem
              title="Position Familiarity"
              description="Visualize natural positions and model-ranked alternative positions."
            />
            <PurposeItem
              title="Formation Suitability"
              description="Estimate tactical formation compatibility from model fit and role compatibility."
            />
          </div>
        </div>
      </section>
    </>
  );
}

function PurposeItem({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-4">
      <p className="text-sm font-semibold text-neutral-50">{title}</p>
      <p className="mt-1 text-xs leading-5 text-[#9f9fa9]">{description}</p>
    </div>
  );
}
