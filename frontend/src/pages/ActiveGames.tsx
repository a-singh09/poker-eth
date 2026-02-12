import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useGameStore } from "../stores/gameStore";
import { useEVMPoker } from "../hooks/useEVMPoker";
import { useAccount } from "wagmi";
import { ArrowLeft, Users, RefreshCw, Loader2, Wallet } from "lucide-react";
import { Navbar } from "../components/layout/Navbar";
import { api } from "../services/api";
import type { GameListItem } from "../../../shared/types";

export function ActiveGames() {
  const navigate = useNavigate();
  const { address, isConnected } = useAccount();
  const { playerId, playerName, connect, joinGame } = useGameStore();
  const {
    joinRoom,
    approveTokens,
    buyTokens,
    findAvailableSeat,
    isPending,
    isConfirming,
    isSuccess,
    lastAction,
    txHash,
    tokenAllowance,
    tokenBalance,
    refetchAllowance,
    refetchTokenBalance,
    writeError,
  } = useEVMPoker();

  const [games, setGames] = useState<GameListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [hasInsufficientBalance, setHasInsufficientBalance] = useState(false);
  const [buyInAmount, setBuyInAmount] = useState<string>("");
  const [joiningBackend, setJoiningBackend] = useState(false);

  // Fetch games from backend API
  const fetchGames = async () => {
    setLoading(true);
    try {
      const activeGames = await api.getActiveGames();
      setGames(activeGames);
    } catch (err) {
      console.error("Failed to fetch games:", err);
      setError("Failed to load games. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
  }, []);

  // Check if approval is needed and if user has enough balance when a room is selected
  useEffect(() => {
    if (
      selectedRoom &&
      tokenAllowance !== undefined &&
      tokenBalance !== undefined &&
      buyInAmount
    ) {
      const requiredAmount = BigInt(
        Math.floor(parseFloat(buyInAmount) * 10 ** 18),
      );
      setNeedsApproval((tokenAllowance as bigint) < requiredAmount);
      setHasInsufficientBalance((tokenBalance as bigint) < requiredAmount);
    }
  }, [tokenAllowance, tokenBalance, buyInAmount, selectedRoom]);

  // Refetch token balance after successful purchase
  useEffect(() => {
    if (isSuccess && lastAction === "buyTokens") {
      const timer = setTimeout(() => {
        refetchTokenBalance();
        refetchAllowance();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, lastAction, refetchTokenBalance, refetchAllowance]);

  // Refetch allowance after successful approval
  useEffect(() => {
    if (isSuccess && lastAction === "approveTokens") {
      // Give the blockchain a moment to update, then refetch
      const timer = setTimeout(() => {
        refetchAllowance();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, lastAction, refetchAllowance]);

  // Handle successful join - notify backend
  useEffect(() => {
    const handleJoinSuccess = async () => {
      if (!isSuccess || lastAction !== "joinRoom" || !selectedRoom) return;
      if (joiningBackend) return;

      setJoiningBackend(true);
      try {
        // Connect to WebSocket and join game
        connect();
        setTimeout(() => {
          joinGame(selectedRoom, address); // Pass wallet address when joining
          navigate(`/lobby/${selectedRoom}`);
        }, 100);
      } catch (err: any) {
        console.error("Failed to join backend game:", err);
        setError(err?.message || "Failed to sync with backend");
        setJoiningBackend(false);
      }
    };

    handleJoinSuccess();
  }, [
    isSuccess,
    lastAction,
    selectedRoom,
    joiningBackend,
    connect,
    joinGame,
    navigate,
  ]);

  // Handle errors
  useEffect(() => {
    if (writeError) {
      setError(writeError.message || "Transaction failed");
    }
  }, [writeError]);

  const handleJoinClick = (gameId: string, startingChips: number) => {
    if (!playerId || !playerName) {
      navigate("/");
      return;
    }

    if (!isConnected) {
      setError("Please connect your wallet first");
      return;
    }

    setSelectedRoom(gameId);
    setBuyInAmount(startingChips.toString());
    setError("");
  };

  const handleBuyTokens = async () => {
    if (!buyInAmount) return;

    setError("");
    try {
      // Calculate how much ETH is needed
      const tokensNeeded = parseFloat(buyInAmount);
      const ethNeeded = tokensNeeded / 1_000_000_000; // TOKENS_PER_WEI = 10^9

      await buyTokens(ethNeeded.toString());
      // Refetch happens automatically after isSuccess in useEffect
    } catch (err: any) {
      console.error("Buy tokens failed:", err);
      setError(err?.message || "Failed to buy tokens");
    }
  };

  const handleApprove = async () => {
    if (!buyInAmount) return;

    if (hasInsufficientBalance) {
      setError(
        `Insufficient POKER token balance. You need ${buyInAmount} POKER tokens. Buy tokens first!`,
      );
      return;
    }

    setError("");
    try {
      await approveTokens(buyInAmount);
      // Refetch happens automatically after isSuccess in useEffect
    } catch (err: any) {
      console.error("Approval failed:", err);
      setError(err?.message || "Failed to approve tokens");
    }
  };

  const handleConfirmJoin = async () => {
    if (!selectedRoom || !buyInAmount) return;

    if (hasInsufficientBalance) {
      setError(
        `Insufficient POKER token balance. You need ${buyInAmount} POKER tokens. Buy tokens first!`,
      );
      return;
    }

    if (needsApproval) {
      setError("Please approve tokens first before joining the room");
      return;
    }

    setError("");
    setJoiningBackend(false);
    try {
      // Find first available seat
      const availableSeat = await findAvailableSeat(selectedRoom, 5);
      if (availableSeat === null) {
        setError("No available seats in this room");
        return;
      }

      // Step 1: Join room on-chain with available seat
      await joinRoom(selectedRoom, availableSeat, buyInAmount);
      // Step 2: Backend sync happens in useEffect when isSuccess === true
    } catch (err: any) {
      console.error("Failed to join room:", err);
      setError(err?.message || "Failed to join room");
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-[url('/bg.png')] bg-cover bg-center pt-24 pb-12 overflow-y-auto relative w-full">
        <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] pointer-events-none"></div>

        <div className="relative z-10 max-w-[90vw] mx-auto px-4 w-full">
          <div className="flex items-center justify-between mb-8">
            <button
              onClick={() => navigate("/")}
              className="flex items-center gap-2 text-yellow-500/60 hover:text-yellow-400 transition-colors group"
            >
              <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              <span className="uppercase tracking-widest font-bold text-sm">
                Back to Home
              </span>
            </button>

            <h1
              className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-100 via-yellow-400 to-yellow-600 uppercase tracking-tight"
              style={{ textShadow: "0 2px 10px rgba(0,0,0,0.5)" }}
            >
              Live Tables
            </h1>

            <button
              onClick={() => {
                fetchGames();
              }}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-black/40 hover:bg-yellow-900/20 border border-yellow-600/30 hover:border-yellow-500 text-yellow-500/80 hover:text-yellow-400 rounded-full transition-all duration-300"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="uppercase tracking-wider font-bold text-[10px]">
                Refresh
              </span>
            </button>
          </div>

          {!isConnected && (
            <div className="mb-6 p-4 bg-yellow-900/20 border border-yellow-500/50 rounded-xl flex items-center gap-3">
              <Wallet className="w-5 h-5 text-yellow-500" />
              <p className="text-yellow-400 text-sm font-medium">
                Connect your wallet to join tables
              </p>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-900/20 border border-red-500/50 rounded-xl flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-red-500"></div>
              <p className="text-red-400 text-sm font-medium">{error}</p>
            </div>
          )}

          {isSuccess && lastAction === "buyTokens" && (
            <div className="mb-6 p-4 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <p className="text-green-400 text-sm font-medium">
                ✓ Tokens purchased! Now approve them to join the room.
              </p>
            </div>
          )}

          {isSuccess && lastAction === "approveTokens" && (
            <div className="mb-6 p-4 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <p className="text-green-400 text-sm font-medium">
                ✓ Tokens approved! You can now join the room.
              </p>
            </div>
          )}

          {isSuccess && lastAction === "joinRoom" && (
            <div className="mb-6 p-4 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <p className="text-green-400 text-sm font-medium">
                Joined room successfully! Redirecting...
              </p>
            </div>
          )}

          {loading && games.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 className="w-8 h-8 text-yellow-500 animate-spin" />
              <p className="text-yellow-500/40 uppercase tracking-widest text-xs font-bold">
                Scanning for tables...
              </p>
            </div>
          ) : games.length === 0 ? (
            <div className="flex items-center justify-center py-20">
              <div className="bg-[#0a0a0a]/80 backdrop-blur-xl border border-yellow-500/20 rounded-3xl p-12 text-center shadow-[0_0_50px_rgba(0,0,0,0.6)] max-w-lg w-full">
                <div className="w-16 h-16 bg-yellow-900/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-yellow-500/10">
                  <Users className="w-6 h-6 text-yellow-500/40" />
                </div>
                <h3 className="text-2xl font-bold text-yellow-100 mb-2">
                  No Active Games
                </h3>
                <p className="text-yellow-500/40 mb-8 max-w-md mx-auto text-sm">
                  There are currently no tables open. Be the first to start the
                  action!
                </p>
                <button
                  onClick={() => navigate("/create")}
                  className="px-8 py-3 bg-gradient-to-r from-yellow-600 to-yellow-400 hover:from-yellow-500 hover:to-yellow-300 text-black font-black text-sm uppercase tracking-widest rounded-xl transition-all transform hover:translate-y-[-2px] shadow-[0_4px_20px_rgba(234,179,8,0.3)]"
                >
                  Create New Table
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {games.map((game) => {
                const isFull = game.playerCount >= game.maxPlayers;

                return (
                  <div
                    key={game.id}
                    className="group bg-[#0a0a0a]/80 backdrop-blur-xl border border-yellow-500/20 hover:border-yellow-500/40 rounded-2xl p-6 transition-all duration-300 hover:shadow-[0_0_30px_rgba(234,179,8,0.15)] flex flex-col h-[320px]"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-bold text-yellow-100 mb-0.5 group-hover:text-yellow-400 transition-colors truncate max-w-[180px]">
                          {game.name}
                        </h3>
                        <p className="text-yellow-500/40 text-[10px] font-bold uppercase tracking-wider">
                          Host: {game.hostName}
                        </p>
                      </div>
                      <div className="px-2 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                        {game.maxPlayers} Max
                      </div>
                    </div>

                    <div className="space-y-2 mb-4 flex-1">
                      <div className="flex items-center justify-between p-2.5 bg-black/40 rounded-xl border border-yellow-500/10">
                        <span className="text-yellow-500/60 text-[10px] font-bold uppercase tracking-wider">
                          Players
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-yellow-400" />
                          <span className="text-yellow-100 font-bold text-sm">
                            {game.playerCount}/{game.maxPlayers}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between p-2.5 bg-black/40 rounded-xl border border-yellow-500/10">
                        <span className="text-yellow-500/60 text-[10px] font-bold uppercase tracking-wider">
                          Small Blind
                        </span>
                        <span className="text-yellow-100 font-bold font-mono text-sm">
                          {game.settings.smallBlind} POKER
                        </span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 bg-black/40 rounded-xl border border-yellow-500/10">
                        <span className="text-yellow-500/60 text-[10px] font-bold uppercase tracking-wider">
                          Buy-in
                        </span>
                        <span className="text-yellow-100 font-bold font-mono text-sm">
                          {game.settings.startingChips} POKER
                        </span>
                      </div>
                    </div>

                    {selectedRoom === game.id ? (
                      <div className="mt-auto space-y-2">
                        {hasInsufficientBalance && (
                          <>
                            <div className="p-2 bg-red-900/20 border border-red-500/30 rounded-lg">
                              <p className="text-red-400 text-[10px] font-medium text-center">
                                ⚠️ Need {buyInAmount} POKER tokens
                              </p>
                            </div>
                            <button
                              onClick={handleBuyTokens}
                              disabled={isPending || isConfirming}
                              className="w-full py-3 bg-gradient-to-r from-green-600 to-green-400 hover:from-green-500 hover:to-green-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2"
                            >
                              {isPending || isConfirming ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Buying...
                                </>
                              ) : (
                                `Buy ${buyInAmount} POKER`
                              )}
                            </button>
                          </>
                        )}
                        {!hasInsufficientBalance && needsApproval && (
                          <button
                            onClick={handleApprove}
                            disabled={isPending || isConfirming}
                            className="w-full py-3 bg-gradient-to-r from-blue-600 to-blue-400 hover:from-blue-500 hover:to-blue-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2"
                          >
                            {isPending || isConfirming ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                {isConfirming
                                  ? "Confirming..."
                                  : "Approving..."}
                              </>
                            ) : (
                              "Approve Tokens"
                            )}
                          </button>
                        )}
                        {!hasInsufficientBalance && !needsApproval && (
                          <button
                            onClick={handleConfirmJoin}
                            disabled={isPending || isConfirming}
                            className="w-full py-3 bg-gradient-to-r from-green-600 to-green-400 hover:from-green-500 hover:to-green-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2"
                          >
                            {isPending || isConfirming ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                {isConfirming ? "Confirming..." : "Joining..."}
                              </>
                            ) : (
                              "Confirm Join"
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedRoom(null)}
                          disabled={isPending || isConfirming}
                          className="w-full py-2 bg-black/40 hover:bg-red-900/20 border border-yellow-500/20 hover:border-red-500/50 text-yellow-500/80 hover:text-red-400 font-bold text-xs uppercase tracking-widest rounded-xl transition-all"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() =>
                          handleJoinClick(game.id, game.settings.startingChips)
                        }
                        disabled={!isConnected || isFull}
                        className="mt-auto w-full py-3 bg-gradient-to-r from-yellow-600 to-yellow-400 hover:from-yellow-500 hover:to-yellow-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-black disabled:text-gray-500 font-black text-xs uppercase tracking-widest rounded-xl transition-all transform hover:translate-y-[-1px] shadow-lg flex items-center justify-center gap-2"
                      >
                        {isFull ? "Table Full" : "Join Table"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
