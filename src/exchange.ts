import crypto from 'crypto';
import { Wallet, HDNodeWallet } from 'ethers';
import { API } from './api';
import { Info } from './info';
import { MAINNET_API_URL } from './utils/constants';
import {
  Cloid,
  Meta,
  SpotMeta
} from './utils/types';
import {
  OrderRequest,
  ModifyRequest,
  CancelRequest,
  CancelByCloidRequest,
  OrderType,
  OidOrCloid,
  ScheduleCancelAction,
  floatToUsdInt,
  getTimestampMs,
  orderRequestToOrderWire,
  orderWiresToOrderAction,
  signAgent,
  signApproveBuilderFee,
  signConvertToMultiSigUserAction,
  signL1Action,
  signMultiSigAction,
  signSpotTransferAction,
  signUsdClassTransferAction,
  signUsdTransferAction,
  signWithdrawFromBridgeAction,
  BuilderInfo,
  SignedAction
} from './utils/signing';

// Note: Since we couldn't create the signing.ts file, imports from that file are missing
// In a real implementation, you would import the signing functions from './utils/signing'

export class Exchange extends API {
  // Default Max Slippage for Market Orders 5%
  static readonly DEFAULT_SLIPPAGE = 0.05;

  private wallet: Wallet | HDNodeWallet;
  private info: Info;
  private vaultAddress?: string;
  private accountAddress: string;

  constructor(
    wallet: Wallet | HDNodeWallet,
    baseUrl?: string,
    meta?: Meta,
    vaultAddress?: string,
    accountAddress?: string,
    spotMeta?: SpotMeta
  ) {
    super(baseUrl);
    this.wallet = wallet;
    this.info = new Info(baseUrl, true, meta, spotMeta);
    this.vaultAddress = vaultAddress;
    this.accountAddress = accountAddress || wallet.address;
  }

  private async _postAction(action: any, signature: any, nonce: number): Promise<any> {
    // Format payload according to Hyperliquid API requirements
    const payload: any = {
      action: action,
      signature: signature,
      nonce: nonce
    };

    // Include vaultAddress for all action types except usdClassTransfer
    if (this.vaultAddress && action.type !== 'usdClassTransfer') {
      payload.vaultAddress = this.vaultAddress;
    }

    // console.log('Final API payload:', JSON.stringify(payload, null, 2));
    return await this.post('/exchange', payload);
  }

  private async _slippagePrice(
    name: string,
    isBuy: boolean,
    slippage: number,
    px?: number
  ): Promise<number> {
    const coin = this.info.getNameToCoin(name);
    if (!px) {
      //  Get midprice
      const allMids = await this.info.allMids();
      const midPx = allMids[coin];
      px = parseFloat(midPx);
    }

    const asset = this.info.getCoinToAsset(coin);
    //  spot assets start at 10000
    const isSpot = asset >= 10_000;

    // Calculate Slippage
    if (isBuy) {
      px *= (1 + slippage);
    } else {
      px *= (1 - slippage);
    }

    // Format to 5 significant digits
    const formattedPx = parseFloat(px.toPrecision(5));

    // Determine decimal places based on asset type
    const decimalPlaces = (isSpot ? 8 : 6) - this.info.getAssetToSzDecimals(asset);

    // Round to the determined decimal places
    const factor = 10 ** decimalPlaces;
    return Math.round(formattedPx * factor) / factor;
  }

  public getNonce(): number {
    // Get current timestamp in milliseconds as nonce
    return getTimestampMs();
  }

  public async order(
    name: string,
    isBuy: boolean,
    sz: number,
    limitPx: number,
    orderType: OrderType,
    reduceOnly: boolean = false,
    cloid?: Cloid,
    builder?: BuilderInfo
  ): Promise<any> {
    const orderRequest: OrderRequest = {
      coin: name,
      is_buy: isBuy,
      sz: sz,
      limit_px: limitPx,
      order_type: orderType,
      reduce_only: reduceOnly,
    };

    if (cloid) {
      orderRequest.cloid = cloid;
    }

    return this.bulkOrders([orderRequest], builder);
  }

