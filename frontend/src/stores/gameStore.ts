import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  GameState,
  PlayerAction,
  ActionType,
  Card,
  Winner,
} from "../../../shared/types";
import {
  connectSocket,
  disconnectSocket,
  type GameSocket,
} from "../services/socket";

interface GameStore {
  // Player info
  playerId: string | null;
  playerName: string;

  // Connection
  isConnected: boolean;

  // Game state
  gameState: GameState | null;
  currentTurnPlayerId: string | null;
  validActions: ActionType[];
  timeRemaining: number;

  // UI state
  error: string | null;
  winners: Winner[] | null;
  showdown: { playerId: string; cards: Card[]; handRank: string }[] | null;
  isSettlingGame: boolean;

  // Actions
  setPlayerInfo: (id: string, name: string) => void;
  connect: () => void;
  disconnect: () => void;
  joinGame: (gameId: string, walletAddress?: string) => void;
  leaveGame: (gameId: string) => void;
  startGame: (gameId: string) => void;
  performAction: (gameId: string, action: PlayerAction) => void;
  sendChatMessage: (gameId: string, message: string) => void;
  settleGameOnChain: (
    winnerSeatIndex: number,
    settleGameFn: (roomId: string, winnerSeatIndex: number) => Promise<void>,
  ) => Promise<void>;
  closeRoomOnChain: (
    closeRoomFn: (roomId: string) => Promise<void>,
  ) => Promise<void>;
  clearError: () => void;
  clearWinners: () => void;
  reset: () => void;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      let socket: GameSocket | null = null;

      const setupSocketListeners = (s: GameSocket) => {
        s.on("connect", () => {
          console.log("[Socket] Connected");
          set({ isConnected: true });
        });

        s.on("disconnect", () => {
          console.log("[Socket] Disconnected");
          set({ isConnected: false });
        });

        s.on("game_state", (state) => {
          console.log("[Socket] Received game_state:", state);
          set({ gameState: state, error: null });
        });

        s.on("player_joined", (player) => {
          const { gameState } = get();
          if (gameState) {
            // Only add player if they don't already exist
            const playerExists = gameState.players.some(
              (p) => p.id === player.id,
            );
            if (!playerExists) {
              console.log("[Socket] Player joined:", player.name);
              set({
                gameState: {
                  ...gameState,
                  players: [...gameState.players, player],
                },
              });
            }
          }
        });

        s.on("player_left", ({ playerId }) => {
          const { gameState } = get();
          if (gameState) {
            set({
              gameState: {
                ...gameState,
                players: gameState.players.filter((p) => p.id !== playerId),
              },
            });
          }
        });

        s.on("game_started", (state) => {
          set({
            gameState: state,
            winners: null,
            showdown: null,
          });
        });

        s.on("player_turn", ({ playerId, timeRemaining, validActions }) => {
          set({ currentTurnPlayerId: playerId, timeRemaining, validActions });
        });

        s.on("player_acted", ({ playerId, playerChips, pot }) => {
          const { gameState } = get();
          if (gameState) {
            const updatedPlayers = gameState.players.map((p) =>
              p.id === playerId ? { ...p, chips: playerChips } : p,
            );
            set({
              gameState: {
                ...gameState,
                players: updatedPlayers,
                pot,
              },
            });
          }
        });

        s.on("hand_complete", ({ winners, showdown }) => {
          set({ winners, showdown });
        });

        s.on("game_over", ({ finalStandings }) => {
          const { gameState } = get();
          if (gameState) {
            set({
              gameState: {
                ...gameState,
                status: "finished",
              },
            });
          }
        });

        s.on("error", ({ message, code }) => {
          console.error("[Socket] Error received:", { message, code });
          set({ error: message });
        });

        s.on("timer_update", ({ timeRemaining }) => {
          set({ timeRemaining });
        });
      };

      return {
        playerId: null,
        playerName: "",
        isConnected: false,
        gameState: null,
        currentTurnPlayerId: null,
        validActions: [],
        timeRemaining: 0,
        error: null,
        winners: null,
        showdown: null,
        isSettlingGame: false,

        setPlayerInfo: (id, name) => {
          set({ playerId: id, playerName: name });
        },

        connect: () => {
          socket = connectSocket();
          setupSocketListeners(socket);
        },

        disconnect: () => {
          disconnectSocket();
          set({ isConnected: false });
        },

        joinGame: (gameId, walletAddress) => {
          const { playerId, playerName } = get();
          console.log("[Store] joinGame called:", {
            gameId,
            playerId,
            playerName,
            walletAddress,
            hasSocket: !!socket,
          });

          if (!walletAddress) {
            console.error(
              "❌ [Store] Wallet address is missing! Player will not be able to receive winnings.",
            );
            console.error(
              "Make sure the wallet is connected before joining the game.",
            );
          }

          if (!socket || !playerId) {
            console.error("[Store] Cannot join - missing socket or playerId");
            return;
          }
          console.log("[Store] Emitting join_game event");
          socket.emit("join_game", {
            gameId,
            player: {
              id: playerId,
              name: playerName,
              walletAddress,
            },
          });
        },

        leaveGame: (gameId) => {
          if (!socket) return;
          socket.emit("leave_game", { gameId });
          set({ gameState: null, currentTurnPlayerId: null, validActions: [] });
        },

        startGame: (gameId) => {
          if (!socket) return;
          socket.emit("start_game", { gameId });
        },

        performAction: (gameId, action) => {
          if (!socket) return;
          socket.emit("player_action", { gameId, action });
        },

        sendChatMessage: (gameId, message) => {
          if (!socket) return;
          socket.emit("chat_message", { gameId, message });
        },

        settleGameOnChain: async (winnerSeatIndex, settleGameFn) => {
          const { gameState } = get();
          if (!gameState?.roomId) {
            set({ error: "Missing room ID" });
            return;
          }

          try {
            set({ isSettlingGame: true, error: null });

            console.log("Settling game on-chain...");
            console.log("Winner seat:", winnerSeatIndex);
            console.log("Room ID:", gameState.roomId);

            // Call settle game on-chain using the passed function
            await settleGameFn(gameState.roomId, winnerSeatIndex);

            console.log("Game settled on-chain successfully");

            // Clear winners after successful settlement
            set({ winners: null, showdown: null });
          } catch (error) {
            console.error("Failed to settle game on-chain:", error);
            set({
              error: `Failed to settle game: ${error instanceof Error ? error.message : "Unknown error"}`,
            });
          } finally {
            set({ isSettlingGame: false });
          }
        },

        closeRoomOnChain: async (closeRoomFn) => {
          const { gameState } = get();
          if (!gameState?.roomId) {
            console.warn("[Store] Missing room ID for closeRoom");
            return;
          }

          try {
            console.log("[Store] Closing room on-chain:", gameState.roomId);
            await closeRoomFn(gameState.roomId);
            console.log("[Store] Room closed on-chain successfully");
          } catch (error) {
            console.error("[Store] Failed to close room on-chain:", error);
            // Don't set error state here as this is called after game over
          }
        },

        clearError: () => set({ error: null }),
        clearWinners: () => set({ winners: null, showdown: null }),

        reset: () => {
          set({
            gameState: null,
            currentTurnPlayerId: null,
            validActions: [],
            timeRemaining: 0,
            error: null,
            winners: null,
            showdown: null,
            isSettlingGame: false,
          });
        },
      };
    },
    {
      name: "poker-player",
      partialize: (state) => ({
        playerId: state.playerId,
        playerName: state.playerName,
      }),
    },
  ),
);
