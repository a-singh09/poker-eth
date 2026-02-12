import fs from "fs";
import path from "path";
import {
  Contract,
  Interface,
  JsonRpcProvider,
  Wallet,
  getAddress,
  isAddress,
  parseEther,
} from "ethers";

export type Address = `0x${string}`;
export type Hex = `0x${string}`;

export interface BaseRuntimeConfig {
  chainId: number;
  rpcUrl: string;
  pokerGameAddress: string;
  pokerTokenAddress?: string;
  backendPrivateKey?: string;
}

export interface BaseTxResult {
  txHash: Hex;
  blockNumber?: bigint;
  gasUsed?: bigint;
}

export interface BaseWriteResult extends BaseTxResult {
  receipt: unknown;
}

export interface CreateRoomArgs {
  buyInMin: bigint;
  buyInMax: bigint;
  smallBlind: bigint;
  maxPlayers: number;
  creatorBuyIn: bigint;
}

export interface CreateRoomResult extends BaseWriteResult {
  roomId?: Hex;
}

export interface JoinRoomArgs {
  roomId: Hex;
  seatIndex: number;
  buyIn: bigint;
}

export interface StartGameArgs {
  roomId: Hex;
}

export interface ProcessAllCardsArgs {
  roomId: Hex;
  cards: Hex[];
  feeWei?: bigint;
}

export interface ProcessCardsBatchArgs {
  roomId: Hex;
  batchIndex: number;
  card0: Hex;
  card1: Hex;
  feeWei?: bigint;
}

export interface AllowPlayersHoleCardsArgs {
  roomId: Hex;
  maxSeats: number;
}

export interface RevealCommunityArgs {
  roomId: Hex;
}

export interface SettleGameArgs {
  roomId: Hex;
  winnerSeat: number;
}

export interface CloseRoomArgs {
  roomId: Hex;
}

export interface ApproveTokenArgs {
  spender: Address;
  amount: bigint;
}

// INCO DISABLED: All interfaces and classes related to inco encryption
/*
export interface IncoEncryptContext {
  roomId?: Hex;
  slot?: number;
  metadata?: Record<string, unknown>;
}

export interface IncoEncryptProvider {
  encryptU256(value: bigint, context?: IncoEncryptContext): Promise<Hex>;
  encryptManyU256?(values: bigint[], context?: IncoEncryptContext): Promise<Hex[]>;
  decryptHandle?(handle: string, requester: Address): Promise<bigint>;
  decryptHandles?(handles: string[], requester: Address): Promise<bigint[]>;
  estimateFeeWei?(): Promise<bigint>;
}

export interface IncoHttpProviderConfig {
  baseUrl: string;
  apiKey?: string;
  encryptPath?: string;
  decryptPath?: string;
}
*/

export interface ProcessAllCardsFromValuesArgs {
  roomId: Hex;
  values: Array<number | bigint>;
  feeWei?: bigint;
}

export interface ProcessCardsBatchFromValuesArgs {
  roomId: Hex;
  batchIndex: number;
  values: Array<number | bigint>;
  feeWei?: bigint;
}

export class BaseChainServiceError extends Error {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const env = (key: string, fallback = ""): string =>
  process.env[key] || fallback;

export function getBaseRuntimeConfig(): BaseRuntimeConfig {
  return {
    chainId: Number(env("BASE_CHAIN_ID", "84532")),
    rpcUrl: env("BASE_RPC_URL") || env("BASE_SEPOLIA_RPC_URL"),
    pokerGameAddress: env("BASE_POKER_GAME") || env("POKER_GAME_ADDRESS"),
    pokerTokenAddress: env("BASE_POKER_TOKEN") || env("POKER_TOKEN_ADDRESS"),
    backendPrivateKey: env("BASE_PRIVATE_KEY") || env("PRIVATE_KEY"),
  };
}

export function isBaseConfigured(): boolean {
  const cfg = getBaseRuntimeConfig();
  return Boolean(cfg.rpcUrl && cfg.pokerGameAddress);
}

function normalizeHex(value: string, label: string): Hex {
  const v = value.startsWith("0x") ? value : `0x${value}`;
  if (!/^0x[0-9a-fA-F]+$/.test(v)) {
    throw new BaseChainServiceError(
      "INVALID_HEX",
      `${label} must be a hex string`,
      { value },
    );
  }
  return v as Hex;
}

function normalizePrivateKey(input?: string): Hex | undefined {
  if (!input) return undefined;
  const key = normalizeHex(input.trim(), "backendPrivateKey");
  if (key.length !== 66) {
    throw new BaseChainServiceError(
      "INVALID_PRIVATE_KEY",
      "backendPrivateKey must be 32-byte hex",
    );
  }
  return key;
}

function loadPokerGameAbi(): any[] {
  const candidates = [
    path.resolve(
      process.cwd(),
      "Poker/contracts/out/PokerGame.sol/PokerGame.json",
    ),
    path.resolve(
      process.cwd(),
      "../Poker/contracts/out/PokerGame.sol/PokerGame.json",
    ),
    path.resolve(process.cwd(), "contracts/out/PokerGame.sol/PokerGame.json"),
    path.resolve(
      __dirname,
      "../../../../Poker/contracts/out/PokerGame.sol/PokerGame.json",
    ),
  ];

  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { abi?: any[] };
    if (Array.isArray(parsed.abi)) return parsed.abi;
  }

