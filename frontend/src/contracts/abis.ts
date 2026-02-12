import PokerGameArtifact from "./PokerGame.sol/PokerGame.json";
import PokerTokenArtifact from "./PokerToken.sol/PokerToken.json";

export const CONTRACTS = {
  POKER_GAME: "0xe6a077b9f1862842c0adeb3be9657674e02a2705" as const,
  POKER_TOKEN: "0x8a6cbf5567e547faef8df22b98692cd20b36d15f" as const,
} as const;

export const POKER_GAME_ABI = PokerGameArtifact.abi;
export const POKER_TOKEN_ABI = PokerTokenArtifact.abi;