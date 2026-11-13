import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, disableNetwork } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { initializeAppCheck, ReCaptchaV3Provider, getToken, AppCheck } from 'firebase/app-check';

// Public Firebase Web SDK configuration with env overrides and production fallbacks for ordark-e6c1c
export const firebaseClientConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBRZLM5ewokWSQ2A5oehdg3X-eyTiSxpq4',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'ordark-e6c1c.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'ordark-e6c1c',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'ordark-e6c1c.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '157890774691',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:157890774691:web:b51861cb302a8a8c2e6116',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
};

const databaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  'ai-studio-order-3e69c9bc-5f16-48ae-aa69-471f3b599015';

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

// Initialize Firestore with database ID
export const db =
  !databaseId || databaseId === '(default)'
    ? getFirestore(app)
    : getFirestore(app, databaseId);

// Initialize Firebase Storage for assets
export const storage = getStorage(app);

// Track whether Cloud Firestore API is reachable
export let isFirestoreAvailable = Boolean(firebaseClientConfig.apiKey);

// Initialize Firebase Authentication
export const auth = getAuth(app);

// Google Auth Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Verify Firestore connectivity in background
async function verifyFirestoreConnectivity() {
  if (!firebaseClientConfig.apiKey) {
    isFirestoreAvailable = false;
    return;
  }
  try {
    await getDocFromServer(doc(db, 'settings', 'platform'));
    isFirestoreAvailable = true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      msg.includes('Cloud Firestore API has not been used') ||
      msg.includes('firestore.googleapis.com')
    ) {
      isFirestoreAvailable = false;
      disableNetwork(db).catch(() => {});
    } else if (msg.includes('the client is offline')) {
      isFirestoreAvailable = false;
    } else {
      isFirestoreAvailable = true;
    }
  }
}

if (typeof window !== 'undefined') {
  setTimeout(verifyFirestoreConnectivity, 800);
}
