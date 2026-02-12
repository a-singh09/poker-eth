import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useGameStore } from "../stores/gameStore";
import { useEVMPoker } from "../hooks/useEVMPoker";
import { useAccount, usePublicClient } from "wagmi";
import { ArrowLeft, Loader2, Wallet } from "lucide-react";
import type { GameSettings } from "../../../shared/types";
import { Navbar } from "../components/layout/Navbar";
import { formatUnits, decodeEventLog } from "viem";
import { api } from "../services/api";
import { POKER_GAME_ABI } from "../contracts/abis";

export function CreateGame() {
  const navigate = useNavigate();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { playerId, playerName, connect, joinGame } = useGameStore();
  const {
    createRoom,
    approveTokens,
    buyTokens,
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

  const [error, setError] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [creatingBackend, setCreatingBackend] = useState(false);
  const [hasInsufficientBalance, setHasInsufficientBalance] = useState(false);

  const [gameName, setGameName] = useState(`${playerName}'s Game`);
  const [settings, setSettings] = useState<GameSettings>({
    maxPlayers: 5,
    smallBlind: 10,
    bigBlind: 20,
    startingChips: 1000,
    turnTimeSeconds: 30,
  });

  // Check if approval is needed and if user has enough balance
  useEffect(() => {
    if (
      tokenAllowance !== undefined &&
      tokenBalance !== undefined &&
      settings.startingChips
    ) {
      const requiredAmount = BigInt(settings.startingChips) * BigInt(10 ** 18);
      setNeedsApproval((tokenAllowance as bigint) < requiredAmount);
      setHasInsufficientBalance((tokenBalance as bigint) < requiredAmount);
    }
  }, [tokenAllowance, tokenBalance, settings.startingChips]);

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

  // Handle successful transaction - get roomId and create backend game
  useEffect(() => {
    const handleRoomCreated = async () => {
      if (!isSuccess || lastAction !== "createRoom" || !txHash || !publicClient)
        return;
      if (creatingBackend) return;

      setCreatingBackend(true);
      try {
        // Get transaction receipt to extract roomId from event
        const receipt = await publicClient.getTransactionReceipt({
          hash: txHash,
        });

        let roomId: string | null = null;
        for (const log of receipt.logs) {
          try {
            const decoded = decodeEventLog({
              abi: POKER_GAME_ABI,
              data: log.data,
              topics: (log as any).topics,
            });
            if (decoded.eventName === "RoomCreated") {
              roomId = (decoded.args as any).roomId;
              break;
            }
          } catch {
            continue;
          }
        }

        if (roomId) {
          // Create backend game state
          await api.createGame({
            hostId: playerId!,
            hostName: playerName!,
            name: gameName,
            settings,
            chain: "base",
            roomId, // Pass the contract roomId
            hostWalletAddress: address, // Pass the wallet address
          });

          connect();
          setTimeout(() => {
            joinGame(roomId, address); // Pass wallet address when joining
            navigate(`/lobby/${roomId}`);
          }, 100);
        } else {
          setError("Failed to get room ID from transaction");
          setCreatingBackend(false);
        }
      } catch (err: any) {
        console.error("Failed to create backend game:", err);
        setError(err?.message || "Failed to sync with backend");
        setCreatingBackend(false);
      }
    };

    handleRoomCreated();
  }, [
    isSuccess,
    lastAction,
    txHash,
    publicClient,
    creatingBackend,
    playerId,
    playerName,
    gameName,
    settings,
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

  const handleBuyTokens = async () => {
    if (!isConnected) {
      setError("Please connect your wallet first");
      return;
    }

    setError("");
    try {
      // Calculate how much ETH is needed for the required tokens
      // Conversion: 1 ETH = 1 billion PKT, so we need chips/1e9 ETH
      const tokensNeeded = settings.startingChips;
      const ethNeeded = tokensNeeded / 1_000_000_000; // TOKENS_PER_WEI = 10^9

      await buyTokens(ethNeeded.toString());
      // Refetch happens automatically after isSuccess in useEffect
    } catch (err: any) {
      console.error("Buy tokens failed:", err);
      setError(err?.message || "Failed to buy tokens");
    }
  };

  const handleApprove = async () => {
    if (!isConnected) {
      setError("Please connect your wallet first");
      return;
    }

    if (hasInsufficientBalance) {
      setError(
        `Insufficient POKER token balance. You need ${settings.startingChips} POKER tokens. Buy tokens first!`,
      );
      return;
    }

    setError("");
    try {
      await approveTokens(settings.startingChips.toString());
      // Refetch happens automatically after isSuccess in useEffect
    } catch (err: any) {
      console.error("Approval failed:", err);
      setError(err?.message || "Failed to approve tokens");
    }
  };

  const handleCreate = async () => {
    if (!playerId || !playerName) {
      navigate("/");
      return;
    }

    if (!isConnected) {
      setError("Please connect your wallet first");
      return;
    }

    if (hasInsufficientBalance) {
      setError(
        `Insufficient POKER token balance. You need ${settings.startingChips} POKER tokens. Buy tokens first!`,
      );
      return;
    }

    if (needsApproval) {
      setError("Please approve tokens first before creating a room");
      return;
    }

    setError("");
    setCreatingBackend(false);

    try {
      // Step 1: Create room on-chain (transfers tokens, emits RoomCreated event)
      await createRoom({
        buyInMin: settings.startingChips.toString(),
        buyInMax: settings.startingChips.toString(),
        smallBlind: settings.smallBlind.toString(),
        maxPlayers: settings.maxPlayers,
        creatorBuyIn: settings.startingChips.toString(),
      });
      // Step 2: Backend sync happens in useEffect when isSuccess === true
    } catch (err: any) {
      console.error("Failed to create room:", err);
      setError(err?.message || "Failed to create room. Please try again.");
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-[url('/bg.png')] bg-cover bg-center pt-24 pb-12 overflow-y-auto w-full">
        <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] pointer-events-none"></div>

        <div className="relative z-10 max-w-[90vw] mx-auto px-4 w-full flex flex-col justify-center">
          <div className="flex items-center justify-between mb-8">
            <button
              onClick={() => navigate("/")}
              className="flex items-center gap-2 text-yellow-500/60 hover:text-yellow-400 transition-colors group"
            >
              <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              <span className="uppercase tracking-widest font-bold text-sm">
                Back
              </span>
            </button>

            <h1
              className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-100 via-yellow-400 to-yellow-600 uppercase tracking-tight"
              style={{ textShadow: "0 2px 10px rgba(0,0,0,0.5)" }}
            >
              Setup Table
            </h1>
            <div className="px-3 py-1.5 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-xs font-bold uppercase tracking-wider">
              High Stakes
            </div>
          </div>

          <div className="bg-[#0a0a0a]/80 backdrop-blur-xl border border-yellow-500/20 rounded-3xl p-5 shadow-[0_0_50px_rgba(0,0,0,0.6)] relative overflow-hidden flex flex-col gap-4">
            <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 bg-yellow-500/10 blur-[80px] rounded-full point-events-none"></div>

            <div className="flex flex-col gap-6 relative z-10">
              <div className="space-y-4">
                <div>
                  <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                    Table Name
                  </label>
                  <input
                    type="text"
                    value={gameName}
                    onChange={(e) => setGameName(e.target.value)}
                    className="w-full px-4 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 placeholder-yellow-500/20 transition-all font-medium"
                    placeholder="Enter table name..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                      Max Players
                    </label>
                    <select
                      value={settings.maxPlayers}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maxPlayers: parseInt(e.target.value),
                        })
                      }
                      className="w-full px-4 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 transition-all appearance-none cursor-pointer"
                    >
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n} className="bg-gray-900">
                          {n} Players
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                      Turn Timer
                    </label>
                    <select
                      value={settings.turnTimeSeconds}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          turnTimeSeconds: parseInt(e.target.value),
                        })
                      }
                      className="w-full px-4 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 transition-all appearance-none cursor-pointer"
                    >
                      {[15, 30, 45, 60, 90, 120].map((n) => (
                        <option key={n} value={n} className="bg-gray-900">
                          {n} Seconds
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                    Starting Chips
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-yellow-500/40 font-bold">
                      $
                    </span>
                    <input
                      type="number"
                      value={settings.startingChips}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          startingChips: parseInt(e.target.value) || 0,
                        })
                      }
                      className="w-full pl-8 pr-5 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 transition-all font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-br from-yellow-900/10 to-black border border-yellow-500/10 space-y-4 flex flex-col justify-center">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></div>
                  <h3 className="text-yellow-500 font-bold uppercase tracking-wider text-[10px]">
                    Stakes Configuration
                  </h3>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                      Small Blind
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-yellow-500/40 font-bold">
                        $
                      </span>
                      <input
                        type="number"
                        value={settings.smallBlind}
                        onChange={(e) => {
                          const sb = parseInt(e.target.value) || 0;
                          setSettings({
                            ...settings,
                            smallBlind: sb,
                            bigBlind: sb * 2,
                          });
                        }}
                        className="w-full pl-8 pr-5 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 transition-all font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-yellow-500/60 text-[10px] font-bold uppercase tracking-widest mb-1.5">
                      Big Blind
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-yellow-500/40 font-bold">
                        $
                      </span>
                      <input
                        type="number"
                        value={settings.bigBlind}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            bigBlind: parseInt(e.target.value) || 0,
                          })
                        }
                        className="w-full pl-8 pr-5 py-3 bg-black/40 border border-yellow-500/20 rounded-xl text-yellow-100 focus:outline-none focus:border-yellow-500/60 focus:ring-1 focus:ring-yellow-500/60 transition-all font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {!isConnected && (
              <div className="p-3 bg-yellow-900/20 border border-yellow-500/50 rounded-xl flex items-center gap-3">
                <Wallet className="w-4 h-4 text-yellow-500" />
                <p className="text-yellow-400 text-xs font-medium">
                  Please connect your wallet to create a table
                </p>
              </div>
            )}

            {isConnected && tokenBalance !== undefined && (
              <div
                className={`p-3 rounded-xl ${
                  hasInsufficientBalance
                    ? "bg-red-900/20 border border-red-500/30"
                    : "bg-blue-900/20 border border-blue-500/30"
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    hasInsufficientBalance ? "text-red-400" : "text-blue-400"
                  }`}
                >
                  Token Balance: {formatUnits(tokenBalance as bigint, 18)} POKER
                  {hasInsufficientBalance && (
                    <span className="block mt-1 text-red-300">
                      ⚠️ You need {settings.startingChips} POKER tokens to
                      create this room
                    </span>
                  )}
                </p>
              </div>
            )}

            {isSuccess && lastAction === "buyTokens" && (
              <div className="p-3 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                <p className="text-green-400 text-xs font-medium">
                  ✓ Tokens purchased! Now approve them to create the room.
                </p>
              </div>
            )}

            {isSuccess && lastAction === "approveTokens" && (
              <div className="p-3 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                <p className="text-green-400 text-xs font-medium">
                  ✓ Tokens approved! You can now create the room.
                </p>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-900/20 border border-red-500/50 rounded-xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                <p className="text-red-400 text-xs font-medium">{error}</p>
              </div>
            )}

            {isSuccess && lastAction === "createRoom" && (
              <div className="p-3 bg-green-900/20 border border-green-500/50 rounded-xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                <p className="text-green-400 text-xs font-medium">
                  Room created successfully! Redirecting...
                </p>
              </div>
            )}

            {hasInsufficientBalance && isConnected ? (
              <button
                onClick={handleBuyTokens}
                disabled={isPending || isConfirming}
                className="w-full py-4 bg-gradient-to-r from-green-600 to-green-400 hover:from-green-500 hover:to-green-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-black text-base uppercase tracking-widest rounded-xl transition-all transform hover:translate-y-[-2px] active:translate-y-[0px] shadow-[0_4px_20px_rgba(34,197,94,0.3)] disabled:shadow-none flex items-center justify-center gap-3 mt-2"
              >
                {isPending || isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isConfirming
                      ? "Confirming Purchase..."
                      : "Buying Tokens..."}
                  </>
                ) : (
                  `Buy ${settings.startingChips} POKER Tokens`
                )}
              </button>
            ) : needsApproval && isConnected ? (
              <button
                onClick={handleApprove}
                disabled={isPending || isConfirming || hasInsufficientBalance}
                className="w-full py-4 bg-gradient-to-r from-blue-600 to-blue-400 hover:from-blue-500 hover:to-blue-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-black text-base uppercase tracking-widest rounded-xl transition-all transform hover:translate-y-[-2px] active:translate-y-[0px] shadow-[0_4px_20px_rgba(59,130,246,0.3)] disabled:shadow-none flex items-center justify-center gap-3 mt-2"
              >
                {isPending || isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isConfirming ? "Confirming Approval..." : "Approving..."}
                  </>
                ) : hasInsufficientBalance ? (
                  "Insufficient Balance - Buy Tokens First"
                ) : (
                  "Approve Tokens First"
                )}
              </button>
            ) : (
              <button
                onClick={handleCreate}
                disabled={
                  !isConnected ||
                  isPending ||
                  isConfirming ||
                  !gameName.trim() ||
                  hasInsufficientBalance
                }
                className="w-full py-4 bg-gradient-to-r from-yellow-600 to-yellow-400 hover:from-yellow-500 hover:to-yellow-300 disabled:from-gray-800 disabled:to-gray-700 disabled:cursor-not-allowed text-black font-black text-base uppercase tracking-widest rounded-xl transition-all transform hover:translate-y-[-2px] active:translate-y-[0px] shadow-[0_4px_20px_rgba(234,179,8,0.3)] disabled:shadow-none flex items-center justify-center gap-3 mt-2"
              >
                {isPending || isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isConfirming ? "Confirming..." : "Creating..."}
                  </>
                ) : hasInsufficientBalance ? (
                  "Insufficient Balance - Buy Tokens First"
                ) : (
                  "Create Table"
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
