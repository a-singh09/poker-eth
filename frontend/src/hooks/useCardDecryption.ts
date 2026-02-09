import { useState, useCallback } from "react";
import type { Card } from "../../../shared/types";

/**
 * Base V1 placeholder for card reveal/decryption state.
 *
 * Actual decryption and contract-backed reveals are implemented later.
 * For now, game state remains backend-driven.
 */
export function useCardDecryption() {
  const [myCards, setMyCards] = useState<Card[]>([]);
  const [communityCards, setCommunityCards] = useState<Card[]>([]);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decryptMyCards = useCallback(async (_a?: string, _b?: string, _c?: bigint, _d?: string): Promise<Card[]> => {
    setIsDecrypting(true);
    try {
      return myCards;
    } finally {
      setIsDecrypting(false);
    }
  }, [myCards]);

  const decryptMyCardsOnly = useCallback(async (_a?: string, _b?: string, _c?: bigint, _d?: string): Promise<Card[]> => {
    setIsDecrypting(true);
    try {
      return myCards;
    } finally {
      setIsDecrypting(false);
    }
  }, [myCards]);

  const decryptCommunity = useCallback(async (_a?: string, _b?: string, _c?: bigint, _d?: string): Promise<Card[]> => {
    setIsDecrypting(true);
    try {
      return communityCards;
    } finally {
      setIsDecrypting(false);
    }
  }, [communityCards]);

  const revealCommunityCards = useCallback(async (_a?: string, _b?: string, _c?: bigint, _d?: string): Promise<Card[]> => {
    setIsDecrypting(true);
    try {
      return communityCards;
    } finally {
      setIsDecrypting(false);
    }
  }, [communityCards]);

  const clearCards = useCallback(() => {
    setMyCards([]);
    setCommunityCards([]);
    setError(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    myCards,
    communityCards,
    isDecrypting,
    error,
    decryptMyCards,
    decryptMyCardsOnly,
    decryptCommunity,
    revealCommunityCards,
    clearCards,
    clearError,
    setMyCards,
    setCommunityCards,
    setError,
  };
}
