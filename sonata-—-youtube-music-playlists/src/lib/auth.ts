import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const SCOPES = ['https://www.googleapis.com/auth/youtube'];

export interface GoogleSignInOptions {
  selectAccount?: boolean;
  forceConsent?: boolean;
  loginHint?: string | null;
}

function createGoogleProvider(options?: GoogleSignInOptions) {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  const params: Record<string, string> = {
    include_granted_scopes: 'true',
  };
  if (options?.forceConsent && options?.selectAccount) {
    params.prompt = 'consent select_account';
  } else if (options?.forceConsent) {
    params.prompt = 'consent';
  } else if (options?.selectAccount) {
    params.prompt = 'select_account';
  }
  if (options?.loginHint && !options?.selectAccount) {
    params.login_hint = options.loginHint;
  }
  provider.setCustomParameters(params);
  return provider;
}

let isSigningIn = false;
// In-memory access token cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (rememberedUser: User | null) => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure(user);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure(null);
    }
  });
};

export const googleSignIn = async (
  options?: GoogleSignInOptions
): Promise<{
  user: User;
  accessToken: string;
  hasYouTubeScope: boolean;
} | null> => {
  if (isSigningIn) return null;

  try {
    isSigningIn = true;
    const provider = createGoogleProvider(options);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'No se recibió el token de acceso de Google para YouTube.'
      );
    }

    cachedAccessToken = credential.accessToken;
    const hasYouTubeScope = await verifyYouTubeScope(cachedAccessToken);

    return {
      user: result.user,
      accessToken: cachedAccessToken,
      hasYouTubeScope,
    };
  } catch (error) {
    const code = (error as { code?: string })?.code;

    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return null;
    }

    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.'
      );
    }

    if (code === 'auth/network-request-failed') {
      throw new Error(
        'Error de red al conectar con Google. Revisa tu conexión e inténtalo de nuevo.'
      );
    }

    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Este dominio no está autorizado para iniciar sesión con Google en la configuración de Firebase.'
      );
    }

    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const verifyYouTubeScope = async (
  accessToken: string
): Promise<boolean> => {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    if (!res.ok) return true; // If tokeninfo fails, let the API call decide
    const data = (await res.json()) as { scope?: string };
    const granted = (data.scope || '').split(/\s+/);
    return granted.some(
      (s) =>
        s === 'https://www.googleapis.com/auth/youtube' ||
        s === 'https://www.googleapis.com/auth/youtube.readonly' ||
        s === 'https://www.googleapis.com/auth/youtube.force-ssl'
    );
  } catch {
    return true;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
