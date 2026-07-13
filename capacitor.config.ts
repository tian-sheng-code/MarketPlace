import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.tiansheng.marketplace',
  appName: 'MarketPlace',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
}

export default config
