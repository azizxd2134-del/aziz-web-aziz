import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { ADMIN_EMAIL, adminApiFetch, auth, googleProvider, testConnection } from '../lib/firebase';

const LOCK_STORAGE_KEY = 'del_admin_auth_lock';
const MAX_ATTEMPTS = 3;
const LOCK_DURATION_MS = 60 * 60 * 1000;

interface StoredLockState {
  attempts: number;
  lockedUntil: number | null;
}

export interface ClientLockoutState {
  attempts: number;
  maxAttempts: number;
  remainingAttempts: number;
  locked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  authError: string | null;
  authNotice: string | null;
  busy: boolean;
  lockout: ClientLockoutState;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmailPassword: (email: string, password: string) => Promise<boolean>;
  sendResetPasswordEmail: (email: string) => Promise<boolean>;
  sendVerificationEmail: () => Promise<void>;
  refreshUserVerification: () => Promise<void>;
  clearMessages: () => void;
  signOutAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredLock(): StoredLockState {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: null };
    const parsed = JSON.parse(raw) as Partial<StoredLockState>;
    const attempts = typeof parsed.attempts === 'number' && parsed.attempts > 0 ? parsed.attempts : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && parsed.lockedUntil > 0 ? parsed.lockedUntil : null;
    if (lockedUntil !== null && Date.now() >= lockedUntil) {
      localStorage.removeItem(LOCK_STORAGE_KEY);
      return { attempts: 0, lockedUntil: null };
    }
    return { attempts, lockedUntil };
  } catch {
    return { attempts: 0, lockedUntil: null };
  }
}

