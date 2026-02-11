// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IIncoLightningPreview} from "../IIncoLightningPreview.sol";
/// forge-lint: disable-next-line(unused-import)
import {ETypes, elist} from "../TypesPreview.sol";
import {euint256} from "@inco/lightning/src/Types.sol";
import {Fee, FEE} from "@inco/lightning/src/lightning-parts/Fee.sol";

contract ElistTester is Fee {

    /// forge-lint: disable-next-line(screaming-snake-case-immutable)
    IIncoLightningPreview immutable inco;

    constructor(IIncoLightningPreview _inco) {
        inco = _inco;
    }

    elist public list;
    elist public newRangeList;

    function newEList(bytes[] memory inputs, ETypes listType, address user)
        public
        payable
        refundUnspent
        returns (elist)
    {
        list = inco.newEList{value: FEE * inputs.length}(inputs, listType, user);
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listAppend(bytes memory ctValue) public payable refundUnspent returns (elist) {
        euint256 handle = inco.newEuint256{value: FEE}(ctValue, msg.sender);
        inco.allow(euint256.unwrap(handle), address(this));
        inco.allow(euint256.unwrap(handle), address(msg.sender));
        list = inco.listAppend(list, euint256.unwrap(handle));
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listGet(uint16 index) public returns (bytes32) {
        bytes32 res = inco.listGet(list, index);
        inco.allow(res, msg.sender);
        return res;
    }

    function newEList(bytes32[] memory handles, ETypes listType) public payable refundUnspent returns (elist) {
        list = inco.newEList(handles, listType);
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listGetOr(bytes memory ctIndex, bytes memory ctDefaultValue)
        public
        payable
        refundUnspent
        returns (bytes32)
    {
        euint256 index = inco.newEuint256{value: FEE}(ctIndex, msg.sender);
        euint256 defaultValue = inco.newEuint256{value: FEE}(ctDefaultValue, msg.sender);
        bytes32 res = inco.listGetOr(list, euint256.unwrap(index), euint256.unwrap(defaultValue));
        inco.allow(res, msg.sender);
        return res;
    }

    function listSet(bytes memory ctIndex, bytes memory ctValue) public payable refundUnspent returns (elist) {
        euint256 index = inco.newEuint256{value: FEE}(ctIndex, msg.sender);
        euint256 value = inco.newEuint256{value: FEE}(ctValue, msg.sender);
        list = inco.listSet(list, euint256.unwrap(index), euint256.unwrap(value));
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listInsert(bytes memory ctIndex, bytes memory ctValue) public payable refundUnspent returns (elist) {
        euint256 index = inco.newEuint256{value: FEE}(ctIndex, msg.sender);
        euint256 value = inco.newEuint256{value: FEE}(ctValue, msg.sender);
        list = inco.listInsert(list, euint256.unwrap(index), euint256.unwrap(value));
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listConcat(bytes[] memory cts, ETypes listType, address user)
        public
        payable
        refundUnspent
        returns (elist)
    {
        elist rhs = inco.newEList{value: FEE * cts.length}(cts, listType, user);
        inco.allow(elist.unwrap(rhs), address(this));
        inco.allow(elist.unwrap(rhs), address(msg.sender));
        list = inco.listConcat(list, rhs);
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listSlice(bytes memory ctStart, uint16 len, bytes memory ctDefaultValue)
        public
        payable
        refundUnspent
        returns (elist)
    {
        euint256 start = inco.newEuint256{value: FEE}(ctStart, msg.sender);
        euint256 defaultValue = inco.newEuint256{value: FEE}(ctDefaultValue, msg.sender);
        list = inco.listSlice(list, euint256.unwrap(start), len, euint256.unwrap(defaultValue));
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listRange(uint16 start, uint16 end) public returns (elist) {
        newRangeList = inco.listRange(start, end);
        inco.allow(elist.unwrap(newRangeList), address(this));
        inco.allow(elist.unwrap(newRangeList), address(msg.sender));
        return newRangeList;
    }

    function listGetRange(uint16 index) public returns (bytes32) {
        bytes32 res = inco.listGet(newRangeList, index);
        inco.allow(res, msg.sender);
        return res;
    }

    function listShuffle() public payable refundUnspent returns (elist) {
        list = inco.listShuffle{value: FEE}(list);
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    function listReverse() public returns (elist) {
        list = inco.listReverse(list);
        inco.allow(elist.unwrap(list), address(this));
        inco.allow(elist.unwrap(list), address(msg.sender));
        return list;
    }

    receive() external payable {
        // Allow contract to receive ETH
    }

}
