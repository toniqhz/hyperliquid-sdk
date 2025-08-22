import path from 'path';
import fs from 'fs';
import { Exchange, Info } from '../src';
import { Wallet } from 'ethers';

const loadConfig = () => {
  try {
    const configPath = path.resolve(__dirname, 'config.json');
    const configData = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(configData);
  } catch (error) {
    console.error('Error loading config:', error);
    throw new Error('Failed to load configuration. Make sure config.json exists.');
  }
};

export const setup = async (baseUrl: string, skipWs: boolean = false) => {
  const config = loadConfig();
  console.log("BASE_URL", baseUrl);
  const account = new Wallet(config.secret_key);
  let address = config.account_address;
  if (address == "") {
    address = account.address;
  }
  console.log(`Running with account address: ${address}`);
  if (address != account.address) {
    console.log(`Running with agent address: ${account.address}`);
  }
  const info = new Info(baseUrl, skipWs);
  // Get available markets with error handling
  let meta;
  try {
    meta = await info.getMeta();
    // console.log('Available markets:', meta.universe.map(coin => coin.name).join(', '));
  } catch (error) {
    console.error('Error fetching market data:', error);
    meta = { universe: [] }; // Provide default value
  }
  const userState = await info.userState(address);
  const spotUserState = await info.spotUserState(address);
  const marginSummary = userState.marginSummary;
  if (marginSummary.accountValue === "0" && spotUserState.balances.length === 0) {
    console.log("Not running the example because the provided account has no equity.");
    const url = baseUrl.split(".", 1)[1];
    const errorString = `No accountValue:\nIf you think this is a mistake, make sure that ${address} has a balance on ${url}.\nIf address shown is your API wallet address, update the config to specify the address of your account, not the address of the API wallet.`;
    throw new Error(errorString);
  }
  const exchange = new Exchange(account, baseUrl, meta);
  return { address, info, exchange };
};
