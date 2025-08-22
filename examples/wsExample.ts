import { MAINNET_API_URL } from '../src';
import { setup } from './example-utils';

const main = async () => {
  const { address, info, exchange } = await setup(MAINNET_API_URL);
  // info.subscribe({ type: 'allMids' }, console.log);
  // info.subscribe({ type: 'l2Book', coin: 'ETH' }, console.log);
  // info.subscribe({ type: 'trades', coin: 'PURR/USDC' }, console.log);
  // info.subscribe({ type: 'userEvents', user: address }, console.log);
  // info.subscribe({ type: 'userFills', user: address }, console.log);
  info.subscribe({ type: "candle", coin: "ETH", interval: "1h"}, (data) => {
    console.log(data);
  });
  // info.subscribe({ type: 'orderUpdates', user: address }, console.log);
  // info.subscribe({ type: 'userFundings', user: address }, console.log);
  // info.subscribe({ type: 'userNonFundingLedgerUpdates', user: address }, console.log);
  // info.subscribe({ type: 'webData2', user: address }, console.log);
};

main();