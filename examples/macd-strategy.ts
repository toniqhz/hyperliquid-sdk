import { Exchange, Info, MAINNET_API_URL } from '../src';
import { setup } from './example-utils';
import TelegramLogger from '../src/logger/telegram-logger';
import BigNumber from 'bignumber.js';
import { macd } from '../src/indicators/macd';
// Strategy configuration
const config = {
  // Trading pair configuration
  candleCoin: 'BTC',  // Source of signals (BTC)
  tradeCoin: 'ENA',   // Coin to trade
  candleInterval: '1h', // 1-hour candles

  // MACD parameters
  macdFastPeriod: 12,
  macdSlowPeriod: 26,
  macdSignalPeriod: 9,

  // Position sizing
  accountBalancePercentage: 0.1, // 80% of available balance

  // Take profit and stop loss parameters
  tpPercentage: 0.2, // 20% of entry price for take profit
  slPercentage: 0.2, // 20% of entry price for stop loss

  // Historical data parameters
  historicalCandleCount: 50, // Number of historical candles to fetch
};

// Store candle data
interface Candle {
  t: number;   // timestamp
  o: string;   // open
  h: string;   // high
  l: string;   // low
  c: string;   // close
  v: string;   // volume
}

export class MACDStrategy {
  private info: Info;
  private exchange: Exchange;
  private address: string;
  private candles: Candle[] = [];
  private isPositionActive: boolean = false;
  private entryPrice: number = 0;
  private positionSize: number = 0;
  private tpOrderId?: number;
  private slOrderId?: number;
  private lastCandleTime: number = 0;
  private initialized: boolean = false;
  private lastHistogramValue: number = 0; // Track the last histogram value

  constructor(address: string, info: Info, exchange: Exchange) {
    this.address = address;
    this.info = info;
    this.exchange = exchange;
    this.initializeStrategy();
  }

  private async initializeStrategy(): Promise<void> {
    try {
      // Fetch historical candles
      await this.fetchHistoricalCandles();
      // Subscribe to updates
      this.subscribeToUpdates();
      this.initialized = true;
      console.log('Strategy initialized with historical data');

      // Perform initial MACD calculation if we have enough data
      if (this.candles.length >= this.getRequiredCandleCount()) {
        const macdHistogramValue = this.calculateMACD();
        console.log(`Initial MACD Histogram Value: ${macdHistogramValue}`);

        // Store the initial histogram value
        this.lastHistogramValue = macdHistogramValue;
      }
    } catch (error) {
      console.error('Error initializing strategy:', error);
    }
  }

  private async fetchHistoricalCandles(): Promise<void> {
    try {
      // Calculate time range for historical candles
      const endTime = Date.now(); // Current time in milliseconds
      const intervalInMilliseconds = 1 * 60 * 60 * 1000; // 1 hour in milliseconds
      const startTime = endTime - (config.historicalCandleCount * intervalInMilliseconds);

      console.log(`Fetching historical candles from ${new Date(startTime).toLocaleString()} to ${new Date(endTime).toLocaleString()}`);

      // Fetch historical candles
      const candlesData = await this.info.candlesSnapshot(
        config.candleCoin,
        config.candleInterval,
        startTime,
        endTime
      );

      // Transform to our Candle format and add to candles array
      const formattedCandles: Candle[] = candlesData.map(candle => ({
        t: candle.t,
        o: candle.o,
        h: candle.h,
        l: candle.l,
        c: candle.c,
        v: candle.v
      }));

      console.log('Formatted candles:', formattedCandles);

      // Set candles and update last candle time
      this.candles = formattedCandles;

      if (formattedCandles.length > 0) {
        this.lastCandleTime = formattedCandles[formattedCandles.length - 1].t;
        console.log(`Loaded ${formattedCandles.length} historical candles. Last candle time: ${new Date(this.lastCandleTime)}`);
      } else {
        console.log('No historical candles found');
      }
    } catch (error) {
      console.error('Error fetching historical candles:', error);
      // Initialize with empty array if fetch fails
      this.candles = [];
    }
  }

  private getRequiredCandleCount(): number {
    return Math.max(config.macdFastPeriod, config.macdSlowPeriod) + config.macdSignalPeriod;
  }

