import { Wallet } from 'ethers';
import { Info, Exchange, MAINNET_API_URL } from '../src';
import * as fs from 'fs';
import * as path from 'path';
import { setup } from './example-utils';

// // Load configuration from config.json
// const loadConfig = () => {
//   try {
//     const configPath = path.resolve(__dirname, 'config.json');
//     const configData = fs.readFileSync(configPath, 'utf8');
//     return JSON.parse(configData);
//   } catch (error) {
//     console.error('Error loading config:', error);
//     throw new Error('Failed to load configuration. Make sure config.json exists.');
//   }
// };

const main = async () => {
  try {
    const { address, info, exchange } = await setup(MAINNET_API_URL, true);

    // Try to get BTC market data
    // try {
    //   const l2Data = await info.l2Snapshot('BTC');
    //   console.log('\nBTC order book:');
    //   // Access levels as a nested array structure [0] for bids, [1] for asks
    //   const bids = l2Data.levels[0]?.slice(0, 3) || [];
    //   const asks = l2Data.levels[1]?.slice(0, 3) || [];
    //   console.log('Bids:', bids);
    //   console.log('Asks:', asks);

    //   // Example of getting all market mid prices
    //   const allMids = await info.allMids();
    //   console.log('\nBTC Mid Price:', allMids['BTC']);
    // } catch (error) {
    //   console.error('Error fetching BTC market data. BTC might not be available on testnet:', error);
    // }

    // Get user state if account address is provided
    if (address) {
      try {
        console.log(`\nFetching user state for ${address}`);
        const userState = await info.userState(address);
        console.log('User positions:', userState.assetPositions);

        // Fetch snapshot of kPEPE 1h candles
        const kPepe1hCandles = await info.candlesSnapshot('kPEPE', '1h', 1741002429000, 1741088829000);
        console.log('kPEPE 1h candles:', kPepe1hCandles);

        // Example of placing a limit order
        const coin = 'ETH';
        console.log(`\nPlacing a limit order for ${coin}`);
        const requiredUsd = 100;
        const limitPx = 1100;
        const size = Math.ceil(requiredUsd / limitPx);
        try {
          // Place order
          const orderResult = await exchange.order(
            coin,        // coin name
            true,       // isBuy
            size,           // size
            limitPx,       // limitPx
            { limit: { tif: 'Gtc' } }, // orderType
            false,       // reduceOnly
            undefined,   // cloid
          );
          console.log('Order result:', JSON.stringify(orderResult, null, 2));

          // Modify order
          let oid = undefined;
          if (orderResult.status === "ok") {
            oid = orderResult?.response?.data?.statuses[0]?.resting?.oid;
            if (oid) {
              const modifyResult = await exchange.modify(oid, coin, true, size, 1000, { limit: { tif: 'Gtc' } });
              console.log('Modify result:', JSON.stringify(modifyResult, null, 2));

              if (modifyResult.status === "ok") {
                oid = modifyResult?.response?.data?.statuses[0]?.resting?.oid;
              }
            }
          }

          // Cancel order
          if (oid) {
            const cancelResult = await exchange.cancel(coin, oid);
            console.log('Cancel result:', JSON.stringify(cancelResult, null, 2));
          }
        } catch (error: any) {
          console.error('Order error:', error.message);
          if (error.response) {
            console.error('Response data:', error.response.data);
          }
        }
      } catch (error) {
        console.error('Error placing order:', error);
      }
    }
  } catch (error) {
    console.error('Error in example:', error);
  }
};

main().catch(console.error);