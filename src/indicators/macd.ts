// Copyright (c) 2022 Onur Cinar. All Rights Reserved.
// https://github.com/cinar/indicatorts

import { ema } from './ema';
import { subtract } from '../utils/helper';

export interface MACDResult {
  macdLine: number[];
  signalLine: number[];
  histogram: number[];
}

/**
 * Optional configuration of MACD parameters.
 */
export interface MACDConfig {
  fast?: number;
  slow?: number;
  signal?: number;
}

/**
 * The default configuration of MACD.
 */
export const MACDDefaultConfig: Required<MACDConfig> = {
  fast: 12,
  slow: 26,
  signal: 9,
};

/**
 * Moving Average Convergence Divergence (MACD).
 *
 * MACD = 12-Period EMA - 26-Period EMA.
 * Signal = 9-Period EMA of MACD.
 * Histogram = MACD - Signal
 *
 * @param closings closing values.
 * @param config configuration.
 * @return macd result.
 */
export function macd(closings: number[], config: MACDConfig = {}): MACDResult {
  const { fast, slow, signal } = {
    ...MACDDefaultConfig,
    ...config,
  };
  const emaFast = ema(closings, { period: fast });
  const emaSlow = ema(closings, { period: slow });

  const macdLine = subtract(emaFast, emaSlow);
  const signalLine = ema(macdLine, { period: signal });

  // Calculate histogram (MACD - Signal)
  const histogram = subtract(macdLine, signalLine);

  return {
    macdLine,
    signalLine,
    histogram,
  };
}

// Export full name
export { macd as movingAverageConvergenceDivergence };