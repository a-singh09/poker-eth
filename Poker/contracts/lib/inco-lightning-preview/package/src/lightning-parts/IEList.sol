/// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {elist, ETypes} from "../TypesPreview.sol";
import {IEListHandleMetadata} from "./primitives/interfaces/IEListHandleMetadata.sol";

interface IEList is IEListHandleMetadata {

    function newEList(bytes32[] memory handles, ETypes listType) external returns (elist newList);

    function newEList(bytes[] memory inputs, ETypes listType, address user) external payable returns (elist newList);

    function listAppend(elist list, bytes32 value) external returns (elist result);

    function listGet(elist list, uint16 i) external returns (bytes32 result);

    function listGetOr(elist list, bytes32 i, bytes32 defaultValue) external returns (bytes32 result);

    function listSet(elist list, bytes32 i, bytes32 value) external returns (elist result);

    function listInsert(elist list, bytes32 i, bytes32 value) external returns (elist result);

    function listConcat(elist lhs, elist rhs) external returns (elist result);

    function listSlice(elist list, bytes32 start, uint16 len, bytes32 defaultValue) external returns (elist result);

    function listRange(uint16 start, uint16 end) external returns (elist result);

    function listShuffle(elist list) external payable returns (elist result);

    function listReverse(elist list) external returns (elist result);

}
