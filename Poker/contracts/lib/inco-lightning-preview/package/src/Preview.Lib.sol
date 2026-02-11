// SPDX-License-Identifier: No License
pragma solidity ^0.8;

import {IIncoLightningPreview} from "./IIncoLightningPreview.sol";
import {inco, ebool, euint256, e} from "@inco/lightning/src/Lib.sol";
import {ETypes} from "@inco/lightning/src/Types.sol";
import {elist, IndexOutOfRange, InvalidRange, SliceOutOfRange, UnsupportedListType} from "./TypesPreview.sol";

// forge-lint: disable-next-line(screaming-snake-case-const)
IIncoLightningPreview constant incoPreview = IIncoLightningPreview(address(inco));

/// @title Inco Lightning Preview Library
/// @author Inco
/// @notice You can use this library to try out experimental features before they get released
/// @dev If some library functions should be in preview, declare an ePreview lib here
/// @custom:experimental This library contains experimental features, and API may change or support can be dropped. Use at your own risk.
library ePreview {

    /**
     * @notice  Returns the type of the elements contained within the list. This is a pure function that does not require any gas to call.
     * @param handle EList handle to read contrainer type from.
     * @return ret Type of each element in the list.
     */
    function listTypeOf(elist handle) internal pure returns (ETypes ret) {
        return ETypes(uint8(uint256(elist.unwrap(handle)) >> 16));
    }

    /**
     * @notice  Creates a new empty list and returns a new elist handle. Type must be specified ahead of time and can not be changed.
     * @param listType Type of each element in the list. This can not be changed
     * @return ret A new elist handle
     */
    function newEList(ETypes listType) internal returns (elist ret) {
        return incoPreview.newEList(new bytes32[](0), listType);
    }

    /**
     * @notice  Creates a new list from existing array of handles and returns a new elist handle. Type must be specified ahead of time and can not be changed. The handle's type must match the type of the list inner type, otherwise it will revert.
     * @param handles An array of handles to create a new list from
     * @param listType Type of each element in the list. This can not be changed and must match the type of each handle in the array.
     * @return ret A new elist handle
     */
    function newEList(bytes32[] memory handles, ETypes listType) internal returns (elist ret) {
        return incoPreview.newEList(handles, listType);
    }

    /**
     * @notice  Takes an array of user encrypted ciphertexts and returns a new elist handle. Expected type must be specified ahead of time and can not be changed. The ciphertext's type must match the type of the list inner type, otherwise it will revert.
     * @param ciphertexts An array of encrypted user inputs to create a new list from
     * @param listType Expected type of each element in the list. This can not be changed and must match the type of each ciphertext in the array.
     * @param user Address of the user encrypting the ciphertexts.
     * @return ret A new elist handle
     * @dev each ciphertext costs the inco fee
     */
    function newEList(bytes[] memory ciphertexts, ETypes listType, address user) internal returns (elist ret) {
        return incoPreview.newEList{value: inco.getFee() * ciphertexts.length}(ciphertexts, listType, user);
    }

    /**
     * @notice  Appends an element of type ETypes.Bool at the end of a list, returning a new modified list handle.
     * @param a An elist handle to append to. Must contain values of type ETypes.Bool.
     * @param b Element value to be appended to the list. Must match the elist's inner type ETypes.Bool.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */
    function append(elist a, ebool b) internal returns (elist ret) {
        return incoPreview.listAppend(a, ebool.unwrap(e.s(b)));
    }

    /**
     * @notice  Appends an element of type ETypes.Uint256 at the end of a list, returning a new modified list handle.
     * @param a An elist handle to append to. Must contain values of type ETypes.Uint256.
     * @param b Element value to be appended to the list. Must match the elist's inner type ETypes.Uint256.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */
    function append(elist a, euint256 b) internal returns (elist ret) {
        return incoPreview.listAppend(a, euint256.unwrap(e.s(b)));
    }

    /**
     * @notice  Replaces an element at some hidden index "i" and returns a new modified list.
     * @param a EList handle to modify element in.
     * @param i Hidden index position of an element to modify.
     * @param b Element value to be changed if the index is within range. Will return the original list if the index is out of range. Must match the elist's inner type of type ETypes.Bool
     * @return ret A new elist handle
     */
    function set(elist a, euint256 i, ebool b) internal returns (elist ret) {
        return incoPreview.listSet(a, euint256.unwrap(e.s(i)), ebool.unwrap(e.s(b)));
    }

    /**
     * @notice  Replaces an element at some hidden index "i" and returns a new modified list.
     * @param a EList handle to modify element in.
     * @param i Hidden index position of an element to modify.
     * @param b Element value to be changed if the index is within range. Will return the original list if the index is out of range. Must match the elist's inner type of type ETypes.Uint256
     * @return ret A new elist handle
     */
    function set(elist a, euint256 i, euint256 b) internal returns (elist ret) {
        return incoPreview.listSet(a, euint256.unwrap(e.s(i)), euint256.unwrap(e.s(b)));
    }

    /**
     * @notice  Replaces an element at index "i" and returns a new modified list.
     * @param a EList handle to modify element in.
     * @param i Index position of element to modify.
     * @param b Element value to be changed if the index is within range. Will revert if the index is out of range. Must match the elist's inner type of type ETypes.Bool
     * @return ret A new elist handle
     */
    function set(elist a, uint16 i, ebool b) internal returns (elist ret) {
        require(i < length(a), IndexOutOfRange(i, length(a)));
        return incoPreview.listSet(a, euint256.unwrap(e.asEuint256(uint256(i))), ebool.unwrap(e.s(b)));
    }
    /**
     * @notice  Replaces an element at index "i" and returns a new modified list.
     * @param a EList handle to modify element in.
     * @param i Index position of element to modify.
     * @param b Element value to be changed if the index is within range. Will revert if the index is out of range. Must match the elist's inner type of type ETypes.Bool
     * @return ret A new elist handle
     */

    function set(elist a, uint16 i, euint256 b) internal returns (elist ret) {
        require(i < length(a), IndexOutOfRange(i, length(a)));
        return incoPreview.listSet(a, euint256.unwrap(e.asEuint256(uint256(i))), euint256.unwrap(e.s(b)));
    }

    /**
     * @notice  Return hidden element at some hidden position. Returns a handle to the hidden element if the index is within range, otherwise returns the default value.
     * @param a EList handle to get element from.
     * @param i Hidden index position to get element at.
     * @param defaultValue A default element value to be returned if index is out of range. Must match the elist's inner type of type ETypes.Bool.
     * @return ret A new handle for the element or the defaultValue
     */
    function getOr(elist a, euint256 i, ebool defaultValue) internal returns (ebool ret) {
        return ebool.wrap(incoPreview.listGetOr(a, euint256.unwrap(e.s(i)), ebool.unwrap(e.s(defaultValue))));
    }
    /**
     * @notice  Return hidden element at some hidden position. Returns a handle to the hidden element if the index is within range, otherwise returns the default value.
     * @param a EList handle to get element from.
     * @param i Hidden index position to get element at.
     * @param defaultValue A default element value to be returned if index is out of range. Must match the elist's inner type of type ETypes.Uint256.
     * @return ret A new handle for the element or the defaultValue
     */

    function getOr(elist a, euint256 i, euint256 defaultValue) internal returns (euint256 ret) {
        return euint256.wrap(incoPreview.listGetOr(a, euint256.unwrap(e.s(i)), euint256.unwrap(e.s(defaultValue))));
    }
    /**
     * @notice  Return hidden element at a known position. Returns a handle to the hidden ETypes.Bool element if the index is within range, otherwise reverts.
     * @param a EList handle to get element from.
     * @param i Index position to get element at.
     * @return ret Returns a handle for the element of type ETypes.Bool.
     */

    function getEbool(elist a, uint16 i) internal returns (ebool ret) {
        return ebool.wrap(incoPreview.listGet(a, i));
    }
    /**
     * @notice  Return hidden element at a known position. Returns a handle to the hidden ETypes.Uint256 element if the index is within range, otherwise reverts.
     * @param a EList handle to get element from.
     * @param i Index position to get element at.
     * @return ret Returns a handle for the element of type ETypes.Uint256.
     */

    function getEuint256(elist a, uint16 i) internal returns (euint256 ret) {
        return euint256.wrap(incoPreview.listGet(a, i));
    }

    /**
     * @notice  Inserts a hidden element at a desired hidden position, returns a new modified list.
     * @param a An elist handle to insert into.
     * @param i Hidden index position to insert at. If the index is out of range, the element will be appended to the end of the list.
     * @param b Element value to be inserted to the list. Must match the elist's inner type of type ETypes.Bool.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */
    function insert(elist a, euint256 i, ebool b) internal returns (elist ret) {
        return incoPreview.listInsert(a, euint256.unwrap(e.s(i)), ebool.unwrap(e.s(b)));
    }
    /**
     * @notice  Inserts a hidden element at a desired position, returns a new modified list.
     * @param a An elist handle to insert into.
     * @param i Index position to insert at. If the index is out of range, it will revert.
     * @param b Element value to be inserted to the list. Must match the elist's inner type of type ETypes.Bool.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */

    function insert(elist a, uint16 i, ebool b) internal returns (elist ret) {
        require(i < length(a), IndexOutOfRange(i, length(a)));
        return incoPreview.listInsert(a, euint256.unwrap(e.asEuint256(uint256(i))), ebool.unwrap(e.s(b)));
    }
    /**
     * @notice  Inserts a hidden element at a desired hidden position, returns a new modified list.
     * @param a An elist handle to insert into.
     * @param i Hidden index position to insert at. If the index is out of range, the element will be appended to the end of the list.
     * @param b Element value to be inserted to the list. Must match the elist's inner type of type ETypes.Uint256.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */

    function insert(elist a, euint256 i, euint256 b) internal returns (elist ret) {
        return incoPreview.listInsert(a, euint256.unwrap(e.s(i)), euint256.unwrap(e.s(b)));
    }
    /**
     * @notice  Inserts a hidden element at a desired position, returns a new modified list.
     * @param a An elist handle to insert into.
     * @param i Index position to insert at. If the index is out of range, it will revert.
     * @param b Element value to be inserted to the list. Must match the elist's inner type of type ETypes.Uint256.
     * @return ret A new elist handle. The new list will have a length of len(a)+1.
     */

    function insert(elist a, uint16 i, euint256 b) internal returns (elist ret) {
        require(i < length(a), IndexOutOfRange(i, length(a)));
        return incoPreview.listInsert(a, euint256.unwrap(e.asEuint256(uint256(i))), euint256.unwrap(e.s(b)));
    }

    /**
     * @notice  Concatenates two elists into one, returns a new concatenated elist. Both lists must have the same inner type. The length of the new list will be length(list1)+length(list2)
     * @param a EList handle to be prepended
     * @param b EList handle to be appended
     * @return ret A new elist handle containing elements from both A and B with length of len(list1)+len(list2).
     */
    function concat(elist a, elist b) internal returns (elist ret) {
        return incoPreview.listConcat(a, b);
    }

    /**
     * @notice  Takes in start and end positions both in plaintext. Returns a new sliced list of length “end-start”. If start or end are out of bounds, it will revert. The end index must be greater or equal the start index.
     * @param a EList handle to be sliced
     * @param start Starting index of the slice, in plaintext. Start is inclusive, meaning if start is 0, the first element will be included in the new slice.
     * @param end End index of the slice, in plaintext. End is exclusive and must be greater or equal start and within the bounds of the list length.
     * @return ret A new sliced list with a new length of “end-start”.
     */
    function slice(elist a, uint16 start, uint16 end) internal returns (elist ret) {
        require(end >= start, InvalidRange(start, end));
        require(end <= length(a), SliceOutOfRange(start, end, length(a)));
        require(start < length(a), SliceOutOfRange(start, end, length(a)));
        bytes32 defaultValue;
        if (ETypes.Uint256 == listTypeOf(a)) {
            defaultValue = euint256.unwrap(e.asEuint256(0));
        } else if (ETypes.Bool == listTypeOf(a)) {
            defaultValue = ebool.unwrap(e.asEbool(false));
        } else {
            revert UnsupportedListType(listTypeOf(a));
        }
        return incoPreview.listSlice(a, euint256.unwrap(e.asEuint256(start)), end - start, defaultValue);
    }
    /**
     * @notice  sliceLen() is a variant of slice() but allows to slice at some hidden index specifying a length instead of end position. Returns a new sliced list of length of “len”.
     * @param a EList handle to be sliced, must be of type ETypes.Uint256.
     * @param start Hidden starting index of the slice. Start is inclusive, meaning if start is 0, the first element will be included in the new slice. If start is out of bounds, all elements in the returned slice will be the default element.
     * @param len Length of the desired slice. If the length is out of bounds, remaining elements will be filled with the provided default value.
     * @param defaultValue Default value to fill the remaining elements of the slice if out of range.
     * @return ret a new sliced list with a new length of "len".
     */

    function sliceLen(elist a, euint256 start, uint16 len, euint256 defaultValue) internal returns (elist ret) {
        return incoPreview.listSlice(a, euint256.unwrap(e.s(start)), len, euint256.unwrap(e.s(defaultValue)));
    }
    /**
     * @notice  sliceLen() is a variant of slice() but allows to slice at some hidden index specifying a length instead of end position. Returns a new sliced list of length of “len”.
     * @param a EList handle to be sliced. List type must be of type ETypes.EBool.
     * @param start Hidden starting index of the slice. Start is inclusive, meaning if start is 0, the first element will be included in the new slice.
     * @param len Length of the desired slice. If the length is out of bounds, remaining elements will be filled with the provided default value.
     * @param defaultValue Default value to fill the remaining elements of the slice if out of range.
     * @return ret a new sliced list with a new length of "len".
     */

    function sliceLen(elist a, euint256 start, uint16 len, ebool defaultValue) internal returns (elist ret) {
        return incoPreview.listSlice(a, euint256.unwrap(e.s(start)), len, ebool.unwrap(e.s(defaultValue)));
    }

    /**
     * @notice  Creates a new list (or a “set”) and populates it with ordered values from within range. The length of the new list will be equal to “end-start”.
     * @param start Start value of the range, inclusive.
     * @param end End of the range, exclusive. Must be greater or equal start.
     * @return ret A new elist handle containing a range of unique elements with the length of “end-start”
     */
    function range(uint16 start, uint16 end) internal returns (elist ret) {
        return incoPreview.listRange(start, end);
    }

    /**
     * @notice  Deterministically shuffles elements within a list, returning a new shuffled list with the same length.
     * @param a elist handle to be shuffled
     * @return ret A new elist handle with elements shuffled where each element is equally likely to be in any position in the new list.
     */
    function shuffle(elist a) internal returns (elist ret) {
        return incoPreview.listShuffle{value: inco.getFee()}(a);
    }

    /**
     * @notice  A convenience function equivalent to range() followed by shuffle(). It returns an elist containing the elements from start to end in a random order.
     * @param start Start value of the range, inclusive.
     * @param end End of the range, exclusive. Must be greater or equal start.
     * @return ret A new elist handle containing a range of unique elements with the length of “end-start” in a random order.
     */
    function shuffledRange(uint16 start, uint16 end) internal returns (elist ret) {
        return incoPreview.listShuffle{value: inco.getFee()}(incoPreview.listRange(start, end));
    }

    /**
     * @notice  Reverses the order of elements in a list, first element becomes last, and so on.
     * @param a Elist handle to be reversed
     * @return ret A new elist handle with elements in reverse order
     */
    function reverse(elist a) internal returns (elist ret) {
        return incoPreview.listReverse(a);
    }

    /**
     * @notice  Returns the length of the list in plaintext. It’s a pure function that doesn’t require any gas to call.
     * @param a EList handle to read the length from
     * @return len The length of the list in plaintext
     */
    function length(elist a) internal pure returns (uint16 len) {
        return incoPreview.lengthOf(elist.unwrap(a));
    }

}
