import { useState } from "react";
import { Menu } from "lucide-react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen w-full bg-zinc-950 text-neutral-50">
      <div className="flex min-h-screen">
        <Sidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        {isSidebarOpen ? (
          <button
            type="button"
            aria-label="Close sidebar overlay"
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        ) : null}

        <button
          type="button"
          aria-label="Open sidebar"
          className="fixed left-4 top-4 z-30 flex size-11 items-center justify-center rounded-full border border-white/10 bg-zinc-900 text-neutral-50 shadow-lg shadow-black/40 transition hover:bg-zinc-800 md:hidden"
          onClick={() => setIsSidebarOpen(true)}
        >
          <Menu className="size-5" />
        </button>

        <main className="min-w-0 flex-1 overflow-x-hidden">
          <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 p-4 pt-20 sm:p-5 sm:pt-20 md:gap-6 md:p-8 md:pt-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}