  private subscribeToUpdates(): void {
    // Subscribe to BTC candles for signal generation
    this.info.subscribe(
      {
        type: 'candle',
        coin: config.candleCoin,
        interval: config.candleInterval
      },
      this.onCandleUpdate.bind(this)
    );

    // Subscribe to user fills to detect when our orders are executed
    this.info.subscribe(
      {
        type: 'userFills',
        user: this.address
      },
      this.onFillUpdate.bind(this)
    );
  }

  private async onCandleUpdate(data: any): Promise<void> {
    // Check if we've completed initialization
    if (!this.initialized) {
      console.log('Received candle update before initialization completed, ignoring');
      return;
    }

    // console.log(`Received candle update for ${config.candleCoin}:`, data);

    // Process the candle data
    if (data && data.data) {
      const newCandle = data.data as Candle;

      // Check if this is a new candle or an update to the current candle
      if (newCandle.t > this.lastCandleTime) {
        // This is a new candle
        console.log(`New candle received: ${new Date(newCandle.t)}`);
        this.candles.push(newCandle);
        this.lastCandleTime = newCandle.t;

        // Trim candles if we have more than we need
        if (this.candles.length > config.historicalCandleCount) {
          this.candles = this.candles.slice(-config.historicalCandleCount);
        }

        // Calculate MACD on candle close
        if (this.candles.length >= this.getRequiredCandleCount()) {
          const macdHistogramValues = this.calculateMACD();
          console.log(`MACD Histogram Value on new candle: ${macdHistogramValues}`);

          // Trading logic when candle closes
          // Check if histogram changed from positive to negative
          if (this.lastHistogramValue > 0 && macdHistogramValues < 0 && !this.isPositionActive) {
            console.log('MACD histogram changed from positive to negative, opening short position');
            await this.openShortPosition();
          } else if (macdHistogramValues >= 0) {
            console.log('MACD is positive or zero, no action taken');
          }

          // Update the last histogram value for the next comparison
          this.lastHistogramValue = macdHistogramValues;
        } else {
          console.log(`Not enough candles for MACD calculation. Have: ${this.candles.length}, Need: ${this.getRequiredCandleCount()}`);
        }
      } else {
        // This is an update to the current candle (not closed yet)
        // Update the last candle in our array
        if (this.candles.length > 0) {
          this.candles[this.candles.length - 1] = newCandle;
          // console.log(`Updated current candle: ${new Date(newCandle.t)}`);
        }
      }
    }
  }

  private async onFillUpdate(data: any): Promise<void> {
    console.log('Fill update:', data);

    // Check if this is our position being filled
    if (data && data.data && data.data.fills) {
      const fills = data.data.fills;

      for (const fill of fills) {
        if (fill.coin === config.tradeCoin) {
          // If our order was filled and we don't have TP/SL orders yet
          if (!this.tpOrderId || !this.slOrderId) {
            // Mark position as active
            this.isPositionActive = true;
            // Set entry price if not already set
            if (this.entryPrice === 0) {
              this.entryPrice = parseFloat(fill.px);
              this.positionSize = parseFloat(fill.sz);
              console.log(`Position opened at ${this.entryPrice} with size ${this.positionSize}`);
            }

            // Place TP and SL orders
            await this.placeTpSlOrders();
          }
        }
      }
    }
  }

  private calculateMACD(): number {
    // Extract closing prices from candles
    const closes = this.candles.map(candle => parseFloat(candle.c));

    // Use the calculateMACD utility function
    const macdResult = macd(closes);

    // Log MACD values for debugging
    this.logMACDValues(macdResult);

    // console.log('MACD Histogram:', macdResult.histogram);
    // console.log('MACD Line:', macdResult.macdLine);
    // console.log('Signal Line:', macdResult.signalLine);

    // Return the last histogram value for trading decisions
    return macdResult.histogram[macdResult.histogram.length - 1];
  }

