import { Server, Socket } from "socket.io";
import { GameService } from "../services/GameService";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "../../../shared/types";

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;

const socketToPlayer: Map<string, string> = new Map();
const playerToSocket: Map<string, string> = new Map();

export function setupWebSocket(io: GameServer): void {
  io.on("connection", (socket: GameSocket) => {
    console.log(`Client connected: ${socket.id}`);

    socket.on("join_game", ({ gameId, player }) => {
      const result = GameService.joinGame(
        gameId,
        player.id,
        player.name,
        player.walletAddress,
        player.seatAddress || player.playerSeatAddress,
      );

      if (!result.success) {
        socket.emit("error", {
          message: result.error || "Failed to join game",
          code: result.error || "UNKNOWN",
        });
        return;
      }

      socketToPlayer.set(socket.id, player.id);
      playerToSocket.set(player.id, socket.id);

      socket.join(gameId);

      const joinedPlayer = result.game!.players.find((p) => p.id === player.id)!;
      socket.to(gameId).emit("player_joined", joinedPlayer);

      const gameState = GameService.getGameStateForPlayer(result.game!, player.id);
      socket.emit("game_state", gameState);
    });

    socket.on("leave_game", ({ gameId }) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;

      const result = GameService.leaveGame(gameId, playerId);
      if (result.success) {
        socket.leave(gameId);
        io.to(gameId).emit("player_left", { playerId });
        socketToPlayer.delete(socket.id);
        playerToSocket.delete(playerId);
      }
    });

    socket.on("start_game", ({ gameId }) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;

      const canStart = GameService.canStartGame(gameId, playerId);
      if (!canStart.success) {
        socket.emit("error", {
          message: canStart.error || "Failed to start game",
          code: canStart.error || "UNKNOWN",
        });
        return;
      }

      const result = GameService.startGame(gameId, playerId);
      if (!result.success) {
        socket.emit("error", {
          message: result.error || "Failed to start game",
          code: result.error || "UNKNOWN",
        });
        return;
      }

      for (const player of result.game!.players) {
        const playerSocketId = playerToSocket.get(player.id);
        if (playerSocketId) {
          const playerState = GameService.getGameStateForPlayer(result.game!, player.id);
          io.to(playerSocketId).emit("game_started", playerState);
        }
      }

      const game = result.game!;
      const currentPlayer = game.players[game.currentPlayerIndex];
      const validActions = GameService.getValidActions(game, currentPlayer);
      io.to(gameId).emit("player_turn", {
        playerId: currentPlayer.id,
        timeRemaining: game.settings.turnTimeSeconds,
        validActions,
      });
    });

    socket.on("request_initial_hands", ({ gameId }) => {
      io.to(socket.id).emit("hand_reveal_ready", { gameId });
    });

    socket.on("request_reveal_community", ({ gameId }) => {
      io.to(gameId).emit("community_ready", { gameId });
      const game = GameService.getGame(gameId);
      if (game) {
        io.to(gameId).emit("game_state", game);
      }
    });

    socket.on("submit_hole_cards", ({ gameId, cards }) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;
      GameService.setPlayerCards(gameId, playerId, cards);
    });

    socket.on("player_action", ({ gameId, action }) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;

      const result = GameService.handlePlayerAction(gameId, playerId, action);
      if (!result.success) {
        socket.emit("error", {
          message: result.error || "Invalid action",
          code: result.error || "UNKNOWN",
        });
        return;
      }

      const game = result.game!;
      const player = game.players.find((p) => p.id === playerId)!;

      io.to(gameId).emit("player_acted", {
        playerId,
        action,
        playerChips: player.chips,
        pot: game.pot,
      });

      if (result.handComplete) {
        const showdown = game.players
          .filter((p) => !p.folded)
          .map((p) => ({
            playerId: p.id,
            cards: p.cards,
            handRank:
              result.winners?.find((w) => w.playerId === p.id)?.handRank || "",
          }));

        io.to(gameId).emit("hand_complete", {
          winners: result.winners!,
          showdown,
        });

        if (game.status === "finished") {
          const finalStandings = game.players
            .sort((a, b) => b.chips - a.chips)
            .map((p, i) => ({
              playerId: p.id,
              name: p.name,
              chips: p.chips,
              position: i + 1,
            }));
          io.to(gameId).emit("game_over", { finalStandings });
        } else {
          setTimeout(() => {
            const updatedGame = GameService.getGame(gameId);
            if (updatedGame && updatedGame.status === "playing") {
              for (const p of updatedGame.players) {
                const pSocketId = playerToSocket.get(p.id);
                if (pSocketId) {
                  const pState = GameService.getGameStateForPlayer(updatedGame, p.id);
                  io.to(pSocketId).emit("game_state", pState);
                }
              }

              const currentPlayer = updatedGame.players[updatedGame.currentPlayerIndex];
              const validActions = GameService.getValidActions(updatedGame, currentPlayer);
              io.to(gameId).emit("player_turn", {
                playerId: currentPlayer.id,
                timeRemaining: updatedGame.settings.turnTimeSeconds,
                validActions,
              });
            }
          }, 5500);
        }
      } else {
        for (const p of game.players) {
          const pSocketId = playerToSocket.get(p.id);
          if (pSocketId) {
            const pState = GameService.getGameStateForPlayer(game, p.id);
            io.to(pSocketId).emit("game_state", pState);
          }
        }

        const currentPlayer = game.players[game.currentPlayerIndex];
        const validActions = GameService.getValidActions(game, currentPlayer);
        io.to(gameId).emit("player_turn", {
          playerId: currentPlayer.id,
          timeRemaining: game.settings.turnTimeSeconds,
          validActions,
        });
      }
    });

    socket.on("chat_message", ({ gameId, message }) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;

      const game = GameService.getGame(gameId);
      if (!game) return;

      const player = game.players.find((p) => p.id === playerId);
      if (!player) return;

      io.to(gameId).emit("chat_received", {
        playerId,
        playerName: player.name,
        message,
        timestamp: new Date(),
      });
    });

    socket.on("reconnect_game", ({ gameId, playerId }) => {
      const result = GameService.reconnectPlayer(gameId, playerId);

      if (!result.success) {
        socket.emit("error", {
          message: "Failed to reconnect",
          code: "RECONNECT_FAILED",
        });
        return;
      }

      socketToPlayer.set(socket.id, playerId);
      playerToSocket.set(playerId, socket.id);

      socket.join(gameId);

      const gameState = GameService.getGameStateForPlayer(result.game!, playerId);
      socket.emit("game_state", gameState);
    });

    socket.on("disconnect", () => {
      const playerId = socketToPlayer.get(socket.id);
      if (playerId) {
        GameService.disconnectPlayer(playerId);
        socketToPlayer.delete(socket.id);
        playerToSocket.delete(playerId);

        const game = GameService.getGameForPlayer(playerId);
        if (game) {
          socket.to(game.id).emit("player_left", { playerId });
        }
      }
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
}