  throw new BaseChainServiceError(
    "ABI_NOT_FOUND",
    "PokerGame ABI not found. Run forge build in Poker/contracts first.",
    { candidates },
  );
}

const erc20Abi = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
] as const;

function normalizeCardValue(value: number | bigint): bigint {
  const n = typeof value === "bigint" ? value : BigInt(value);
  if (n < 0n || n > (1n << 256n) - 1n) {
    throw new BaseChainServiceError(
      "INVALID_CARD_VALUE",
      "Card value out of uint256 range",
      {
        value: String(value),
      },
    );
  }
  return n;
}

// INCO DISABLED: parseHexFromResponse helper function
/*
function parseHexFromResponse(raw: unknown): Hex {
  const candidate = (raw as any)?.ciphertext ?? (raw as any)?.cipher ?? (raw as any)?.result;
  if (typeof candidate !== "string") {
    throw new BaseChainServiceError(
      "INCO_PROVIDER_INVALID_RESPONSE",
      "Inco provider response missing ciphertext",
      raw,
    );
  }
  return normalizeHex(candidate, "ciphertext");
}
*/

// INCO DISABLED: parseBigIntFromResponse helper function
/*
function parseBigIntFromResponse(raw: unknown): bigint {
  const candidate =
    (raw as any)?.value ??
    (raw as any)?.plaintext ??
    (raw as any)?.result?.value ??
    (raw as any)?.result;
  try {
    return BigInt(candidate);
  } catch {
    throw new BaseChainServiceError(
      "INCO_PROVIDER_INVALID_RESPONSE",
      "Inco provider response missing decrypt value",
      raw,
    );
  }
}
*/

// INCO DISABLED: HttpIncoProvider class
/*
class HttpIncoProvider implements IncoEncryptProvider {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly encryptPath: string;
  private readonly decryptPath: string;

  constructor(config: IncoHttpProviderConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.encryptPath = config.encryptPath || "/encrypt";
    this.decryptPath = config.decryptPath || "/decrypt";
  }

  private headers() {
    const h: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) h.authorization = `Bearer ${this.apiKey}`;
    return h;
  }

  async encryptU256(value: bigint, context?: IncoEncryptContext): Promise<Hex> {
    const response = await fetch(`${this.baseUrl}${this.encryptPath}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        value: value.toString(),
        roomId: context?.roomId,
        slot: context?.slot,
        metadata: context?.metadata,
      }),
    });
    if (!response.ok) {
      throw new BaseChainServiceError(
        "INCO_ENCRYPT_FAILED",
        `Inco encrypt request failed with ${response.status}`,
      );
    }
    return parseHexFromResponse(await response.json());
  }

  async encryptManyU256(values: bigint[], context?: IncoEncryptContext): Promise<Hex[]> {
    const out: Hex[] = [];
    for (let i = 0; i < values.length; i++) {
      out.push(await this.encryptU256(values[i], { ...context, slot: i }));
    }
    return out;
  }

  async decryptHandle(handle: string, requester: Address): Promise<bigint> {
    const response = await fetch(`${this.baseUrl}${this.decryptPath}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ handle, requester }),
    });
    if (!response.ok) {
      throw new BaseChainServiceError(
        "INCO_DECRYPT_FAILED",
        `Inco decrypt request failed with ${response.status}`,
      );
    }
    return parseBigIntFromResponse(await response.json());
  }

  async decryptHandles(handles: string[], requester: Address): Promise<bigint[]> {
    const out: bigint[] = [];
    for (const handle of handles) {
      out.push(await this.decryptHandle(handle, requester));
    }
    return out;
  }
}
*/

