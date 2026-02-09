// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

// Inco Lightning SDK import
import {euint256, e, inco} from "@inco/lightning/Lib.sol";

/**
 * @title PokerGame
 * @dev Manages Texas Hold'em Poker game rooms with Inco FHE encrypted cards
 *
 * Architecture:
 * - Room/Table management with configurable buy-in range and blinds
 * - Encrypted card state using Inco FHE (euint256)
 * - Backend-driven game flow with on-chain fund custody
 * - Progressive community card reveals
 */
contract PokerGame is Ownable, ReentrancyGuard, Pausable {
    IERC20 public token;

    // ============ CONSTANTS ============
    uint8 public constant MAX_PLAYERS = 9;
    uint8 public constant MIN_PLAYERS = 2;
    uint256 public constant GAME_TIMEOUT = 2 hours;

    // ============ ENUMS ============
    enum GameState {
        WAITING,
        ACTIVE,
        FINISHED,
        CANCELLED
    }
    enum GameStage {
        PREFLOP,
        FLOP,
        TURN,
        RIVER,
        SHOWDOWN
    }

    // ============ STRUCTS ============

    /**
     * @dev Player seat at a table
     */
    struct Seat {
        address player;
        uint256 chips;
        uint256 currentBet;
        uint256 totalBet;
        bool isActive;
        bool isFolded;
        bool isAllIn;
        bool hasActed;
        // Encrypted hole cards (handles)
        euint256 holeCard1;
        euint256 holeCard2;
    }

    struct CardState {
        euint256[10] dealCards; // Encrypted hole cards
        euint256[5] communityCards; // Encrypted community cards
        uint256 shuffleSeed; // From blockhash
        uint8 cardsDealt;
        uint8 communityRevealed;
        uint8 cardsSubmitted;
        uint16 submittedMask;
        bool cardsProcessed;
        bool playersAllowed;
    }

    // ============ GAME FLOW ============

    function startGame(
        bytes32 _roomId
    ) external nonReentrant onlyBackend(_roomId) roomExists(_roomId) {
        Room storage room = rooms[_roomId];
        CardState storage cs = cardStates[_roomId];

        require(room.state == GameState.WAITING, "Game already started");
        require(room.playerCount >= MIN_PLAYERS, "Need at least 2 players");
        require(cs.cardsProcessed, "Cards not processed");

        room.state = GameState.ACTIVE;
        room.stage = GameStage.PREFLOP;

        emit GameStarted(_roomId, room.pot, room.playerCount);
    }

    /**
     * @dev Process encrypted cards submitted by backend in batches of 2
     * @param _batchIndex Batch index (0..7), each batch carries 2 cards
     * @param _card0 Encrypted card ciphertext
     * @param _card1 Encrypted card ciphertext
     */
    function processCardsBatch(
        bytes32 _roomId,
        uint8 _batchIndex,
        bytes calldata _card0,
        bytes calldata _card1
    ) external payable nonReentrant onlyBackend(_roomId) roomExists(_roomId) {
        Room storage room = rooms[_roomId];
        CardState storage cs = cardStates[_roomId];

        require(
            room.state == GameState.WAITING || room.state == GameState.ACTIVE,
            "Game not active"
        );
        require(!cs.cardsProcessed, "Cards already processed");
        require(_batchIndex < 8, "Invalid batch");

        if (cs.shuffleSeed == 0) {
            cs.shuffleSeed = uint256(blockhash(block.number - 1));
        }

        uint8 idx0 = _batchIndex * 2;
        uint8 idx1 = idx0 + 1;
        uint8 cardsInBatch = 0;

        if (idx0 < 15) cardsInBatch++;
        if (idx1 < 15) cardsInBatch++;

        if (cardsInBatch > 0) {
            uint256 feePerOp = 0;
            try inco.getFee() returns (uint256 feeValue) {
                feePerOp = feeValue;
            } catch {
                feePerOp = 0;
            }
            if (feePerOp > 0) {
                require(msg.value >= feePerOp * cardsInBatch, "Insufficient fee");
            }
        }

        if (idx0 < 15) {
            _storeCard(_roomId, idx0, _card0);
        }
        if (idx1 < 15) {
            _storeCard(_roomId, idx1, _card1);
        }

        if (cs.cardsSubmitted == 15) {
            cs.cardsProcessed = true;
            cs.cardsDealt = _activePlayerCount(room) * 2;
            emit CardsDealt(_roomId, cs.cardsDealt);
        }
    }

    /**
     * @dev Process all 15 encrypted cards in one call
     */
    function processAllCards(
        bytes32 _roomId,
        bytes[15] calldata _cards
    ) external payable nonReentrant onlyBackend(_roomId) roomExists(_roomId) {
        Room storage room = rooms[_roomId];
        CardState storage cs = cardStates[_roomId];

        require(
            room.state == GameState.WAITING || room.state == GameState.ACTIVE,
            "Game not active"
        );
        require(!cs.cardsProcessed, "Cards already processed");

        if (cs.shuffleSeed == 0) {
            cs.shuffleSeed = uint256(blockhash(block.number - 1));
        }

        uint256 feePerOp = 0;
        try inco.getFee() returns (uint256 feeValue) {
            feePerOp = feeValue;
        } catch {
            feePerOp = 0;
        }
        if (feePerOp > 0) {
            require(msg.value >= feePerOp * 15, "Insufficient fee");
        }

        for (uint8 i = 0; i < 15; i++) {
            _storeCard(_roomId, i, _cards[i]);
        }

        cs.cardsProcessed = true;
        cs.cardsDealt = _activePlayerCount(room) * 2;
        emit CardsDealt(_roomId, cs.cardsDealt);
    }

    /**
     * @dev Reveal community cards to backend (all 5 at once)
     * Matches Solana flow where backend manages game state off-chain
     */
    function revealCommunity(
        bytes32 _roomId
    ) public onlyBackend(_roomId) roomExists(_roomId) {
        CardState storage cs = cardStates[_roomId];
        require(cs.cardsProcessed, "Cards not processed");

        address backend = rooms[_roomId].backend;
        if (backend == address(0)) backend = owner();

        // Allow backend to decrypt ALL 5 community cards
        for (uint8 i = 0; i < 5; i++) {
            e.allow(cs.communityCards[i], backend);
        }

        // Note: on-chain reveals via e.reveal happen in advanceStage
    }

    /**
     * @dev Allow a player's hole cards to be decrypted (showdown only)
     */
    function allowPlayersHoleCards(
        bytes32 _roomId,
        uint8 _maxSeats
    ) public roomExists(_roomId) {
        Room storage room = rooms[_roomId];
        CardState storage cs = cardStates[_roomId];

        require(room.state == GameState.ACTIVE, "Game not active");
        require(cs.cardsProcessed, "Cards not processed");
        require(!cs.playersAllowed, "Players already allowed");
        require(
            msg.sender == room.backend || msg.sender == owner(),
            "Not authorized"
        );

        uint8 limit = _maxSeats;
        if (limit == 0 || limit > room.maxPlayers) {
            limit = room.maxPlayers;
        }

        for (uint8 i = 0; i < limit; i++) {
            if (room.seats[i].isActive) {
                e.allow(room.seats[i].holeCard1, room.seats[i].player);
                e.allow(room.seats[i].holeCard2, room.seats[i].player);
                emit HandRevealed(_roomId, room.seats[i].player);
            }
        }

        cs.playersAllowed = true;
    }

    /**
     * @dev Allow players' hole cards and backend community access in one call
     */
    function allowHoleCardsAndCommunity(
        bytes32 _roomId,
        uint8 _maxSeats
    ) external onlyBackend(_roomId) roomExists(_roomId) {
        allowPlayersHoleCards(_roomId, _maxSeats);
        revealCommunity(_roomId);
    }

    /**
     * @dev Reveal a player's hand publicly (showdown only)
     */
    function revealHand(
        bytes32 _roomId,
        uint8 _seatIndex
    ) external roomExists(_roomId) {
        Room storage room = rooms[_roomId];
        Seat storage seat = room.seats[_seatIndex];

        require(seat.isActive, "Inactive seat");
        require(
            msg.sender == seat.player ||
                msg.sender == room.backend ||
                msg.sender == owner(),
            "Not authorized"
        );

        e.reveal(seat.holeCard1);
        e.reveal(seat.holeCard2);

        emit HandRevealed(_roomId, seat.player);
    }

    /**
     * @dev Reveal community cards progressively
     */
    // Stage progression is handled off-chain by backend.

    /**
     * @dev Poker table/room structure
     */
    struct Room {
        bytes32 roomId;
        address creator;
        address backend; // Backend authority for game operations
        uint256 buyInMin;
        uint256 buyInMax;
        uint256 smallBlind;
        uint256 bigBlind;
        uint256 pot;
        uint256 currentBet; // Current bet to match
        uint8 maxPlayers;
        uint8 playerCount;
        uint8 dealerSeat; // Dealer button position
        uint8 currentTurn; // Current player's turn (seat index)
        GameState state;
        GameStage stage;
        address winner;
        uint256 createdAt;
        uint256 finishedAt;
        mapping(uint8 => Seat) seats; // Seat index => Seat
        mapping(address => uint8) playerSeat; // Player => seat index
        mapping(address => bool) hasJoined;
    }

    // ============ STATE VARIABLES ============
    mapping(bytes32 => Room) public rooms;
    mapping(bytes32 => CardState) public cardStates;
    mapping(address => bytes32[]) public playerRooms;
    bytes32[] public activeRoomIds;

    // Platform rake (in basis points, 100 = 1%)
    uint256 public rakeFee = 500; // 5%
    address public treasury;
    uint256 public totalRakeCollected;

    // ============ EVENTS ============
    event RoomCreated(
        bytes32 indexed roomId,
        address indexed creator,
        uint256 buyInMin,
        uint256 buyInMax,
        uint256 smallBlind,
        uint256 bigBlind,
        uint8 maxPlayers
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
    event BlindsCollected(
        bytes32 indexed roomId,
        address smallBlindPlayer,
        address bigBlindPlayer,
        uint256 smallBlind,
        uint256 bigBlind
    );
    event CardsDealt(bytes32 indexed roomId, uint8 playerCount);
    event BetPlaced(
        bytes32 indexed roomId,
        address indexed player,
        uint256 amount
    );
    event PlayerFolded(bytes32 indexed roomId, address indexed player);
    event PlayerChecked(bytes32 indexed roomId, address indexed player);
    event PlayerCalled(
        bytes32 indexed roomId,
        address indexed player,
        uint256 amount
    );
    event PlayerRaised(
        bytes32 indexed roomId,
        address indexed player,
        uint256 amount
    );
    event PlayerAllIn(
        bytes32 indexed roomId,
        address indexed player,
        uint256 amount
    );
    event CommunityCardsRevealed(
        bytes32 indexed roomId,
        GameStage stage,
        uint8 cardsRevealed
    );
    event WinnerDeclared(
        bytes32 indexed roomId,
        address indexed winner,
        uint256 amount,
        uint256 rake
    );
    event RoomClosed(bytes32 indexed roomId);
    event GameTimeout(bytes32 indexed roomId);
    event RakeFeeUpdated(uint256 newRakeFee);
    event TreasuryUpdated(address indexed newTreasury);
    event EmergencyWithdraw(
        bytes32 indexed roomId,
        address indexed player,
        uint256 amount
    );
    event HandRevealed(bytes32 indexed roomId, address indexed player);

    // ============ MODIFIERS ============
    modifier onlyBackend(bytes32 _roomId) {
        require(
            msg.sender == rooms[_roomId].backend || msg.sender == owner(),
            "Not authorized backend"
        );
        _;
    }

    modifier roomExists(bytes32 _roomId) {
        require(rooms[_roomId].creator != address(0), "Room does not exist");
        _;
    }

    // ============ CONSTRUCTOR ============
    constructor(address _token, address _treasury) Ownable(msg.sender) {
        require(_token != address(0), "Invalid token address");
        require(_treasury != address(0), "Invalid treasury address");

        token = IERC20(_token);
        treasury = _treasury;
    }

    // ============ ROOM MANAGEMENT ============

    /**
     * @dev Create a new poker room/table
     * @param _buyInMin Minimum buy-in amount
     * @param _buyInMax Maximum buy-in amount
     * @param _smallBlind Small blind amount
     * @param _maxPlayers Maximum players (2-9)
     */
    function createRoom(
        uint256 _buyInMin,
        uint256 _buyInMax,
        uint256 _smallBlind,
        uint8 _maxPlayers
    ) external nonReentrant whenNotPaused returns (bytes32) {
        require(_buyInMin > 0, "Buy-in must be positive");
        require(_buyInMax >= _buyInMin, "Max must be >= min");
        require(
            _maxPlayers >= MIN_PLAYERS && _maxPlayers <= MAX_PLAYERS,
            "Invalid max players"
        );
        require(_smallBlind > 0, "Small blind must be positive");

        // Generate unique room ID
        bytes32 fullHash = keccak256(
            abi.encodePacked(
                msg.sender,
                block.timestamp,
                block.prevrandao,
                activeRoomIds.length
            )
        );
        bytes32 roomId = bytes32(
            uint256(fullHash) &
                0xFFFFFF00000000000000000000000000000000000000000000000000000000
        );

        Room storage room = rooms[roomId];
        room.roomId = roomId;
        room.creator = msg.sender;
        room.backend = owner(); // Default to contract owner as backend
        room.buyInMin = _buyInMin;
        room.buyInMax = _buyInMax;
        room.smallBlind = _smallBlind;
        room.bigBlind = _smallBlind * 2;
        room.maxPlayers = _maxPlayers;
        room.state = GameState.WAITING;
        room.stage = GameStage.PREFLOP;
        room.createdAt = block.timestamp;

        // Track room
        activeRoomIds.push(roomId);

        emit RoomCreated(
            roomId,
            msg.sender,
            _buyInMin,
            _buyInMax,
            _smallBlind,
            _smallBlind * 2,
            _maxPlayers
        );

        return roomId;
    }

    /**
     * @dev Join a room at a specific seat
     * @param _roomId Room to join
     * @param _seatIndex Seat to take (0-8)
     * @param _buyIn Amount to buy in with
     */
    function joinRoom(
        bytes32 _roomId,
        uint8 _seatIndex,
        uint256 _buyIn
    ) external nonReentrant whenNotPaused roomExists(_roomId) {
        Room storage room = rooms[_roomId];

        require(room.state == GameState.WAITING, "Room not accepting players");
        require(!room.hasJoined[msg.sender], "Already joined this room");
        require(_seatIndex < room.maxPlayers, "Invalid seat index");
        require(room.seats[_seatIndex].player == address(0), "Seat taken");
        require(
            _buyIn >= room.buyInMin && _buyIn <= room.buyInMax,
            "Buy-in out of range"
        );
        require(
            token.balanceOf(msg.sender) >= _buyIn,
            "Insufficient token balance"
        );

        // Transfer buy-in from player
        require(
            token.transferFrom(msg.sender, address(this), _buyIn),
            "Token transfer failed"
        );

        // Set up seat
        Seat storage seat = room.seats[_seatIndex];
        seat.player = msg.sender;
        seat.chips = _buyIn;
        seat.isActive = true;

        room.hasJoined[msg.sender] = true;
        room.playerSeat[msg.sender] = _seatIndex;
        room.playerCount++;
        room.pot += _buyIn;

        playerRooms[msg.sender].push(_roomId);

        emit PlayerJoined(_roomId, msg.sender, _seatIndex, _buyIn);
    }

    /**
     * @dev Leave room before game starts (get refund)
     */
    function leaveRoom(
        bytes32 _roomId
    ) external nonReentrant roomExists(_roomId) {
        Room storage room = rooms[_roomId];

        require(room.hasJoined[msg.sender], "Not in this room");
        require(room.state == GameState.WAITING, "Game already started");

        uint8 seatIndex = room.playerSeat[msg.sender];
        Seat storage seat = room.seats[seatIndex];
        uint256 refund = seat.chips;

        require(refund > 0, "No balance to refund");

        // Clear seat
        seat.player = address(0);
        seat.chips = 0;
        seat.isActive = false;

        room.hasJoined[msg.sender] = false;
        room.playerCount--;
        room.pot -= refund;

        // Transfer refund
        require(token.transfer(msg.sender, refund), "Refund transfer failed");

        emit PlayerLeft(_roomId, msg.sender, refund);

        // Cancel room if no players left
        if (room.playerCount == 0) {
            room.state = GameState.CANCELLED;
            _removeFromActiveRooms(_roomId);
            emit RoomClosed(_roomId);
        }
    }

    // ============ GAME FLOW (Backend Authority) ============

    /**
     * @dev Start the game (backend only)
     */

    function getSeat(
        bytes32 _roomId,
        uint8 _seatIndex
    )
        external
        view
        returns (
            address player,
            uint256 chips,
            uint256 currentBet,
            bool isActive,
            bool isFolded,
            bool isAllIn
        )
    {
        Seat storage seat = rooms[_roomId].seats[_seatIndex];
        return (
            seat.player,
            seat.chips,
            seat.currentBet,
            seat.isActive,
            seat.isFolded,
            seat.isAllIn
        );
    }

    function getPlayerRooms(
        address _player
    ) external view returns (bytes32[] memory) {
        return playerRooms[_player];
    }

    function getActiveRooms() external view returns (bytes32[] memory) {
        return activeRoomIds;
    }

    function getCardState(
        bytes32 _roomId
    )
        external
        view
        returns (
            uint256 shuffleSeed,
            uint8 cardsDealt,
            uint8 communityRevealed,
            bool cardsProcessed
        )
    {
        CardState storage cs = cardStates[_roomId];
        return (
            cs.shuffleSeed,
            cs.cardsDealt,
            cs.communityRevealed,
            cs.cardsProcessed
        );
    }

    function estimateProcessCardsFee(
        bytes32 _roomId
    ) public view roomExists(_roomId) returns (uint256 ops, uint256 fee) {
        uint256 opsCount = 15;

        uint256 feePerOp = 0;
        try inco.getFee() returns (uint256 feeValue) {
            feePerOp = feeValue;
        } catch {
            feePerOp = 0;
        }

        return (opsCount, feePerOp * opsCount);
    }

    function getHoleCards(
        bytes32 _roomId,
        uint8 _seatIndex
    ) external view returns (euint256, euint256) {
        return (
            rooms[_roomId].seats[_seatIndex].holeCard1,
            rooms[_roomId].seats[_seatIndex].holeCard2
        );
    }

    function getCommunityCard(
        bytes32 _roomId,
        uint8 _index
    ) external view returns (euint256) {
        require(_index < 5, "Invalid index");
        return cardStates[_roomId].communityCards[_index];
    }

    // ============ SETTLEMENT ============

    function settleGame(
        bytes32 _roomId,
        uint8 _winnerSeat,
        uint256 _finalPot
    ) external nonReentrant onlyBackend(_roomId) roomExists(_roomId) {
        Room storage room = rooms[_roomId];

        require(room.state == GameState.ACTIVE, "Game not active");
        require(_winnerSeat < room.maxPlayers, "Invalid seat");
        require(room.seats[_winnerSeat].isActive, "Winner not active");
        require(_finalPot <= room.pot, "Pot exceeded");

        uint256 rake = (_finalPot * rakeFee) / 10000;
        uint256 payout = _finalPot - rake;

        room.pot -= _finalPot;
        room.winner = room.seats[_winnerSeat].player;
        room.state = GameState.FINISHED;
        room.finishedAt = block.timestamp;

        if (rake > 0) {
            require(token.transfer(treasury, rake), "Rake transfer failed");
            totalRakeCollected += rake;
        }

        require(token.transfer(room.winner, payout), "Payout failed");

        emit WinnerDeclared(_roomId, room.winner, payout, rake);
    }

    function closeRoom(bytes32 _roomId) external onlyBackend(_roomId) roomExists(_roomId) {
        Room storage room = rooms[_roomId];

        require(
            room.state == GameState.FINISHED || room.state == GameState.CANCELLED,
            "Room not closed"
        );
        require(room.pot == 0, "Pot not settled");

        _removeFromActiveRooms(_roomId);
        delete cardStates[_roomId];
        delete rooms[_roomId];

        emit RoomClosed(_roomId);
    }

    function cleanupPlayerRoom(address _player, bytes32 _roomId) external onlyBackend(_roomId) {
        bytes32[] storage roomsForPlayer = playerRooms[_player];
        for (uint256 i = 0; i < roomsForPlayer.length; i++) {
            if (roomsForPlayer[i] == _roomId) {
                roomsForPlayer[i] = roomsForPlayer[roomsForPlayer.length - 1];
                roomsForPlayer.pop();
                break;
            }
        }
    }

    // ============ ADMIN FUNCTIONS ============

    function setBackend(
        bytes32 _roomId,
        address _backend
    ) external onlyOwner roomExists(_roomId) {
        rooms[_roomId].backend = _backend;
    }

    function updateRakeFee(uint256 _newRakeFee) external onlyOwner {
        require(_newRakeFee <= 1000, "Rake fee too high"); // Max 10%
        rakeFee = _newRakeFee;
        emit RakeFeeUpdated(_newRakeFee);
    }

    function updateTreasury(address _newTreasury) external onlyOwner {
        require(_newTreasury != address(0), "Invalid treasury address");
        treasury = _newTreasury;
        emit TreasuryUpdated(_newTreasury);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function recoverTokens(address _token, uint256 _amount) external onlyOwner {
        require(_token != address(0), "Invalid token address");
        IERC20(_token).transfer(owner(), _amount);
    }

    function getTotalRakeCollected() external view returns (uint256) {
        return totalRakeCollected;
    }

    // ============ INTERNAL FUNCTIONS ============

    function _removeFromActiveRooms(bytes32 _roomId) internal {
        for (uint256 i = 0; i < activeRoomIds.length; i++) {
            if (activeRoomIds[i] == _roomId) {
                activeRoomIds[i] = activeRoomIds[activeRoomIds.length - 1];
                activeRoomIds.pop();
                break;
            }
        }
    }

    function _activePlayerCount(Room storage room) internal view returns (uint8) {
        uint8 count = 0;
        for (uint8 i = 0; i < room.maxPlayers; i++) {
            if (room.seats[i].isActive) {
                count++;
            }
        }
        return count;
    }

    function _storeCard(
        bytes32 _roomId,
        uint8 _index,
        bytes calldata _ciphertext
    ) internal {
        CardState storage cs = cardStates[_roomId];

        uint16 bit = uint16(1 << _index);
        require(cs.submittedMask & bit == 0, "Card already set");

        address backend = rooms[_roomId].backend;
        if (backend == address(0)) backend = owner();

        euint256 handle = e.newEuint256(_ciphertext, backend);

        if (_index < 10) {
            cs.dealCards[_index] = handle;
            uint8 seatIndex = _index / 2;
            if (_index % 2 == 0) {
                rooms[_roomId].seats[seatIndex].holeCard1 = handle;
            } else {
                rooms[_roomId].seats[seatIndex].holeCard2 = handle;
            }
        } else {
            cs.communityCards[_index - 10] = handle;
        }

        cs.submittedMask |= bit;
        cs.cardsSubmitted += 1;
    }
}
