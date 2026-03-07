import "./globals.css";
import { AuthProvider } from "../components/AuthContext";

export const metadata = {
  title: "SYNTROPY — Decentralized Liquidity Routing Protocol",
  description: "Convert digital money to cash instantly through verified local liquidity nodes. Trustless. Instant. Everywhere.",
  keywords: ["DeFi", "liquidity", "cash", "Polygon", "blockchain", "SYNTROPY"],
  openGraph: {
    title: "SYNTROPY",
    description: "We keep money usable when systems fail.",
    type: "website",
  },
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⚡</text></svg>" />
      </head>
      <body style={{ margin: 0, padding: 0 }}>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}

