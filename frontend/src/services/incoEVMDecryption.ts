// INCO DISABLED: This entire file is disabled because inco encryption is disabled
/*
import { Lightning } from "@inco/js/lite";
import type { HexString } from "@inco/js";
import { useAccount, usePublicClient } from "wagmi";
import { useCallback } from "react";
import { createWalletClient, custom } from "viem";
import { baseSepolia } from "viem/chains";
import { CONTRACTS, POKER_GAME_ABI } from "../contracts/abis";

export interface Card {
  rank: number;
  suit: number;
  display: string;
}

// Initialize Inco Lightning client
let zapInstance: Awaited<
  ReturnType<typeof Lightning.baseSepoliaTestnet>
> | null = null;

async function getZap() {
  if (!zapInstance) {
    zapInstance = await Lightning.baseSepoliaTestnet();
  }
  return zapInstance;
}

// Decode card value: value = rank + (suit * 13)
// Ranks: 0-12 (2-A), Suits: 0-3 (♥♦♣♠)
function decodeCardValue(value: bigint): Card {
  const cardValue = Number(value);
  const rank = cardValue % 13;
  const suit = Math.floor(cardValue / 13) % 4;

  const ranks = [
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
    "J",
    "Q",
    "K",
    "A",
  ];
  const suits = ["♥", "♦", "♣", "♠"];

  return {
    rank,
    suit,
    display: `${ranks[rank]}${suits[suit]}`,
  };
}

// Custom hook for card decryption
export function useCardDecryption() {
  const { address } = useAccount();
  const publicClient = usePublicClient();

  // Decrypt hole cards for a specific seat
  const decryptHoleCards = useCallback(
    async (roomId: string, seatIndex: number): Promise<Card[]> => {
      if (!address || !publicClient || !window.ethereum) {
        throw new Error("Wallet not connected or no ethereum provider");
      }

      try {
        // 1. Get encrypted card handles from contract
        const handles = (await publicClient.readContract({
          address: CONTRACTS.POKER_GAME,
          abi: POKER_GAME_ABI,
          functionName: "getHoleCards",
          args: [roomId as `0x${string}`, seatIndex],
        } as any)) as [string, string];

        const [card1Handle, card2Handle] = handles;

        // 2. Create wallet client for signing
        const walletClient = createWalletClient({
          chain: baseSepolia,
          transport: custom(window.ethereum!),
          account: address,
        });

        // 3. Get Inco Lightning instance
        const zap = await getZap();

        // 4. Decrypt both cards using Inco's attested decrypt
        const results = await zap.attestedDecrypt(walletClient, [
          card1Handle as HexString,
          card2Handle as HexString,
        ]);

        // 5. Extract plaintext values and decode
        const plaintext1 = results[0].plaintext.value as bigint;
        const plaintext2 = results[1].plaintext.value as bigint;

        return [decodeCardValue(plaintext1), decodeCardValue(plaintext2)];
      } catch (error) {
        console.error("Error decrypting hole cards:", error);
        throw error;
      }
    },
    [address, publicClient],
  );

  // Decrypt community cards
  const decryptCommunityCards = useCallback(
    async (roomId: string, count: number): Promise<Card[]> => {
      if (!address || !publicClient || !window.ethereum) {
        throw new Error("Wallet not connected or no ethereum provider");
      }

      try {
        // 1. Get all encrypted card handles from contract
        const handles: string[] = [];
        for (let i = 0; i < count; i++) {
          const handle = (await publicClient.readContract({
            address: CONTRACTS.POKER_GAME,
            abi: POKER_GAME_ABI,
            functionName: "getCommunityCard",
            args: [roomId as `0x${string}`, i],
          } as any)) as string;
          handles.push(handle);
        }

        // 2. Create wallet client for signing
        const walletClient = createWalletClient({
          chain: baseSepolia,
          transport: custom(window.ethereum!),
          account: address,
        });

        // 3. Get Inco Lightning instance
        const zap = await getZap();

        // 4. Decrypt all cards at once
        const results = await zap.attestedDecrypt(
          walletClient,
          handles as HexString[],
        );

        // 5. Extract plaintext values and decode
        return results.map((result) =>
          decodeCardValue(result.plaintext.value as bigint),
        );
      } catch (error) {
        console.error("Error decrypting community cards:", error);
        throw error;
      }
    },
    [address, publicClient],
  );

  // Decrypt a single card by handle (utility function)
  const decryptCard = useCallback(
    async (handle: string): Promise<Card> => {
      if (!address || !window.ethereum) {
        throw new Error("Wallet not connected or no ethereum provider");
      }

      try {
        // Create wallet client for signing
        const walletClient = createWalletClient({
          chain: baseSepolia,
          transport: custom(window.ethereum),
          account: address,
        });

        // Get Inco Lightning instance
        const zap = await getZap();

        // Decrypt the card
        const results = await zap.attestedDecrypt(walletClient, [
          handle as HexString,
        ]);
        const plaintext = results[0].plaintext.value as bigint;

        return decodeCardValue(plaintext);
      } catch (error) {
        console.error("Error decrypting card:", error);
        throw error;
      }
    },
    [address],
  );

  return {
    decryptHoleCards,
    decryptCommunityCards,
    decryptCard,
  };
}
*/

// Placeholder exports to prevent import errors
export interface Card {
  rank: number;
  suit: number;
  display: string;
}

export function useCardDecryption() {
  return {
    decryptHoleCards: async () => {
      throw new Error("INCO encryption is disabled");
    },
    decryptCommunityCards: async () => {
      throw new Error("INCO encryption is disabled");
    },
    decryptCard: async () => {
      throw new Error("INCO encryption is disabled");
    },
  };
}
