// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {ETypes} from "@inco/lightning/src/Types.sol";
import {IEListHandleMetadata} from "./interfaces/IEListHandleMetadata.sol";

contract EListHandleMetadata is IEListHandleMetadata {

    function embedListLength(bytes32 prehandle, uint16 len) internal pure returns (bytes32 result) {
        // 27 and 28 bits are used for the list length
        result = prehandle & 0xffffffffffffffffffffffffffffffffffffffffffffffffffffff0000ffffff;
        result = bytes32(uint256(result) | (uint256(len) << 24)); // append length
    }

    function lengthOf(bytes32 handle) public pure returns (uint16) {
        return uint16(uint256(handle) >> 24);
    }

    function embedListType(bytes32 prehandle, ETypes listType) internal pure returns (bytes32 result) {
        result = prehandle & 0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffff00ffff;
        result = bytes32(uint256(result) | (uint256(listType) << 16)); // append element type
    }

    function listTypeOf(bytes32 handle) internal pure returns (ETypes) {
        return ETypes(uint8(uint256(handle) >> 16));
    }

}