function writeStoredLock(next: StoredLockState) {
  try {
    if (next.attempts <= 0 && next.lockedUntil === null) {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } else {
      localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function computeLockout(state: StoredLockState, now = Date.now()): ClientLockoutState {
  if (state.lockedUntil !== null) {
    if (now >= state.lockedUntil) {
      return {
        attempts: 0,
        maxAttempts: MAX_ATTEMPTS,
        remainingAttempts: MAX_ATTEMPTS,
        locked: false,
        lockedUntil: null,
        remainingSeconds: 0,
      };
    }
    return {
      attempts: state.attempts,
      maxAttempts: MAX_ATTEMPTS,
      remainingAttempts: 0,
      locked: true,
      lockedUntil: state.lockedUntil,
      remainingSeconds: Math.max(1, Math.ceil((state.lockedUntil - now) / 1000)),
    };
  }
  return {
    attempts: state.attempts,
    maxAttempts: MAX_ATTEMPTS,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - state.attempts),
    locked: false,
    lockedUntil: null,
    remainingSeconds: 0,
  };
}

function mapAuthError(error: unknown): { message: string; countsAsFailure: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return {
      message: `Bu alan adı (${host}) Firebase kimlik doğrulaması için henüz yetkilendirilmemiş. Firebase Console > Authentication > Settings > Authorized domains listesine "${host}" adresini ekleyin.`,
      countsAsFailure: false,
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      message: 'Google giriş penceresi kapatıldı. Tekrar deneyebilirsiniz.',
      countsAsFailure: false,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      message: 'Tarayıcı açılır pencereyi engelledi. Lütfen bu site için açılır pencerelere izin verin.',
      countsAsFailure: false,
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        "Bu giriş yöntemi Firebase Console'da henüz etkinleştirilmemiş. Authentication > Sign-in method bölümünden Google ve E-posta/Şifre yöntemlerini açın.",
      countsAsFailure: false,
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'Çok fazla başarısız deneme yapıldı. Lütfen daha sonra tekrar deneyin.',
      countsAsFailure: true,
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return {
      message: 'E-posta adresi veya şifre hatalı.',
      countsAsFailure: true,
    };
  }
  return {
    message: 'Giriş sırasında bir hata oluştu. Lütfen tekrar deneyin.',
    countsAsFailure: false,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lockState, setLockState] = useState<StoredLockState>(() => readStoredLock());
  const [nowTick, setNowTick] = useState(() => Date.now());

  const lockout = computeLockout(lockState, nowTick);

  useEffect(() => {
    auth.languageCode = 'tr';
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });

    // Check optional Express server IP-level lockout (gracefully ignored on static GitHub Pages)
    fetch('/api/auth/lock-status', { cache: 'no-store' })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.toLowerCase().includes('application/json')) return;
        const data = (await res.json().catch(() => null)) as {
          attempts?: number;
          lockedUntil?: number | null;
        } | null;
        if (!data) return;
        const local = readStoredLock();
        const mergedAttempts = Math.max(local.attempts, data.attempts || 0);
        const mergedLockedUntil =
          data.lockedUntil && (!local.lockedUntil || data.lockedUntil > local.lockedUntil)
            ? data.lockedUntil
            : local.lockedUntil;
        if (mergedAttempts > local.attempts || mergedLockedUntil !== local.lockedUntil) {
          const next = { attempts: mergedAttempts, lockedUntil: mergedLockedUntil };
          writeStoredLock(next);
          setLockState(next);
        }
      })
      .catch(() => undefined);

    return () => unsubscribe();
  }, []);

  // Tick every second while locked out so countdown stays live
  useEffect(() => {
    if (!lockout.locked) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (lockState.lockedUntil !== null && now >= lockState.lockedUntil) {
        const cleared = { attempts: 0, lockedUntil: null };
        writeStoredLock(cleared);
        setLockState(cleared);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockout.locked, lockState.lockedUntil]);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const isAuthorizedEmail = Boolean(user && userEmail === ADMIN_EMAIL);
  const isAdmin = Boolean(isAuthorizedEmail && user?.emailVerified);
  const needsEmailVerification = Boolean(isAuthorizedEmail && !user?.emailVerified);

  const registerFailure = useCallback(async (): Promise<ClientLockoutState> => {
    const current = readStoredLock();
    const now = Date.now();
    const attempts = current.attempts + 1;
    const lockedUntil = attempts >= MAX_ATTEMPTS ? now + LOCK_DURATION_MS : null;
    let nextState: StoredLockState = { attempts, lockedUntil };

    try {
      const res = await fetch('/api/auth/login-failure', { method: 'POST' });
      const ct = res.headers.get('content-type') || '';
      if (ct.toLowerCase().includes('application/json')) {
        const data = (await res.json().catch(() => null)) as {
          attempts?: number;
          lockedUntil?: number | null;
        } | null;
        if (data) {
          nextState = {
            attempts: Math.max(nextState.attempts, data.attempts || 0),
            lockedUntil:
              data.lockedUntil && (!nextState.lockedUntil || data.lockedUntil > nextState.lockedUntil)
                ? data.lockedUntil
                : nextState.lockedUntil,
          };
        }
      }
    } catch {
      // Static GitHub Pages uses client-side lockout cleanly
    }

    writeStoredLock(nextState);
    setLockState(nextState);
    setNowTick(now);
    return computeLockout(nextState, now);
  }, []);

  const clearFailures = useCallback(async () => {
    const cleared = { attempts: 0, lockedUntil: null };
    writeStoredLock(cleared);
    setLockState(cleared);
    setNowTick(Date.now());
    try {
      await adminApiFetch('/api/auth/login-success', { method: 'POST' });
    } catch {
      // Ignore on static hosting
    }
  }, []);

  async function signInWithGoogle(): Promise<boolean> {
    setAuthError(null);
    setAuthNotice(null);
    if (lockout.locked) {
      setAuthError('3 hatalı deneme nedeniyle erişiminiz 1 saatliğine kilitlendi.');
      return false;
    }

    setBusy(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const email = (credential.user.email || '').trim().toLowerCase();
      if (email !== ADMIN_EMAIL || !credential.user.emailVerified) {
        await signOut(auth);
        const status = await registerFailure();
        setAuthError(
          status.locked
            ? '3 hatalı giriş denemesi nedeniyle siteye erişiminiz 1 saat boyunca otomatik olarak engellendi.'
            : `Bu Google hesabı (${email || 'bilinmiyor'}) yetkili değil. Kalan deneme hakkı: ${status.remainingAttempts}.`
        );
        return false;
      }
      await clearFailures();
      return true;
    } catch (error) {
      const mapped = mapAuthError(error);
      if (mapped.countsAsFailure) {
        const status = await registerFailure();
        setAuthError(
          status.locked
            ? '3 hatalı giriş denemesi nedeniyle siteye erişiminiz 1 saat boyunca otomatik olarak engellendi.'
            : `${mapped.message} Kalan deneme hakkı: ${status.remainingAttempts}.`
        );
      } else {
        setAuthError(mapped.message);
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function signInWithEmailPassword(rawEmail: string, password: string): Promise<boolean> {
    setAuthError(null);
    setAuthNotice(null);
    if (lockout.locked) {
      setAuthError('3 hatalı deneme nedeniyle erişiminiz 1 saatliğine kilitlendi.');
      return false;
    }

    const email = rawEmail.trim().toLowerCase();
    if (!email || !password) {
      setAuthError('Lütfen e-posta adresinizi ve şifrenizi giriniz.');
      return false;
    }

    if (email !== ADMIN_EMAIL) {
      const status = await registerFailure();
      setAuthError(
        status.locked
          ? '3 hatalı giriş denemesi nedeniyle siteye erişiminiz 1 saat boyunca otomatik olarak engellendi.'
          : `Yetkisiz e-posta adresi. Kalan deneme hakkı: ${status.remainingAttempts}.`
      );
      return false;
    }

    setBusy(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      if (!credential.user.emailVerified) {
        await clearFailures();
        setAuthNotice(
          'Giriş doğrulandı ancak e-posta adresiniz henüz onaylanmamış. Doğrulama bağlantısını gönderip onayladıktan sonra panele erişebilirsiniz.'
        );
        return false;
      }
      await clearFailures();
      return true;
    } catch (error) {
      const mapped = mapAuthError(error);
      if (mapped.countsAsFailure) {
        const status = await registerFailure();
        setAuthError(
          status.locked
            ? '3 hatalı giriş denemesi nedeniyle siteye erişiminiz 1 saat boyunca otomatik olarak engellendi.'
            : `${mapped.message} Kalan deneme hakkı: ${status.remainingAttempts}.`
        );
      } else {
        setAuthError(mapped.message);
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function sendResetPasswordEmail(rawEmail: string): Promise<boolean> {
    setAuthError(null);
    setAuthNotice(null);
    const email = rawEmail.trim().toLowerCase();
    if (email !== ADMIN_EMAIL) {
      setAuthError('Şifre sıfırlama bağlantısı yalnızca yetkili e-posta adresine gönderilir.');
      return false;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`${email} adresine şifre sıfırlama bağlantısı gönderildi. Gelen kutunuzu ve spam klasörünüzü kontrol edin.`);
      return true;
    } catch (error) {
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function sendVerificationEmail(): Promise<void> {
    if (!auth.currentUser) return;
    setAuthError(null);
    setBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice(
        `${auth.currentUser.email} adresine doğrulama bağlantısı gönderildi. Bağlantıya tıkladıktan sonra "Onaylandı, Kontrol Et" butonuna basın.`
      );
    } catch (error) {
      setAuthError(mapAuthError(error).message);
    } finally {
      setBusy(false);
    }
  }

  async function refreshUserVerification(): Promise<void> {
    if (!auth.currentUser) return;
    setBusy(true);
    try {
      await auth.currentUser.reload();
      setUser(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        setAuthNotice(null);
        setAuthError(null);
      } else {
        setAuthError('E-posta adresi henüz doğrulanmamış görünüyor. E-postanızdaki bağlantıya tıklayıp tekrar deneyin.');
      }
    } catch {
      setAuthError('Doğrulama durumu yenilenemedi. Lütfen tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  function clearMessages() {
    setAuthError(null);
    setAuthNotice(null);
  }

  async function signOutAdmin() {
    clearMessages();
    await signOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
