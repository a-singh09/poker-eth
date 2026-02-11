// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {PreviewIncoTest} from "../../test/PreviewIncoTest.sol";
import {ElistTester} from "../../test/EListTester.sol";
import {incoPreview, ETypes, elist} from "../../Preview.Lib.sol";
import {FEE, Fee} from "@inco/lightning/src/lightning-parts/Fee.sol";
import {EList} from "../EList.sol";
import {VerifierAddressGetter} from "@inco/lightning/src/lightning-parts/primitives/VerifierAddressGetter.sol";

contract ElistFeeTester is EList {

    constructor() VerifierAddressGetter(address(0)) {}

}

contract TestEList is PreviewIncoTest {

    ElistTester tester;
    ElistFeeTester feeTester;

    function setUp() public virtual override {
        super.setUp();
        tester = new ElistTester(incoPreview);
        vm.deal(address(tester), 1 ether);
        feeTester = new ElistFeeTester();
    }

    function testNewElistFromInputs() public {
        createList();
        // todo test read the created list
    }

    function testListAppend() public {
        createList();
        bytes memory ctValue = fakePrepareEuint256Ciphertext(40, address(this), address(tester));
        tester.listAppend(ctValue);
    }

    function createList() internal returns (elist list) {
        bytes[] memory inputs = new bytes[](3);
        inputs[0] = fakePrepareEuint256Ciphertext(10, address(this), address(tester));
        inputs[1] = fakePrepareEuint256Ciphertext(20, address(this), address(tester));
        inputs[2] = fakePrepareEuint256Ciphertext(30, address(this), address(tester));
        list = tester.newEList(inputs, ETypes.Uint256, address(this));
    }

    function testRevertsOnBadFeeAmount() public {
        // should fail if no fee
        vm.expectRevert(Fee.FeeNotPaid.selector);
        feeTester.listShuffle(elist.wrap(bytes32(0)));

        // should fail if not enough fee
        vm.expectRevert(Fee.FeeNotPaid.selector);
        feeTester.listShuffle{value: FEE - 1}(elist.wrap(bytes32(0)));

        // should fail if too much fee
        vm.expectRevert(Fee.FeeNotPaid.selector);
        feeTester.listShuffle{value: FEE + 1}(elist.wrap(bytes32(0)));

        vm.expectRevert(Fee.FeeNotPaid.selector);
        bytes[] memory inputs = new bytes[](3);
        feeTester.newEList{value: FEE * 2}(inputs, ETypes.Uint256, address(this));
    }

}
