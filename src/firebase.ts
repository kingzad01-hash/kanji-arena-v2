import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

export const SUPER_GM_EMAIL = 'kingzad01@gmail.com';

export function isSuperGmEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPER_GM_EMAIL);
}

const resolvedFirebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || firebaseConfig.measurementId,
};

const app = initializeApp(resolvedFirebaseConfig);
export const auth = getAuth(app);

if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getFirebaseAuthErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = getFirebaseAuthErrorCode(error);
  switch (code) {
    case 'auth/popup-blocked':
      return 'Pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini atau buka aplikasi di tab browser penuh.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai. Silakan klik Masuk dengan Google lagi.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login sebelumnya dibatalkan. Silakan klik Masuk dengan Google sekali lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain situs ini belum terdaftar di Firebase Authorized Domains. Tambahkan domain Anda di Firebase Console > Authentication > Settings.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Tampilan atau browser tertanam saat ini tidak mendukung pop-up login Google. Silakan buka di tab browser penuh.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah saat menghubungi Google. Periksa jaringan Anda lalu coba lagi.';
    default:
      return error instanceof Error
        ? error.message
        : 'Login Google gagal. Silakan coba lagi.';
  }
}

export async function signInWithGoogle(options?: {
  forceRedirect?: boolean;
}): Promise<User | null> {
  const inIframe = isRunningInIframe();

  if (options?.forceRedirect && !inIframe) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }

  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function resolveGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result ? result.user : null;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function sanitizeHttpsPhotoUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') && trimmed.length <= 300) {
    return trimmed;
  }
  return '';
}

export interface FirebaseAuthRequestPayload {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
}

export async function getFirebaseAuthPayload(): Promise<FirebaseAuthRequestPayload> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesi Google tidak aktif. Silakan masuk kembali.');
  }
  const idToken = await user.getIdToken();
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    idToken,
  };
}
