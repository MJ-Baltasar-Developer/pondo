import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dev.mjbaltasar.pondo',
  appName: 'Pondo',
  webDir: 'dist-mobile',
  server: {
    androidScheme: 'https'
  }
};

export default config;