  public async bulkOrders(
    orderRequests: OrderRequest[],
    builder?: BuilderInfo
  ): Promise<any> {
    const orderWires = orderRequests.map(order =>
      orderRequestToOrderWire(order, this.info.nameToAsset(order.coin))
    );

    // Generate a string timestamp for the nonce
    const nonce = this.getNonce();
    // console.log("Using nonce:", timestamp);

    // Process builder if provided (lowercase the builder address)
    if (builder) {
      builder.b = builder.b.toLowerCase();
    }

    const orderAction = orderWiresToOrderAction(orderWires, builder);

    // console.log("orderAction", JSON.stringify(orderAction, null, 2));

    // Get signed action with signature
    const signature = await signL1Action(
      this.wallet,
      orderAction,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    // Log detailed payload information for debugging
    // console.log("Complete signed action:", JSON.stringify(signedAction, null, 2));

    return await this._postAction(
      orderAction,
      signature,
      nonce
    );
  }

  public async cancel(name: string, oid: number): Promise<any> {
    return this.bulkCancel([{ coin: name, oid }]);
  }

  public async cancelByCloid(name: string, cloid: Cloid): Promise<any> {
    return this.bulkCancelByCloid([{ coin: name, cloid }]);
  }

  public async bulkCancel(cancelRequests: CancelRequest[]): Promise<any> {
    const cancelAction = {
      type: "cancel",
      cancels: cancelRequests.map((cancelRequest) => ({
        a: this.info.nameToAsset(cancelRequest.coin),
        o: cancelRequest.oid
      }))
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      cancelAction,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(cancelAction, signature, nonce);
  }

  public async bulkCancelByCloid(cancelRequests: CancelByCloidRequest[]): Promise<any> {
    const cancelAction = {
      type: "cancelByCloid",
      cancels: cancelRequests.map((cancelRequest) => ({
        asset: this.info.nameToAsset(cancelRequest.coin),
        cloid: cancelRequest.cloid
      }))
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      cancelAction,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(cancelAction, signature, nonce);
  }

  public async modify(
    oid: OidOrCloid,
    name: string,
    isBuy: boolean,
    sz: number,
    limitPx: number,
    orderType: OrderType,
    reduceOnly: boolean = false,
    cloid?: Cloid
  ): Promise<any> {
    const modifyRequest: ModifyRequest = {
      oid,
      order: {
        coin: name,
        is_buy: isBuy,
        sz: sz,
        limit_px: limitPx,
        order_type: orderType,
        reduce_only: reduceOnly,
        cloid: cloid
      }
    };

    return this.bulkModifyOrders([modifyRequest]);
  }

  public async bulkModifyOrders(modifyRequests: ModifyRequest[]): Promise<any> {
    const modifyWires = modifyRequests.map((modifyRequest) => {
      const orderWires = orderRequestToOrderWire(modifyRequest.order, this.info.nameToAsset(modifyRequest.order.coin));
      return {
        oid: modifyRequest.oid,
        order: orderWires
      };
    });

    const modifyAction = {
      type: "batchModify",
      modifies: modifyWires
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      modifyAction,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(modifyAction, signature, nonce);
  }

  public async marketOpen(
    name: string,
    isBuy: boolean,
    sz: number,
    px?: number,
    slippage: number = Exchange.DEFAULT_SLIPPAGE,
    cloid?: Cloid,
    builder?: BuilderInfo
  ): Promise<any> {
    // Get aggressive Market Price
    const limitPx = await this._slippagePrice(name, isBuy, slippage, px);

    // Market Order is an aggressive Limit Order IoC
    return await this.order(
      name,
      isBuy,
      sz,
      limitPx,
      { limit: { tif: 'Ioc' } },
      false,
      cloid,
      builder
    );
  }

  public async marketClose(
    coin: string,
    sz?: number,
    px?: number,
    slippage: number = Exchange.DEFAULT_SLIPPAGE,
    cloid?: Cloid,
    builder?: BuilderInfo
  ): Promise<any> {
    // Get user state
    let address = this.wallet.address;
    if (this.accountAddress) {
      address = this.accountAddress;
    }
    if (this.vaultAddress) {
      address = this.vaultAddress;
    }
    const userState = await this.info.userState(address);
    const position = userState.assetPositions.find((p: any) => p.position.coin === coin);

    if (!position) {
      throw new Error(`No position found for ${coin}`);
    }

    const szi = parseFloat(position.position.szi);
    if (sz === undefined) {
      sz = Math.abs(szi);
    }

    const isBuy = szi < 0 ? true : false;

    const limitPx = await this._slippagePrice(coin, isBuy, slippage, px);

    return await this.order(
      coin,
      isBuy,
      sz,
      limitPx,
      { limit: { tif: 'Ioc' } },
      true,
      cloid,
      builder
    );
  }

  /**
   * Schedules a time (in UTC millis) to cancel all open orders. The time must be at least 5 seconds after the current time.
   * Once the time comes, all open orders will be canceled and a trigger count will be incremented. The max number of triggers
   * per day is 10. This trigger count is reset at 00:00 UTC.
   *
   * @param time - if time is not None, then set the cancel time in the future. If None, then unsets any cancel time in the future.
   * @returns
   */
  public async scheduleCancel(time?: number): Promise<any> {
    const action: ScheduleCancelAction = {
      type: 'scheduleCancel',
    };
    if (time !== undefined) {
      action.time = time;
    }

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async updateLeverage(leverage: number, name: string, isCross: boolean = true): Promise<any> {
    const action = {
      type: "updateLeverage",
      asset: this.info.nameToAsset(name),
      isCross,
      leverage: leverage
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async updateIsolatedMargin(amount: number, name: string): Promise<any> {
    const action = {
      type: "updateIsolatedMargin",
      asset: this.info.nameToAsset(name),
      isBuy: true,
      ntli: amount
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async setReferrer(code: string): Promise<any> {
    const action = {
      type: "setReferrer",
      code
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async createSubAccount(name: string): Promise<any> {
    const action = {
      type: "createSubAccount",
      name
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async usdClassTransfer(amount: number, toPerp: boolean): Promise<any> {
    const nonce = this.getNonce();
    let strAmount = amount.toString();
    if (this.vaultAddress) {
      strAmount += ` subaccount:${this.vaultAddress}`;
    }
    const action = {
      type: "usdClassTransfer",
      amount: strAmount,
      toPerp,
      nonce
    };

    const signature = await signUsdClassTransferAction(
      this.wallet,
      action,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async subAccountTransfer(subAccountUser: string, isDeposit: boolean, usd: number): Promise<any> {
    const action = {
      type: "subAccountTransfer",
      subAccountUser,
      isDeposit,
      usd
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      this.vaultAddress || MAINNET_API_URL,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async subAccountSpotTransfer(
    subAccountUser: string,
    isDeposit: boolean,
    token: string,
    amount: number
  ): Promise<any> {
    const action = {
      type: "subAccountSpotTransfer",
      subAccountUser,
      isDeposit,
      token,
      amount: amount.toString()
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      undefined,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async vaultUsdTransfer(vaultAddress: string, isDeposit: boolean, usd: number): Promise<any> {
    const action = {
      type: "vaultTransfer",
      vault: vaultAddress,
      isDeposit,
      usd
    };

    const nonce = this.getNonce();
    const signature = await signL1Action(
      this.wallet,
      action,
      undefined,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async usdTransfer(amount: number, destination: string): Promise<any> {
    const timestamp = getTimestampMs();
    const action = {
      destination,
      amount: amount.toString(),
      time: timestamp,
      type: "usdSend",
    };

    const isMainnet = this.baseUrl === MAINNET_API_URL;
    const signature = await signUsdTransferAction(
      this.wallet,
      action,
      isMainnet
    );

    return await this._postAction(action, signature, timestamp);
  }

  public async spotTransfer(amount: number, destination: string, token: string): Promise<any> {
    const timestamp = getTimestampMs();
    const action = {
      destination,
      amount: amount.toString(),
      token,
      time: timestamp,
      type: "spotSend",
    };

    const isMainnet = this.baseUrl === MAINNET_API_URL;
    const signature = await signSpotTransferAction(
      this.wallet,
      action,
      isMainnet
    );

    return await this._postAction(action, signature, timestamp);
  }

  public async withdrawFromBridge(amount: number, destination: string): Promise<any> {
    const timestamp = getTimestampMs();
    const action = {
      destination,
      amount: amount.toString(),
      time: timestamp,
      type: 'withdraw3',
    };

    const isMainnet = this.baseUrl === MAINNET_API_URL;
    const signature = await signWithdrawFromBridgeAction(
      this.wallet,
      action,
      isMainnet
    );

    return await this._postAction(action, signature, timestamp);
  }

  public async approveAgent(name?: string): Promise<[any, string]> {
    const agentKey = "0x" + crypto.randomBytes(32).toString('hex');
    const wallet = new Wallet(agentKey);
    const nonce = this.getNonce();
    const isMainnet = this.baseUrl === MAINNET_API_URL;

    // Define the action with optional agentName
    const action: {
      type: string;
      agentAddress: string;
      agentName?: string;
      nonce: number;
    } = {
      type: "approveAgent",
      agentAddress: wallet.address,
      agentName: name || "",
      nonce
    };

    const signature = await signAgent(
      this.wallet,
      action,
      isMainnet
    );

    if (!name) {
      delete action?.agentName;
    }

    const response = await this._postAction(action, signature, nonce);

    return [response, agentKey];
  }

  public async approveBuilderFee(builder: string, maxFeeRate: string): Promise<any> {
    const nonce = this.getNonce();
    const action = {
      maxFeeRate,
      builder,
      nonce,
      type: "approveBuilderFee",
    };

    const isMainnet = this.baseUrl === MAINNET_API_URL;
    const signature = await signApproveBuilderFee(
      this.wallet,
      action,
      isMainnet
    );

    return await this._postAction(action, signature, nonce);
  }

  public async convertToMultiSigUser(authorizedUsers: string[], threshold: number): Promise<any> {
    const nonce = this.getNonce();
    const sortedAuthorizedUsers = authorizedUsers.sort();
    const signers = {
      authorizedUsers: sortedAuthorizedUsers,
      threshold
    };
    const action = {
      type: "convertToMultiSigUser",
      signers: JSON.stringify(signers),
      nonce
    };

    const signature = await signConvertToMultiSigUserAction(
      this.wallet,
      action,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }

  public async multiSig(
    multiSigUser: string,
    innerAction: any,
    signatures: string[],
    nonce: number,
    vaultAddress: string | undefined
  ): Promise<any> {
    const lowerMultiSigUser = multiSigUser.toLowerCase();
    const action = {
      type: "multiSig",
      signatureChainId: "0x66eee",
      signatures,
      payload: {
        multiSigUser: lowerMultiSigUser,
        outerSigner: this.wallet.address.toLowerCase(),
        action: innerAction
      }
    };

    const isMainnet = this.baseUrl === MAINNET_API_URL;
    const signature = await signMultiSigAction(
      this.wallet,
      action,
      isMainnet,
      vaultAddress,
      nonce
    );

    return await this._postAction(action, signature, nonce);
  }

  public async useBigBlocks(enable: boolean): Promise<any> {
    const nonce = this.getNonce();
    const action = {
      type: "evmUserModify",
      usingBigBlocks: enable
    };

    const signature = await signL1Action(
      this.wallet,
      action,
      undefined,
      nonce,
      this.baseUrl === MAINNET_API_URL
    );

    return await this._postAction(action, signature, nonce);
  }
}