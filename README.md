# hyperliquid-typescript-sdk

<div align="center">

SDK for Hyperliquid API trading with TypeScript.

</div>

## Installation

```bash
npm install hyperliquid-typescript-sdk
```

## Configuration

- Set the public key as the `accountAddress` when initializing the Exchange class
- Use the private key to create an ethers.js Wallet instance to pass to the Exchange constructor
- See the example of loading the config in examples/example.ts

### [Optional] Generate a new API key for an API Wallet

Generate and authorize a new API private key on https://app.hyperliquid.xyz/API, and use the API wallet's private key for creating your wallet instance. Note that you must still set the public key of the main wallet _not_ the API wallet as the `accountAddress` parameter.

## Usage Examples

```typescript
import { Info, TESTNET_API_URL } from "hyperliquid-typescript-sdk";

const info = new Info(TESTNET_API_URL, true);
const userState = await info.userState("0xcd5051944f780a621ee62e39e493c489668acf4d");
console.log(userState);
```

Here's an example of placing an order:

```typescript
import { Wallet } from "ethers";
import { Exchange, TESTNET_API_URL } from "hyperliquid-typescript-sdk";

// Load your private key (from env vars or secure storage in production)
const privateKey = "your-private-key";
const wallet = new Wallet(privateKey);

// Initialize the exchange
const exchange = new Exchange(
  wallet,
  TESTNET_API_URL,
  undefined, // meta (optional)
  undefined, // vaultAddress (optional)
  "your-account-address" // The main account address, not the API wallet
);

// Place a limit order
const result = await exchange.order(
  "BTC", // coin name
  true, // isBuy
  0.01, // size
  40000, // limitPx
  { limit: { tif: "Gtc" } }, // orderType
  false, // reduceOnly
  undefined, // cloid (optional)
  undefined // builder (optional)
);

console.log(result);
```

## Key Differences from Python SDK

1. **TypeScript Classes**: Uses TypeScript's strong typing system to provide better IDE support and catch errors at compile time.

2. **Promises**: Instead of synchronous functions, the TypeScript SDK uses promises for all API calls.

3. **Ethers.js Integration**: Uses ethers.js for wallet operations and signing instead of Python's eth_account.

4. **Naming Conventions**: Uses camelCase for methods and properties according to JavaScript conventions (instead of snake_case).

## Available Classes

- **API**: Base class for API interactions
- **Info**: For fetching information from Hyperliquid
- **Exchange**: For trading operations
- **WebsocketManager**: For real-time data via WebSockets

## License

This project is licensed under the terms of the `MIT` license.
