import { useState, useCallback, useRef, useEffect } from "react";
import type { GameState } from "../../../../shared/types";
import type { PlayerAction, ActionType } from "../../../../shared/types";
import { PlayerSeat } from "./PlayerSeat";
import { PlayingCard } from "./PlayingCard";
import { ActionPanel } from "./ActionPanel";
import { CoinAnimation } from "./CoinAnimation";
import clsx from "clsx";

interface PokerTableProps {
  gameState: GameState;
  currentPlayerId: string;
  currentTurnPlayerId: string | null;
  gameAddress?: string; // On-chain game identifier
  tableAddress?: string; // On-chain room/table identifier
  gameId?: bigint; // Game ID for revealHand calls
  validActions: ActionType[];
  timeRemaining: number;
  onAction: (action: PlayerAction) => void;
}

interface CoinAnimationState {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

const seatPositions = [
  "bottom-2 left-1/2 -translate-x-1/2", // Position 0: Center bottom (current player)
  "bottom-24 left-24", // Position 1: Bottom left
  "top-24 left-24", // Position 2: Top left
  "top-24 right-24", // Position 3: Top right
  "bottom-24 right-24", // Position 4: Bottom right
];

export function PokerTable({
  gameState,
  currentPlayerId,
  currentTurnPlayerId,
  validActions,
  timeRemaining,
  onAction,
}: PokerTableProps) {
  const [coinAnimations, setCoinAnimations] = useState<CoinAnimationState[]>(
    [],
  );
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const potRef = useRef<HTMLDivElement>(null);
  const prevPotRef = useRef<number>(gameState.pot);
  const sortedPlayers = [...gameState.players].sort((a, b) => {
    if (a.id === currentPlayerId) return -1;
    if (b.id === currentPlayerId) return 1;
    return a.seatIndex - b.seatIndex;
  });

  const isShowdown = gameState.round === "showdown";
  const currentPlayer = gameState.players.find((p) => p.id === currentPlayerId);
  const isMyTurn = currentTurnPlayerId === currentPlayerId;

  // Cards are automatically dealt and revealed by backend
  const displayCommunityCards = gameState.communityCards;

  const removeCoinAnimation = useCallback((id: string) => {
    setCoinAnimations((prev) => prev.filter((anim) => anim.id !== id));
  }, []);

  const triggerCoinAnimation = useCallback(
    (playerId: string) => {
      if (!tableWrapperRef.current || !potRef.current) return;

      const playerIndex = sortedPlayers.findIndex((p) => p.id === playerId);
      if (playerIndex === -1) return;

      const tableRect = tableWrapperRef.current.getBoundingClientRect();

      const seatPosition = seatPositions[playerIndex];
      let startX = 0;
      let startY = 0;

      if (
        seatPosition.includes("bottom") &&
        seatPosition.includes("left-1/2")
      ) {
        startX = tableRect.width / 2;
        startY = tableRect.height - 50;
      } else if (seatPosition.includes("bottom-24 left-24")) {
        startX = 100;
        startY = tableRect.height - 100;
      } else if (seatPosition.includes("top-24 left-24")) {
        startX = 100;
        startY = 100;
      } else if (seatPosition.includes("top-24 right-24")) {
        startX = tableRect.width - 100;
        startY = 100;
      } else if (seatPosition.includes("bottom-24 right-24")) {
        startX = tableRect.width - 100;
        startY = tableRect.height - 100;
      }

      const endX = tableRect.width / 2;
      const endY = tableRect.height / 2;

      const animationId = `${playerId}-${Date.now()}`;
      setCoinAnimations((prev) => [
        ...prev,
        { id: animationId, startX, startY, endX, endY },
      ]);
    },
    [sortedPlayers],
  );

  useEffect(() => {
    if (gameState.pot > prevPotRef.current) {
      const lastActedPlayer = gameState.players.find(
        (p) => p.bet > 0 || p.totalBet > 0,
      );
      if (lastActedPlayer) {
        triggerCoinAnimation(lastActedPlayer.id);
      }
    }
    prevPotRef.current = gameState.pot;
  }, [gameState.pot, gameState.players, triggerCoinAnimation]);

  return (
    <div className="min-h-screen bg-[url('/background.jpg')] bg-cover bg-center">
      <div className="relative w-full h-[calc(100vh)] flex items-center justify-center overflow-hidden perspective-[1000px] pt-28">
        {/* Round Indicator - Top Left */}
        <div className="absolute top-24 left-24 z-40">
          <div className="bg-gradient-to-r from-yellow-600 via-yellow-500 to-yellow-600 px-8 py-3 rounded-full shadow-2xl border-[3px] border-amber-900">
            <span className="text-white font-bold text-lg uppercase tracking-wider drop-shadow-lg">
              {gameState.round}
            </span>
          </div>
        </div>

        {/* Table & Dealer Wrapper - Defines the scale for both */}
        <div
          ref={tableWrapperRef}
          className="relative w-[95vw] md:w-[85vw] max-w-[1400px] aspect-[1.8/1]"
        >
          {/* Dealer - Positioned relative to the wrapper (table size) */}
          <div className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[30%] h-[40%] flex justify-center items-end z-30">
            <img
              src="/dealer.png"
              alt="Dealer"
              className="h-full object-contain drop-shadow-2xl"
            />
            {/* Dealer Hand Position Anchor */}
            <div
              id="dealer-hand-position"
              className="absolute bottom-[10%] left-1/2 -translate-x-1/2 w-1 h-1"
            ></div>
          </div>

          {/* The Poker Table */}
          <div className="relative w-full h-full">
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-950 to-amber-900/90 shadow-2xl ring-[12px] ring-amber-950 ring-inset"></div>
            <div className="absolute inset-[5%] rounded-full bg-gradient-to-br from-green-900 to-green-700 shadow-inner-lg"></div>
            <div className="absolute inset-[8%] rounded-full border-[3px] border-yellow-600/30"></div>

            {/* Player Seats */}
            {sortedPlayers.map((player, index) => (
              <div
                key={player.id}
                className={clsx("absolute", seatPositions[index])}
                id={`player-seat-${player.id}`}
              >
                <PlayerSeat
                  player={player}
                  isCurrentPlayer={player.id === currentPlayerId}
                  isActive={player.id === currentTurnPlayerId}
                  timeRemaining={
                    player.id === currentTurnPlayerId ? timeRemaining : undefined
                  }
                  position={index}
                  isShowdown={isShowdown}
                />
              </div>
            ))}

            {/* Pot Display - Center of Table */}
            <div
              ref={potRef}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="bg-gradient-to-b from-amber-900/90 to-amber-950/90 backdrop-blur-sm px-8 py-4 rounded-2xl border-[3px] border-yellow-600/50 shadow-2xl">
                <p className="text-yellow-100/60 text-sm font-semibold uppercase tracking-wider mb-1 text-center">
                  Pot
                </p>
                <p className="text-yellow-400 text-4xl font-black tracking-tight text-center drop-shadow-lg">
                  ${gameState.pot.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Community Cards - Just below pot */}
            <div className="absolute top-[58%] left-1/2 -translate-x-1/2 flex gap-2 z-10">
              {displayCommunityCards.map((card, index) => (
                <div
                  key={index}
                  className="animate-[slideIn_0.3s_ease-out] opacity-0"
                  style={{
                    animationDelay: `${index * 100}ms`,
                    animationFillMode: "forwards",
                  }}
                >
                  <PlayingCard card={card} size="md" />
                </div>
              ))}
            </div>

            {/* Action Panel - Positioned relative to table */}
            {isMyTurn && (
              <div className="absolute bottom-[15%] left-1/2 -translate-x-1/2 z-30">
                <ActionPanel
                  validActions={validActions}
                  currentBet={gameState.currentBet}
                  pot={gameState.pot}
                  playerChips={currentPlayer?.chips || 0}
                  playerBet={currentPlayer?.bet || 0}
                  onAction={onAction}
                />
              </div>
            )}
          </div>
        </div>

        {/* Coin Animations */}
        {coinAnimations.map((anim) => (
          <CoinAnimation
            key={anim.id}
            startX={anim.startX}
            startY={anim.startY}
            endX={anim.endX}
            endY={anim.endY}
            onComplete={() => removeCoinAnimation(anim.id)}
          />
        ))}
      </div>
    </div>
  );
}