// INCO DISABLED: incoProvider singleton and helper functions
/*
let incoProvider: IncoEncryptProvider | null = null;

function buildIncoProviderFromEnv(): IncoEncryptProvider | null {
  const baseUrl = env("INCO_HTTP_BASE_URL");
  if (!baseUrl) return null;
  return new HttpIncoProvider({
    baseUrl,
    apiKey: env("INCO_HTTP_API_KEY") || undefined,
    encryptPath: env("INCO_HTTP_ENCRYPT_PATH") || undefined,
    decryptPath: env("INCO_HTTP_DECRYPT_PATH") || undefined,
  });
}

function getIncoProvider(): IncoEncryptProvider {
  if (incoProvider) return incoProvider;
  const fromEnv = buildIncoProviderFromEnv();
  if (fromEnv) {
    incoProvider = fromEnv;
    return fromEnv;
  }
  throw new BaseChainServiceError(
    "INCO_PROVIDER_NOT_CONFIGURED",
    "Inco provider not configured. Use setIncoProvider(...) or INCO_HTTP_BASE_URL env.",
  );
}

export function setIncoProvider(provider: IncoEncryptProvider): void {
  incoProvider = provider;
}

export function createHttpIncoProvider(config: IncoHttpProviderConfig): IncoEncryptProvider {
  return new HttpIncoProvider(config);
}
*/

export class BasePokerOnchainAdapter {
  readonly config: BaseRuntimeConfig;
  readonly provider: JsonRpcProvider;
  readonly signer?: Wallet;
  readonly pokerGameAddress: Address;
  readonly pokerTokenAddress?: Address;
  readonly pokerAbi: any[];
  readonly pokerInterface: Interface;
  readonly pokerRead: Contract;
  readonly pokerWrite?: Contract;

  constructor(config: BaseRuntimeConfig = getBaseRuntimeConfig()) {
    this.config = config;

    if (!config.rpcUrl) {
      throw new BaseChainServiceError(
        "MISSING_RPC_URL",
        "Missing BASE_RPC_URL or BASE_SEPOLIA_RPC_URL",
      );
    }
    if (!config.pokerGameAddress || !isAddress(config.pokerGameAddress)) {
      throw new BaseChainServiceError(
        "MISSING_GAME_ADDRESS",
        "Missing or invalid PokerGame address",
      );
    }

    this.pokerGameAddress = getAddress(config.pokerGameAddress) as Address;
    this.pokerTokenAddress =
      config.pokerTokenAddress && isAddress(config.pokerTokenAddress)
        ? (getAddress(config.pokerTokenAddress) as Address)
        : undefined;

    this.provider = new JsonRpcProvider(config.rpcUrl, config.chainId);

    // Backend signer is now optional - on-chain transactions should be performed from frontend
    const pk = normalizePrivateKey(config.backendPrivateKey);
    this.signer = pk ? new Wallet(pk, this.provider) : undefined;

    this.pokerAbi = loadPokerGameAbi();
    this.pokerInterface = new Interface(this.pokerAbi);
    this.pokerRead = new Contract(
      this.pokerGameAddress,
      this.pokerAbi,
      this.provider,
    );
    this.pokerWrite = this.signer
      ? new Contract(this.pokerGameAddress, this.pokerAbi, this.signer)
      : undefined;
  }

  private requireSigner(): Wallet {
    if (!this.signer || !this.pokerWrite) {
      throw new BaseChainServiceError(
        "MISSING_SIGNER",
        "Backend signer not configured. On-chain transactions should be performed from frontend.",
      );
    }
    return this.signer;
  }

  private async waitTx(tx: any): Promise<BaseWriteResult> {
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) {
      throw new BaseChainServiceError(
        "TX_REVERTED",
        `Transaction reverted: ${tx.hash}`,
        {
          hash: tx.hash,
          receipt,
        },
      );
    }

