import { registerPlugin } from '@capacitor/core';

interface NativeGoogleSignInPlugin {
  signIn(options: { webClientId: string }): Promise<{ idToken: string }>;
  signOut(): Promise<void>;
}

/** Implemented in android/app/src/main/java/com/raynaldofr/virtuosopiano/GoogleSignInPlugin.java */
export const NativeGoogleSignIn = registerPlugin<NativeGoogleSignInPlugin>('NativeGoogleSignIn');
