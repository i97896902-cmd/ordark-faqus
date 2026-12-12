import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { initializeAppCheck, ReCaptchaV3Provider, getToken, AppCheck } from 'firebase/app-check';
import firebaseAppletConfig from '../../firebase-applet-config.json';

// Public Firebase Web SDK configuration synced with firebase-applet-config.json and optional env overrides
export const firebaseClientConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey).trim(),
  authDomain: (
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain
  ).trim(),
  projectId: (
    import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId
  ).trim(),
  storageBucket: (
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket
  ).trim(),
  messagingSenderId: (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    firebaseAppletConfig.messagingSenderId
  ).trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId).trim(),
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '').trim(),
};

const databaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  firebaseAppletConfig.firestoreDatabaseId;

// Initialize Firebase App
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseClientConfig);

// Initialize Firebase App Check when reCAPTCHA v3 site key is configured (7.4.1)
export let appCheckInstance: AppCheck | null = null;
if (typeof window !== 'undefined' && import.meta.env.VITE_RECAPTCHA_SITE_KEY) {
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // App Check already initialized
  }
}

export async function getAppCheckTokenString(): Promise<string | null> {
  if (!appCheckInstance) return null;
  try {
    const result = await getToken(appCheckInstance, false);
    return result.token || null;
  } catch {
    return null;
  }
}

// Initialize Firebase Analytics safely in browser environments
export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && import.meta.env.VITE_FIREBASE_API_KEY) {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {});
}

// Initialize Firestore with long-polling fallback protection for proxies, iframes, and mobile networks
function createFirestoreInstance() {
  const resolvedDbId =
    !databaseId || databaseId === '(default)' ? undefined : databaseId;

  if (typeof window === 'undefined') {
    return resolvedDbId ? getFirestore(app, resolvedDbId) : getFirestore(app);
  }

  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      resolvedDbId
    );
  } catch {
    return resolvedDbId ? getFirestore(app, resolvedDbId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();

// Initialize Firebase Storage for assets
export const storage = getStorage(app);

// Track whether Cloud Firestore API is reachable
export let isFirestoreAvailable = Boolean(firebaseClientConfig.apiKey);

// Initialize Firebase Authentication
export const auth = getAuth(app);

const KNOWN_ADMIN_EMAILS = new Set(
  [
    'ibrahim.m.dev2@gmail.com',
    'lumerecompany@gmail.com',
    'admin@orderak.com',
    'info.orderlek@gmail.com',
    ...(import.meta.env.VITE_ADMIN_EMAIL ? [String(import.meta.env.VITE_ADMIN_EMAIL)] : []),
  ].map((e) => e.toLowerCase().trim())
);

export async function isCurrentUserAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const email = (user.email || '').toLowerCase().trim();
  if (email && KNOWN_ADMIN_EMAILS.has(email)) return true;
  try {
    const tokenResult = await user.getIdTokenResult();
    return tokenResult.claims?.admin === true;
  } catch {
    return false;
  }
}

// Google Auth Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Verify Firestore connectivity without stalling when browser is offline
async function testConnection() {
  if (!firebaseClientConfig.apiKey) {
    isFirestoreAvailable = false;
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    isFirestoreAvailable = false;
    return;
  }
  try {
    await getDocFromServer(doc(db, 'settings', 'general'));
    isFirestoreAvailable = true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      msg.includes('the client is offline') ||
      msg.includes('Could not reach Cloud Firestore backend')
    ) {
      isFirestoreAvailable = false;
    } else {
      isFirestoreAvailable = true;
    }
  }
}

if (typeof window !== 'undefined') {
  setTimeout(testConnection, 500);
  window.addEventListener('online', () => {
    void testConnection();
  });
  window.addEventListener('offline', () => {
    isFirestoreAvailable = false;
  });
}
