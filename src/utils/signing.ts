import { encode } from '@msgpack/msgpack';
import { ethers, keccak256, toUtf8Bytes } from 'ethers';
import { Cloid } from './types';

// Type definitions
export type Tif = 'Alo' | 'Ioc' | 'Gtc';
export type Tpsl = 'tp' | 'sl';

export interface Signature {
  r: string;
  s: string;
  v: number;
}

export interface LimitOrderType {
  tif: Tif;
}

export interface TriggerOrderType {
  triggerPx: number;
  isMarket: boolean;
  tpsl: Tpsl;
}

export interface TriggerOrderTypeWire {
  triggerPx: string;
  isMarket: boolean;
  tpsl: Tpsl;
}

export interface OrderType {
  limit?: LimitOrderType;
  trigger?: TriggerOrderType;
}

export interface OrderTypeWire {
  limit?: LimitOrderType;
  trigger?: TriggerOrderTypeWire;
}

export interface OrderRequest {
  coin: string;
  is_buy: boolean;
  sz: number;
  limit_px: number;
  order_type: OrderType;
  reduce_only: boolean;
  cloid?: Cloid;
}

export type OidOrCloid = number | Cloid;

export interface ModifyRequest {
  oid: OidOrCloid;
  order: OrderRequest;
}

export interface CancelRequest {
  coin: string;
  oid: number;
}

export interface CancelByCloidRequest {
  coin: string;
  cloid: Cloid;
}

export interface ScheduleCancelAction {
  type: 'scheduleCancel';
  time?: number;
}

export interface OrderWire {
  a: number; // asset
  b: boolean; // isBuy
  p: string; // price
  s: string; // sz
  r: boolean; // reduceOnly
  t: OrderTypeWire; // orderType
  c?: string; // cloid
}

export interface BuilderInfo {
  b: string; // builder address
  f: number; // fee size
}

export interface SignedAction {
  action: any;
  signature: Signature;
  nonce: number;
}

const phantomDomain = {
  name: 'Exchange',
  version: '1',
  chainId: 1337,
  verifyingContract: '0x0000000000000000000000000000000000000000',
};

const agentTypes = {
  Agent: [
    { name: 'source', type: 'string' },
    { name: 'connectionId', type: 'bytes32' },
  ],
} as const;

const USD_SEND_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "destination", "type": "string" },
  { "name": "amount", "type": "string" },
  { "name": "time", "type": "uint64" },
];

const SPOT_TRANSFER_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "destination", "type": "string" },
  { "name": "token", "type": "string" },
  { "name": "amount", "type": "string" },
  { "name": "time", "type": "uint64" },
];

const WITHDRAW_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "destination", "type": "string" },
  { "name": "amount", "type": "string" },
  { "name": "time", "type": "uint64" },
];

const USD_CLASS_TRANSFER_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "amount", "type": "string" },
  { "name": "toPerp", "type": "bool" },
  { "name": "nonce", "type": "uint64" },
];

const CONVERT_TO_MULTI_SIG_USER_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "signers", "type": "string" },
  { "name": "nonce", "type": "uint64" },
];

const MULTI_SIG_ENVELOPE_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "multiSigActionHash", "type": "bytes32" },
  { "name": "nonce", "type": "uint64" },
];

const AGENT_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "agentAddress", "type": "address" },
  { "name": "agentName", "type": "string" },
  { "name": "nonce", "type": "uint64" },
];

const APPROVE_BUILDER_FEE_SIGN_TYPES = [
  { "name": "hyperliquidChain", "type": "string" },
  { "name": "maxFeeRate", "type": "string" },
  { "name": "builder", "type": "address" },
  { "name": "nonce", "type": "uint64" },
];

/**
 * Removes trailing zeros from a string representation of a number.
 * This is useful when working with price and size fields directly.
 *
 * Hyperliquid API requires that price ('p') and size ('s') fields do not contain trailing zeros.
 * For example, "12345.0" should be "12345" and "0.123450" should be "0.12345".
 * This function ensures that all numeric string values are properly formatted.
 *
 * @param value - The string value to normalize
 * @returns The normalized string without trailing zeros
 */
export function removeTrailingZeros(value: string): string {
  if (!value.includes('.')) return value;

  const normalized = value.replace(/\.?0+$/, '');
  if (normalized === '-0') return '0';
  return normalized;
}

/**
 * Normalizes an object by removing trailing zeros from price ('p') and size ('s') fields.
 * This is useful when working with actions that contain these fields.
 *
 * Hyperliquid API requires that price ('p') and size ('s') fields do not contain trailing zeros.
 * This function recursively processes an object and its nested properties to ensure all
 * price and size fields are properly formatted according to API requirements.
 *
 * This helps prevent the "L1 error: User or API Wallet 0x... does not exist" error
 * that can occur when trailing zeros are present in these fields.
 *
 * @param obj - The object to normalize
 * @returns A new object with normalized price and size fields
 */
