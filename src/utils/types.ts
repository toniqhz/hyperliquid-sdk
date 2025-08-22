export interface AssetInfo {
  name: string;
  szDecimals: number;
}

export interface Meta {
  universe: AssetInfo[];
}

export type Side = "A" | "B";
export const SIDES: Side[] = ["A", "B"];

export interface SpotAssetInfo {
  name: string;
  tokens: number[];
  index: number;
  isCanonical: boolean;
}

export interface SpotTokenInfo {
  name: string;
  szDecimals: number;
  weiDecimals: number;
  index: number;
  tokenId: string;
  isCanonical: boolean;
  evmContract?: string;
  fullName?: string;
}

export interface SpotMeta {
  universe: SpotAssetInfo[];
  tokens: SpotTokenInfo[];
}

export interface SpotAssetCtx {
  dayNtlVlm: string;
  markPx: string;
  midPx?: string;
  prevDayPx: string;
  circulatingSupply: string;
  coin: string;
}

export type SpotMetaAndAssetCtxs = [SpotMeta, SpotAssetCtx[]];

// WebSocket subscription types
export interface AllMidsSubscription {
  type: "allMids";
}

export interface L2BookSubscription {
  type: "l2Book";
  coin: string;
}

export interface TradesSubscription {
  type: "trades";
  coin: string;
}

export interface UserEventsSubscription {
  type: "userEvents";
  user: string;
}

export interface UserFillsSubscription {
  type: "userFills";
  user: string;
}

export interface CandleSubscription {
  type: "candle";
  coin: string;
  interval: string;
}

export interface OrderUpdatesSubscription {
  type: "orderUpdates";
  user: string;
}

export interface UserFundingsSubscription {
  type: "userFundings";
  user: string;
}

export interface UserNonFundingLedgerUpdatesSubscription {
  type: "userNonFundingLedgerUpdates";
  user: string;
}

export interface WebData2Subscription {
  type: "webData2";
  user: string;
}

export type Subscription =
  | AllMidsSubscription
  | L2BookSubscription
  | TradesSubscription
  | UserEventsSubscription
  | UserFillsSubscription
  | CandleSubscription
  | OrderUpdatesSubscription
  | UserFundingsSubscription
  | UserNonFundingLedgerUpdatesSubscription
  | WebData2Subscription;

// WebSocket message data types
export interface AllMidsData {
  mids: Record<string, string>;
}

export interface AllMidsMsg {
  channel: "allMids";
  data: AllMidsData;
}

export interface L2Level {
  px: string;
  sz: string;
  n: number;
}

export interface L2BookData {
  coin: string;
  levels: [L2Level[]];
  time: number;
}

export interface L2BookMsg {
  channel: "l2Book";
  data: L2BookData;
}

export interface PongMsg {
  channel: "pong";
}

export interface Trade {
  coin: string;
  side: Side;
  px: string;
  sz: number;
  hash: string;
  time: number;
}

export interface TradesMsg {
  channel: "trades";
  data: Trade[];
}

export interface Fill {
  coin: string;
  px: string;
  sz: string;
  side: Side;
  time: number;
  startPosition: string;
  dir: string;
  closedPnl: string;
  hash: string;
  oid: number;
  crossed: boolean;
  fee: string;
  tid: number;
  feeToken: string;
}

export interface UserEventsData {
  fills?: Fill[];
}

export interface UserEventsMsg {
  channel: "user";
  data: UserEventsData;
}

export interface UserFillsData {
  user: string;
  isSnapshot: boolean;
  fills: Fill[];
}

export interface UserFillsMsg {
  channel: "userFills";
  data: UserFillsData;
}

export interface OtherWsMsg {
  channel: "candle" | "orderUpdates" | "userFundings" | "userNonFundingLedgerUpdates" | "webData2";
  data: any;
}

export type WsMsg = AllMidsMsg | L2BookMsg | TradesMsg | UserEventsMsg | PongMsg | UserFillsMsg | OtherWsMsg;

// Custom client-side identifier for orders
export type Cloid = string;