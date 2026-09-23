import {
  GitCompare,
  Info,
  LayoutDashboard,
  Medal,
  Search,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const navItems = [
  {
    label: "Dashboard",
    path: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Player Search",
    path: "/players",
    icon: Search,
  },
  {
    label: "Compare Players",
    path: "/compare",
    icon: GitCompare,
  },
];

type SidebarProps = {
  isOpen?: boolean;
  onClose?: () => void;
};

export function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  return (
    <aside
      className={[
        "fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-white/10 bg-zinc-900 px-4 py-6 transition-transform duration-300 ease-in-out",
        isOpen ? "translate-x-0" : "-translate-x-full",
        "md:sticky md:top-0 md:h-screen md:translate-x-0",
      ].join(" ")}
    >
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full border border-[#f54900]/40 bg-[#f54900]/10 text-[#f54900]">
              <Medal className="size-5" />
            </div>

            <div>
              <p className="text-sm font-bold tracking-tight text-neutral-50">
                ScoutAI
              </p>
              <p className="text-[11px] text-[#9f9fa9]">Football Scouting</p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close sidebar"
            className="flex size-9 items-center justify-center rounded-full text-[#9f9fa9] transition hover:bg-white/10 hover:text-neutral-50 md:hidden"
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onClose}
                className={({ isActive }) =>
                  [
                    "flex h-11 items-center gap-3 rounded-full px-3 text-sm transition",
                    isActive
                      ? "bg-[#f54900]/15 text-[#f54900]"
                      : "text-[#9f9fa9] hover:bg-white/5 hover:text-neutral-50",
                  ].join(" ")
                }
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 px-2">
        <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-3">
          <div className="flex items-center gap-2 text-[#f54900]">
            <Info className="size-4" />
            <span className="text-xs font-semibold">Academic Project</span>
          </div>

          <p className="mt-1 text-[11px] leading-4 text-[#9f9fa9]">
            Machine learning-based football player scouting dashboard.
          </p>
        </div>

        <p className="text-[11px] leading-4 text-[#9f9fa9]">© 2026 ScoutAI</p>
      </div>
    </aside>
  );
}