export function normalizeTrailingZeros<T>(obj: T): T {
  if (!obj || typeof obj !== 'object') return obj;

  // Handle arrays
  if (Array.isArray(obj)) {
    return obj.map(item => normalizeTrailingZeros(item)) as unknown as T;
  }

  // Process object properties
  const result = { ...obj };

  for (const key in result) {
    if (Object.prototype.hasOwnProperty.call(result, key)) {
      const value = result[key];

      // Recursively process nested objects
      if (value && typeof value === 'object') {
        result[key] = normalizeTrailingZeros(value);
      }
      // Handle price and size fields
      else if ((key === 'p' || key === 's') && typeof value === 'string') {
        result[key] = removeTrailingZeros(value) as any;
      }
    }
  }

  return result;
}

// Helper functions
export function orderTypeToWire(orderType: OrderType): OrderTypeWire {
  if (orderType.limit) {
    return { limit: orderType.limit };
  } else if (orderType.trigger) {
    return {
      trigger: {
        isMarket: orderType.trigger.isMarket,
        triggerPx: floatToWire(Number(orderType.trigger.triggerPx)),
        tpsl: orderType.trigger.tpsl,
      },
    };
  }
  // Default to a market order if not specified
  return { limit: { tif: 'Ioc' } };
}

export function addressToBytes(address: string): Uint8Array {
  return ethers.getBytes(address);
}

export function actionHash(action: any, vaultAddress: string | undefined, nonce: number): string {
  // Normalize the action to remove trailing zeros from price and size fields
  const normalizedAction = normalizeTrailingZeros(action);

  // Pack the action using msgpack
  const msgPackBytes = encode(normalizedAction);

  // Calculate total bytes needed: msgpack bytes + 8 bytes for nonce + 1 byte flag + optional address bytes
  const addressBytes = vaultAddress ? addressToBytes(vaultAddress) : new Uint8Array(0);
  const totalLength = msgPackBytes.length + 8 + 1 + (vaultAddress ? addressBytes.length : 0);

  // Create a buffer for all the data
  const data = new Uint8Array(totalLength);

  // Set the msgpack bytes
  data.set(msgPackBytes, 0);

  // Set the nonce (8 bytes, big endian)
  const view = new DataView(data.buffer);
  view.setBigUint64(msgPackBytes.length, BigInt(nonce), false); // false = big endian

  // Set the flag byte (0x00 if no vault address, 0x01 if there is one)
  if (!vaultAddress) {
    view.setUint8(msgPackBytes.length + 8, 0);
  } else {
    view.setUint8(msgPackBytes.length + 8, 1);
    // Set the address bytes
    data.set(addressBytes, msgPackBytes.length + 9);
  }

  // Return the keccak256 hash
  return keccak256(data);
}

export function constructPhantomAgent(hash: string, isMainnet: boolean) {
  return { source: isMainnet ? 'a' : 'b', connectionId: hash };
}

export async function signL1Action(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  activePool: string | undefined,
  nonce: number,
  isMainnet: boolean
): Promise<Signature> {
  const hash = actionHash(action, activePool, nonce);
  // console.log("==== SIGN L1 ACTION ====");
  // console.log("hash", hash);
  const phantomAgent = constructPhantomAgent(hash, isMainnet);

  const data = {
    domain: phantomDomain,
    types: agentTypes,
    primaryType: 'Agent',
    message: phantomAgent,
  };

  // Ensure we return a properly structured signature object
  const signature = await signInner(wallet, data);
  return signature;
}

export async function signUserSignedAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  payloadTypes: any,
  primaryType: string,
  isMainnet: boolean
): Promise<Signature> {
  action.signatureChainId = '0x66eee';
  action.hyperliquidChain = isMainnet ? 'Mainnet' : 'Testnet';

  const data = {
    domain: {
      name: 'HyperliquidSignTransaction',
      version: '1',
      chainId: 421614,
      verifyingContract: "0x0000000000000000000000000000000000000000",
    },
    types: {
      primary_type: payloadTypes,
      "EIP712Domain": [
        { "name": "name", "type": "string" },
        { "name": "version", "type": "string" },
        { "name": "chainId", "type": "uint256" },
        { "name": "verifyingContract", "type": "address" },
      ],
    },
    primaryType,
    message: action,
  };
  return signInner(wallet, data);
}

export function addMultiSigTypes(signTypes: any): any {
  const enrichedSignTypes = [];
  let enriched = false;
  for (const signType of signTypes) {
    enrichedSignTypes.push(signType);
    if (signType.name === "hyperliquidChain") {
      enriched = true;
      enrichedSignTypes.push({
        name: "payloadMultiSigUser",
        type: "address",
      });
      enrichedSignTypes.push({
        name: "outerSigner",
        type: "address",
      });
    }
  }
  if (!enriched) {
    console.warn('"hyperliquidChain" missing from sign_types. sign_types was not enriched with multi-sig signing types');
  }
  return enrichedSignTypes;
}

export function addMultiSigFields(action: any, payloadMultiSigUser: string, outerSigner: string): any {
  // Add multi-sig fields to action
  return {
    ...action,
    payloadMultiSigUser: payloadMultiSigUser.toLowerCase(),
    outerSigner: outerSigner.toLowerCase(),
  };
}

