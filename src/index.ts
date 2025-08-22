// Import components
import { API } from "./api";
import { Exchange } from "./exchange";
import { Info } from "./info";
import { WebsocketManager } from "./websocket-manager";
import * as constants from "./utils/constants";
import * as errors from "./utils/error";
import * as types from "./utils/types";
import * as signing from "./utils/signing";

// Export utilities
export * from "./utils/constants";
export * from "./utils/error";
export * from "./utils/types";
export * from "./utils/signing";

// Export types
import { SIDES } from "./utils/types";
export { SIDES };

// Export all components
export {
  API,
  Exchange,
  Info,
  WebsocketManager,
  constants,
  types,
  signing,
  errors
};

// Export default objects for convenience
export default {
  API,
  Exchange,
  Info,
  WebsocketManager,
  constants,
  errors,
  types,
  signing
};