    return {
      txHash: tx.hash as Hex,
      blockNumber: receipt.blockNumber
        ? BigInt(receipt.blockNumber)
        : undefined,
      gasUsed: receipt.gasUsed ? BigInt(receipt.gasUsed.toString()) : undefined,
      receipt,
    };
  }

  private async write(
    functionName: string,
    args: unknown[],
    value?: bigint,
  ): Promise<BaseWriteResult> {
    this.requireSigner();
    try {
      const overrides = value !== undefined ? { value } : {};
      const tx = await (this.pokerWrite as any)[functionName](
        ...args,
        overrides,
      );
      return this.waitTx(tx);
    } catch (error: any) {
      throw new BaseChainServiceError(
        "CONTRACT_WRITE_FAILED",
        `Failed calling ${functionName}: ${error?.shortMessage || error?.reason || error?.message || "unknown error"}`,
        error,
      );
    }
  }

  async createRoom(args: CreateRoomArgs): Promise<CreateRoomResult> {
    const tx = await this.write("createRoom", [
      args.buyInMin,
      args.buyInMax,
      args.smallBlind,
      args.maxPlayers,
      args.creatorBuyIn,
    ]);

    let roomId: Hex | undefined;
    const receipt: any = tx.receipt;
    for (const log of receipt.logs || []) {
      if (
        !log?.topics ||
        String(log.address).toLowerCase() !==
          this.pokerGameAddress.toLowerCase()
      ) {
        continue;
      }
      try {
        const parsed = this.pokerInterface.parseLog(log);
        if (parsed?.name === "RoomCreated") {
          roomId = parsed.args.roomId as Hex;
          break;
        }
      } catch {
        // ignore unrelated logs
      }
    }

    return { ...tx, roomId };
  }

  async joinRoom(args: JoinRoomArgs): Promise<BaseWriteResult> {
    return this.write("joinRoom", [args.roomId, args.seatIndex, args.buyIn]);
  }

  async startGame(args: StartGameArgs): Promise<BaseWriteResult> {
    return this.write("startGame", [args.roomId]);
  }

  async processCardsBatch(
    args: ProcessCardsBatchArgs,
  ): Promise<BaseWriteResult> {
    return this.write(
      "processCardsBatch",
      [args.roomId, args.batchIndex, args.card0, args.card1],
      args.feeWei,
    );
  }

  async processAllCards(args: ProcessAllCardsArgs): Promise<BaseWriteResult> {
    if (args.cards.length !== 15) {
      throw new BaseChainServiceError(
        "INVALID_CARDS_LENGTH",
        "processAllCards requires exactly 15 ciphertexts",
      );
    }
    return this.write(
      "processAllCards",
      [args.roomId, args.cards],
      args.feeWei,
    );
  }

  // INCO DISABLED: encryptCardValue method
  /*
  async encryptCardValue(value: number | bigint, context?: IncoEncryptContext): Promise<Hex> {
    const provider = getIncoProvider();
    return provider.encryptU256(normalizeCardValue(value), context);
  }
  */

  // INCO DISABLED: encryptCardValues method
  /*
  async encryptCardValues(
    values: Array<number | bigint>,
    context?: IncoEncryptContext,
  ): Promise<Hex[]> {
    if (values.length !== 15) {
      throw new BaseChainServiceError(
        "INVALID_CARDS_LENGTH",
        "Expected exactly 15 plain card values for poker flow",
      );
    }

    const normalized = values.map(normalizeCardValue);
    const provider = getIncoProvider();
    if (provider.encryptManyU256) {
      return provider.encryptManyU256(normalized, context);
    }

    const out: Hex[] = [];
    for (let i = 0; i < normalized.length; i++) {
      out.push(
        await provider.encryptU256(normalized[i], {
          ...context,
          slot: i,
        }),
      );
    }
    return out;
  }
  */

  // INCO DISABLED: processAllCardsFromValues method
  /*
  async processAllCardsFromValues(args: ProcessAllCardsFromValuesArgs): Promise<BaseWriteResult> {
    const cards = await this.encryptCardValues(args.values, { roomId: args.roomId });
    return this.processAllCards({
      roomId: args.roomId,
      cards,
      feeWei: args.feeWei,
    });
  }
  */

  // INCO DISABLED: processCardsBatchFromValues method
  /*
  async processCardsBatchFromValues(
    args: ProcessCardsBatchFromValuesArgs,
  ): Promise<BaseWriteResult> {
    if (args.batchIndex < 0 || args.batchIndex > 7) {
      throw new BaseChainServiceError("INVALID_BATCH_INDEX", "batchIndex must be in range [0, 7]");
    }
    if (args.values.length !== 15) {
      throw new BaseChainServiceError(
        "INVALID_CARDS_LENGTH",
        "Expected exactly 15 plain card values for poker flow",
      );
    }

    const all = await this.encryptCardValues(args.values, { roomId: args.roomId });
    const idx0 = args.batchIndex * 2;
    const idx1 = idx0 + 1;
    return this.processCardsBatch({
      roomId: args.roomId,
      batchIndex: args.batchIndex,
      card0: all[idx0],
      card1: idx1 < 15 ? all[idx1] : all[0],
      feeWei: args.feeWei,
    });
  }
  */

  // INCO DISABLED: decryptHandle method
  /*
  async decryptHandle(handle: string, requester: Address): Promise<bigint> {
    const provider = getIncoProvider();
    if (!provider.decryptHandle) {
      throw new BaseChainServiceError(
        "INCO_DECRYPT_NOT_IMPLEMENTED",
        "Configured Inco provider does not implement decryptHandle",
      );
    }
    return provider.decryptHandle(handle, requester);
  }
  */

  // INCO DISABLED: decryptHandles method
  /*
  async decryptHandles(handles: string[], requester: Address): Promise<bigint[]> {
    const provider = getIncoProvider();
    if (provider.decryptHandles) {
      return provider.decryptHandles(handles, requester);
    }
    if (!provider.decryptHandle) {
      throw new BaseChainServiceError(
        "INCO_DECRYPT_NOT_IMPLEMENTED",
        "Configured Inco provider does not implement decryptHandle(s)",
      );
    }

    const out: bigint[] = [];
    for (const handle of handles) {
      out.push(await provider.decryptHandle(handle, requester));
    }
    return out;
  }
  */

  async allowPlayersHoleCards(
    args: AllowPlayersHoleCardsArgs,
  ): Promise<BaseWriteResult> {
    return this.write("allowPlayersHoleCards", [args.roomId, args.maxSeats]);
  }

  async revealCommunity(args: RevealCommunityArgs): Promise<BaseWriteResult> {
    return this.write("revealCommunity", [args.roomId]);
  }

  async allowHoleCardsAndCommunity(
    args: AllowPlayersHoleCardsArgs,
  ): Promise<BaseWriteResult> {
    return this.write("allowHoleCardsAndCommunity", [
      args.roomId,
      args.maxSeats,
    ]);
  }

  async settleGame(args: SettleGameArgs): Promise<BaseWriteResult> {
    return this.write("settleGame", [args.roomId, args.winnerSeat]);
  }

  async closeRoom(args: CloseRoomArgs): Promise<BaseWriteResult> {
    return this.write("closeRoom", [args.roomId]);
  }

  async setBackend(address: Address): Promise<BaseWriteResult> {
    if (!isAddress(address)) {
      throw new BaseChainServiceError(
        "INVALID_ADDRESS",
        "Invalid backend address",
        { address },
      );
    }
    return this.write("setBackend", [address]);
  }

  async getRoom(roomId: Hex) {
    return this.pokerRead.rooms(roomId);
  }

  async getCardState(roomId: Hex) {
    return this.pokerRead.getCardState(roomId);
  }

  async getActiveRooms() {
    return this.pokerRead.getActiveRooms();
  }

  async getPlayerRooms(player: Address) {
    return this.pokerRead.getPlayerRooms(player);
  }

  async getSeat(roomId: Hex, seatIndex: number) {
    return this.pokerRead.getSeat(roomId, seatIndex);
  }

  async getEstimatedProcessCardsFee(
    roomId: Hex,
  ): Promise<{ ops: bigint; fee: bigint }> {
    const [ops, fee] = await this.pokerRead.estimateProcessCardsFee(roomId);
    return { ops: BigInt(ops.toString()), fee: BigInt(fee.toString()) };
  }

  async getHoleCards(roomId: Hex, seatIndex: number) {
    return this.pokerRead.getHoleCards(roomId, seatIndex);
  }

  async getCommunityCard(roomId: Hex, index: number) {
    return this.pokerRead.getCommunityCard(roomId, index);
  }

  async approveToken(args: ApproveTokenArgs): Promise<BaseWriteResult> {
    const signer = this.requireSigner();
    if (!this.pokerTokenAddress) {
      throw new BaseChainServiceError(
        "MISSING_TOKEN_ADDRESS",
        "Missing BASE_POKER_TOKEN or POKER_TOKEN_ADDRESS",
      );
    }

    const token = new Contract(this.pokerTokenAddress, erc20Abi, signer);
    const tx = await token.approve(args.spender, args.amount);
    return this.waitTx(tx);
  }

  async getTokenAllowance(owner: Address, spender: Address): Promise<bigint> {
    if (!this.pokerTokenAddress) {
      throw new BaseChainServiceError(
        "MISSING_TOKEN_ADDRESS",
        "Missing BASE_POKER_TOKEN or POKER_TOKEN_ADDRESS",
      );
    }

    const token = new Contract(this.pokerTokenAddress, erc20Abi, this.provider);
    const value = await token.allowance(owner, spender);
    return BigInt(value.toString());
  }

  async ensureTokenAllowance(
    requiredAmount: bigint,
  ): Promise<BaseWriteResult | null> {
    const signer = this.requireSigner();
    const owner = (await signer.getAddress()) as Address;
    const current = await this.getTokenAllowance(owner, this.pokerGameAddress);
    if (current >= requiredAmount) return null;
    return this.approveToken({
      spender: this.pokerGameAddress,
      amount: requiredAmount,
    });
  }
}

