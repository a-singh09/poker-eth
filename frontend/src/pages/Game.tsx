import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useGameStore } from "../stores/gameStore";
import { useAccount } from "wagmi";
import { PokerTable } from "../components/game/PokerTable";
import { PlayingCard } from "../components/game/PlayingCard";
import { Loader2, Trophy } from "lucide-react";
import { Navbar } from "../components/layout/Navbar";
import { useEVMPoker } from "../hooks/useEVMPoker";

export function Game() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const {
    playerId,
    gameState,
    currentTurnPlayerId,
    validActions,
    timeRemaining,
    winners,
    showdown,
    isConnected,
    isSettlingGame,
    error,
    connect,
    joinGame,
    performAction,
    clearError,
    clearWinners,
    settleGameOnChain,
    closeRoomOnChain,
  } = useGameStore();
  const { address } = useAccount();
  const { settleGame, closeRoom } = useEVMPoker();
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!playerId) {
      navigate("/");
      return;
    }

    if (!isConnected) {
      connect();
    }
  }, [playerId, isConnected, connect, navigate]);

  useEffect(() => {
    if (isConnected && gameId && !gameState) {
      joinGame(gameId, address);
    }
  }, [isConnected, gameId, gameState, joinGame, address]);

  useEffect(() => {
    if (gameState?.status === "waiting") {
      navigate(`/lobby/${gameId}`);
    }
  }, [gameState?.status, gameId, navigate]);

  const handleFinishHand = async () => {
    // Call on-chain settle if winner exists and game is not finished
    if (
      winners &&
      winners.length > 0 &&
      gameState?.status !== "finished" &&
      gameState?.roomId
    ) {
      const winner = winners[0];
      const winnerPlayer = gameState.players.find(
        (p) => p.id === winner.playerId,
      );

      if (winnerPlayer && winnerPlayer.seatIndex !== undefined) {
        try {
          setIsProcessing(true);
          console.log(
            "[Game] Settling game on-chain for winner:",
            winnerPlayer.name,
          );
          await settleGameOnChain(
            winnerPlayer.seatIndex,
            async (roomId: string, winnerSeat: number) => {
              await settleGame(roomId, winnerSeat);
            },
          );
          console.log("[Game] Game settled on-chain successfully");
        } catch (error) {
          console.error("[Game] Failed to settle game:", error);
        } finally {
          setIsProcessing(false);
        }
      }
    } else {
      // No on-chain settlement needed, just clear winners
      clearWinners();
    }
  };

  // Handle game over - close room on-chain
  useEffect(() => {
    if (gameState?.status === "finished" && gameState?.roomId) {
      const handleGameOver = async () => {
        try {
          console.log("[Game] Game finished, closing room on-chain");
          await closeRoomOnChain(async (roomId: string) => {
            await closeRoom(roomId);
          });
          console.log("[Game] Room closed on-chain successfully");
        } catch (error) {
          console.error("[Game] Failed to close room:", error);
        }
      };
      handleGameOver();
    }
  }, [gameState?.status, gameState?.roomId, closeRoomOnChain, closeRoom]);

  if (!gameState || gameState.status === "waiting") {
    return (
      <>
        <Navbar showBackButton backTo="/games" />
        <div className="min-h-screen flex items-center justify-center pt-20">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar showBackButton backTo="/games" />
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800">
        {winners && winners.length > 0 && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-8 max-w-lg w-full mx-4 text-center">
              <Trophy className="w-16 h-16 text-yellow-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-white mb-6">
                Hand Complete!
              </h2>

              <div className="space-y-4 mb-6">
                {winners.map((winner, i) => {
                  const player = gameState.players.find(
                    (p) => p.id === winner.playerId,
                  );
                  const showdownInfo = showdown?.find(
                    (s) => s.playerId === winner.playerId,
                  );

                  return (
                    <div key={i} className="bg-gray-700 rounded-lg p-4">
                      <p className="text-white font-semibold text-lg">
                        {player?.name || "Unknown"} wins ${winner.amount}
                      </p>
                      <p className="text-yellow-400 text-sm">
                        {winner.handRank}
                      </p>
                      {showdownInfo && showdownInfo.cards.length > 0 && (
                        <div className="flex justify-center gap-2 mt-3">
                          {showdownInfo.cards.map((card, j) => (
                            <PlayingCard key={j} card={card} size="sm" />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-900/50 border border-red-500 rounded-lg">
                  <p className="text-red-400 text-sm">{error}</p>
                  <button
                    onClick={clearError}
                    className="mt-2 text-red-300 hover:text-red-200 text-xs underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={handleFinishHand}
                  disabled={isSettlingGame || isProcessing}
                  className="flex-1 px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors"
                >
                  {isSettlingGame || isProcessing
                    ? "Finalizing..."
                    : "Finish Hand"}
                </button>
              </div>
            </div>
          </div>
        )}

        {gameState.status === "finished" && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl p-8 max-w-lg w-full mx-4 text-center">
              <Trophy className="w-16 h-16 text-yellow-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-white mb-6">Game Over!</h2>

              <div className="space-y-2 mb-6">
                {gameState.players
                  .sort((a, b) => b.chips - a.chips)
                  .map((player, i) => (
                    <div
                      key={player.id}
                      className={`flex items-center justify-between p-3 rounded-lg ${
                        i === 0 ? "bg-yellow-900/50" : "bg-gray-700"
                      }`}
                    >
                      <span className="text-white">
                        {i + 1}. {player.name}
                      </span>
                      <span className="text-yellow-400 font-semibold">
                        ${player.chips.toLocaleString()}
                      </span>
                    </div>
                  ))}
              </div>

              <button
                onClick={() => navigate("/")}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
              >
                Back to Home
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto">
          <PokerTable
            gameState={gameState}
            currentPlayerId={playerId!}
            currentTurnPlayerId={currentTurnPlayerId}
            gameAddress={gameState.gameAddress}
            tableAddress={gameState.roomId}
            gameId={
              gameState.onchainGameId ? BigInt(gameState.onchainGameId) : 0n
            }
            validActions={validActions}
            timeRemaining={timeRemaining}
            onAction={(action) => performAction(gameId!, action)}
          />
        </div>
      </div>
    </>
  );
}
