// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IncoLightning} from "@inco/lightning/src/IncoLightning.sol";
import {
    CONTRACT_NAME,
    MAJOR_VERSION,
    MINOR_VERSION,
    PATCH_VERSION
} from "@inco/lightning/src/version/IncoLightningConfig.sol";
import {Version} from "@inco/lightning/src/version/Version.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {EList} from "./lightning-parts/EList.sol";
import {VerifierAddressGetter} from "@inco/lightning/src/lightning-parts/primitives/VerifierAddressGetter.sol";

contract IncoLightningPreview is EList, UUPSUpgradeable, Version, OwnableUpgradeable {

    IncoLightning private immutable LIGHTNING;

    // Note passing in address rather than IncoLightning directly since the contracts mismatch due to different
    // remappings
    constructor(address _lightningAddress, address _verifierAddress)
        VerifierAddressGetter(_verifierAddress)
        Version(
            MAJOR_VERSION,
            MINOR_VERSION,
            PATCH_VERSION,
            IncoLightning(_lightningAddress).salt(),
            string(abi.encodePacked(CONTRACT_NAME, "Preview"))
        )
    {
        LIGHTNING = IncoLightning(_lightningAddress);
    }

    function includesPreviewFeatures() public pure returns (bool) {
        return true;
    }

    function _authorizeUpgrade(address) internal view override {
        require(msg.sender == owner());
    }

    function initialize(address owner) public initializer {
        __Ownable_init(owner);
    }

    fallback() external {
        // get facet from function selector
        address logic = address(LIGHTNING);
        // Execute external calls using delegatecall on core and return any value.
        assembly {
            // copy function selector and any arguments
            calldatacopy(0, 0, calldatasize())
            // execute function call using the facet
            let result := delegatecall(gas(), logic, 0, calldatasize(), 0, 0)
            // get any return value
            returndatacopy(0, 0, returndatasize())
            // return any return value or error back to the caller
            switch result
            case 0 { revert(0, returndatasize()) }
            default { return(0, returndatasize()) }
        }
    }

}
