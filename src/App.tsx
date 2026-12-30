import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SiteDataProvider } from './contexts/SiteDataContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DelOriginalSite } from './components/DelOriginalSite';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminDashboard } from './components/admin/AdminDashboard';

function formatLockCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function AppRouter() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const { authReady, isAdmin, lockout } = useAuth();

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(nextPath: string) {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0 });
    }
  }

  if (lockout.locked && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#1a2535] text-[#eef2f7] flex items-center justify-center p-6">
        <main className="max-w-md w-full bg-[#1e2d42] border border-[#243247] p-8 md:p-10 text-center space-y-5">
          <div className="inline-block bg-[#f59e0b] text-[#1a2535] text-[11px] font-bold tracking-[0.12em] px-3 py-1">
            HTTP 403 · GÜVENLİK KİLİDİ
          </div>
          <h1 className="font-serif text-3xl text-[#eef2f7]">Erişiminiz Engellendi</h1>
          <p className="text-sm text-[#eef2f7]/70 leading-relaxed">
            Yönetici panelinde 3 hatalı giriş denemesi yapıldığı için siteye erişiminiz otomatik
            olarak 1 saat boyunca kilitlendi.
          </p>
          <div className="bg-[#162030] border border-[#243247] py-4 px-5">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#eef2f7]/50 mb-1">
              Kalan Süre
            </p>
            <p className="font-mono text-4xl font-bold text-[#f59e0b] tabular-nums">
              {formatLockCountdown(lockout.remainingSeconds)}
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#1a2535] text-[#eef2f7] flex items-center justify-center p-6">
          <p className="text-sm text-[#eef2f7]/60">Oturum doğrulanıyor...</p>
        </div>
      );
    }
    return isAdmin ? (
      <AdminDashboard onBackHome={() => navigate('/')} />
    ) : (
      <AdminLogin onBackHome={() => navigate('/')} />
    );
  }

  return <DelOriginalSite onNavigateAdmin={() => navigate('/admin')} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SiteDataProvider>
          <AppRouter />
        </SiteDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
