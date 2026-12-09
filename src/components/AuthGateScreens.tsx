
  import type { ReactNode } from 'react';
  import {
    Building2,
    FileCheck2,
    ShieldCheck,
    LockKeyhole,
    LogOut,
    RefreshCw,
    ShieldAlert,
  } from 'lucide-react';

  /* ==========================================
    SHARED AUTH LAYOUT
  ========================================== */

  interface AuthLayoutProps {
    children: ReactNode;
  }


  function AuthLayout({ children }: AuthLayoutProps) {
    return (
      <div className="min-h-screen flex bg-white">

        {/* LEFT SIDEBAR - DESKTOP ONLY */}
        <aside className="hidden lg:flex lg:w-[46%] lg:min-h-screen flex-col justify-between bg-[#0A172E] px-10 py-12 xl:px-16">

          <div>
            {/* HEADER */}
            <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-7">
              <div className="text-2xl font-bold tracking-tight text-white">
                Pantau Vendor
              </div>

              <span className="text-xs font-semibold text-white/80">
                Portal Vendor & Ekspansi
              </span>
            </div>

            {/* HERO */}
            <div className="mt-16 mb-20 max-w-xl">
              <h1 className="text-4xl xl:text-[42px] font-bold leading-[1.25] tracking-tight text-white">
                Pendataan dan
                <br />
                Persetujuan Vendor
                <br />
                Ekspansi Terpusat
              </h1>

              <p className="mt-5 text-sm leading-relaxed text-white/65">
                Sistem terintegrasi untuk mengelola kebutuhan vendor,
                membandingkan penawaran proyek, dan memproses
                persetujuan ekspansi klinik WM Center.
              </p>
            </div>

          
          </div>

          <footer className="mt-12 border-t border-white/15 pt-6 text-xs text-white/45">
            WM Center Expansion Coordination
          </footer>
        </aside>

        {/* LOGIN PANEL */}
        <main className="flex flex-1 min-h-screen items-center justify-center bg-white px-5 py-10 sm:px-10 lg:px-12 xl:px-16">

          <div className="w-full max-w-[515px]">

            {/* MOBILE BRAND */}
            <div className="mb-12 lg:hidden">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#033367] text-white">
                  <Building2 className="h-5 w-5" />
                </div>

                <div>
                  <h1 className="text-lg font-bold tracking-tight text-[#0A172E]">
                    Pantau Vendor
                  </h1>
                  <p className="text-xs text-slate-500">
                    WM Center
                  </p>
                </div>
              </div>
            </div>

            {children}

            {/* MOBILE FOOTER */}
            <div className="mt-12 border-t border-slate-200 pt-5 text-center lg:hidden">
              <p className="text-xs text-slate-400">
                WM Center Expansion Coordination
              </p>
            </div>

          </div>
        </main>

      </div>
    );
  }


  /* ==========================================
    GOOGLE ICON
  ========================================== */

  function GoogleIcon() {
    return (
      <svg
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="h-6 w-6 shrink-0"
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
    );
  }


  /* ==========================================
    SIGN IN SCREEN
  ========================================== */

  interface SignInScreenProps {
    onSignIn: () => void;
    loading: boolean;
    errorMessage: string | null;
  }

  export function SignInScreen({
    onSignIn,
    loading,
    errorMessage,
  }: SignInScreenProps) {

    return (
      <AuthLayout>

        {/* LOGIN CONTENT */}
        <div className="w-full">

          <p className="text-sm font-semibold text-[#033367]">
            Masuk dengan Akun Google
          </p>

          <h2 className="mt-3 text-2xl sm:text-[28px] font-bold tracking-tight text-[#0A172E]">
            Autentikasi Tim Ekspansi
          </h2>

          <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-600">
            Gunakan akun Google yang telah didaftarkan oleh
            Admin WM Center untuk mengakses sistem
            pendataan vendor sesuai role Anda.
          </p>

          {/* ERROR */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-700"
            >
              {errorMessage}
            </div>
          )}

          {/* GOOGLE LOGIN */}
          <div className="mt-9">

            <button
              type="button"
              disabled={loading}
              onClick={onSignIn}
              className="inline-flex min-h-[51px] w-full max-w-[550px] items-center justify-center gap-3 rounded-md border border-[#DADCE0] bg-white px-5 text-base font-semibold text-[#202124] shadow-sm transition-all hover:bg-[#F8F9FA] hover:border-[#C6C9CC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285F4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-[#4285F4]" />
                  <span>Menghubungkan...</span>
                </>
              ) : (
                <>
                  <GoogleIcon />
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

          </div>

          {/* BOTTOM INFORMATION */}
          <div className="mt-9 border-t border-slate-200 pt-6">

            <p className="text-sm leading-relaxed text-slate-500">
              Akses aplikasi hanya diberikan kepada pengguna
              yang telah terdaftar sebagai Admin, Requester,
              atau Approver. Login Google digunakan untuk
              memverifikasi identitas akun Anda.
            </p>

          </div>

        </div>

      </AuthLayout>
    );
  }


  /* ==========================================
    STATUS GATE SCREEN
  ========================================== */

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
      <AuthLayout>

        <div className="w-full">

          {/* STATUS LABEL */}
          <p className="text-sm font-semibold text-[#033367]">
            {isUnregistered ? 'Access Restricted' : 'Service Status'}
          </p>

          {/* HEADING */}
          <h2 className="mt-3 text-2xl sm:text-[28px] font-bold tracking-tight text-[#0A172E]">
            {isUnregistered
              ? 'Akun Belum Terdaftar'
              : 'Layanan Belum Terhubung'}
          </h2>

          <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-600">
            {message ||
              (isUnregistered
                ? 'Email Google Anda belum memiliki izin akses pada daftar pengguna tim ekspansi WM Center. Hubungi Admin untuk mendaftarkan email Anda.'
                : 'Sistem pendataan vendor sedang menunggu koneksi layanan data dari koordinator tim. Silakan coba muat ulang beberapa saat lagi.')}
          </p>

          {/* STATUS NOTICE */}
          <div
            role="status"
            className={`mt-7 flex items-start gap-3 rounded-lg px-4 py-4 ${
              isUnregistered
                ? 'bg-[#FDE8C5] text-[#65420E]'
                : 'bg-blue-50 text-blue-800'
            }`}
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />

            <p className="text-sm leading-relaxed">
              {isUnregistered
                ? 'Akun Google Anda belum terdaftar. Silakan hubungi Admin WM Center untuk memperoleh akses aplikasi.'
                : 'Layanan data belum tersedia. Silakan coba kembali beberapa saat lagi.'}
            </p>
          </div>

          {/* ACCOUNT */}
          <div className="mt-7">

            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Akun Google yang digunakan
            </p>

            <div className="mt-2 rounded-md border border-slate-200 bg-white px-4 py-3">
              <p className="break-all text-sm font-semibold text-[#0A172E]">
                {email}
              </p>
            </div>

          </div>

          {/* ACTIONS */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">

            <button
              type="button"
              disabled={retrying}
              onClick={onRetry}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-md bg-[#033367] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0A172E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  retrying ? 'animate-spin' : ''
                }`}
              />

              <span>
                {retrying ? 'Memeriksa...' : 'Coba Lagi'}
              </span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-[#202124] transition-colors hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Ganti Akun</span>
            </button>

          </div>

          {/* FOOTER INFO */}
          <div className="mt-9 border-t border-slate-200 pt-6">

            <p className="text-sm leading-relaxed text-slate-500">
              Membutuhkan bantuan terkait akses aplikasi?
              Hubungi Admin WM Center melalui koordinator
              tim ekspansi.
            </p>

          </div>

        </div>

      </AuthLayout>
    );
  }
