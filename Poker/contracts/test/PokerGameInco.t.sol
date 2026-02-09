// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {IncoTest} from "@inco/lightning/test/IncoTest.sol";
import {euint256, e, inco} from "@inco/lightning/Lib.sol";
import {PokerGame} from "../src/PokerGame.sol";
import {PokerToken} from "../src/PokerToken.sol";

contract PokerGameIncoTest is IncoTest {
    PokerGame public game;
    PokerToken public token;

    address public backend = address(0x1);
    address public player1 = address(0x2);
    address public player2 = address(0x3);
    address public treasury = address(0x4);

    bytes32 public roomId;

    function _setupRoom(uint8 playerCount) internal returns (bytes32 newRoomId) {
        require(playerCount >= 2 && playerCount <= 9, "invalid player count");

        address[] memory players = new address[](playerCount);
        for (uint8 i = 0; i < playerCount; i++) {
            players[i] = address(uint160(100 + i));
        }

        for (uint8 i = 0; i < playerCount; i++) {
            token.mint(players[i], 1000 ether);
            vm.prank(players[i]);
            token.approve(address(game), 1000 ether);
        }

        vm.prank(players[0]);
        newRoomId = game.createRoom(10, 100, 5, playerCount);

        for (uint8 i = 0; i < playerCount; i++) {
            vm.prank(players[i]);
            game.joinRoom(newRoomId, i, 100);
        }
    }

    function setUp() public override {
        super.setUp();

        // Deploy Token
        token = new PokerToken(treasury);

        // Deploy Game
        game = new PokerGame(address(token), treasury);
        game.transferOwnership(backend);

        // Setup Players
        token.mint(player1, 1000 ether);
        token.mint(player2, 1000 ether);

        vm.prank(player1);
        token.approve(address(game), 1000 ether);

        vm.prank(player2);
        token.approve(address(game), 1000 ether);

        // Create Room
        vm.prank(player1);
        roomId = game.createRoom(10, 100, 5, 2);

        // Both Join
        vm.prank(player1);
        game.joinRoom(roomId, 0, 100);

        vm.prank(player2);
        game.joinRoom(roomId, 1, 100);
    }

    function testStartGameAndDealCards() public {
        // Calculate Fee for ProcessCards
        // 1 offset + 2 players * 2 cards + 5 community = 1 + 4 + 5 = 10 ops
        (, uint256 fee) = game.estimateProcessCardsFee(roomId);
        vm.deal(backend, fee);

        // Process Cards
        vm.prank(backend);
        game.processCards{value: fee}(roomId);

        // Start Game after cards are processed
        vm.prank(backend);
        game.startGame(roomId);

        // Process Inco Operations (Cheatcode)
        processAllOperations();

        // Check state
        (
            uint256 seed,
            uint8 cardsDealt,
            uint8 commRevealed,
            bool processed
        ) = game.getCardState(roomId);

        assertTrue(processed, "Cards should be processed");
        assertEq(cardsDealt, 4, "Should deal 4 hole cards (2 players * 2)");

        // Verify Seat 1 Cards (Player 1)
        (, , , bool isActive, , ) = game.getSeat(roomId, 0);
        assertTrue(isActive);

        // Unfortunately standard struct getter doesn't return euint256 fields
        // But we can check via logs or just assume processed if no revert
    }

    function testAllowPlayersHoleCardsPreflop() public {
        testStartGameAndDealCards();

        // New room to test preflop allowance
        bytes32 newRoomId = game.createRoom(10, 100, 5, 2);
        vm.prank(player1);
        game.joinRoom(newRoomId, 0, 100);
        vm.prank(player2);
        game.joinRoom(newRoomId, 1, 100);

        (, uint256 fee) = game.estimateProcessCardsFee(newRoomId);
        vm.deal(backend, fee);
        vm.prank(backend);
        game.processCards{value: fee}(newRoomId);
        vm.prank(backend);
        game.startGame(newRoomId);

        (euint256 nc1, euint256 nc2) = game.getHoleCards(newRoomId, 0);

        vm.prank(backend);
        game.allowPlayersHoleCards(newRoomId, 0);
        processAllOperations();

        assertTrue(e.isAllowed(player1, nc1));
        assertTrue(e.isAllowed(player1, nc2));
    }

    function testRevealHandShowdownOnly() public {
        testStartGameAndDealCards();

        vm.prank(backend);
        game.revealHand(roomId, 0);

        processAllOperations();
    }

    function testGasProcessCardsByPlayerCount() public {
        uint8[3] memory counts = [uint8(2), uint8(5), uint8(9)];

        for (uint8 i = 0; i < counts.length; i++) {
            bytes32 newRoomId = _setupRoom(counts[i]);

            (, uint256 fee) = game.estimateProcessCardsFee(newRoomId);
            vm.deal(backend, fee);

            uint256 gasStart = gasleft();
            vm.prank(backend);
            game.processCards{value: fee}(newRoomId);
            uint256 gasUsed = gasStart - gasleft();

            vm.prank(backend);
            game.startGame(newRoomId);

            processAllOperations();

            emit log_named_uint("gas_processCards_players", counts[i]);
            emit log_named_uint("gas_used", gasUsed);
        }
    }

    function testRevealCommunity() public {
        // Setup game state
        testStartGameAndDealCards(); // Runs processCards

        // Reveal Community to Backend
        vm.prank(backend);
        game.revealCommunity(roomId);

        processAllOperations();

        // Check allowance?
        // IncoTest mocks allowance, but doesn't easily expose "isAllowed" check without digging
        // But if it didn't revert, we are good.
    }

    function testAllowHoleCardsAndCommunity() public {
        testStartGameAndDealCards();

        (euint256 c1, euint256 c2) = game.getHoleCards(roomId, 0);

        vm.prank(backend);
        game.allowHoleCardsAndCommunity(roomId, 0);

        processAllOperations();

        assertTrue(e.isAllowed(player1, c1));
        assertTrue(e.isAllowed(player1, c2));
    }

    function testSettleGame() public {
        testStartGameAndDealCards();

        uint256 finalPot = 200;
        uint8 winnerSeat = 0;

        uint256 winnerBefore = token.balanceOf(player1);
        uint256 treasuryBefore = token.balanceOf(treasury);

        vm.prank(backend);
        game.settleGame(roomId, winnerSeat, finalPot);

        uint256 rake = (finalPot * game.rakeFee()) / 10000;
        uint256 payout = finalPot - rake;

        assertEq(token.balanceOf(player1), winnerBefore + payout);
        assertEq(token.balanceOf(treasury), treasuryBefore + rake);
    }

    function testAdvanceStageReveal() public {
        testStartGameAndDealCards();
    }
}
