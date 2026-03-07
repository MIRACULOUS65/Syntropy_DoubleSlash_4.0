// ─── SYNTROPY User App — Entry Point (Unified) ──────────────────────────────
// Polyfills MUST come first
import './src/shim';

import React from 'react';
import { StatusBar, Platform, Linking } from 'react-native';
import { MetaMaskProvider } from '@metamask/sdk-react';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';

const METAMASK_SDK_OPTIONS = {
  dappMetadata: {
    name: 'SYNTROPY',
    url: 'https://syntropy.app',
    iconUrl: 'https://syntropy.app/icon.png',
  },
  // Opens MetaMask Mobile app on native devices
  openDeeplink: (link) => {
    if (Platform.OS !== 'web') {
      Linking.openURL(link);
    }
  },
  timer: setTimeout,
  enableDebug: __DEV__,
};

export default function App() {
  return (
    <MetaMaskProvider sdkOptions={METAMASK_SDK_OPTIONS}>
      <AuthProvider>
        <StatusBar barStyle="light-content" backgroundColor="#080C14" />
        <AppNavigator />
      </AuthProvider>
    </MetaMaskProvider>
  );
}
