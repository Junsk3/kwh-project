"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AuthSession, clearSession, fetchCurrentSession, UserRole } from "@/lib/auth";
import { fetchAdminApprovals } from "@/lib/db-service";
import { formatRoleLabel, getHomePathForRole } from "@/lib/ui-labels";
import { WorkspaceSessionProvider } from "./SessionContext";
import {
  IconCalendar,
  IconClipboard,
  IconHistory,
  IconHome,
  IconKanban,
  IconKey,
  IconLogout,
  IconMenu,
  IconQr,
  IconUserCheck,
  IconUsers,
  IconX,
} from "@/components/ui/Icons";

interface NavItemConfig {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  roles: UserRole[];
  exact?: boolean;
  showBadge?: boolean;
}

interface NavSectionConfig {
  id: string;
  title: string;
  ariaLabel: string;
  roles: UserRole[];
  items: NavItemConfig[];
}

const NAV_SECTIONS: NavSectionConfig[] = [
  {
    id: "admin",
    title: "Administrasi Sistem",
    ariaLabel: "Menu Administrasi Sistem",
    roles: ["SUPER_ADMIN"],
    items: [
      {
        href: "/admin/approvals",
        label: "Antrean Approval",
        icon: IconUserCheck,
        roles: ["SUPER_ADMIN"],
        showBadge: true,
      },
      {
        href: "/admin/users",
        label: "Manajemen Pengguna",
        icon: IconUsers,
        roles: ["SUPER_ADMIN"],
      },
      {
        href: "/admin/audit",
        label: "Riwayat Aktivitas",
        icon: IconHistory,
        roles: ["SUPER_ADMIN"],
      },
    ],
  },
  {
    id: "ops",
    title: "Operasional Biro",
    ariaLabel: "Navigasi Operasional Biro",
    roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
    items: [
      {
        href: "/staf",
        label: "Ringkasan",
        icon: IconHome,
        roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
        exact: true,
      },
      {
        href: "/staf/acara",
        label: "Manajemen Acara",
        icon: IconCalendar,
        roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
      },
      {
        href: "/staf/tugas",
        label: "Tugas Tim Magang",
        icon: IconKanban,
        roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
      },
      {
        href: "/staf/logbook",
        label: "Paraf Logbook",
        icon: IconClipboard,
        roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
      },
      {
        href: "/scanner",
        label: "Posko & Proyektor",
        icon: IconQr,
        roles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
      },
    ],
  },
  {
    id: "intern",
    title: "Ruang Kerja Saya",
    ariaLabel: "Menu Mahasiswa Magang",
    roles: ["INTERN"],
    items: [
      {
        href: "/magang",
        label: "Tugas Saya",
        icon: IconKanban,
        roles: ["INTERN"],
        exact: true,
      },
      {
        href: "/magang/logbook",
        label: "Logbook Harian",
        icon: IconClipboard,
        roles: ["INTERN"],
      },
      {
        href: "/scanner",
        label: "Posko Scanner",
        icon: IconQr,
        roles: ["INTERN"],
      },
    ],
  },
];

function getRoleSubtitle(role?: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Administrasi & Operasional";
    case "ADMIN":
    case "STAFF":
      return "Operasional Biro";
    case "INTERN":
    default:
      return "Portal Mahasiswa Magang";
  }
}

export interface WorkspaceLayoutProps {
  allowedRoles: UserRole[];
  defaultLoginNext?: string;
  loadingLabel?: string;
  children: React.ReactNode;
}

