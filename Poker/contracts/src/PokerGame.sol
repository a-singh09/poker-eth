// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import {euint256, e, inco} from "@inco/lightning/src/Lib.sol";
import {ePreview, elist} from "@inco/lightning-preview/src/Preview.Lib.sol";

/**
 * @title PokerGame
 * @dev Base V1: minimal on-chain room lifecycle, card permissions, and settlement.
 * All betting rounds and hand evaluation are handled off-chain by backend.
 */
contract PokerGame is Ownable, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    // ============ ERRORS ============
    error InvalidAddress();
    error InvalidBuyInRange();
    error InvalidBuyIn();
    error InvalidSmallBlind();
    error InvalidMaxPlayers();
    error RoomDoesNotExist();
    error RoomAlreadyExists();
    error NotAuthorizedBackend();
    error NotAuthorized();
    error InvalidRoomState();
    error NeedMorePlayers();
    error AlreadyJoined();
    error NotJoined();
    error InvalidSeat();
    error SeatTaken();
    error CardsAlreadyProcessed();
    error CardsNotProcessed();
    error InvalidBatch();
    error CardAlreadySet();
    error InsufficientFee();
    error PlayersAlreadyAllowed();
    error InvalidSeatLimit();
    error WinnerNotActive();
    error EmptyPot();
    error PotNotZero();
    error RakeTooHigh();

    // ============ CONSTANTS ============
    uint8 public constant MIN_PLAYERS = 2;
    uint8 public constant MAX_PLAYERS = 5;

    // ============ TYPES ============
    enum GameState {
        WAITING,
        ACTIVE,
        FINISHED,
        CANCELLED
    }

    struct Seat {
        address player;
        uint256 chips;
        bool isActive;
        euint256 holeCard1;
        euint256 holeCard2;
    }

    struct CardState {
        euint256[10] dealCards;
        euint256[5] communityCards;
        uint8[5] seatOrder; // Active seats in deterministic order
        uint256 shuffleSeed;
        uint8 cardsSubmitted;
        uint8 activeSeatCount;
        uint16 submittedMask;
        bool seatOrderSet;
        bool cardsProcessed;
        bool holeCardsAssigned;
        bool playersAllowed;
    }

    struct Room {
        bytes32 roomId;
        address creator;
        uint256 buyInMin;
        uint256 buyInMax;
        uint256 smallBlind;
        uint256 bigBlind;
        uint256 pot;
        uint8 maxPlayers;
        uint8 playerCount;
        GameState state;
        address winner;
        uint256 createdAt;
        uint256 finishedAt;
        mapping(uint8 => Seat) seats;
        mapping(address => uint8) playerSeat;
        mapping(address => bool) hasJoined;
    }

    // ============ STATE ============
    IERC20 public immutable token;
    address public backend;
    address public treasury;

    uint256 public rakeFee = 500; // 5%
    uint256 public totalRakeCollected;
    uint256 public roomNonce;

    mapping(bytes32 => Room) public rooms;
    mapping(bytes32 => CardState) public cardStates;
    mapping(address => bytes32[]) public playerRooms;
    bytes32[] public activeRoomIds;

    // ============ EVENTS ============
    event BackendUpdated(address indexed newBackend);
    event RoomCreated(
        bytes32 indexed roomId,
        address indexed creator,
        uint256 buyInMin,
        uint256 buyInMax,
        uint256 smallBlind,
        uint256 bigBlind,
        uint8 maxPlayers,
        uint256 creatorBuyIn
    );
    event PlayerJoined(
        bytes32 indexed roomId,
        address indexed player,
        uint8 seatIndex,
        uint256 buyIn
    );
    event PlayerLeft(
        bytes32 indexed roomId,
        address indexed player,
        uint256 refund
    );
    event GameStarted(bytes32 indexed roomId, uint256 pot, uint8 playerCount);
    event CardsDealt(bytes32 indexed roomId, uint8 playerCount);
    event HandRevealed(bytes32 indexed roomId, address indexed player);
    event WinnerDeclared(
        bytes32 indexed roomId,
        address indexed winner,
        uint256 payout,
        uint256 rake
    );
    event RoomClosed(bytes32 indexed roomId);
    event RakeFeeUpdated(uint256 newRakeFee);
    event TreasuryUpdated(address indexed newTreasury);

    // ============ MODIFIERS ============
    modifier roomExists(bytes32 roomId) {
        if (rooms[roomId].creator == address(0)) revert RoomDoesNotExist();
        _;
    }

    modifier onlyBackend() {
        if (msg.sender != backend && msg.sender != owner()) {
            revert NotAuthorizedBackend();
        }
        _;
    }

    // ============ CONSTRUCTOR ============
    constructor(
        address token_,
        address treasury_
    ) Ownable(msg.sender) {
        if (token_ == address(0) || treasury_ == address(0)) {
            revert InvalidAddress();
        }
        token = IERC20(token_);
        treasury = treasury_;
        backend = msg.sender;
    }

    // ============ ROOM MANAGEMENT ============
    function createRoom(
        uint256 buyInMin,
        uint256 buyInMax,
        uint256 smallBlind,
        uint8 maxPlayers,
        uint256 creatorBuyIn
    ) external nonReentrant whenNotPaused returns (bytes32 roomId) {
        if (buyInMin == 0 || buyInMax < buyInMin) revert InvalidBuyInRange();
        if (smallBlind == 0) revert InvalidSmallBlind();
        if (maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) revert InvalidMaxPlayers();
        if (creatorBuyIn < buyInMin || creatorBuyIn > buyInMax) revert InvalidBuyIn();

        roomNonce++;
        roomId = keccak256(abi.encodePacked(address(this), block.chainid, roomNonce));
        if (rooms[roomId].creator != address(0)) revert RoomAlreadyExists();

        Room storage room = rooms[roomId];
        room.roomId = roomId;
        room.creator = msg.sender;
        room.buyInMin = buyInMin;
        room.buyInMax = buyInMax;
        room.smallBlind = smallBlind;
        room.bigBlind = smallBlind * 2;
        room.maxPlayers = maxPlayers;
        room.playerCount = 1;
        room.pot = creatorBuyIn;
        room.state = GameState.WAITING;
        room.createdAt = block.timestamp;

        // Auto-join creator at seat 0.
        Seat storage creatorSeat = room.seats[0];
        creatorSeat.player = msg.sender;
        creatorSeat.chips = creatorBuyIn;
        creatorSeat.isActive = true;
        room.playerSeat[msg.sender] = 0;
        room.hasJoined[msg.sender] = true;

        activeRoomIds.push(roomId);
        playerRooms[msg.sender].push(roomId);

        token.safeTransferFrom(msg.sender, address(this), creatorBuyIn);

        emit RoomCreated(
            roomId,
            msg.sender,
            buyInMin,
            buyInMax,
            smallBlind,
            room.bigBlind,
            maxPlayers,
            creatorBuyIn
        );
        emit PlayerJoined(roomId, msg.sender, 0, creatorBuyIn);
    }

    function joinRoom(
        bytes32 roomId,
        uint8 seatIndex,
        uint256 buyIn
    ) external nonReentrant whenNotPaused roomExists(roomId) {
        Room storage room = rooms[roomId];
        if (room.state != GameState.WAITING) revert InvalidRoomState();
        if (room.hasJoined[msg.sender]) revert AlreadyJoined();
        if (seatIndex >= room.maxPlayers) revert InvalidSeat();
        if (room.seats[seatIndex].player != address(0)) revert SeatTaken();
        if (buyIn < room.buyInMin || buyIn > room.buyInMax) revert InvalidBuyIn();

        Seat storage seat = room.seats[seatIndex];
        seat.player = msg.sender;
        seat.chips = buyIn;
        seat.isActive = true;

        room.playerSeat[msg.sender] = seatIndex;
        room.hasJoined[msg.sender] = true;
        room.playerCount++;
        room.pot += buyIn;
        playerRooms[msg.sender].push(roomId);

        token.safeTransferFrom(msg.sender, address(this), buyIn);

        emit PlayerJoined(roomId, msg.sender, seatIndex, buyIn);
    }

    function leaveRoom(
        bytes32 roomId
    ) external nonReentrant roomExists(roomId) {
        Room storage room = rooms[roomId];
        if (!room.hasJoined[msg.sender]) revert NotJoined();
        if (room.state != GameState.WAITING) revert InvalidRoomState();

        uint8 seatIndex = room.playerSeat[msg.sender];
        Seat storage seat = room.seats[seatIndex];
        uint256 refund = seat.chips;
        if (refund == 0) revert InvalidBuyIn();

        seat.player = address(0);
        seat.chips = 0;
        seat.isActive = false;
        room.hasJoined[msg.sender] = false;
        delete room.playerSeat[msg.sender];

        room.playerCount--;
        room.pot -= refund;
        _removePlayerRoom(msg.sender, roomId);

        token.safeTransfer(msg.sender, refund);
        emit PlayerLeft(roomId, msg.sender, refund);

        if (room.playerCount == 0) {
            room.state = GameState.CANCELLED;
            room.finishedAt = block.timestamp;
            _removeFromActiveRooms(roomId);
        }
    }

    // ============ GAME FLOW ============
    function startGame(
        bytes32 roomId
    ) external nonReentrant onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        CardState storage cs = cardStates[roomId];

        if (room.state != GameState.WAITING) revert InvalidRoomState();
        if (room.playerCount < MIN_PLAYERS) revert NeedMorePlayers();

        room.state = GameState.ACTIVE;
        _captureSeatOrder(roomId, room, cs);

        if (cs.cardsProcessed && !cs.holeCardsAssigned) {
            _assignHoleCards(roomId, room, cs);
        }

        emit GameStarted(roomId, room.pot, room.playerCount);
    }


    function processAllCards(
        bytes32 roomId,
        bytes[15] calldata cards
    ) external payable nonReentrant onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        CardState storage cs = cardStates[roomId];

        if (room.state != GameState.WAITING && room.state != GameState.ACTIVE) {
            revert InvalidRoomState();
        }
        if (cs.cardsProcessed || cs.cardsSubmitted != 0) revert CardsAlreadyProcessed();

        if (cs.shuffleSeed == 0) {
            cs.shuffleSeed = uint256(blockhash(block.number - 1));
        }

        uint256 feePerOp = _currentIncoFee();
        if (feePerOp > 0 && msg.value < feePerOp * 15) {
            revert InsufficientFee();
        }

        for (uint8 i = 0; i < 15; i++) {
            _storeCard(roomId, i, cards[i]);
        }

        _finalizeCards(roomId, room, cs);
    }

    /**
     * @dev V2 spike: perform a partial on-chain shuffle and deal first 15 cards.
     * This removes backend ciphertext submission from the dealing step and uses 15 random draws.
     *
     * NOTE: randomness here is pseudo-random (block-derived) and intended only
     * for architecture/gas experimentation in this version.
     */
    function processOnchainShuffleDeal(
        bytes32 roomId
    ) external payable nonReentrant onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        CardState storage cs = cardStates[roomId];

        if (room.state != GameState.ACTIVE) revert InvalidRoomState();
        if (cs.cardsProcessed || cs.cardsSubmitted != 0) revert CardsAlreadyProcessed();

        uint8[52] memory deck;
        for (uint8 i = 0; i < 52; i++) {
            deck[i] = i;
        }

        uint256 feePerOp = _currentIncoFee();
        uint256 randOps = 15;
        if (feePerOp > 0 && msg.value < feePerOp * randOps) {
            revert InsufficientFee();
        }
        // Partial Fisher-Yates: randomize only the first 15 positions we deal.
        // NOTE: Inco returns encrypted values (handles), so we cannot branch on
        // plaintext randomness directly in Solidity. We derive swap offsets from
        // the Inco random handle itself and avoid blockhash-based entropy mixing.
        for (uint256 i = 0; i < randOps; i++) {
            uint256 remaining = 52 - i;
            euint256 r = e.randBounded(remaining);
            uint256 offset = uint256(euint256.unwrap(r)) % remaining;
            uint256 j = i + offset;
            uint8 tmp2 = deck[i];
            deck[i] = deck[j];
            deck[j] = tmp2;
        }

        cs.shuffleSeed = uint256(blockhash(block.number - 1));

        for (uint8 k = 0; k < 15; k++) {
            euint256 encCard = e.asEuint256(uint256(deck[k]));
            if (k < 10) {
                cs.dealCards[k] = encCard;
            } else {
                cs.communityCards[k - 10] = encCard;
            }
        }

        cs.submittedMask = uint16((1 << 15) - 1);
        cs.cardsSubmitted = 15;

        _finalizeCards(roomId, room, cs);
    }

    /**
     * @dev EList path: generate shuffled deck via Inco preview list primitives and
     * deal first 15 encrypted cards (10 hole slots + 5 community).
     */
    function processOnchainShuffleDealEList(
        bytes32 roomId
    ) external payable nonReentrant onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        CardState storage cs = cardStates[roomId];

        if (room.state != GameState.ACTIVE) revert InvalidRoomState();
        if (cs.cardsProcessed || cs.cardsSubmitted != 0) revert CardsAlreadyProcessed();

        uint256 feePerOp = _currentIncoFee();
        if (feePerOp > 0 && msg.value < feePerOp) {
            revert InsufficientFee();
        }

        elist shuffledDeck = ePreview.shuffledRange(0, 52);

        // Allow contract/backend access to list handle for downstream get operations.
        inco.allow(elist.unwrap(shuffledDeck), address(this));
        inco.allow(elist.unwrap(shuffledDeck), backend);

        for (uint8 k = 0; k < 15; k++) {
            euint256 encCard = ePreview.getEuint256(shuffledDeck, k);
            if (k < 10) {
                cs.dealCards[k] = encCard;
            } else {
                cs.communityCards[k - 10] = encCard;
            }
        }

        cs.shuffleSeed = uint256(blockhash(block.number - 1));
        cs.submittedMask = uint16((1 << 15) - 1);
        cs.cardsSubmitted = 15;

        _finalizeCards(roomId, room, cs);
    }

    /**
     * @dev Allow backend to decrypt all community cards.
     */
    function revealCommunity(
        bytes32 roomId
    ) public onlyBackend roomExists(roomId) {
        CardState storage cs = cardStates[roomId];
        if (!cs.cardsProcessed) revert CardsNotProcessed();

        for (uint8 i = 0; i < 5; i++) {
            e.allow(cs.communityCards[i], backend);
        }
    }

    /**
     * @dev Allow each active player to decrypt own hole cards.
     */
    function allowPlayersHoleCards(
        bytes32 roomId,
        uint8 maxSeats
    ) public onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        CardState storage cs = cardStates[roomId];

        if (room.state != GameState.ACTIVE) revert InvalidRoomState();
        if (!cs.cardsProcessed) revert CardsNotProcessed();
        if (cs.playersAllowed) revert PlayersAlreadyAllowed();

        if (!cs.seatOrderSet) {
            _captureSeatOrder(roomId, room, cs);
        }
        if (!cs.holeCardsAssigned) {
            _assignHoleCards(roomId, room, cs);
        }

        uint8 limit = maxSeats;
        if (limit == 0 || limit > cs.activeSeatCount) {
            limit = cs.activeSeatCount;
        }
        if (limit != cs.activeSeatCount) revert InvalidSeatLimit();

        for (uint8 slot = 0; slot < limit; slot++) {
            uint8 seatIndex = cs.seatOrder[slot];
            Seat storage seat = room.seats[seatIndex];
            if (seat.isActive) {
                e.allow(seat.holeCard1, seat.player);
                e.allow(seat.holeCard2, seat.player);
                emit HandRevealed(roomId, seat.player);
            }
        }

        cs.playersAllowed = true;
    }

    function allowHoleCardsAndCommunity(
        bytes32 roomId,
        uint8 maxSeats
    ) external onlyBackend roomExists(roomId) {
        allowPlayersHoleCards(roomId, maxSeats);
        revealCommunity(roomId);
    }

    // ============ SETTLEMENT ============
    function settleGame(
        bytes32 roomId,
        uint8 winnerSeat
    ) external nonReentrant onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        if (room.state != GameState.ACTIVE) revert InvalidRoomState();
        if (winnerSeat >= room.maxPlayers) revert InvalidSeat();
        Seat storage winner = room.seats[winnerSeat];
        if (!winner.isActive) revert WinnerNotActive();

        uint256 pot = room.pot;
        if (pot == 0) revert EmptyPot();

        uint256 rake = (pot * rakeFee) / 10000;
        uint256 payout = pot - rake;

        room.pot = 0;
        room.winner = winner.player;
        room.state = GameState.FINISHED;
        room.finishedAt = block.timestamp;
        _removeFromActiveRooms(roomId);

        if (rake > 0) {
            token.safeTransfer(treasury, rake);
            totalRakeCollected += rake;
        }
        token.safeTransfer(room.winner, payout);

        emit WinnerDeclared(roomId, room.winner, payout, rake);
    }

    function closeRoom(
        bytes32 roomId
    ) external onlyBackend roomExists(roomId) {
        Room storage room = rooms[roomId];
        if (room.state != GameState.FINISHED && room.state != GameState.CANCELLED) {
            revert InvalidRoomState();
        }
        if (room.pot != 0) revert PotNotZero();

        for (uint8 i = 0; i < room.maxPlayers; i++) {
            address player = room.seats[i].player;
            if (player != address(0)) {
                _removePlayerRoom(player, roomId);
            }
        }

        _removeFromActiveRooms(roomId);
        delete cardStates[roomId];
        delete rooms[roomId];

        emit RoomClosed(roomId);
    }

    // ============ VIEWS ============
    function getSeat(
        bytes32 roomId,
        uint8 seatIndex
    )
        external
        view
        roomExists(roomId)
        returns (address player, uint256 chips, bool isActive)
    {
        Seat storage seat = rooms[roomId].seats[seatIndex];
        return (seat.player, seat.chips, seat.isActive);
    }

    function getPlayerRooms(
        address player
    ) external view returns (bytes32[] memory) {
        return playerRooms[player];
    }

    function getActiveRooms() external view returns (bytes32[] memory) {
        return activeRoomIds;
    }

    function getCardState(
        bytes32 roomId
    )
        external
        view
        roomExists(roomId)
        returns (
            uint256 shuffleSeed,
            uint8 cardsSubmitted,
            bool cardsProcessed,
            bool playersAllowed,
            bool holeCardsAssigned,
            uint8 activeSeatCount
        )
    {
        CardState storage cs = cardStates[roomId];
        return (
            cs.shuffleSeed,
            cs.cardsSubmitted,
            cs.cardsProcessed,
            cs.playersAllowed,
            cs.holeCardsAssigned,
            cs.activeSeatCount
        );
    }

    function estimateProcessCardsFee(
        bytes32 roomId
    ) external view roomExists(roomId) returns (uint256 ops, uint256 fee) {
        uint256 feePerOp = _currentIncoFee();
        return (15, feePerOp * 15);
    }

    function getHoleCards(
        bytes32 roomId,
        uint8 seatIndex
    ) external view roomExists(roomId) returns (euint256, euint256) {
        Seat storage seat = rooms[roomId].seats[seatIndex];
        return (seat.holeCard1, seat.holeCard2);
    }

    function getCommunityCard(
        bytes32 roomId,
        uint8 index
    ) external view roomExists(roomId) returns (euint256) {
        if (index >= 5) revert InvalidSeat();
        return cardStates[roomId].communityCards[index];
    }

    function getTotalRakeCollected() external view returns (uint256) {
        return totalRakeCollected;
    }

    // ============ ADMIN ============
    function setBackend(address newBackend) external onlyOwner {
        if (newBackend == address(0)) revert InvalidAddress();
        backend = newBackend;
        emit BackendUpdated(newBackend);
    }

    function updateRakeFee(uint256 newRakeFee) external onlyOwner {
        if (newRakeFee > 1000) revert RakeTooHigh(); // max 10%
        rakeFee = newRakeFee;
        emit RakeFeeUpdated(newRakeFee);
    }

    function updateTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert InvalidAddress();
        treasury = newTreasury;
        emit TreasuryUpdated(newTreasury);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function recoverTokens(address token_, uint256 amount) external onlyOwner {
        if (token_ == address(0)) revert InvalidAddress();
        IERC20(token_).safeTransfer(owner(), amount);
    }

    // ============ INTERNAL ============
    function _finalizeCards(
        bytes32 roomId,
        Room storage room,
        CardState storage cs
    ) internal {
        cs.cardsProcessed = true;
        if (room.state == GameState.ACTIVE) {
            if (!cs.seatOrderSet) {
                _captureSeatOrder(roomId, room, cs);
            }
            if (!cs.holeCardsAssigned) {
                _assignHoleCards(roomId, room, cs);
            }
        }
        emit CardsDealt(roomId, room.playerCount);
    }

    function _captureSeatOrder(
        bytes32,
        Room storage room,
        CardState storage cs
    ) internal {
        if (cs.seatOrderSet) return;

        uint8 count = 0;
        for (uint8 i = 0; i < room.maxPlayers; i++) {
            if (room.seats[i].isActive) {
                cs.seatOrder[count] = i;
                count++;
            }
        }

        cs.activeSeatCount = count;
        cs.seatOrderSet = true;
    }

    function _assignHoleCards(
        bytes32,
        Room storage room,
        CardState storage cs
    ) internal {
        if (!cs.cardsProcessed) revert CardsNotProcessed();
        if (!cs.seatOrderSet) revert InvalidRoomState();
        if (cs.holeCardsAssigned) return;

        for (uint8 slot = 0; slot < cs.activeSeatCount; slot++) {
            uint8 seatIndex = cs.seatOrder[slot];
            Seat storage seat = room.seats[seatIndex];
            if (!seat.isActive) continue;
            uint8 cardBase = slot * 2;
            seat.holeCard1 = cs.dealCards[cardBase];
            seat.holeCard2 = cs.dealCards[cardBase + 1];
        }

        cs.holeCardsAssigned = true;
    }

    function _storeCard(
        bytes32 roomId,
        uint8 index,
        bytes calldata ciphertext
    ) internal {
        CardState storage cs = cardStates[roomId];
        uint16 bit = uint16(1 << index);
        if (cs.submittedMask & bit != 0) revert CardAlreadySet();

        euint256 handle = e.newEuint256(ciphertext, backend);
        if (index < 10) {
            cs.dealCards[index] = handle;
        } else {
            cs.communityCards[index - 10] = handle;
        }

        cs.submittedMask |= bit;
        cs.cardsSubmitted += 1;
    }

    function _removeFromActiveRooms(bytes32 roomId) internal {
        for (uint256 i = 0; i < activeRoomIds.length; i++) {
            if (activeRoomIds[i] == roomId) {
                activeRoomIds[i] = activeRoomIds[activeRoomIds.length - 1];
                activeRoomIds.pop();
                break;
            }
        }
    }

    function _removePlayerRoom(address player, bytes32 roomId) internal {
        bytes32[] storage roomsForPlayer = playerRooms[player];
        for (uint256 i = 0; i < roomsForPlayer.length; i++) {
            if (roomsForPlayer[i] == roomId) {
                roomsForPlayer[i] = roomsForPlayer[roomsForPlayer.length - 1];
                roomsForPlayer.pop();
                break;
            }
        }
    }

    function _currentIncoFee() internal pure returns (uint256) {
        uint256 feePerOp = 0;
        try inco.getFee() returns (uint256 feeValue) {
            feePerOp = feeValue;
        } catch {
            feePerOp = 0;
        }
        return feePerOp;
    }
}
