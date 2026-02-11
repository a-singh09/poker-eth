# PokerGame Contract Guide

This document explains how `PokerGame.sol` works in the current Base V1 model.

File: `Poker/contracts/src/PokerGame.sol`

## 1. What This Contract Does

`PokerGame` is a minimal on-chain poker coordinator for one-hand rooms:
- Room creation/join/leave
- Escrow of ERC20 chips (buy-ins)
- Start game
- Deal encrypted cards (backend provided or on-chain shuffle)
- Grant decryption permissions via Inco handles
- Settle winner and rake
- Close room

What is intentionally off-chain:
- Betting rounds and action logic
- Hand evaluation and winner determination logic

## 2. Core Configuration

- `MIN_PLAYERS = 2`
- `MAX_PLAYERS = 5`
- Game token is ERC20 (`token`)
- Backend role (`backend`) controls game flow functions
- Treasury receives rake
- Default rake is `500` basis points (`5%`)

## 3. Room Lifecycle

State machine (`GameState`):
- `WAITING` -> room open for joins/leaves
- `ACTIVE` -> game started, cards can be processed
- `FINISHED` -> settled
- `CANCELLED` -> room emptied before start

Typical flow:
1. `createRoom(...)` (creator auto-joins seat 0 and escrows buy-in)
2. Players call `joinRoom(...)`
3. Backend calls `startGame(roomId)`
4. Cards are processed with one of:
- `processAllCards(roomId, cards)` (backend ciphertext input)
- `processOnchainShuffleDeal(roomId)` (on-chain shuffle path)
5. Backend grants decryption access:
- `allowPlayersHoleCards(roomId, maxSeats)`
- `revealCommunity(roomId)`
- or combined `allowHoleCardsAndCommunity(roomId, maxSeats)`
6. Backend settles winner:
- `settleGame(roomId, winnerSeat)`
7. Optional cleanup:
- `closeRoom(roomId)`

## 4. Room APIs

### `createRoom(buyInMin, buyInMax, smallBlind, maxPlayers, creatorBuyIn)`
- Validates buy-in range and player limits.
- Generates room id using nonce + chain context.
- Auto-joins creator at seat 0.
- Transfers `creatorBuyIn` from creator to contract.

### `joinRoom(roomId, seatIndex, buyIn)`
- Only in `WAITING`.
- Seat must be free and in-range.
- Escrows `buyIn` into contract.

### `leaveRoom(roomId)`
- Only in `WAITING`.
- Refunds exactly player seat chips.
- If last player leaves, room becomes `CANCELLED`.

### `startGame(roomId)`
- Backend/owner only.
- Requires at least 2 players.
- Moves room to `ACTIVE` and captures deterministic seat order.

## 5. Card Processing Paths

There are two ways to set cards.

### A) Backend-provided ciphertexts: `processAllCards(roomId, bytes[15] cards)`
- Expects 15 ciphertexts total:
- 10 hole-card slots (max 5 players x 2)
- 5 community cards
- Requires Inco fee budget for 15 operations.
- Stores handles and finalizes card state.

### B) On-chain shuffle: `processOnchainShuffleDeal(roomId)`
- Builds deck indices `0..51`.
- Uses partial Fisher-Yates for 15 dealt positions.
- Calls `e.randBounded(...)` 15 times.
- Converts selected indices to encrypted handles with `e.asEuint256(...)`.
- Stores 10 hole + 5 community handles.

Important note:
- Shuffle operates on plaintext deck indices in memory.
- Stored/dealt cards are encrypted handles (`euint256`).

## 6. Decryption Permissions

Card values are encrypted handles; players/backend need explicit permission.

### `allowPlayersHoleCards(roomId, maxSeats)`
- Grants each active player access to own 2 hole cards.
- One-time per hand via `playersAllowed` guard.

### `revealCommunity(roomId)`
- Grants backend access to all 5 community cards.

### `allowHoleCardsAndCommunity(roomId, maxSeats)`
- Convenience wrapper to call both.

## 7. Settlement

### `settleGame(roomId, winnerSeat)`
- Backend/owner only.
- Requires `ACTIVE` and valid active winner seat.
- Uses full room pot:
- `rake = pot * rakeFee / 10000`
- `payout = pot - rake`
- Transfers rake to treasury and payout to winner.
- Sets `pot=0`, `winner`, `finishedAt`, state `FINISHED`.
- Removes room from active list.

### `closeRoom(roomId)`
- Backend/owner only.
- Requires room `FINISHED` or `CANCELLED` and `pot == 0`.
- Removes room references from player room lists.
- Deletes room + card state storage.

## 8. Read APIs

Useful reads for backend/frontend:
- `getSeat(roomId, seatIndex)`
- `getPlayerRooms(player)`
- `getActiveRooms()`
- `getCardState(roomId)`
- `estimateProcessCardsFee(cardCount)`
- `getHoleCards(roomId, seatIndex)`
- `getCommunityCard(roomId, cardIndex)`
- `getTotalRakeCollected()`

## 9. Admin APIs

Owner-only:
- `setBackend(newBackend)`
- `updateRakeFee(newRakeFee)` (max 10%)
- `updateTreasury(newTreasury)`
- `pause()` / `unpause()`
- `recoverTokens(token, amount)`

## 10. Security/Operational Notes

- Uses `SafeERC20` for transfers.
- Uses `nonReentrant` on custody-changing paths.
- Uses `Pausable` for room entry and game start/deal flow.
- Keep backend key secure: backend can start/deal/settle.
- For production fairness, consider migrating shuffle path to stronger verifiable randomness/list primitives and benchmark gas.

## 11. Integration Checklist

Backend should:
1. Set `backend` once after deploy.
2. Ensure players approved token spend before join/create.
3. Decide card path per room (`processAllCards` vs `processOnchainShuffleDeal`).
4. Pay enough Inco fee for card operations.
5. Run permission calls before reading/decrypting handles.
6. Settle and close rooms cleanly.
