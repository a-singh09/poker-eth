// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {ETypes} from "@inco/lightning/src/Types.sol";

type elist is bytes32;

error IndexOutOfRange(uint16 i, uint16 len);
error SliceOutOfRange(uint16 start, uint16 end, uint16 len);
error ZeroLength();
error InvalidRange(uint16 start, uint16 end);
error ListTypeMismatch(ETypes lhs, ETypes rhs);
error UnsupportedListType(ETypes listType);
error UnsupportedType(ETypes actual);

function isEList(ETypes t) pure returns (bool) {
    return t == ETypes.List;
}
