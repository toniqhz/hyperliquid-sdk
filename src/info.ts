import { API } from './api';
import { WebsocketManager } from './websocket-manager';
import {
  Cloid,
  Meta,
  SpotMeta,
  SpotMetaAndAssetCtxs,
  Subscription
} from './utils/types';

export class Info extends API {
  private wsManager: WebsocketManager | null = null;
  private coinToAsset: Record<string, number> = {};
  private nameToCoin: Record<string, string> = {};
  private assetToSzDecimals: Record<number, number> = {};

  constructor(
    baseUrl?: string,
    skipWs: boolean = false,
    meta?: Meta,
    spotMeta?: SpotMeta
  ) {
    super(baseUrl);

    if (!skipWs) {
      this.wsManager = new WebsocketManager(this.baseUrl);
      this.wsManager.start();
    }

    if (!meta) {
      // Fetch meta in constructor
      this.getMeta().then(fetchedMeta => {
        this.processMeta(fetchedMeta);
      });
    } else {
      this.processMeta(meta);
    }

    if (!spotMeta) {
      // Fetch spot meta in constructor
      this.getSpotMeta().then(fetchedSpotMeta => {
        this.processSpotMeta(fetchedSpotMeta);
      });
    } else {
      this.processSpotMeta(spotMeta);
    }
  }

  private processMeta(meta: Meta): void {
    for (let asset = 0; asset < meta?.universe?.length; asset++) {
      const assetInfo = meta.universe[asset];
      this.coinToAsset[assetInfo.name] = asset;
      this.nameToCoin[assetInfo.name] = assetInfo.name;
      this.assetToSzDecimals[asset] = assetInfo.szDecimals;
    }
  }

  private processSpotMeta(spotMeta: SpotMeta): void {
    // Spot assets start at 10000
    for (const spotInfo of spotMeta.universe) {
      const asset = spotInfo.index + 10000;
      this.coinToAsset[spotInfo.name] = asset;
      this.nameToCoin[spotInfo.name] = spotInfo.name;

      const [base, quote] = spotInfo.tokens;
      const baseInfo = spotMeta.tokens[base];
      this.assetToSzDecimals[asset] = baseInfo.szDecimals;
    }
  }

  public disconnectWebsocket(): void {
    if (this.wsManager) {
      this.wsManager.stop();
      this.wsManager = null;
    }
  }

  public async userState(address: string): Promise<{
    assetPositions: Array<{
      position: {
        coin: string;
        entryPx?: string;
        leverage: {
          type: "cross" | "isolated";
          value: number;
          rawUsd?: string;
        };
        liquidationPx?: string;
        marginUsed: string;
        positionValue: string;
        returnOnEquity: string;
        szi: string;
        unrealizedPnl: string;
      };
      type: "oneWay";
    }>;
    crossMarginSummary: {
      accountValue: string;
      totalMarginUsed: string;
      totalNtlPos: string;
      totalRawUsd: string;
    };
    marginSummary: {
      accountValue: string;
      totalMarginUsed: string;
      totalNtlPos: string;
      totalRawUsd: string;
    };
    withdrawable: string;
  }> {
    return this.post('/info', {
      type: "clearinghouseState",
      user: address
    });
  }

  public async spotUserState(address: string): Promise<any> {
    return this.post('/info', {
      type: "spotClearinghouseState",
      user: address
    });
  }

  public async openOrders(address: string): Promise<Array<{
    coin: string;
    limitPx: string;
    oid: number;
    side: "A" | "B";
    sz: string;
    timestamp: number;
  }>> {
    return this.post('/info', {
      type: "openOrders",
      user: address
    });
  }

  public async frontendOpenOrders(address: string): Promise<Array<{
    children: Array<any>;
    coin: string;
    isPositionTpsl: boolean;
    isTrigger: boolean;
    limitPx: string;
    oid: number;
    orderType: string;
    origSz: string;
    reduceOnly: boolean;
    side: "A" | "B";
    sz: string;
    tif: string;
    timestamp: number;
    triggerCondition: string;
    triggerPx: string;
  }>> {
    return this.post('/info', {
      type: 'frontendOpenOrders',
      user: address
    });
  }

