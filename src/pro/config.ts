import { Capacitor } from '@capacitor/core';

export const isNativeApp = Capacitor.isNativePlatform();

/**
 * FREE/PRO gate. Always on in the installed app; the website stays open unless
 * it is built with VITE_PRO_GATE=on.
 */
export const isProGateEnabled = isNativeApp || import.meta.env.VITE_PRO_GATE === 'on';

/** Free usage allowed per device per day. Change this one number to change the limit. */
export const FREE_SECONDS_PER_DAY = 5 * 60;

/** Trial builds let testers in without Google sign-in (npm run android:sync:trial). */
export const isTrialBuild = import.meta.env.VITE_TRIAL_BUILD === 'on';

/** Public OAuth "Web client" ID of the Firebase project; Android uses it to request an ID token. */
export const GOOGLE_WEB_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ||
  '584045642610-k2ls4ek0hh5hp0ojpbd4d2d1587k7uql.apps.googleusercontent.com';

/** Where the /api/pro functions run. */
export const PRO_API_BASE =
  import.meta.env.VITE_PRO_API_BASE || 'https://virtuoso-piano-studio.vercel.app';
