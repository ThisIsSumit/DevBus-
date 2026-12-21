import type { ExpoConfig } from 'expo/config';

/** Read from .env when the app is built, so a new key needs a new build. */
const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
/** Push notifications: the EAS project that Expo's push service sends for. */
const projectId = process.env.EAS_PROJECT_ID;
/** Android gets pushes through Firebase. The file has keys, so it stays out of git. */
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

const config: ExpoConfig = {
  name: 'DevBus',
  slug: 'devbus',
  version: '1.0.0',
  scheme: 'devbus',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icons/icon.png',
  backgroundColor: '#F5F3EE',
  android: {
    package: 'com.devbus.app',
    ...(googleServicesFile && { googleServicesFile }),
    // Bus alerts must ring on the minute. Android lets the rider decide, in its settings.
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM'],
    adaptiveIcon: {
      foregroundImage: './assets/icons/adaptive-icon.png',
      backgroundColor: '#136F53',
    },
  },
  // Skips redrawing whatever has not changed.
  experiments: { reactCompiler: true },
  extra: { hasMapsKey: Boolean(mapsKey), ...(projectId && { eas: { projectId } }) },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#136F53',
        image: './assets/icons/splash-icon.png',
        imageWidth: 96,
      },
    ],
    [
      'expo-status-bar',
      {
        style: 'light',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'DevBus shows buses near you, and shares your bus’s position while you choose to share it.',
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/icons/notification-icon.png',
        color: '#136F53',
      },
    ],
    ['react-native-maps', { androidGoogleMapsApiKey: mapsKey, iosGoogleMapsApiKey: mapsKey }],
    // Keeps the tokens out of Android's backups: another phone could not decrypt them.
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-dev-client',
    'expo-font',
    'expo-sqlite',
    ['./plugins/withCmakeVersion', '3.31.6'],
    './plugins/withLenientKeepRules',
  ],
};

export default config;
