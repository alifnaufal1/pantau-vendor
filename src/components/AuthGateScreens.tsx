import { Building2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => void;
  loading: boolean;
  errorMessage: string | null;
}

export function SignInScreen({ onSignIn, loading, errorMessage }: SignInScreenProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#f7f8fa] px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1160px] items-center justify-between">
        <span className="text-base font-bold tracking-tight text-[#033367] whitespace-nowrap">
          Pantau Vendor · WM Center
        </span>
      </div>

      <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#e6e8ec] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#033367] text-white">
          <Building2 className="h-5 w-5" />
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#0a172e]">
          Sistem Pendataan Vendor Ekspansi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#272422]/75">
          Masuk dengan akun Google terdaftar untuk mengelola daftar vendor, membandingkan penawaran proyek, dan memproses persetujuan ekspansi klinik WM Center.
        </p>

        {errorMessage && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={onSignIn}
          className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-3 rounded-xl border border-[#d6dae2] bg-white px-4 py-2.5 text-sm font-semibold text-[#0a172e] shadow-xs transition-all hover:border-[#033367]/40 hover:bg-[#f7f8fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#033367] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            className="h-5 w-5 shrink-0"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          <span>{loading ? 'Menghubungkan akun...' : 'Masuk dengan Google'}</span>
        </button>

        <div className="mt-6 border-t border-[#e6e8ec] pt-4 text-xs leading-relaxed text-[#272422]/65">
          Akses aplikasi dibatasi hanya untuk anggota tim ekspansi (<strong className="font-semibold text-[#0a172e]">Requester</strong> &amp; <strong className="font-semibold text-[#0a172e]">Approver</strong>) yang emailnya telah didaftarkan.
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1160px] text-center text-xs text-[#272422]/55 sm:text-left">
        WM Center Expansion Coordination
      </footer>
    </div>
  );
}

interface StatusGateScreenProps {
  email: string;
  variant: 'unregistered' | 'unconfigured';
  message?: string;
  onRetry: () => void;
  onSignOut: () => void;
  retrying: boolean;
}

export function StatusGateScreen({
  email,
  variant,
  message,
  onRetry,
  onSignOut,
  retrying,
}: StatusGateScreenProps) {
  const isUnregistered = variant === 'unregistered';

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f7f8fa] px-4 py-8">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-[#e6e8ec] bg-white p-6 shadow-sm sm:p-8">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            isUnregistered ? 'bg-[#fde7c2] text-[#0a172e]' : 'bg-[#033367]/10 text-[#033367]'
          }`}
        >
          <ShieldAlert className="h-5 w-5" />
        </div>

        <h1 className="mt-5 text-xl font-bold tracking-tight text-[#0a172e]">
          {isUnregistered ? 'Akun Belum Terdaftar' : 'Layanan Belum Terhubung'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[#272422]/80">
          {message ||
            (isUnregistered
              ? 'Email Google Anda belum memiliki izin akses pada daftar pengguna tim ekspansi WM Center. Hubungi koordinator tim untuk mendaftarkan email Anda.'
              : 'Sistem pendataan vendor sedang menunggu koneksi layanan data dari koordinator tim. Silakan coba muat ulang beberapa saat lagi.')}
        </p>

        <div className="mt-4 rounded-xl border border-[#e6e8ec] bg-[#f7f8fa] px-4 py-3 text-xs text-[#272422]/75">
          Masuk sebagai: <span className="font-semibold text-[#0a172e]">{email}</span>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#033367] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Memeriksa...' : 'Coba Lagi'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-[#d6dae2] bg-white px-4 text-sm font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa]"
          >
            <LogOut className="h-4 w-4" />
            <span>Ganti Akun</span>
          </button>
        </div>
      </div>
    </div>
  );
}
