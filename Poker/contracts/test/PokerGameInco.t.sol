// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PreviewIncoTest} from "@inco/lightning-preview/src/test/PreviewIncoTest.sol";
import {euint256, e, inco} from "@inco/lightning/src/Lib.sol";
import {PokerGame} from "../src/PokerGame.sol";
import {PokerToken} from "../src/PokerToken.sol";

contract PokerGameIncoTest is PreviewIncoTest {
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

    function _shuffleFee() internal pure returns (uint256) {
        return inco.getFee() * 15;
    }

    function _elistShuffleFee() internal pure returns (uint256) {
        return inco.getFee();
    }

    function _collectVisibleDealtValues(bytes32 targetRoom) internal view returns (uint256[9] memory values) {
        (euint256 c0, euint256 c1) = game.getHoleCards(targetRoom, 0);
        (euint256 c2, euint256 c3) = game.getHoleCards(targetRoom, 1);

        values[0] = getUint256Value(c0);
        values[1] = getUint256Value(c1);
        values[2] = getUint256Value(c2);
        values[3] = getUint256Value(c3);

        for (uint8 i = 0; i < 5; i++) {
            values[4 + i] = getUint256Value(game.getCommunityCard(targetRoom, i));
        }
    }

    function _assertUniqueAndDomain(uint256[9] memory values) internal pure {
        for (uint8 i = 0; i < 9; i++) {
            assertLt(values[i], 52);
            for (uint8 j = i + 1; j < 9; j++) {
                assertTrue(values[i] != values[j], "duplicate dealt card");
            }
        }
    }

    function _logEncryptedHandles(bytes32 targetRoom, string memory stage) internal {
        (euint256 s0c0, euint256 s0c1) = game.getHoleCards(targetRoom, 0);
        (euint256 s1c0, euint256 s1c1) = game.getHoleCards(targetRoom, 1);

        emit log_string(stage);
        emit log_named_bytes32("seat0_card0_handle", euint256.unwrap(s0c0));
        emit log_named_bytes32("seat0_card1_handle", euint256.unwrap(s0c1));
        emit log_named_bytes32("seat1_card0_handle", euint256.unwrap(s1c0));
        emit log_named_bytes32("seat1_card1_handle", euint256.unwrap(s1c1));

        for (uint8 i = 0; i < 5; i++) {
            emit log_named_bytes32("community_handle", euint256.unwrap(game.getCommunityCard(targetRoom, i)));
        }
    }

    function _logDecryptedValues(bytes32 targetRoom, string memory stage) internal {
        uint256[9] memory vals = _collectVisibleDealtValues(targetRoom);

        emit log_string(stage);
        emit log_named_uint("seat0_card0", vals[0]);
        emit log_named_uint("seat0_card1", vals[1]);
        emit log_named_uint("seat1_card0", vals[2]);
        emit log_named_uint("seat1_card1", vals[3]);
        emit log_named_uint("community0", vals[4]);
        emit log_named_uint("community1", vals[5]);
        emit log_named_uint("community2", vals[6]);
        emit log_named_uint("community3", vals[7]);
        emit log_named_uint("community4", vals[8]);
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

    function testProcessAllCardsCardDomainAndUniqueness() public {
        vm.prank(backend);
        game.startGame(roomId);

        bytes[15] memory cards = _buildEncryptedCards(0);
        uint256 fee = inco.getFee() * 15;
        vm.prank(backend);
        game.processAllCards{value: fee}(roomId, cards);
        processAllOperations();

        _assertUniqueAndDomain(_collectVisibleDealtValues(roomId));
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

    function testOnchainShuffleDealUnauthorizedRevert() public {
        vm.prank(player1);
        vm.expectRevert(PokerGame.NotAuthorizedBackend.selector);
        game.processOnchainShuffleDeal(roomId);
    }

    function testOnchainShuffleDealRequiresSufficientFee() public {
        vm.prank(backend);
        game.startGame(roomId);

        uint256 fee = _shuffleFee();
        if (fee == 0) return;

        vm.prank(backend);
        vm.expectRevert(PokerGame.InsufficientFee.selector);
        game.processOnchainShuffleDeal{value: fee - 1}(roomId);
    }

    function testOnchainShuffleDealRejectsRepeat() public {
        vm.prank(backend);
        game.startGame(roomId);

        uint256 fee = _shuffleFee();
        vm.prank(backend);
        game.processOnchainShuffleDeal{value: fee}(roomId);
        processAllOperations();

        vm.prank(backend);
        vm.expectRevert(PokerGame.CardsAlreadyProcessed.selector);
        game.processOnchainShuffleDeal{value: fee}(roomId);
    }

    function testLogOnchainShuffleHandlesAndDecryptedValues() public {
        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        game.processOnchainShuffleDeal{value: _shuffleFee()}(roomId);
        processAllOperations();

        _logEncryptedHandles(roomId, "after_shuffle_encrypted_handles");

        vm.prank(backend);
        game.allowPlayersHoleCards(roomId, 0);
        vm.prank(backend);
        game.revealCommunity(roomId);
        processAllOperations();

        _logDecryptedValues(roomId, "after_reveal_decrypted_values");
    }

    function testOnchainShuffleDealStoresAndAssigns() public {
        vm.prank(backend);
        game.startGame(roomId);

        uint256 fee = _shuffleFee();
        vm.prank(backend);
        game.processOnchainShuffleDeal{value: fee}(roomId);
        processAllOperations();

        (uint256 shuffleSeed, uint8 submitted, bool processed, bool playersAllowed, bool assigned, uint8 activeSeatCount) = game
            .getCardState(roomId);
        assertTrue(shuffleSeed != 0);
        assertEq(submitted, 15);
        assertTrue(processed);
        assertTrue(assigned);
        assertFalse(playersAllowed);
        assertEq(activeSeatCount, 2);
        (euint256 h0, ) = game.getHoleCards(roomId, 0);
        assertTrue(euint256.unwrap(h0) != bytes32(0));
    }

    function testOldAndOnchainShuffleStateInvariantsMatch() public {
        vm.prank(player1);
        bytes32 oldRoom = game.createRoom(10, 100, 5, 5, 100);
        vm.prank(player2);
        game.joinRoom(oldRoom, 1, 100);

        vm.prank(player1);
        bytes32 newRoom = game.createRoom(10, 100, 5, 5, 100);
        vm.prank(player2);
        game.joinRoom(newRoom, 1, 100);

        vm.prank(backend);
        game.startGame(oldRoom);
        vm.prank(backend);
        game.startGame(newRoom);

        bytes[15] memory cards = _buildEncryptedCards(9000);
        vm.prank(backend);
        game.processAllCards{value: inco.getFee() * 15}(oldRoom, cards);

        vm.prank(backend);
        game.processOnchainShuffleDeal{value: _shuffleFee()}(newRoom);
        processAllOperations();

        (uint256 s1, uint8 sub1, bool proc1, bool allowed1, bool assigned1, uint8 active1) = game.getCardState(oldRoom);
        (uint256 s2, uint8 sub2, bool proc2, bool allowed2, bool assigned2, uint8 active2) = game.getCardState(newRoom);

        assertTrue(s1 != 0);
        assertTrue(s2 != 0);
        assertEq(sub1, 15);
        assertEq(sub2, 15);
        assertEq(proc1, proc2);
        assertEq(allowed1, allowed2);
        assertEq(assigned1, assigned2);
        assertEq(active1, active2);

        _assertUniqueAndDomain(_collectVisibleDealtValues(newRoom));
    }

    function testEListShuffleDealUnauthorizedRevert() public {
        vm.prank(player1);
        vm.expectRevert(PokerGame.NotAuthorizedBackend.selector);
        game.processOnchainShuffleDealEList(roomId);
    }

    function testEListShuffleDealRequiresSufficientFee() public {
        vm.prank(backend);
        game.startGame(roomId);

        uint256 fee = _elistShuffleFee();
        if (fee == 0) return;

        vm.prank(backend);
        vm.expectRevert(PokerGame.InsufficientFee.selector);
        game.processOnchainShuffleDealEList{value: fee - 1}(roomId);
    }

    function testEListShuffleDealFirstCallSetsProcessed() public {
        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        game.processOnchainShuffleDealEList{value: _elistShuffleFee()}(roomId);

        (, , bool processedAfterFirst, , , ) = game.getCardState(roomId);
        assertTrue(processedAfterFirst);
    }

    function testEListShuffleDealStoresAndAssigns() public {
        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        game.processOnchainShuffleDealEList{value: _elistShuffleFee()}(roomId);

        (uint256 shuffleSeed, uint8 submitted, bool processed, bool playersAllowed, bool assigned, uint8 activeSeatCount) = game
            .getCardState(roomId);
        assertTrue(shuffleSeed != 0);
        assertEq(submitted, 15);
        assertTrue(processed);
        assertTrue(assigned);
        assertFalse(playersAllowed);
        assertEq(activeSeatCount, 2);
        (euint256 c0, ) = game.getHoleCards(roomId, 0);
        assertTrue(euint256.unwrap(c0) != bytes32(0));
    }
    // Gas benchmark path A: backend-provided encrypted cards.
    function testGas_ProcessAllCardsBaseline() public {
        vm.prank(backend);
        game.startGame(roomId);

        bytes[15] memory cards = _buildEncryptedCards(7000);
        uint256 fee = inco.getFee() * 15;
        vm.prank(backend);
        game.processAllCards{value: fee}(roomId, cards);
        processAllOperations();
    }

    // Gas benchmark path B: on-chain shuffle + deal.
    function testGas_OnchainShuffleDeal() public {
        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        game.processOnchainShuffleDeal{value: _shuffleFee()}(roomId);
        processAllOperations();
    }

    // Gas benchmark path C: ePreview list shuffled range + deal.
    function testGas_EListShuffleDeal() public {
        vm.prank(backend);
        game.startGame(roomId);

        vm.prank(backend);
        game.processOnchainShuffleDealEList{value: _elistShuffleFee()}(roomId);
    }
}
