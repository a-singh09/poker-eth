import { createConfig, http } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { injected, coinbaseWallet } from "wagmi/connectors";

export const config = createConfig({
  chains: [baseSepolia],
  connectors: [
    injected({ shimDisconnect: true }),
    coinbaseWallet({ appName: "Poker ETH" }),
  ],
  transports: {
    [baseSepolia.id]: http(
      import.meta.env.VITE_BASE_RPC_URL || "https://sepolia.base.org",
    ),
  },
});

export const CHAIN_ID = baseSepolia.id; // 84532
