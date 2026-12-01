import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
      <div className="w-full max-w-[360px] rounded-[28px] bg-bento-yellow p-6 text-[#111111] shadow-bento">
        <span className="inline-flex rounded-full bg-white/75 px-3 py-1 text-[11px] font-extrabold text-[#111111]">
          404 • Halaman Tidak Ditemukan
        </span>
        <h1 className="mt-3 text-[22px] font-extrabold tracking-[-0.03em]">
          Rute Belum Tersedia
        </h1>
        <p className="mt-1.5 text-[12.5px] font-semibold text-[#111111]/80">
          Kembali ke Dashboard TAKAR untuk melanjutkan pemantauan nutrisimu.
        </p>
        <Link
          href="/"
          className="mt-4 flex h-11 w-full items-center justify-center rounded-full bg-[#111111] text-[13px] font-extrabold text-white transition-transform hover:scale-[1.01]"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </div>
  );
}