export function WorkspaceLayout({
  allowedRoles,
  defaultLoginNext = "/staf",
  loadingLabel = "Memuat ruang kerja...",
  children,
}: WorkspaceLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const allowedRolesKey = allowedRoles.join(",");
  const allowedRoleSet = useMemo(
    () => new Set(allowedRolesKey.split(",").filter(Boolean)),
    [allowedRolesKey]
  );

  const loadSession = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const current = await fetchCurrentSession();
      if (!current) {
        router.replace(
          `/login?next=${encodeURIComponent(pathnameRef.current || defaultLoginNext)}`
        );
        return;
      }
      if (current.mustChangePassword) {
        router.replace("/ganti-sandi");
        return;
      }
      if (!allowedRoleSet.has(current.role)) {
        router.replace(getHomePathForRole(current.role));
        return;
      }

      setSession(current);
      setLoading(false);

      if (current.role === "SUPER_ADMIN") {
        const pendingRes = await fetchAdminApprovals({ status: "PENDING", limit: 1 });
        if (pendingRes.ok && pendingRes.data?.data) {
          setPendingCount(pendingRes.data.data.total || 0);
        }
      }
    },
    [router, defaultLoginNext, allowedRoleSet]
  );

  useEffect(() => {
    loadSession(false);
  }, [loadSession]);

  const refreshSession = useCallback(async () => {
    await loadSession(true);
  }, [loadSession]);

  const handleLogout = async () => {
    await clearSession();
    router.replace("/login");
  };

  const visibleSections = useMemo(() => {
    if (!session) return [];
    return NAV_SECTIONS.filter((sec) => sec.roles.includes(session.role))
      .map((sec) => ({
        ...sec,
        items: sec.items.filter((item) => item.roles.includes(session.role)),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [session]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="surface-solid flex items-center gap-3 px-6 py-4 text-sm font-semibold text-[#003366]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#003366] border-t-transparent" />
          {loadingLabel}
        </div>
      </div>
    );
  }

  const roleSubtitle = getRoleSubtitle(session?.role);
  const secondaryProfileText =
    session?.role === "INTERN" && session?.nipOrNim
      ? `NIM ${session.nipOrNim}`
      : formatRoleLabel(session?.role);

  const renderSidebarNav = (onSelect?: () => void) => (
    <>
      {visibleSections.map((section, idx) => (
        <div
          key={section.id}
          className={idx > 0 ? "mt-5 border-t border-[#CBD5E1]/70 pt-4" : ""}
        >
          <div className="px-1 text-xs font-bold uppercase tracking-wider text-[#64748B]">
            {section.title}
          </div>
          <nav aria-label={section.ariaLabel} className="mt-2.5 flex flex-col gap-2">
            {section.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onSelect}
                  aria-current={active ? "page" : undefined}
                  className="nav-item"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon size={17} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.showBadge && pendingCount > 0 && (
                    <span
                      className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                        active ? "bg-white text-[#003366]" : "bg-[#B45309] text-white"
                      }`}
                    >
                      {pendingCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
    </>
  );

  const renderProfileFooter = (onSelect?: () => void, compactPadding = false) => (
    <div className="mt-6 border-t border-[#CBD5E1]/70 pt-4 space-y-2.5">
      <div className="rounded-xl bg-white/90 border border-[#E2E8F0] p-3">
        <div className="truncate text-sm font-bold text-[#131822]">
          {session?.fullName}
        </div>
        <div className="truncate text-xs text-[#475569]">{secondaryProfileText}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/ganti-sandi"
          onClick={onSelect}
          className={`btn-glass !text-xs ${compactPadding ? "!px-2" : "!px-2.5"}`}
        >
          <IconKey size={14} />
          <span>Sandi</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className={`btn-danger !text-xs ${compactPadding ? "!px-2" : "!px-2.5"}`}
        >
          <IconLogout size={14} />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <WorkspaceSessionProvider value={{ session, loading, refreshSession }}>
      <div className="min-h-dvh lg:flex">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/80 bg-white/85 px-4 py-3 backdrop-blur-xl lg:hidden no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#003366] to-[#0056A3] text-xs font-extrabold text-white">
              KWU
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-[#003366]">
                {roleSubtitle}
              </div>
              <div className="truncate text-xs text-[#475569]">
                {session?.fullName}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label="Toggle menu navigasi"
            className="btn-glass !px-3"
          >
            {mobileOpen ? <IconX size={18} /> : <IconMenu size={18} />}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden no-print">
            <div
              className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="glass-strong fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[86vw] flex-col rounded-none rounded-r-2xl p-5 overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-[#CBD5E1]/70">
                <div>
                  <div className="text-sm font-extrabold text-[#003366]">
                    Biro Kewirausahaan
                  </div>
                  <div className="text-xs font-medium text-[#475569]">
                    {roleSubtitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                  className="btn-glass !min-h-[40px] !px-2.5"
                >
                  <IconX size={16} />
                </button>
              </div>
              <div className="mt-4 flex-1">
                {renderSidebarNav(() => setMobileOpen(false))}
              </div>
              {renderProfileFooter(() => setMobileOpen(false), true)}
            </aside>
          </div>
        )}

        {/* Desktop Glass Sidebar (Fixed 272px across all role-accessible routes) */}
        <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-dvh border-r border-white/80 bg-white/75 backdrop-blur-2xl p-5 overflow-y-auto no-print">
          <div className="flex items-center gap-3 pb-5 border-b border-[#CBD5E1]/70">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#003366] to-[#0056A3] text-sm font-extrabold text-white shadow-sm">
              KWU
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-[#003366]">
                Biro Kewirausahaan
              </div>
              <div className="truncate text-xs font-medium text-[#475569]">
                {roleSubtitle}
              </div>
            </div>
          </div>

          <div className="mt-5 flex-1">{renderSidebarNav()}</div>

          {renderProfileFooter(undefined, false)}
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </WorkspaceSessionProvider>
  );
}
