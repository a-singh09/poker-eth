// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {ETypes, EOps} from "@inco/lightning/src/Types.sol";
import {HandleGeneration} from "@inco/lightning/src/lightning-parts/primitives/HandleGeneration.sol";
import {EListHandleMetadata} from "./EListHandleMetadata.sol";

contract EListHandleGeneration is HandleGeneration, EListHandleMetadata {

    function createListResultHandle(EOps op, ETypes listType, uint16 len, bytes memory packedInputs)
        internal
        pure
        returns (bytes32 result)
    {
        bytes32 baseHandle = keccak256(abi.encodePacked(op, packedInputs));
        baseHandle = embedListLength(baseHandle, len);
        baseHandle = embedListType(baseHandle, listType);
        result = embedTypeVersion(baseHandle, ETypes.List);
    }

    function createListInputHandle(bytes32[] memory handles, ETypes listType)
        internal
        pure
        returns (bytes32 newHandle)
    {
        newHandle = createListResultHandle(
            EOps.NewEList,
            listType,
            uint16(handles.length),
            abi.encodePacked(
                //Since we're only dealing with handles, it should be sufficient to treat this operation as an operand on handles.
                handles
            )
        );
    }

}
