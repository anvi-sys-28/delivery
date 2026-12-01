import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LogOut, Menu, Bell, X, ChevronDown, ChevronRight, Truck } from "lucide-react";
import { ADMIN_NAV_SECTIONS } from "@flp/shared-constants";
import { api } from "@/lib/api";
import { cn, initials, formatMoney } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { Button } from "@/components/ui/button";
import { disconnectSocket } from "@/lib/socket";

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const can = useAuthStore((state) => state.can);
  const clear = useAuthStore((state) => state.clear);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const navigate = useNavigate();
  const location = useLocation();

  const { data: notifications } = useQuery({
    queryKey: ["notifications", "badge"],
    queryFn: () => api.notifications(),
    refetchInterval: 60_000,
    retry: false,
  });
  const unread = notifications?.items.filter((n) => !n.isRead).length ?? 0;

  // Pending partner applications badge — poll every 30s
  const { data: pendingApps } = useQuery({
    queryKey: ["partner-applications", "pending-count"],
    queryFn: () => api.generic<{ count: number }>("GET", "/api/v1/partner-applications/pending-count"),
    refetchInterval: 30_000,
    retry: false,
  });
  const pendingCount = pendingApps?.count ?? 0;

  const sections = ADMIN_NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => can(item.permission)),
  })).filter((section) => section.items.length > 0);

  // Start with all sections CLOSED by default; Overview always stays open
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(
    () => ({ overview: true })
  );

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const onLogout = async () => {
    try {
      if (refreshToken) await api.logout(refreshToken);
    } catch {
      // The session is cleared locally regardless.
    }
    disconnectSocket();
    clear();
    navigate("/login", { replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-white">
          <Truck className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">RIVO</p>
          <p className="text-[11px] text-sidebar-muted">Operations console</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 pb-6 scroll-thin">
        {sections.map((section) => {
          const isOpen = openSections[section.key] ?? false;
          const hasActive = section.items.some((item) =>
            location.pathname.startsWith(item.path)
          );
          return (
            <div key={section.key} className="mb-1">
              {/* Section header — click to expand/collapse */}
              <button
                type="button"
                onClick={() => toggleSection(section.key)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2 text-left",
                  "text-[11px] font-semibold uppercase tracking-wider",
                  "transition-colors hover:bg-white/5",
                  hasActive ? "text-white" : "text-sidebar-muted/80"
                )}
              >
                <span className="flex items-center gap-2">
                  {section.label}
                  {section.key === "partners" && pendingCount > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">
                      {pendingCount > 99 ? "99+" : pendingCount}
                    </span>
                  )}
                </span>
                {isOpen
                  ? <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                  : <ChevronRight className="h-3.5 w-3.5 opacity-60" />}
              </button>

              {/* Collapsible items with tree lines */}
              {isOpen && (
                <div className="relative ml-3 mt-0.5 space-y-0.5 border-l border-white/10 pl-3">
                  {section.items.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "relative flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] transition-colors",
                          "before:absolute before:-left-3 before:top-1/2 before:h-px before:w-2.5 before:bg-white/10",
                          isActive
                            ? "bg-primary/20 font-semibold text-white"
                            : "text-sidebar-muted hover:bg-white/5 hover:text-white"
                        )
                      }
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-50" />
                      <span className="flex-1">{item.label}</span>
                      {"badge" in item && item.badge && pendingCount > 0 && (
                        <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">
                          {pendingCount > 99 ? "99+" : pendingCount}
                        </span>
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-sidebar-muted">
        <p>RIVO · v1</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="fixed inset-y-0 w-60">{sidebar}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebar}</div>
          <button type="button" className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} aria-label="Close menu" />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-white/90 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen((v) => !v)} aria-label="Open menu">
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <Link to="/dashboard" className="text-sm font-semibold text-slate-900">
              Operations Console
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              className="relative grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unread > 0 ? (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-slate-100"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {initials(user?.fullName)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[150px] truncate text-xs font-semibold text-slate-900">{user?.fullName}</span>
                  <span className="block text-[10px] text-muted-foreground">{user?.roles[0]?.replaceAll("_", " ")}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {menuOpen ? (
                <div className="absolute right-0 top-11 w-52 rounded-lg border bg-white p-1 shadow-lg">
                  <div className="px-3 py-2 text-[11px] text-muted-foreground">{user?.email}</div>
                  <Link
                    to="/settings"
                    className="block rounded-md px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
                    onClick={() => setMenuOpen(false)}
                  >
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-6">
          <Outlet />
        </main>
        <footer className="border-t bg-white px-6 py-3 text-[11px] text-muted-foreground">
          Food Logistics Platform · {formatMoney(0)} · All financial values in INR
        </footer>
      </div>
    </div>
  );
}
