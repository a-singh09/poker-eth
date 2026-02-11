// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IIncoLightning} from "@inco/lightning/src/IIncoLightning.sol";
import {IEList} from "./lightning-parts/IEList.sol";

interface IIncoLightningPreview is IIncoLightning, IEList {}