export async function signMultiSigUserSignedActionPayload(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean,
  signTypes: any,
  txType: string,
  payloadMultiSigUser: string,
  outerSigner: string
): Promise<Signature> {
  const multiSigAction = addMultiSigFields(action, payloadMultiSigUser, outerSigner);
  const multiSigTypes = addMultiSigTypes(signTypes);

  return await signUserSignedAction(wallet, multiSigAction, multiSigTypes, txType, isMainnet);
}

export async function signMultiSigL1ActionPayload(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean,
  vaultAddress: string,
  timestamp: number,
  payloadMultiSigUser: string,
  outerSigner: string
): Promise<Signature> {
  const multiSigAction = [payloadMultiSigUser.toLowerCase(), outerSigner.toLowerCase(), action];

  return await signL1Action(wallet, multiSigAction, vaultAddress, timestamp, isMainnet);
}

export async function signMultiSigAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean,
  vaultAddress: string | undefined,
  nonce: number
): Promise<Signature> {
  const actionWithoutType = { ...action };
  delete actionWithoutType.type;
  const multiSigActionHash = actionHash(actionWithoutType, vaultAddress, nonce);
  const envelope = {
    multiSigActionHash,
    nonce,
  };
  return await signUserSignedAction(wallet, envelope, MULTI_SIG_ENVELOPE_SIGN_TYPES, "HyperliquidTransaction:SendMultiSig", isMainnet);
}

export async function signUsdTransferAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, USD_SEND_SIGN_TYPES, "HyperliquidTransaction:UsdSend", isMainnet);
}

export async function signSpotTransferAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, SPOT_TRANSFER_SIGN_TYPES, "HyperliquidTransaction:SpotSend", isMainnet);
}

export async function signWithdrawFromBridgeAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, WITHDRAW_SIGN_TYPES, "HyperliquidTransaction:Withdraw", isMainnet);
}

export async function signUsdClassTransferAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, USD_CLASS_TRANSFER_SIGN_TYPES, "HyperliquidTransaction:UsdClassTransfer", isMainnet);
}

export async function signConvertToMultiSigUserAction(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, CONVERT_TO_MULTI_SIG_USER_SIGN_TYPES, "HyperliquidTransaction:ConvertToMultiSigUser", isMainnet);
}

export async function signAgent(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, AGENT_SIGN_TYPES, "HyperliquidTransaction:ApproveAgent", isMainnet);
}

export async function signApproveBuilderFee(
  wallet: ethers.Wallet | ethers.HDNodeWallet,
  action: any,
  isMainnet: boolean
): Promise<Signature> {
  return await signUserSignedAction(wallet, action, APPROVE_BUILDER_FEE_SIGN_TYPES, "HyperliquidTransaction:ApproveBuilderFee", isMainnet);
}

function splitSig(sig: string): Signature {
  const { r, s, v } = ethers.Signature.from(sig);
  return { r, s, v };
}

export async function signInner(wallet: ethers.Wallet | ethers.HDNodeWallet, data: any): Promise<Signature> {
  // console.log("==== SIGN INNER ====");
  // console.log("Data to sign", JSON.stringify(data, null, 2));
  const signature = await wallet.signTypedData(data.domain, data.types, data.message);
  return splitSig(signature);
}

export function floatToWire(x: number): string {
  const rounded = x.toFixed(8);
  if (Math.abs(parseFloat(rounded) - x) >= 1e-12) {
    console.warn(`floatToWire causes rounding: ${x}`);
  }
  let normalized = rounded.replace(/\.?0+$/, '');
  if (normalized === '-0') normalized = '0';
  return normalized;
}

export function floatToIntForHashing(x: number): number {
  // Convert float to int for hashing
  return floatToInt(x, 8);
}

export function floatToUsdInt(x: number): number {
  // Convert float to USD int
  return floatToInt(x, 6);
}

export function floatToInt(x: number, power: number): number {
  // // Convert float to int with specified power
  // return Math.floor(x * Math.pow(10, power));
  const withDecimals = x * Math.pow(10, power);
  if (Math.abs(Math.round(withDecimals) - withDecimals) >= 1e-3) {
    console.warn("floatToInt causes rounding", x);
  }
  return Math.round(withDecimals);
}

export function getTimestampMs(): number {
  // Get current timestamp in milliseconds
  return Date.now();
}

export function orderRequestToOrderWire(order: OrderRequest, asset: number): OrderWire {
  // Convert order request to wire format
  const orderWire: OrderWire = {
    a: asset,
    b: order.is_buy,
    p: floatToWire(order.limit_px),
    s: floatToWire(order.sz),
    r: order.reduce_only,
    t: orderTypeToWire(order.order_type),
  };
  if (order.cloid) {
    orderWire.c = order.cloid;
  }
  return orderWire;
}

export function orderWiresToOrderAction(orderWires: OrderWire[], builder?: BuilderInfo): any {
  // Convert order wires to order action
  const action: any = {
    type: 'order',
    orders: orderWires,
    grouping: 'na',
  };

  // Include builder if provided - directly pass the builder object as in Python
  if (builder) {
    action.builder = builder;
  }

  return action;
}
