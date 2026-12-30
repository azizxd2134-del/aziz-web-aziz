import { useState, type FormEvent } from 'react';
import { ArrowLeft, Ban, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ADMIN_EMAIL } from '../../lib/firebase';

interface AdminLoginProps {
  onBackHome: () => void;
}

function formatCountdownClient(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AdminLogin({ onBackHome }: AdminLoginProps) {
  const {
    user,
    isAdmin,
    needsEmailVerification,
    authError,
    authNotice,
    busy,
    lockout,
    signInWithGoogle,
    signInWithEmailPassword,
    sendResetPasswordEmail,
    sendVerificationEmail,
    refreshUserVerification,
    clearMessages,
    signOutAdmin,
  } = useAuth();

  const [emailInput, setEmailInput] = useState(ADMIN_EMAIL);
  const [passwordInput, setPasswordInput] = useState('');

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    await signInWithEmailPassword(emailInput, passwordInput);
  }

  return (
    <div className="min-h-screen bg-[var(--del-bg-primary)] text-[var(--del-text)] flex flex-col">
      <header className="h-[72px] border-b border-[var(--del-text)]/10 px-6 md:px-12 flex items-center justify-between bg-[var(--del-bg-dark)]">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--del-text)]/70 hover:text-[var(--del-accent)] transition-colors cursor-pointer bg-transparent border-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Siteye Dön
        </button>
        <div className="flex flex-col items-end leading-none">
          <span className="font-serif text-xl font-semibold text-[var(--del-text)]">Del</span>
          <span className="text-[9px] uppercase tracking-[0.35em] text-[var(--del-accent)] mt-0.5">
            Hafriyat
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--del-bg-secondary)] border border-[var(--del-border)] p-8 md:p-10">
          <div className="w-12 h-12 bg-[var(--del-accent)] text-[var(--del-bg-primary)] flex items-center justify-center mb-6">
            {lockout.locked ? <Ban className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>

          <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--del-accent)] mb-2">
            {lockout.locked ? 'Güvenlik Kilidi Aktif' : 'Yetkili Erişim'}
          </p>
          <h1 className="font-serif text-3xl md:text-4xl font-normal text-[var(--del-text)] mb-3">
            Yönetici <em className="italic text-[var(--del-accent)]">Girişi</em>
          </h1>

          {lockout.locked ? (
            <div className="space-y-5">
              <p className="text-sm text-red-100 bg-red-950/70 border border-red-800/80 p-4 leading-relaxed">
                3 hatalı giriş denemesi yapıldığı için siteye erişiminiz otomatik olarak{' '}
                <strong>1 saat</strong> boyunca engellendi.
              </p>
              <div className="bg-[var(--del-bg-dark)] border border-[var(--del-border)] p-5 text-center">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--del-text)]/50 mb-1.5">
                  Kalan Engel Süresi
                </p>
                <p className="font-mono text-4xl font-bold text-[var(--del-accent)] tabular-nums">
                  {formatCountdownClient(lockout.remainingSeconds)}
                </p>
              </div>
              <p className="text-xs text-[var(--del-text)]/50 leading-relaxed">
                Süre dolduğunda giriş ekranı otomatik olarak tekrar açılacaktır.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm font-light text-[var(--del-text)]/65 leading-relaxed mb-6">
                Bu panele yalnızca yetkili e-posta hesabınız (<strong>{ADMIN_EMAIL}</strong>) ile
                ücretsiz <strong>Google ile Giriş</strong> veya <strong>E-posta ve Şifre</strong>{' '}
                kullanarak erişebilirsiniz.
              </p>

              {user && !isAdmin && !needsEmailVerification && (
                <div className="mb-5 p-4 bg-red-950/70 border border-red-800/80 text-sm text-red-100 space-y-2">
                  <p>
                    <strong>{user.email}</strong> hesabı yönetici olarak yetkilendirilmemiş.
                  </p>
                  <button
                    type="button"
                    onClick={signOutAdmin}
                    className="underline text-xs font-semibold cursor-pointer bg-transparent border-0 text-red-100"
                  >
                    Çıkış yap ve yetkili hesapla giriş yap
                  </button>
                </div>
              )}

              {needsEmailVerification && (
                <div className="mb-5 p-4 bg-[var(--del-bg-dark)] border border-[var(--del-accent)]/40 text-sm text-[var(--del-text)]/90 space-y-3">
                  <p>
                    <strong>{user?.email}</strong> hesabınızla giriş yapıldı ancak e-posta onayı
                    bekleniyor.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendVerificationEmail()}
                      className="flex-1 h-10 bg-[var(--del-accent)] text-[var(--del-bg-primary)] text-xs font-bold hover:bg-[var(--del-accent-hover)] cursor-pointer"
                    >
                      Doğrulama Bağlantısı Gönder
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void refreshUserVerification()}
                      className="flex-1 h-10 border border-[var(--del-border)] text-xs font-semibold text-[var(--del-text)] hover:border-[var(--del-accent)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Onaylandı, Kontrol Et
                    </button>
                  </div>
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="mb-5 p-4 bg-[var(--del-bg-dark)] border border-[var(--del-accent)]/60 text-sm text-[var(--del-accent)] leading-relaxed"
                >
                  {authNotice}
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="mb-5 p-4 bg-red-950/70 border border-red-800/80 text-sm text-red-100 leading-relaxed"
                >
                  {authError}
                </div>
              )}

              {lockout.attempts > 0 && (
                <p className="mb-4 text-xs text-[var(--del-accent)] font-medium">
                  Uyarı: {lockout.remainingAttempts} hatalı deneme daha yapılırsa erişim 1 saat
                  boyunca engellenecek.
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void signInWithGoogle()}
                className="w-full h-12 bg-[var(--del-text)] text-[var(--del-bg-primary)] font-semibold text-sm flex items-center justify-center gap-3 hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                {busy ? 'Giriş Yapılıyor...' : 'Google ile Giriş Yap (Önerilen)'}
              </button>

              <div className="my-6 flex items-center gap-3">
                <span className="h-px flex-1 bg-[var(--del-text)]/15" />
                <span className="text-[10px] uppercase tracking-[0.22em] text-[var(--del-text)]/45">
                  veya e-posta ve şifre
                </span>
                <span className="h-px flex-1 bg-[var(--del-text)]/15" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="block text-[11px] uppercase tracking-[0.22em] text-[var(--del-text)]/50 mb-2"
                  >
                    Yetkili E-posta
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--del-accent)]/80 absolute left-0 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (authError || authNotice) clearMessages();
                      }}
                      className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/25 pl-7 py-3 text-[var(--del-text)] placeholder:text-[var(--del-text)]/30 text-sm outline-none focus:border-[var(--del-accent)] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="admin-password"
                      className="block text-[11px] uppercase tracking-[0.22em] text-[var(--del-text)]/50"
                    >
                      Şifre
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendResetPasswordEmail(emailInput)}
                      className="text-[11px] text-[var(--del-accent)] hover:underline bg-transparent border-0 cursor-pointer"
                    >
                      Şifremi Unuttum
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--del-accent)]/80 absolute left-0 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (authError || authNotice) clearMessages();
                      }}
                      className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/25 pl-7 py-3 text-[var(--del-text)] placeholder:text-[var(--del-text)]/30 text-sm outline-none focus:border-[var(--del-accent)] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 bg-[var(--del-accent)] text-[var(--del-bg-primary)] font-semibold text-xs uppercase tracking-[0.15em] flex items-center justify-center gap-2 hover:bg-[var(--del-accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {busy ? 'Kontrol Ediliyor...' : 'E-posta ile Giriş Yap'}
                </button>
              </form>

              <p className="mt-6 pt-5 border-t border-[var(--del-text)]/10 text-xs font-light text-[var(--del-text)]/45 leading-relaxed">
                3 hatalı denemede erişim otomatik olarak 1 saat boyunca kilitlenir. Yetkili e-posta
                adresi dışında hiçbir hesap içerik düzenleyemez veya verilere erişemez.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