  public async allMids(): Promise<Record<string, string>> {
    return this.post('/info', {
      type: 'allMids'
    });
  }

  public async userFills(address: string): Promise<Array<{
    closedPnl: string;
    coin: string;
    crossed: boolean;
    dir: string;
    hash: string;
    oid: number;
    px: string;
    side: string;
    startPosition: string;
    sz: string;
    time: number;
  }>> {
    return this.post("/info", {
      type: "userFills",
      user: address
    });
  }

  public async userFillsByTime(address: string, startTime: number, endTime?: number): Promise<Array<{
    closedPnl: string;
    coin: string;
    crossed: boolean;
    dir: string;
    hash: string;
    oid: number;
    px: string;
    side: string;
    startPosition: string;
    sz: string;
    time: number;
  }>> {
    const payload: any = {
      type: "userFillsByTime",
      user: address,
      startTime
    };

    if (endTime) {
      payload.endTime = endTime;
    }

    return this.post("/info", payload);
  }

  public async getMeta(): Promise<Meta> {
    const response = await this.post("/info", {
      type: "meta"
    });
    return response as Meta;
  }

  public async metaAndAssetCtxs(): Promise<{
    meta: {
      universe: Array<{
        name: string;
        szDecimals: number;
        maxLeverage: number;
        onlyIsolated: boolean;
      }>;
    };
    assetCtxs: Array<{
      dayNtlVlm: string;
      funding: string;
      impactPxs?: [string, string];
      markPx?: string;
      midPx?: string;
      openInterest: string;
      oraclePx: string;
      premium?: string;
      prevDayPx: string;
    }>;
  }> {
    return this.post("/info", {
      type: "metaAndAssetCtxs"
    });
  }

  public async getSpotMeta(): Promise<SpotMeta> {
    try {
      const response = await this.post("/info", {
        type: "spotMeta"
      });
      return response as SpotMeta;
    } catch (error) {
      console.warn('Spot API might not be available on testnet. Error:', error);
      // Return an empty object if the API isn't available
      return { universe: [], tokens: [] } as SpotMeta;
    }
  }

  public async spotMetaAndAssetCtxs(): Promise<SpotMetaAndAssetCtxs> {
    try {
      const response = await this.post("/info", {
        type: "spotMetaAndAssetCtxs"
      });
      return response as SpotMetaAndAssetCtxs;
    } catch (error) {
      console.warn('Spot API might not be available on testnet. Error:', error);
      // Return an empty tuple if the API isn't available
      return [{ universe: [], tokens: [] }, []] as SpotMetaAndAssetCtxs;
    }
  }

  public async fundingHistory(name: string, startTime: number, endTime?: number): Promise<Array<{
    coin: string;
    fundingRate: string;
    premium: string;
    time: number;
  }>> {
    const coin = this.nameToCoin[name];
    const payload: any = {
      type: "fundingHistory",
      coin,
      startTime
    };

    if (endTime) {
      payload.endTime = endTime;
    }

    return this.post("/info", payload);
  }

  public async userFundingHistory(user: string, startTime: number, endTime?: number): Promise<Array<{
    user: string;
    type: string;
    startTime: number;
    endTime: number;
  }>> {
    const payload: any = {
      type: "userFundingHistory",
      user,
      startTime
    };

    if (endTime) {
      payload.endTime = endTime;
    }

    return this.post("/info", payload);
  }

  public async l2Snapshot(name: string): Promise<{
    coin: string;
    levels: Array<Array<{
      n: number;
      px: string;
      sz: string;
    }>>;
    time: number;
  }> {
    return this.post('/info', {
      type: "l2Book",
      coin: this.nameToCoin[name]
    });
  }

