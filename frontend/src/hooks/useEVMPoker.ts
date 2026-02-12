import {
  useWriteContract,
  useReadContract,
  useWaitForTransactionReceipt,
  useAccount,
  usePublicClient,
} from "wagmi";
import { parseUnits, formatUnits, zeroAddress } from "viem";
import { POKER_GAME_ABI, POKER_TOKEN_ABI, CONTRACTS } from "../contracts/abis";
import { useCallback, useState, useEffect } from "react";
import type { Address } from "viem";

export interface CreateRoomParams {
  buyInMin: string;
  buyInMax: string;
  smallBlind: string;
  maxPlayers: number;
  creatorBuyIn: string;
}

export function useEVMPoker() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const {
    writeContract,
    data: hash,
    isPending,
    error: writeError,
  } = useWriteContract();
  const {
    isLoading: isConfirming,
    isSuccess,
    error: receiptError,
  } = useWaitForTransactionReceipt({ hash });

  const [lastAction, setLastAction] = useState<string>("");

  // Token Approval (must be called before creating/joining rooms)
  const approveTokens = useCallback(
    async (amount: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("approveTokens");
      return writeContract({
        address: CONTRACTS.POKER_TOKEN,
        abi: POKER_TOKEN_ABI,
        functionName: "approve",
        args: [CONTRACTS.POKER_GAME, parseUnits(amount, 18)],
      } as any);
    },
    [writeContract, address],
  );

  // Check token allowance
  const { data: tokenAllowance, refetch: refetchAllowance } = useReadContract({
    address: CONTRACTS.POKER_TOKEN,
    abi: POKER_TOKEN_ABI,
    functionName: "allowance",
    args: address ? [address, CONTRACTS.POKER_GAME] : undefined,
    query: {
      enabled: !!address,
    },
  });

  // Create Room
  const createRoom = useCallback(
    async (params: CreateRoomParams) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("createRoom");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "createRoom",
        args: [
          parseUnits(params.buyInMin, 18),
          parseUnits(params.buyInMax, 18),
          parseUnits(params.smallBlind, 18),
          params.maxPlayers,
          parseUnits(params.creatorBuyIn, 18),
        ],
      } as any);
    },
    [writeContract, address],
  );

  // Join Room
  const joinRoom = useCallback(
    async (roomId: string, seatIndex: number, buyIn: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("joinRoom");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "joinRoom",
        args: [roomId as `0x${string}`, seatIndex, parseUnits(buyIn, 18)],
      } as any);
    },
    [writeContract, address],
  );

  // Leave Room
  const leaveRoom = useCallback(
    async (roomId: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("leaveRoom");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "leaveRoom",
        args: [roomId as `0x${string}`],
      } as any);
    },
    [writeContract, address],
  );

  // Buy Tokens (payable)
  const buyTokens = useCallback(
    async (ethAmount: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("buyTokens");
      return writeContract({
        address: CONTRACTS.POKER_TOKEN,
        abi: POKER_TOKEN_ABI,
        functionName: "buyTokens",
        value: parseUnits(ethAmount, 18),
      } as any);
    },
    [writeContract, address],
  );

  // Sell Tokens
  const sellTokens = useCallback(
    async (tokenAmount: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("sellTokens");
      return writeContract({
        address: CONTRACTS.POKER_TOKEN,
        abi: POKER_TOKEN_ABI,
        functionName: "sellTokens",
        args: [parseUnits(tokenAmount, 18)],
      } as any);
    },
    [writeContract, address],
  );

  // Start Game
  const startGame = useCallback(
    async (roomId: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("startGame");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "startGame",
        args: [roomId as `0x${string}`],
      } as any);
    },
    [writeContract, address],
  );

  // Settle Game
  const settleGame = useCallback(
    async (roomId: string, winnerSeat: number) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("settleGame");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "settleGame",
        args: [roomId as `0x${string}`, winnerSeat],
      } as any);
    },
    [writeContract, address],
  );

  // Close Room
  const closeRoom = useCallback(
    async (roomId: string) => {
      if (!address) {
        throw new Error("Please connect your wallet first");
      }
      setLastAction("closeRoom");
      return writeContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "closeRoom",
        args: [roomId as `0x${string}`],
      } as any);
    },
    [writeContract, address],
  );

  // Read Functions
  const { data: activeRooms, refetch: refetchActiveRooms } = useReadContract({
    address: CONTRACTS.POKER_GAME,
    abi: POKER_GAME_ABI,
    functionName: "getActiveRooms",
    query: {
      enabled: true,
    },
  });

  const { data: myRooms, refetch: refetchMyRooms } = useReadContract({
    address: CONTRACTS.POKER_GAME,
    abi: POKER_GAME_ABI,
    functionName: "getPlayerRooms",
    args: address ? [address] : undefined,
    query: {
      enabled: !!address,
    },
  });

  const { data: tokenBalance, refetch: refetchTokenBalance } = useReadContract({
    address: CONTRACTS.POKER_TOKEN,
    abi: POKER_TOKEN_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: {
      enabled: !!address,
    },
  });

  // Helper function to get seat info
  const getSeat = useCallback(
    async (roomId: string, seatIndex: number) => {
      if (!publicClient) return null;

      const result = await publicClient.readContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "getSeat",
        args: [roomId as `0x${string}`, seatIndex],
      } as any);

      return result as [Address, bigint, boolean]; // [player, chips, isActive]
    },
    [publicClient],
  );

  // Helper function to find first available seat
  const findAvailableSeat = useCallback(
    async (roomId: string, maxPlayers: number = 5) => {
      if (!publicClient) return null;

      for (let seatIndex = 0; seatIndex < maxPlayers; seatIndex++) {
        const seat = await getSeat(roomId, seatIndex);
        if (seat && seat[0] === zeroAddress) {
          return seatIndex;
        }
      }
      return null; // No available seats
    },
    [publicClient, getSeat],
  );

  // Helper function to get room details
  const getRoomDetails = useCallback(
    async (roomId: string) => {
      if (!publicClient) return null;

      const result = await publicClient.readContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "getRoom",
        args: [roomId as `0x${string}`],
      } as any);

      return result;
    },
    [publicClient],
  );

  // Helper function to get card state
  const getCardState = useCallback(
    async (roomId: string) => {
      if (!publicClient) return null;

      const result = await publicClient.readContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "getCardState",
        args: [roomId as `0x${string}`],
      } as any);

      return result;
    },
    [publicClient],
  );

  // Helper function to get hole cards (returns encrypted handles)
  const getHoleCards = useCallback(
    async (roomId: string, seatIndex: number) => {
      if (!publicClient) return null;

      const result = await publicClient.readContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "getHoleCards",
        args: [roomId as `0x${string}`, seatIndex],
      } as any);

      return result as [string, string]; // [card1Handle, card2Handle] as bytes
    },
    [publicClient],
  );

  // Helper function to get community card (returns encrypted handle)
  const getCommunityCard = useCallback(
    async (roomId: string, cardIndex: number) => {
      if (!publicClient) return null;

      const result = await publicClient.readContract({
        address: CONTRACTS.POKER_GAME,
        abi: POKER_GAME_ABI,
        functionName: "getCommunityCard",
        args: [roomId as `0x${string}`, cardIndex],
      } as any);

      return result as string; // cardHandle as bytes
    },
    [publicClient],
  );

  // Refetch all data after successful transaction
  useEffect(() => {
    if (isSuccess) {
      refetchActiveRooms();
      refetchMyRooms();
      refetchTokenBalance();
      refetchAllowance();
    }
  }, [
    isSuccess,
    refetchActiveRooms,
    refetchMyRooms,
    refetchTokenBalance,
    refetchAllowance,
  ]);

  return {
    // Write functions
    approveTokens,
    createRoom,
    joinRoom,
    leaveRoom,
    buyTokens,
    sellTokens,
    startGame,
    settleGame,
    closeRoom,

    // Read functions as callbacks
    getSeat,
    findAvailableSeat,
    getRoomDetails,
    getCardState,
    getHoleCards,
    getCommunityCard,

    // Transaction state
    isPending,
    isConfirming,
    isSuccess,
    txHash: hash,
    lastAction,
    writeError,
    receiptError,

    // Read data (auto-updating)
    activeRooms,
    myRooms,
    tokenBalance,
    tokenAllowance,
    address,

    // Refetch functions
    refetchActiveRooms,
    refetchMyRooms,
    refetchTokenBalance,
    refetchAllowance,
  };
}
