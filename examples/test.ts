import { MAINNET_API_URL } from '../src';
import { setup } from './example-utils';
import { MACDStrategy } from './macd-strategy';

// Main function to run the strategy
const main = async () => {
  try {
    // Set up connection to Hyperliquid
    const { address, info, exchange } = await setup(MAINNET_API_URL);
    console.log(`Running with account address: ${address}`);

    // Initialize and run the strategy
    new MACDStrategy(address, info, exchange);

    console.log('MACD strategy started');
  } catch (error) {
    console.error('Error running strategy:', error);
  }
};

// Run the strategy
main();