let singleton: BasePokerOnchainAdapter | null = null;

export function getBaseOnchainAdapter(): BasePokerOnchainAdapter {
  singleton ??= new BasePokerOnchainAdapter();
  return singleton;
}

// Backward-compatible function exports for upcoming route wiring.
export async function createRoomOnBase(
  args: CreateRoomArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().createRoom(args);
}

export async function joinRoomOnBase(
  args: JoinRoomArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().joinRoom(args);
}

export async function startGameOnBase(
  args: StartGameArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().startGame(args);
}

export async function processAllCardsOnBase(
  args: ProcessAllCardsArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().processAllCards(args);
}

export async function processCardsBatchOnBase(
  args: ProcessCardsBatchArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().processCardsBatch(args);
}

// INCO DISABLED: Export functions that use inco encryption
/*
export async function processAllCardsFromValuesOnBase(
  args: ProcessAllCardsFromValuesArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().processAllCardsFromValues(args);
}

export async function processCardsBatchFromValuesOnBase(
  args: ProcessCardsBatchFromValuesArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().processCardsBatchFromValues(args);
}
*/

export async function allowPlayersHoleCardsOnBase(
  args: AllowPlayersHoleCardsArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().allowPlayersHoleCards(args);
}

export async function revealCommunityOnBase(
  args: RevealCommunityArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().revealCommunity(args);
}

