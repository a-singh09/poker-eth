/**
 * Base/EVM scaffolding service.
 *
 * Task #1 template only:
 * - Keeps a stable interface for contract calls.
 * - Real on-chain implementation belongs to task #5.
 */

export interface BaseRuntimeConfig {
  chainId: number;
  rpcUrl: string;
  pokerGameAddress: string;
  pokerTokenAddress?: string;
  backendPrivateKey?: string;
}

export interface BaseTxResult {
  txHash: string;
}

const env = (key: string, fallback = ""): string => process.env[key] || fallback;

export function getBaseRuntimeConfig(): BaseRuntimeConfig {
  return {
    chainId: Number(env("BASE_CHAIN_ID", "84532")),
    rpcUrl: env("BASE_RPC_URL"),
    pokerGameAddress: env("BASE_POKER_GAME"),
    pokerTokenAddress: env("BASE_POKER_TOKEN"),
    backendPrivateKey: env("BASE_PRIVATE_KEY"),
  };
}

/**
 * Returns whether env scaffolding is present for Base mode.
 */
export function isBaseConfigured(): boolean {
  const cfg = getBaseRuntimeConfig();
  return Boolean(cfg.rpcUrl && cfg.pokerGameAddress);
}

/**
 * Placeholder contract-call templates.
 * Replace stubs with viem/ethers contract interactions in task #5.
 */
export async function createRoomOnBase(_args: {
  buyInMin: bigint;
  buyInMax: bigint;
  smallBlind: bigint;
  maxPlayers: number;
  creatorBuyIn: bigint;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement createRoom contract call for Base");
}

export async function joinRoomOnBase(_args: {
  roomId: string;
  seatIndex: number;
  buyIn: bigint;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement joinRoom contract call for Base");
}

export async function startGameOnBase(_args: {
  roomId: string;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement startGame contract call for Base");
}

export async function processAllCardsOnBase(_args: {
  roomId: string;
  cards: string[];
  feeWei?: bigint;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement processAllCards contract call for Base");
}

export async function allowHoleCardsAndCommunityOnBase(_args: {
  roomId: string;
  maxSeats: number;
}): Promise<BaseTxResult> {
  throw new Error(
    "TODO(task#5): implement allowHoleCardsAndCommunity contract call for Base",
  );
}

export async function settleGameOnBase(_args: {
  roomId: string;
  winnerSeat: number;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement settleGame contract call for Base");
}

export async function closeRoomOnBase(_args: {
  roomId: string;
}): Promise<BaseTxResult> {
  throw new Error("TODO(task#5): implement closeRoom contract call for Base");
}