  public async candlesSnapshot(name: string, interval: string, startTime: number, endTime: number): Promise<Array<{
    T: number;
    c: string;
    h: string;
    i: string;
    l: string;
    n: number;
    o: string;
    s: string;
    t: number;
    v: string;
  }>> {
    const req = {
      coin: this.nameToCoin[name],
      interval,
      startTime,
      endTime
    };
    return this.post("/info", {
      type: "candleSnapshot",
      req
    });
  }

  public async userFees(address: string): Promise<{
    activeReferralDiscount: string;
    dailyUserVlm: Array<{
      date: string;
      exchange: string;
      userAdd: string;
      userCross: string;
    }>;
    feeSchedule: {
      add: string;
      cross: string;
      referralDiscount: string;
      tiers: {
        mm: Array<{
          add: string;
          makerFractionCutoff: string;
        }>;
        vip: Array<{
          add: string;
          cross: string;
          ntlCutoff: string;
        }>;
      };
    };
    userAddRate: string;
    userCrossRate: string;
  }> {
    return this.post("/info", {
      type: "userFees",
      user: address
    });
  }

  public async userStakingSummary(address: string): Promise<{
    delegated: string;
    undelegated: string;
    totalPendingWithdrawal: string;
    nPendingWithdrawals: number;
  }> {
    return this.post("/info", {
      type: "delegatorSummary",
      user: address
    });
  }

  public async userStakingDelegations(address: string): Promise<Array<{
    validator: string;
    amount: string;
    lockedUntilTimestamp: number;
  }>> {
    return this.post("/info", {
      type: "delegations",
      user: address
    });
  }

  public async userStakingRewards(address: string): Promise<Array<{
    time: number;
    source: string;
    totalAmount: string;
  }>> {
    return this.post("/info", {
      type: "delegatorRewards",
      user: address
    });
  }

  public async queryOrderByOid(user: string, oid: number): Promise<any> {
    return this.post("/info", {
      type: "orderStatus",
      user,
      oid
    });
  }

  public async queryOrderByCloid(user: string, cloid: Cloid): Promise<any> {
    return this.post("/info", {
      type: "orderStatus",
      user,
      oid: cloid
    });
  }

  public async queryReferralState(user: string): Promise<any> {
    return this.post("/info", {
      type: "referral",
      user
    });
  }

  public async querySubAccounts(user: string): Promise<any> {
    return this.post("/info", {
      type: "subAccounts",
      user
    });
  }

  public async queryUserToMultiSigSigners(multiSigUser: string): Promise<any> {
    return this.post("/info", {
      type: "userToMultiSigSigners",
      user: multiSigUser
    });
  }

  public subscribe(subscription: Subscription, callback: (data: any) => void): number {
    if (subscription.type === "l2Book" || subscription.type === "trades" || subscription.type === "candle") {
      subscription.coin = this.nameToCoin[subscription.coin];
    }
    if (!this.wsManager) {
      throw new Error("WebSocket manager not initialized. Initialize with skipWs=false");
    }
    console.log("Subscribing to", subscription);

    return this.wsManager.subscribe(subscription, callback);
  }

  public unsubscribe(subscription: Subscription, subscriptionId: number): boolean {
    if (subscription.type === "l2Book" || subscription.type === "trades" || subscription.type === "candle") {
      subscription.coin = this.nameToCoin[subscription.coin];
    }
    if (!this.wsManager) {
      throw new Error("Cannot call unsubscribe since skip_ws was used");
    }

    return this.wsManager.unsubscribe(subscription, subscriptionId);
  }

  public getNameToCoin(name: string): string {
    return this.nameToCoin[name];
  }

  public getCoinToAsset(coin: string): number {
    return this.coinToAsset[coin];
  }

  public getAssetToSzDecimals(asset: number): number {
    return this.assetToSzDecimals[asset] || 0;
  }

  public nameToAsset(name: string): number {
    const asset = this.coinToAsset[name];
    if (asset === undefined) {
      throw new Error(`Asset ${name} not found in universe`);
    }
    return asset;
  }
}