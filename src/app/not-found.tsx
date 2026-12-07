import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="surface-solid max-w-md w-full p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#EBF3FC] text-[#003366] border border-[#93C5FD] flex items-center justify-center font-mono-num font-extrabold text-xl mx-auto">
          404
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-[#131822] tracking-tight">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Halaman yang Anda tuju tidak tersedia atau telah dipindahkan pada portal Biro Kewirausahaan Universitas Mercu Buana.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Link href="/acara" className="btn-primary">
            Katalog Kegiatan & E-Tiket
          </Link>
          <Link href="/login" className="btn-glass">
            Masuk Tim Internal
          </Link>
        </div>
      </div>
    </div>
  );
}