  private logMACDValues(macdResult: { macdLine: number[]; signalLine: number[]; histogram: number[] }): void {
    // Get the last few candles for context
    const lastCandles = this.candles.slice(-5);
    const lastCandleTimes = lastCandles.map(c => new Date(c.t).toISOString());
    const lastCandlePrices = lastCandles.map(c => c.c);

    // Get the last values from each array
    const lastMacdLine = macdResult.macdLine[macdResult.macdLine.length - 1];
    const lastSignalLine = macdResult.signalLine[macdResult.signalLine.length - 1];
    const lastHistogram = macdResult.histogram[macdResult.histogram.length - 1];

    console.log('=== MACD DEBUG INFO ===');
    console.log(`Current time: ${new Date().toISOString()}`);
    console.log(`Last ${lastCandles.length} candles:`);
    lastCandleTimes.forEach((time, i) => {
      console.log(`  ${time}: ${lastCandlePrices[i]}`);
    });
    console.log(`MACD Line: ${lastMacdLine.toFixed(8)}`);
    console.log(`Signal Line: ${lastSignalLine.toFixed(8)}`);
    console.log(`Histogram: ${lastHistogram.toFixed(8)}`);
    console.log(`Histogram > 0: ${lastHistogram > 0}`);
    console.log('======================');
  }

  private async openShortPosition(): Promise<void> {
    try {
      // Get account balance
      const userState = await this.info.userState(this.address);
      const marginSummary = userState.marginSummary;
      const accountValue = parseFloat(marginSummary.accountValue);
      console.log(`Account value: ${accountValue}`);

      if (accountValue <= 0) {
        console.log('Insufficient account balance');
        return;
      }

      // Calculate position size (80% of account balance by default)
      const positionValue = accountValue * config.accountBalancePercentage;

      // Get current price for ENA
      const allMids = await this.info.allMids();
      const enaPrice = parseFloat(allMids[config.tradeCoin]);
      const positionSize = positionValue / enaPrice;

      console.log(`Opening short position on ${config.tradeCoin}. Size: ${positionSize}, Price: ${enaPrice}`);
      TelegramLogger.info(`Opening short position on ${config.tradeCoin}. Size: ${positionSize}, Price: ${enaPrice}`);
      // Place market order to open short position (is_buy = false for short)
      const response = await this.exchange.marketOpen(
        config.tradeCoin,
        false,  // isBuy = false for short
        positionSize
      );

      console.log('Order placed:', response);

      // Position will be marked as active when fill is received
    } catch (error) {
      console.error('Error opening position:', error);
    }
  }

  private async placeTpSlOrders(): Promise<void> {
    try {
      if (!this.entryPrice || !this.positionSize) {
        console.log('Cannot place TP/SL orders: entry price or position size not set');
        return;
      }

      // Calculate TP and SL prices (20% of entry price)
      const tpPrice = this.entryPrice * (1 - config.tpPercentage); // Lower price for TP (short position)
      const slPrice = this.entryPrice * (1 + config.slPercentage); // Higher price for SL (short position)

      console.log(`Placing TP order at ${tpPrice} and SL order at ${slPrice}`);

      // Place take profit order (is_buy = true to close short position)
      const tpResponse = await this.exchange.order(
        config.tradeCoin,
        true,  // isBuy = true to close short
        this.positionSize,
        tpPrice,
        { trigger: { triggerPx: tpPrice, isMarket: true, tpsl: 'tp' } }, // Take profit trigger
        true    // reduceOnly = true
      );

      // Place stop loss order (is_buy = true to close short position)
      const slResponse = await this.exchange.order(
        config.tradeCoin,
        true,  // isBuy = true to close short
        this.positionSize,
        slPrice,
        { trigger: { triggerPx: slPrice, isMarket: true, tpsl: 'sl' } }, // Stop loss trigger
        true    // reduceOnly = true
      );

      console.log('TP order placed:', tpResponse);
      console.log('SL order placed:', slResponse);

      // Store order IDs if available
      if (tpResponse && tpResponse.response && tpResponse.response.data && tpResponse.response.data.statuses) {
        const tpStatus = tpResponse.response.data.statuses[0];
        if (tpStatus && tpStatus.resting) {
          this.tpOrderId = tpStatus.resting.oid;
        }
      }

      if (slResponse && slResponse.response && slResponse.response.data && slResponse.response.data.statuses) {
        const slStatus = slResponse.response.data.statuses[0];
        if (slStatus && slStatus.resting) {
          this.slOrderId = slStatus.resting.oid;
        }
      }
    } catch (error) {
      console.error('Error placing TP/SL orders:', error);
    }
  }
}