// ─── SYNTROPY Auth Context ───────────────────────────────────────────────────
// Mirrors the website's AuthContext.jsx exactly — real MetaMask wallet connection

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useSDK } from '@metamask/sdk-react';
import { BACKEND_URL } from '../lib/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { sdk, connected, account: sdkAccount, provider: sdkProvider } = useSDK();

  const [wallet, setWallet] = useState(null);   // "0x..."
  const [role, setRole] = useState(null);       // "user" | "node"
  const [token, setToken] = useState(null);     // JWT
  const [profile, setProfile] = useState(null); // user/node DB row
  const [loading, setLoading] = useState(true); // hydrating from SecureStore
  const [ethereum, setEthereum] = useState(null);

  // ── Hydrate session from SecureStore on mount ─────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const stored = await SecureStore.getItemAsync('syntropy_token');
        if (stored) {
          const payload = JSON.parse(atob(stored.split('.')[1]));
          if (payload.exp * 1000 > Date.now()) {
            setToken(stored);
            setWallet(payload.wallet_address);
            setRole(payload.role);
            try {
              const res = await fetch(`${BACKEND_URL}/auth/me`, {
                headers: { Authorization: `Bearer ${stored}` },
              });
              const d = await res.json();
              if (d.success) setProfile(d.profile);
            } catch {}
          } else {
            await SecureStore.deleteItemAsync('syntropy_token');
          }
        }
      } catch {
        await SecureStore.deleteItemAsync('syntropy_token');
      }
      setLoading(false);
    })();
  }, []);

  // ── Connect MetaMask — exactly like the website ───────────────────────────
  const connectWallet = useCallback(async () => {
    // Use MetaMask SDK to connect (opens MetaMask Mobile on phone, browser popup on web)
    const accounts = await sdk.connect();
    const address = accounts?.[0];
    if (!address) throw new Error('No account returned from MetaMask');
    return address;
  }, [sdk]);

  // ── Full login flow: connect → nonce → sign → verify ─────────────────────
  const login = useCallback(async (selectedRole) => {
    // 1. Connect MetaMask (opens MetaMask Mobile app on phone)
    const address = await connectWallet();

    // 2. Get the ethereum provider from MetaMask SDK
    const provider = sdk.getProvider();
    if (!provider) throw new Error('MetaMask provider not available');

    // 3. Get nonce from backend
    const nonceRes = await fetch(`${BACKEND_URL}/auth/nonce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet_address: address }),
    });
    const nonceData = await nonceRes.json();
    if (!nonceData.success) throw new Error(nonceData.error || 'Nonce fetch failed');

    // 4. Sign message with MetaMask (prompts user in MetaMask app)
    const signature = await provider.request({
      method: 'personal_sign',
      params: [nonceData.message, address],
    });

    // 5. Verify signature + get JWT from backend
    const verifyRes = await fetch(`${BACKEND_URL}/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet_address: address, signature, role: selectedRole }),
    });
    const verifyData = await verifyRes.json();
    if (!verifyData.success) throw new Error(verifyData.error || 'Auth failed');

    // 6. Store token + update state
    await SecureStore.setItemAsync('syntropy_token', verifyData.token);
    setToken(verifyData.token);
    setWallet(verifyData.wallet_address);
    setRole(verifyData.role);
    setProfile(verifyData.profile);
    setEthereum(provider);

    return verifyData;
  }, [connectWallet, sdk]);

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    if (token) {
      try {
        await fetch(`${BACKEND_URL}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {}
    }
    await SecureStore.deleteItemAsync('syntropy_token');
    setToken(null);
    setWallet(null);
    setRole(null);
    setProfile(null);
    setEthereum(null);
  }, [token]);

  const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

  return (
    <AuthContext.Provider
      value={{
        wallet,
        role,
        token,
        profile,
        ethereum,
        isAuthenticated: !!token,
        isUser: role === 'user',
        isNode: role === 'node',
        loading,
        login,
        logout,
        connectWallet,
        authHeader,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
};
