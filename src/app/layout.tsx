import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Biro Kewirausahaan: Universitas Mercu Buana",
  description:
    "Sistem Terpadu Manajemen Tugas & Logbook Magang serta Presensi Event Anti-Kecurangan Biro Kewirausahaan Universitas Mercu Buana.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${ibmPlexSans.variable} ${ibmPlexMono.variable}`}>
      <body>
        <div className="app-wallpaper no-print" aria-hidden="true">
          <span className="field-navy" />
          <span className="field-royal" />
          <span className="field-sky" />
          <span className="field-ice" />
          <span className="wallpaper-veil" />
        </div>
        {children}
      </body>
    </html>
  );
}
