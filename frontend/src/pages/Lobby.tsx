import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useGameStore } from "../stores/gameStore";
import { useAccount } from "wagmi";
import { ArrowLeft, Users, Play, Loader2, Crown } from "lucide-react";
import { Navbar } from "../components/layout/Navbar";
import { useEVMPoker } from "../hooks/useEVMPoker";

export function Lobby() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const {
    playerId,
    gameState,
    isConnected,
    connect,
    joinGame,
    leaveGame,
    startGame: socketStartGame,
    error,
  } = useGameStore();
  const { address } = useAccount();
  const {
    startGame: startGameOnChain,
    isPending,
    isConfirming,
    isSuccess,
    lastAction,
  } = useEVMPoker();

  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [waitingForTx, setWaitingForTx] = useState(false);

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
    if (gameState?.status === "playing") {
      navigate(`/game/${gameId}`);
    }
  }, [gameState?.status, gameId, navigate]);

  // Watch for transaction confirmation
  useEffect(() => {
    if (waitingForTx && isSuccess && lastAction === "startGame" && gameId) {
      console.log("On-chain startGame confirmed, emitting socket event");
      socketStartGame(gameId);
      setWaitingForTx(false);
      setIsStarting(false);
    }
  }, [waitingForTx, isSuccess, lastAction, gameId, socketStartGame]);

  const handleLeave = () => {
    if (gameId) {
      leaveGame(gameId);
    }
    navigate("/");
  };

  const handleStart = async () => {
    if (!gameId || !gameState?.roomId) return;

    try {
      setIsStarting(true);
      setStartError(null);

      // Call on-chain startGame function
      console.log("Calling on-chain startGame for room:", gameState.roomId);
      await startGameOnChain(gameState.roomId);

      // Set flag to wait for transaction confirmation
      setWaitingForTx(true);
      console.log("Waiting for transaction confirmation...");
    } catch (err: any) {
      console.error("Failed to start game:", err);
      setStartError(err.message || "Failed to start game");
      setIsStarting(false);
      setWaitingForTx(false);
    }
  };

  const isHost = gameState?.hostId === playerId;
  const canStart = isHost && (gameState?.players.length ?? 0) >= 2;

  if (!gameState) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center pt-20">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen pt-24 pb-12 bg-[url('/bg.png')] bg-cover bg-center relative overflow-y-auto w-full">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] -z-10"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex flex-col">
          <button
            onClick={handleLeave}
            className="flex items-center gap-2 text-yellow-500/60 hover:text-yellow-400 mb-8 transition-colors group px-4 py-2 border border-transparent hover:border-yellow-500/20 rounded-lg hover:bg-yellow-500/5 w-fit"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="uppercase tracking-widest font-bold text-sm">
              Leave Lobby
            </span>
          </button>

          <div className="bg-[#0a0a0a]/80 backdrop-blur-xl rounded-3xl p-8 border border-yellow-500/20 shadow-[0_0_50px_rgba(0,0,0,0.6)] flex flex-col gap-8 relative overflow-hidden">
            <div className="absolute top-0 w-full h-1 bg-gradient-to-r from-transparent via-yellow-500/50 to-transparent opacity-30"></div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-yellow-500/10">
              <div>
                <h1
                  className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-100 via-yellow-400 to-yellow-600 mb-2 capitalize tracking-tight"
                  style={{ textShadow: "0 4px 20px rgba(0,0,0,0.5)" }}
                >
                  {gameState.name}
                </h1>
                <p className="text-yellow-500/40 uppercase tracking-[0.2em] font-bold text-sm">
                  Waiting Room
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div className="flex items-center gap-2 bg-black/40 border border-yellow-500/10 px-4 py-3 rounded-xl">
                  <Users className="w-4 h-4 text-yellow-500" />
                  <span className="text-yellow-100/60 font-medium">
                    Players:
                  </span>
                  <span className="text-yellow-400 font-bold">
                    {gameState.players.length}/{gameState.settings.maxPlayers}
                  </span>
                </div>
                <div className="bg-black/40 border border-yellow-500/10 px-4 py-3 rounded-xl flex items-center gap-2">
                  <span className="text-yellow-100/60 font-medium">
                    Blinds:
                  </span>
                  <span className="text-yellow-400 font-bold font-mono">
                    ${gameState.settings.smallBlind}/$
                    {gameState.settings.bigBlind}
                  </span>
                </div>
                <div className="bg-black/40 border border-yellow-500/10 px-4 py-3 rounded-xl flex items-center gap-2">
                  <span className="text-yellow-100/60 font-medium">
                    Buy-in:
                  </span>
                  <span className="text-yellow-400 font-bold font-mono">
                    ${gameState.settings.startingChips.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-red-900/20 border border-red-500/50 rounded-xl p-3 flex items-center gap-2 shrink-0">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                <p className="text-red-300 font-medium text-sm">{error}</p>
              </div>
            )}

            {startError && (
              <div className="bg-red-900/20 border border-red-500/50 rounded-xl p-3 flex items-center gap-2 shrink-0">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                <p className="text-red-300 font-medium text-sm">{startError}</p>
                <button
                  onClick={() => setStartError(null)}
                  className="ml-auto text-red-300 hover:text-red-200 text-xs underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {isStarting && (
              <div className="bg-yellow-900/20 border border-yellow-500/50 rounded-xl p-3 flex items-center gap-2 shrink-0">
                <Loader2 className="w-4 h-4 text-yellow-500 animate-spin" />
                <p className="text-yellow-300 font-medium text-sm">
                  Starting game...
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 px-2 py-3 overflow-y-auto min-h-0 flex-1 content-start">
              {gameState.players.map((player) => (
                <div
                  key={player.id}
                  className="group relative h-[240px] rounded-2xl overflow-hidden transition-all duration-300 hover:transform hover:scale-[1.02] hover:shadow-[0_0_30px_rgba(234,179,8,0.2)]"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-[#1a0f0f] to-black"></div>
                  <div className="absolute inset-0 border border-yellow-500/20 rounded-2xl group-hover:border-yellow-500/50 transition-colors"></div>
                  <div className="absolute inset-0 bg-gradient-to-t from-red-900/10 to-transparent"></div>
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-yellow-500 to-transparent opacity-50"></div>

                  <div className="relative p-3 flex flex-col h-full z-10 pt-5">
                    <div className="flex justify-center mb-3 relative">
                      {player.id === gameState.hostId && (
                        <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-yellow-600 to-yellow-400 text-black text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-lg z-20 flex items-center gap-1">
                          <Crown className="w-2 h-2" /> Host
                        </div>
                      )}

                      <div className="relative group-hover:scale-110 transition-transform duration-500">
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-yellow-600 via-yellow-400 to-yellow-700 p-[2px] shadow-[0_0_20px_rgba(234,179,8,0.3)]">
                          <div className="w-full h-full rounded-full bg-[#1a0f0f] flex items-center justify-center border border-yellow-500/20 relative overflow-hidden">
                            <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/10 to-transparent opacity-50"></div>
                            <span className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-br from-yellow-200 to-yellow-600">
                              {player.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="text-center mb-3">
                      <h3 className="text-sm font-bold text-yellow-100 truncate px-1 leading-tight">
                        {player.name}
                      </h3>
                      {player.id === playerId ? (
                        <span className="inline-block text-[8px] bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider mt-1">
                          YOU
                        </span>
                      ) : (
                        <span className="inline-block h-4"></span>
                      )}
                    </div>

                    <div className="mt-auto space-y-1.5">
                      <div className="flex items-center justify-between p-1.5 bg-black/40 rounded-lg border border-yellow-500/10 group-hover:border-yellow-500/30 transition-colors">
                        <span className="text-yellow-500/60 text-[9px] font-bold uppercase tracking-wider">
                          Seat
                        </span>
                        <span className="text-yellow-100 font-bold text-xs">
                          #{player.seatIndex + 1}
                        </span>
                      </div>
                      <div className="flex items-center justify-between p-1.5 bg-black/40 rounded-lg border border-yellow-500/10 group-hover:border-yellow-500/30 transition-colors">
                        <span className="text-yellow-500/60 text-[9px] font-bold uppercase tracking-wider">
                          State
                        </span>
                        <div className="flex items-center gap-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]"></div>
                          <span className="text-green-400 font-bold text-[9px] uppercase tracking-wide">
                            Ready
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {[
                ...Array(
                  Math.max(
                    0,
                    gameState.settings.maxPlayers - gameState.players.length,
                  ),
                ),
              ].map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="h-[240px] rounded-2xl border border-dashed border-yellow-500/10 bg-black/20 flex flex-col items-center justify-center gap-2 group hover:bg-black/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-yellow-900/10 flex items-center justify-center border border-yellow-500/5 group-hover:scale-110 transition-transform">
                    <Users className="w-4 h-4 text-yellow-900/40" />
                  </div>
                  <span className="text-yellow-900/40 font-bold uppercase tracking-widest text-[9px]">
                    Open Seat
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="fixed bottom-10 right-10 z-50">
            {isHost ? (
              <button
                onClick={handleStart}
                disabled={!canStart || isStarting}
                className="px-8 py-3 bg-gradient-to-r from-yellow-600 to-yellow-400 hover:from-yellow-500 hover:to-yellow-300 disabled:from-yellow-600 disabled:to-yellow-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-black text-sm tracking-widest rounded-full transition-all transform hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(234,179,8,0.4)] flex items-center justify-center gap-2 uppercase"
              >
                {isStarting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5" />
                    {canStart ? "Start Game" : "Waiting for more players..."}
                  </>
                )}
              </button>
            ) : (
              <button
                disabled
                className="px-8 py-3 bg-gradient-to-r from-yellow-800 to-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed text-black font-black text-sm tracking-widest rounded-full uppercase"
              >
                Waiting for host...
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
