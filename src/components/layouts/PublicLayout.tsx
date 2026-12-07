"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconAward,
  IconCalendar,
  IconMenu,
  IconTicket,
  IconUserCheck,
  IconX,
} from "@/components/ui/Icons";

interface PublicLayoutProps {
  children: React.ReactNode;
}

const PUBLIC_NAV = [
  { href: "/acara", label: "Katalog Acara", icon: IconCalendar },
  { href: "/tiket", label: "Cek Tiket", icon: IconTicket },
  { href: "/verify", label: "Verifikasi Sertifikat", icon: IconAward },
  { href: "/daftar-internal", label: "Ajukan Akun Tim", icon: IconUserCheck },
];

export function PublicLayout({ children }: PublicLayoutProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/acara") {
      return pathname === "/" || pathname === "/portal" || pathname.startsWith("/acara");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/80 bg-white/80 backdrop-blur-2xl shadow-[0_6px_24px_-12px_rgba(0,51,102,0.16)] no-print">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href="/acara"
            className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#003366] rounded-xl"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#003366] to-[#0056A3] text-sm font-extrabold text-white shadow-sm">
              KWU
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold tracking-tight text-[#003366] sm:text-base">
                Biro Kewirausahaan
              </div>
              <div className="truncate text-xs font-medium text-[#475569]">
                Universitas Mercu Buana
              </div>
            </div>
          </Link>

          <nav
            aria-label="Navigasi Publik"
            className="hidden items-center gap-1 lg:flex"
          >
            {PUBLIC_NAV.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[#EBF3FC] text-[#003366]"
                      : "text-[#3F4A5A] hover:bg-white/90 hover:text-[#003366]"
                  }`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/login" className="btn-primary hidden sm:inline-flex whitespace-nowrap">
              Masuk Portal
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-expanded={mobileMenuOpen}
              className="btn-glass lg:hidden !px-3"
            >
              {mobileMenuOpen ? <IconX size={18} /> : <IconMenu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#E2E8F0] bg-white/95 px-4 py-3 backdrop-blur-xl lg:hidden">
            <nav aria-label="Navigasi Publik Seluler" className="flex flex-col gap-1.5">
              {PUBLIC_NAV.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold ${
                      active
                        ? "bg-[#003366] text-white"
                        : "text-[#1E293B] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-primary mt-2 w-full"
              >
                Masuk Portal Internal
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-16 border-t border-[#CBD5E1]/70 bg-white/75 backdrop-blur-lg no-print">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm text-[#475569] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <div className="font-bold text-[#003366]">
              Biro Pengelolaan Kewirausahaan Universitas Mercu Buana
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Portal kegiatan kewirausahaan, pendaftaran peserta, dan verifikasi sertifikat resmi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <Link href="/acara" className="hover:text-[#003366]">
              Katalog Acara
            </Link>
            <Link href="/tiket" className="hover:text-[#003366]">
              Cek Tiket
            </Link>
            <Link href="/verify" className="hover:text-[#003366]">
              Verifikasi Sertifikat
            </Link>
            <Link href="/login" className="hover:text-[#003366]">
              Masuk Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
