// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {PokerToken} from "../src/PokerToken.sol";
import {PokerGame} from "../src/PokerGame.sol";

contract DeployPokerScript is Script {
    function run() external returns (PokerToken token, PokerGame game) {
        string memory privateKeyRaw = vm.envString("PRIVATE_KEY");
        uint256 deployerPrivateKey = _parsePrivateKey(privateKeyRaw);
        address deployer = vm.addr(deployerPrivateKey);

        // Optional .env values; default to deployer.
        address treasury = vm.envOr("TREASURY", deployer);
        address backend = vm.envOr("BACKEND", deployer);

        vm.startBroadcast(deployerPrivateKey);

        token = new PokerToken(treasury);
        game = new PokerGame(address(token), treasury);

        if (backend != deployer) {
            game.setBackend(backend);
        }

        vm.stopBroadcast();

        console2.log("Deployer:", deployer);
        console2.log("Treasury:", treasury);
        console2.log("Backend:", backend);
        console2.log("PokerToken:", address(token));
        console2.log("PokerGame:", address(game));
    }

    function _parsePrivateKey(string memory raw) internal pure returns (uint256) {
        bytes memory b = bytes(raw);
        if (b.length >= 2 && b[0] == "0" && (b[1] == "x" || b[1] == "X")) {
            return vm.parseUint(raw);
        }
        return vm.parseUint(string.concat("0x", raw));
    }
}
