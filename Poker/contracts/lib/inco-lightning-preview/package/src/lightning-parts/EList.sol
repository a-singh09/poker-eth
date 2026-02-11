// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {ETypes, EOps, typeToBitMask, isTypeSupported} from "@inco/lightning/src/Types.sol";
import {IndexOutOfRange} from "../TypesPreview.sol";
import {AccessControlListStorage} from "@inco/lightning/src/lightning-parts/AccessControl/BaseAccessControlList.sol";
import {EncryptedOperations} from "@inco/lightning/src/lightning-parts/EncryptedOperations.sol";
import {EncryptedInput} from "@inco/lightning/src/lightning-parts/EncryptedInput.sol";
import {EListHandleGeneration} from "./primitives/EListHandleGeneration.sol";
import {IEList} from "./IEList.sol";
import {elist, ListTypeMismatch, InvalidRange} from "../TypesPreview.sol";

abstract contract EList is
    AccessControlListStorage,
    EListHandleGeneration,
    EncryptedOperations,
    EncryptedInput,
    IEList
{

    event NewEList(bytes32 indexed result, ETypes listType, bytes32[] handles, uint256 eventId);
    event EListAppend(elist indexed list, bytes32 indexed value, elist indexed result, uint256 eventId);
    event EListGet(elist indexed list, uint16 indexed index, bytes32 indexed result, uint256 eventId);
    event EListGetOr(
        elist indexed list, bytes32 index, bytes32 indexed defaultValue, bytes32 indexed result, uint256 eventId
    );
    event EListSet(elist list, bytes32 indexed index, bytes32 indexed value, elist indexed result, uint256 eventId);
    event EListInsert(elist list, bytes32 indexed index, bytes32 indexed value, elist indexed result, uint256 eventId);
    event EListConcat(elist indexed list1, elist indexed list2, elist indexed result, uint256 eventId);
    event EListSlice(
        elist list,
        bytes32 indexed start,
        uint16 length,
        bytes32 indexed defaultValue,
        elist indexed result,
        uint256 eventId
    );
    event EListRange(uint256 indexed start, uint256 indexed end, elist indexed result, uint256 eventId);
    event EListShuffle(elist indexed list, uint256 indexed counter, elist indexed result, uint256 eventId);
    event EListReverse(elist indexed list, elist indexed result, uint256 eventId);

    function newEListFromInputs(bytes[] memory inputs, ETypes listType, address user) internal returns (elist newList) {
        require(isTypeSupported(listType), UnsupportedType(listType));

        // TODO: Add a new event to create new elist from inputs, can be done as an upgrade to optimize for gas and castore.
        bytes32[] memory handles = new bytes32[](inputs.length);
        for (uint256 i = 0; i < inputs.length; i++) {
            // we check payment for multiple inputs ahead of this func
            handles[i] = newInputNotPaying(inputs[i], user, listType);
        }
        return newEListFromHandles(handles, listType);
    }

    function newEListFromHandles(bytes32[] memory handles, ETypes listType) internal returns (elist newList) {
        require(isTypeSupported(listType), UnsupportedType(listType));
        for (uint256 i = 0; i < handles.length; i++) {
            checkInput(handles[i], typeToBitMask(listType));
        }

        bytes32 newHandle = createListInputHandle(handles, listType);

        allowTransientInternal(newHandle, msg.sender);

        emit NewEList(newHandle, listType, handles, getNewEventId());

        return elist.wrap(newHandle);
    }

    function newEList(bytes32[] memory handles, ETypes listType) external returns (elist newList) {
        return newEListFromHandles(handles, listType);
    }

    function newEList(bytes[] memory inputs, ETypes listType, address user)
        external
        payable
        payingMultiple(inputs.length)
        returns (elist newList)
    {
        return newEListFromInputs(inputs, listType, user);
    }

    function elementTypeOf(bytes32 handle) internal pure returns (ETypes) {
        return ETypes(uint8(uint256(handle) >> 16));
    }

    function listAppend(elist list, bytes32 value) external returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        checkInput(value, typeToBitMask(listTypeOf(elist.unwrap(list))));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListAppend,
                listTypeOf(elist.unwrap(list)),
                lengthOf(elist.unwrap(list)) + 1,
                abi.encodePacked(elist.unwrap(list), value)
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListAppend(list, value, result, getNewEventId());
    }

    function listGet(elist list, uint16 i) external returns (bytes32 result) {
        require(i < lengthOf(elist.unwrap(list)), IndexOutOfRange(i, lengthOf(elist.unwrap(list))));
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));

        result =
            createResultHandle(EOps.EListGet, listTypeOf(elist.unwrap(list)), abi.encodePacked(elist.unwrap(list), i));
        emit EListGet(list, i, result, getNewEventId());
    }

    function listGetOr(elist list, bytes32 index, bytes32 defaultValue) external returns (bytes32 result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        checkInput(defaultValue, typeToBitMask(listTypeOf(elist.unwrap(list))));
        checkInput(index, typeToBitMask(ETypes.Uint256)); //Currently we only support euint256 for index

        result = createResultHandle(
            EOps.EListGetOr, listTypeOf(elist.unwrap(list)), abi.encodePacked(elist.unwrap(list), index, defaultValue)
        );
        emit EListGetOr(list, index, defaultValue, result, getNewEventId());
    }

    function listSet(elist list, bytes32 index, bytes32 value) external returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        checkInput(index, typeToBitMask(ETypes.Uint256)); //Currently we only support euint256 for index
        checkInput(value, typeToBitMask(listTypeOf(elist.unwrap(list))));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListSet,
                listTypeOf(elist.unwrap(list)),
                lengthOf(elist.unwrap(list)),
                abi.encodePacked(elist.unwrap(list), index, value)
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListSet(list, index, value, result, getNewEventId());
    }

    function listInsert(elist list, bytes32 index, bytes32 value) external returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        checkInput(index, typeToBitMask(ETypes.Uint256)); //Currently we only support euint256 for index
        checkInput(value, typeToBitMask(listTypeOf(elist.unwrap(list))));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListInsert,
                listTypeOf(elist.unwrap(list)),
                lengthOf(elist.unwrap(list)) + 1,
                abi.encodePacked(elist.unwrap(list), index, value)
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListInsert(list, index, value, result, getNewEventId());
    }

    function listConcat(elist lhs, elist rhs) external returns (elist result) {
        checkInput(elist.unwrap(lhs), typeToBitMask(ETypes.List));
        checkInput(elist.unwrap(rhs), typeToBitMask(ETypes.List));
        ETypes lhsType = listTypeOf(elist.unwrap(lhs));
        ETypes rhsType = listTypeOf(elist.unwrap(rhs));
        require(lhsType == rhsType, ListTypeMismatch(lhsType, rhsType));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListConcat,
                listTypeOf(elist.unwrap(lhs)),
                lengthOf(elist.unwrap(lhs)) + lengthOf(elist.unwrap(rhs)),
                abi.encodePacked(elist.unwrap(lhs), elist.unwrap(rhs))
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListConcat(lhs, rhs, result, getNewEventId());
    }

    function listSlice(elist list, bytes32 start, uint16 len, bytes32 defaultValue) external returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        checkInput(defaultValue, typeToBitMask(listTypeOf(elist.unwrap(list))));
        checkInput(start, typeToBitMask(ETypes.Uint256));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListSlice,
                listTypeOf(elist.unwrap(list)),
                len,
                abi.encodePacked(elist.unwrap(list), start, defaultValue)
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListSlice(list, start, len, defaultValue, result, getNewEventId());
    }

    function listRange(uint16 start, uint16 end) external returns (elist result) {
        require(start <= end, InvalidRange(start, end));

        result = elist.wrap(
            createListResultHandle(EOps.EListRange, ETypes.Uint256, end - start, abi.encodePacked(start, end))
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListRange(start, end, result, getNewEventId());
    }

    function listShuffle(elist list) external payable paying returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));
        randCounter++;
        result = elist.wrap(
            createListResultHandle(
                EOps.EListShuffle,
                listTypeOf(elist.unwrap(list)),
                lengthOf(elist.unwrap(list)),
                abi.encodePacked(elist.unwrap(list), bytes32(randCounter))
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListShuffle(list, randCounter, result, getNewEventId());
    }

    function listReverse(elist list) external returns (elist result) {
        checkInput(elist.unwrap(list), typeToBitMask(ETypes.List));

        result = elist.wrap(
            createListResultHandle(
                EOps.EListReverse,
                listTypeOf(elist.unwrap(list)),
                lengthOf(elist.unwrap(list)),
                abi.encodePacked(elist.unwrap(list))
            )
        );
        allowTransientInternal(elist.unwrap(result), msg.sender);
        emit EListReverse(list, result, getNewEventId());
    }

}
