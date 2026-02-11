// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IncoTest} from "@inco/lightning/src/test/IncoTest.sol";
import {CONTRACT_NAME, MAJOR_VERSION} from "@inco/lightning/src/version/IncoLightningConfig.sol";
import {IncoLightningPreview} from "../IncoLightningPreview.sol";
import {inco} from "@inco/lightning/src/Lib.sol";
import {console} from "forge-std/console.sol";
import {IncoLightning} from "@inco/lightning/src/IncoLightning.sol";

contract PreviewIncoTest is IncoTest {

    function setUp() public virtual override {
        super.setUp();
        bytes32 salt = getSalt(CONTRACT_NAME, MAJOR_VERSION, testDeployer, "");

        IncoLightningPreview newImplem = new IncoLightningPreview(
            // a new inco lightning instance is used a fallback implem for non preview features
            address(new IncoLightning(salt, inco.incoVerifier())),
            address(inco.incoVerifier())
        );
        vm.prank(owner);
        inco.upgradeToAndCall(address(newImplem), "");
        console.log("inco address is %s", vm.toString(address(inco)));
        vm.getRecordedLogs(); // clear the upgrade log
    }

    function testExample() public pure {
        return;
    }

}
