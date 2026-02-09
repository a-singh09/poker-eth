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
    address public player3 = address(0x4);
    address public treasury = address(0x5);

    bytes32 public roomId;

    function setUp() public override {
        super.setUp();

        token = new PokerToken(treasury);
        game = new PokerGame(address(token), treasury);
        game.setBackend(backend);

        vm.deal(backend, 100 ether);

        _fundAndApprove(player1, 1000 ether);
        _fundAndApprove(player2, 1000 ether);
        _fundAndApprove(player3, 1000 ether);

        vm.prank(player1);
        roomId = game.createRoom(10, 100, 5, 5, 100);

        vm.prank(player2);
        game.joinRoom(roomId, 1, 100);
    }

    function _fundAndApprove(address player, uint256 amount) internal {
        token.mint(player, amount);
        vm.prank(player);
        token.approve(address(game), type(uint256).max);
    }

    function _buildEncryptedCards(uint256 salt) internal view returns (bytes[15] memory cards) {
        for (uint8 i = 0; i < 15; i++) {
            cards[i] = fakePrepareEuint256Ciphertext(salt + i + 2, backend, address(game));
        }
    }

    function _startAndDeal(bytes32 targetRoom, uint256 salt) internal {
        vm.prank(backend);
        game.startGame(targetRoom);

        bytes[15] memory cards = _buildEncryptedCards(salt);
        uint256 fee = inco.getFee() * 15;
        vm.prank(backend);
        game.processAllCards{value: fee}(targetRoom, cards);
        processAllOperations();
    }

    function _createSparseRoom() internal returns (bytes32 sparseRoom) {
        vm.prank(player1);
        sparseRoom = game.createRoom(10, 100, 5, 5, 100); // seat 0 = player1

        vm.prank(player2);
        game.joinRoom(sparseRoom, 3, 100);

        vm.prank(player3);
        game.joinRoom(sparseRoom, 4, 100);
    }

    function _containsRoom(bytes32[] memory arr, bytes32 target) internal pure returns (bool) {
        for (uint256 i = 0; i < arr.length; i++) {
            if (arr[i] == target) return true;
        }
        return false;
    }

    function testCreateRoomAutoJoinCreatorEscrow() public {
        uint256 contractBefore = token.balanceOf(address(game));

        vm.prank(player3);
        bytes32 newRoom = game.createRoom(10, 100, 5, 5, 75);

        (address seatPlayer, uint256 chips, bool isActive) = game.getSeat(newRoom, 0);
        assertEq(seatPlayer, player3);
        assertEq(chips, 75);
        assertTrue(isActive);

        assertEq(token.balanceOf(address(game)), contractBefore + 75);
    }

    function testJoinRoomValidationsAndSuccess() public {
        vm.prank(player3);
        vm.expectRevert(PokerGame.SeatTaken.selector);
        game.joinRoom(roomId, 1, 100);

        vm.prank(player2);
        vm.expectRevert(PokerGame.AlreadyJoined.selector);
        game.joinRoom(roomId, 2, 100);

        vm.prank(player3);
        vm.expectRevert(PokerGame.InvalidBuyIn.selector);
        game.joinRoom(roomId, 2, 9);

        vm.prank(player3);
        game.joinRoom(roomId, 2, 100);

        (address seatPlayer, uint256 chips, bool isActive) = game.getSeat(roomId, 2);
        assertEq(seatPlayer, player3);
        assertEq(chips, 100);
        assertTrue(isActive);
    }

    function testLeaveRoomRefundAndCancel() public {
        vm.prank(player3);
        bytes32 soloRoom = game.createRoom(10, 100, 5, 5, 100);

        uint256 before = token.balanceOf(player3);
        vm.prank(player3);
        game.leaveRoom(soloRoom);
        uint256 afterBal = token.balanceOf(player3);

        assertEq(afterBal, before + 100);
        assertFalse(_containsRoom(game.getActiveRooms(), soloRoom));
    }

    function testStartGameRequiresTwoPlayersAndRejectsRepeat() public {
        vm.prank(player3);
        bytes32 soloRoom = game.createRoom(10, 100, 5, 5, 100);

        vm.prank(backend);
        vm.expectRevert(PokerGame.NeedMorePlayers.selector);
        game.startGame(soloRoom);

        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        vm.expectRevert(PokerGame.InvalidRoomState.selector);
        game.startGame(roomId);
    }

    function testProcessAllCardsStoresOnce() public {
        vm.prank(backend);
        game.startGame(roomId);

        bytes[15] memory cards = _buildEncryptedCards(0);
        uint256 fee = inco.getFee() * 15;
        vm.prank(backend);
        game.processAllCards{value: fee}(roomId, cards);

        (, uint8 submitted, bool processed, , bool assigned, uint8 activeSeatCount) = game
            .getCardState(roomId);
        assertEq(submitted, 15);
        assertTrue(processed);
        assertTrue(assigned);
        assertEq(activeSeatCount, 2);

        vm.prank(backend);
        vm.expectRevert(PokerGame.CardsAlreadyProcessed.selector);
        game.processAllCards{value: fee}(roomId, cards);
    }

    function testProcessCardsBatchEightBatches() public {
        bytes32 sparseRoom = _createSparseRoom();
        vm.prank(backend);
        game.startGame(sparseRoom);

        bytes[15] memory cards = _buildEncryptedCards(1000);
        uint256 feePerOp = inco.getFee();
        for (uint8 batch = 0; batch < 8; batch++) {
            uint8 idx0 = batch * 2;
            uint8 idx1 = idx0 + 1;
            bytes memory c0 = cards[idx0];
            bytes memory c1 = idx1 < 15 ? cards[idx1] : cards[0];
            vm.prank(backend);
            game.processCardsBatch{value: feePerOp * 2}(sparseRoom, batch, c0, c1);
        }

        (, uint8 submitted, bool processed, , bool assigned, uint8 activeSeatCount) = game
            .getCardState(sparseRoom);
        assertEq(submitted, 15);
        assertTrue(processed);
        assertTrue(assigned);
        assertEq(activeSeatCount, 3);
    }

    function testSparseSeatAssignmentDeterministic() public {
        bytes32 sparseRoom = _createSparseRoom();
        _startAndDeal(sparseRoom, 0);

        (euint256 s0c1, euint256 s0c2) = game.getHoleCards(sparseRoom, 0);
        (euint256 s3c1, euint256 s3c2) = game.getHoleCards(sparseRoom, 3);
        (euint256 s4c1, euint256 s4c2) = game.getHoleCards(sparseRoom, 4);

        assertEq(getUint256Value(s0c1), 2);
        assertEq(getUint256Value(s0c2), 3);
        assertEq(getUint256Value(s3c1), 4);
        assertEq(getUint256Value(s3c2), 5);
        assertEq(getUint256Value(s4c1), 6);
        assertEq(getUint256Value(s4c2), 7);
    }

    function testAllowPlayersHoleCardsOnlyActivePlayers() public {
        bytes32 sparseRoom = _createSparseRoom();
        _startAndDeal(sparseRoom, 2000);

        (euint256 s0c1, euint256 s0c2) = game.getHoleCards(sparseRoom, 0);
        (euint256 s3c1, euint256 s3c2) = game.getHoleCards(sparseRoom, 3);
        (euint256 s4c1, euint256 s4c2) = game.getHoleCards(sparseRoom, 4);

        vm.prank(backend);
        game.allowPlayersHoleCards(sparseRoom, 0);
        processAllOperations();

        assertTrue(e.isAllowed(player1, s0c1));
        assertTrue(e.isAllowed(player1, s0c2));
        assertTrue(e.isAllowed(player2, s3c1));
        assertTrue(e.isAllowed(player2, s3c2));
        assertTrue(e.isAllowed(player3, s4c1));
        assertTrue(e.isAllowed(player3, s4c2));

        assertFalse(e.isAllowed(player1, s3c1));
    }

    function testRevealCommunityAllowsBackend() public {
        _startAndDeal(roomId, 3000);

        vm.prank(backend);
        game.revealCommunity(roomId);
        processAllOperations();

        for (uint8 i = 0; i < 5; i++) {
            euint256 c = game.getCommunityCard(roomId, i);
            assertTrue(e.isAllowed(backend, c));
        }
    }

    function testSettleGamePaysFullPotAndPreventsResettle() public {
        _startAndDeal(roomId, 4000);

        uint256 pot = 200;
        uint256 rake = (pot * game.rakeFee()) / 10000;
        uint256 payout = pot - rake;

        uint256 winnerBefore = token.balanceOf(player1);
        uint256 treasuryBefore = token.balanceOf(treasury);

        vm.prank(backend);
        game.settleGame(roomId, 0);

        assertEq(token.balanceOf(player1), winnerBefore + payout);
        assertEq(token.balanceOf(treasury), treasuryBefore + rake);
        assertFalse(_containsRoom(game.getActiveRooms(), roomId));

        vm.prank(backend);
        vm.expectRevert(PokerGame.InvalidRoomState.selector);
        game.settleGame(roomId, 0);
    }

    function testCloseRoomCleansStorageAndPlayerRooms() public {
        _startAndDeal(roomId, 5000);

        vm.prank(backend);
        game.settleGame(roomId, 0);

        vm.prank(backend);
        game.closeRoom(roomId);

        assertFalse(_containsRoom(game.getActiveRooms(), roomId));
        assertFalse(_containsRoom(game.getPlayerRooms(player1), roomId));
        assertFalse(_containsRoom(game.getPlayerRooms(player2), roomId));

        vm.prank(backend);
        vm.expectRevert(PokerGame.RoomDoesNotExist.selector);
        game.closeRoom(roomId);
    }

    function testUnauthorizedBackendCallsRevert() public {
        vm.prank(player1);
        vm.expectRevert(PokerGame.NotAuthorizedBackend.selector);
        game.startGame(roomId);

        bytes[15] memory cards = _buildEncryptedCards(0);
        vm.prank(player1);
        vm.expectRevert(PokerGame.NotAuthorizedBackend.selector);
        game.processAllCards(roomId, cards);
    }
}
