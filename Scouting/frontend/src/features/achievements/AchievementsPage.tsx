import { Medal } from "lucide-react";

export function AchievementsPage() {
  return (
    <div className="rounded-3xl border border-white/10 bg-zinc-900 p-8">
      <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#f54900]">
        Achievements
      </p>

      <h1 className="mt-2 text-3xl font-bold tracking-tight text-neutral-50">
        Achievements
      </h1>

      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#9f9fa9]">
        Optional milestone page for the scouting dashboard.
      </p>

      <div className="mt-8 rounded-3xl border border-white/10 bg-zinc-950/40 p-6">
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-full border border-white/10 bg-zinc-800/60 text-[#9f9fa9]">
            <Medal className="size-7" />
          </div>

          <div>
            <p className="text-sm font-semibold text-neutral-50">
              Maybe in another life...
            </p>
            <p className="mt-1 text-sm text-[#9f9fa9]">
              Not achieved yet.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full w-0 rounded-full bg-[#f54900]" />
          </div>
          <span className="w-12 text-right text-sm font-semibold text-[#9f9fa9]">
            0%
          </span>
        </div>
      </div>
    </div>
  );
}