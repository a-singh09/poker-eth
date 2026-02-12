import { type FC, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createAppKit } from "@reown/appkit/react";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { baseSepolia } from "@reown/appkit/networks";
import { config } from "../config/wagmi";

const queryClient = new QueryClient();

// Reown Project ID from environment or placeholder
const projectId = import.meta.env.VITE_REOWN_PROJECT_ID || "";

// Create wagmi adapter
const wagmiAdapter = new WagmiAdapter({
  networks: [baseSepolia],
  projectId,
});

// Create modal
createAppKit({
  adapters: [wagmiAdapter],
  networks: [baseSepolia],
  projectId,
  metadata: {
    name: "Poker ETH",
    description: "Poker on Base Sepolia with FHE",
    url: typeof window !== "undefined" ? window.location.origin : "",
    icons: [
      typeof window !== "undefined" ? `${window.location.origin}/icon.png` : "",
    ],
  },
  features: {
    analytics: true,
  },
});

export const WalletProvider: FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
};