export async function allowHoleCardsAndCommunityOnBase(
  args: AllowPlayersHoleCardsArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().allowHoleCardsAndCommunity(args);
}

export async function settleGameOnBase(
  args: SettleGameArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().settleGame(args);
}

export async function closeRoomOnBase(
  args: CloseRoomArgs,
): Promise<BaseTxResult> {
  return getBaseOnchainAdapter().closeRoom(args);
}

export async function getRoomOnBase(roomId: Hex) {
  return getBaseOnchainAdapter().getRoom(roomId);
}

export async function getCardStateOnBase(roomId: Hex) {
  return getBaseOnchainAdapter().getCardState(roomId);
}

export async function getActiveRoomsOnBase() {
  return getBaseOnchainAdapter().getActiveRooms();
}

export async function getPlayerRoomsOnBase(player: Address) {
  return getBaseOnchainAdapter().getPlayerRooms(player);
}

// INCO DISABLED: Inco encryption export functions
/*
export async function encryptCardValueOnBase(
  value: number | bigint,
  context?: IncoEncryptContext,
): Promise<Hex> {
  return getBaseOnchainAdapter().encryptCardValue(value, context);
}

export async function encryptCardValuesOnBase(
  values: Array<number | bigint>,
  context?: IncoEncryptContext,
): Promise<Hex[]> {
  return getBaseOnchainAdapter().encryptCardValues(values, context);
}

export async function decryptHandleOnBase(handle: string, requester: Address): Promise<bigint> {
  return getBaseOnchainAdapter().decryptHandle(handle, requester);
}

export async function decryptHandlesOnBase(
  handles: string[],
  requester: Address,
): Promise<bigint[]> {
  return getBaseOnchainAdapter().decryptHandles(handles, requester);
}
*/

export async function healthCheckBaseAdapter() {
  const adapter = getBaseOnchainAdapter();
  const [network, latestBlock] = await Promise.all([
    adapter.provider.getNetwork(),
    adapter.provider.getBlockNumber(),
  ]);

  return {
    chainId: Number(network.chainId),
    latestBlock,
    pokerGameAddress: adapter.pokerGameAddress,
    hasSigner: Boolean(adapter.signer),
    signerAddress: adapter.signer
      ? await adapter.signer.getAddress()
      : undefined,
    // INCO DISABLED: hasIncoProvider check
    hasIncoProvider: false, // Boolean(incoProvider || env("INCO_HTTP_BASE_URL")),
  };
}

export function toWei(amount: string): bigint {
  return parseEther(amount);
}
