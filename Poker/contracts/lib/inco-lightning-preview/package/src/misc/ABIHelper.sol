// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {Session} from "@inco/lightning/src/periphery/SessionVerifier.sol";

// @dev this contract is not used on-chain, it is only used to generate the
// ABI of some symbols that are not exposed directly by the IncoLightning or
// periphery contracts, but are needed for the JS SDK.
contract ABIHelper {

    function getSession() public pure returns (Session memory) {
        revert("This function exists only to include Session struct in ABI");
    }

}
