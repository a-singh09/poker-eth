// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IncoLightningPreview} from "./IncoLightningPreview.sol";
import {IIncoLightningPreview} from "./IIncoLightningPreview.sol";
import {DeployUtils} from "@inco/lightning/src/DeployUtils.sol";
import {IncoLightning} from "@inco/lightning/src/IncoLightning.sol";
import {IIncoLightning} from "@inco/lightning/src/interfaces/IIncoLightning.sol";
import {IIncoVerifier} from "@inco/lightning/src/interfaces/IIncoVerifier.sol";
import {IQuoteVerifier} from "@inco/lightning/src/interfaces/automata-interfaces/IQuoteVerifier.sol";
import {console} from "forge-std/console.sol";

contract PreviewDeployUtils is DeployUtils {

    function deployLightningPreview(bytes32 lightningSalt, bytes32 verifierSalt, address deployer)
        internal
        returns (IIncoLightningPreview lightningPreview)
    {
        address verifierAddress = computeAddressFromSalt(verifierSalt);
        IncoLightning lightningImplem = new IncoLightning(lightningSalt, IIncoVerifier(verifierAddress));
        IncoLightningPreview lightningPreviewImplem =
            new IncoLightningPreview(address(lightningImplem), address(lightningImplem.incoVerifier()));
        lightningPreview = IIncoLightningPreview(
            deployProxy({
                salt: lightningSalt,
                implem: address(lightningPreviewImplem),
                initCall: abi.encodeWithSelector(
                    IIncoLightning.initialize.selector,
                    deployer // owner
                )
            })
        );
    }

    function deployIncoLightningPreviewUsingConfig(address deployer, string memory pepper, IQuoteVerifier quoteVerifier)
        internal
        returns (IIncoLightningPreview lightningPreviewProxy, IIncoVerifier verifierProxy)
    {
        (bytes32 lightningSalt, bytes32 verifierSalt) = getIncoSalts(deployer, pepper);
        console.log(
            "Deploying Inco with preview features with deployerAddress: %s, lightning salt: %s",
            vm.toString(deployer),
            vm.toString(lightningSalt)
        );
        lightningPreviewProxy = deployLightningPreview(lightningSalt, verifierSalt, deployer);
        verifierProxy =
            deployVerifier(verifierSalt, IIncoLightning(address(lightningPreviewProxy)), deployer, quoteVerifier);
    }

}
