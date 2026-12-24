import { registerPlugin } from '@capacitor/core';

interface NativeGoogleSignInPlugin {
  signIn(options: { webClientId: string }): Promise<{ idToken: string }>;
  signOut(): Promise<void>;
}

/** Implemented in android/app/src/main/java/com/raynaldofr/virtuosopiano/GoogleSignInPlugin.java */
export const NativeGoogleSignIn = registerPlugin<NativeGoogleSignInPlugin>('NativeGoogleSignIn');

/** Implemented in AppIconPlugin.java: picks the FREE or PRO home screen icon. */
export const NativeAppIcon = registerPlugin<{ setPro(options: { pro: boolean }): Promise<void> }>(
  'AppIcon'
);
