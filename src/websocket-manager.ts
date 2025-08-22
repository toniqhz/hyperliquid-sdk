import WebSocket from 'ws';
import { Subscription as ApiSubscription, WsMsg } from './utils/types';

type Callback = (data: any) => void;

interface SubscriptionEntry {
  id: number;
  subscription: ApiSubscription;
  callback: Callback;
}

export class WebsocketManager {
  private baseUrl: string;
  private ws: WebSocket | null = null;
  private subscriptions: Map<number, SubscriptionEntry> = new Map();
  private subscriptionIdCounter: number = 1;
  private pingInterval: NodeJS.Timeout | null = null;
  private reconnectInterval: NodeJS.Timeout | null = null;
  private apiPath: string;
  private isConnected: boolean = false;
  private connectPromise: Promise<void> | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    const wsUrl = baseUrl.replace(/^http/, 'ws');
    this.apiPath = `${wsUrl}/ws`;
  }

  public async start(): Promise<void> {
    if (this.ws && this.isConnected) {
      return;
    }

    if (!this.connectPromise) {
      this.connectPromise = this.connect();
    }

    return this.connectPromise;
  }

  public async stop(): Promise<void> {
    this.clearIntervals();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.isConnected = false;
    this.connectPromise = null;
  }

  public subscribe(subscription: ApiSubscription, callback: Callback): number {
    const id = this.subscriptionIdCounter++;
    this.subscriptions.set(id, { id, subscription, callback });

    if (this.isConnected && this.ws) {
      this.sendSubscription(subscription);
    }

    return id;
  }

  public unsubscribe(subscription: ApiSubscription, subscriptionId: number): boolean {
    const found = this.subscriptions.get(subscriptionId);

    if (found) {
      if (this.isConnected && this.ws) {
        this.ws.send(JSON.stringify({
          method: "unsubscribe",
          subscription,
        }));
      }

      this.subscriptions.delete(subscriptionId);
      return true;
    }

    return false;
  }

  private async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.apiPath);

        this.ws.on('open', () => {
          this.isConnected = true;
          this.startPingInterval();
          this.resubscribeAll();
          resolve();
        });

        this.ws.on('message', (data: WebSocket.Data) => {
          this.handleMessage(data);
        });

        this.ws.on('close', () => {
          this.isConnected = false;
          this.clearIntervals();
          this.startReconnectInterval();
        });

        this.ws.on('error', (error) => {
          console.error('WebSocket error:', error);

          if (!this.isConnected) {
            reject(error);
          }
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  private handleMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString()) as WsMsg;

      // Handle different message types
      if (message.channel === 'pong') {
        return; // Ignore pong messages
      }

      // Dispatch message to all matching subscriptions
      this.subscriptions.forEach((sub) => {
        if (this.matchesSubscription(message, sub.subscription)) {
          sub.callback(message);
        }
      });
    } catch (error) {
      console.error('Error parsing WebSocket message:', error);
    }
  }

  private matchesSubscription(message: WsMsg, subscription: ApiSubscription): boolean {
    switch (message.channel) {
      case 'allMids':
        return subscription.type === 'allMids';
      case 'l2Book':
        return subscription.type === 'l2Book' &&
          'coin' in subscription && subscription.coin === message.data.coin;
      case 'trades':
        return subscription.type === 'trades' &&
          'coin' in subscription && (message.data as any[]).some(trade => trade.coin === subscription.coin);
      case 'user':
        return subscription.type === 'userEvents' &&
          'user' in subscription && subscription.user === (message.data as any).user;
      case 'userFills':
        return subscription.type === 'userFills' &&
          'user' in subscription && subscription.user === message.data.user;
      case 'candle':
        return subscription.type === 'candle' &&
          'coin' in subscription && subscription.coin === message.data.s &&
          'interval' in subscription && subscription.interval === message.data.i;
      case 'orderUpdates':
        return subscription.type === 'orderUpdates' &&
          'user' in subscription && subscription.user === message.data.user;
      case 'userFundings':
        return subscription.type === 'userFundings' &&
          'user' in subscription && subscription.user === message.data.user;
      case 'userNonFundingLedgerUpdates':
        return subscription.type === 'userNonFundingLedgerUpdates' &&
          'user' in subscription && subscription.user === message.data.user;
      case 'webData2':
        return subscription.type === 'webData2' &&
          'user' in subscription && subscription.user === message.data.user;
      // Add other channel types as needed
      default:
        return false;
    }
  }

  private resubscribeAll(): void {
    this.subscriptions.forEach((sub) => {
      this.sendSubscription(sub.subscription);
    });
  }

  private sendSubscription(subscription: ApiSubscription): void {
    if (this.ws && this.isConnected) {
      this.ws.send(JSON.stringify({
        method: "subscribe",
        subscription,
      }));
    }
  }

  private startPingInterval(): void {
    this.clearIntervals();

    this.pingInterval = setInterval(() => {
      if (this.ws && this.isConnected) {
        this.ws.send(JSON.stringify({ method: "ping" }));
      }
    }, 30000); // Send ping every 30 seconds
  }

  private startReconnectInterval(): void {
    if (this.reconnectInterval) {
      return;
    }

    this.reconnectInterval = setInterval(async () => {
      try {
        await this.connect();
        clearInterval(this.reconnectInterval!);
        this.reconnectInterval = null;
      } catch (error) {
        console.error('Failed to reconnect:', error);
      }
    }, 5000); // Try to reconnect every 5 seconds
  }

  private clearIntervals(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    if (this.reconnectInterval) {
      clearInterval(this.reconnectInterval);
      this.reconnectInterval = null;
    }
  }
}