import {
  getContractSize,
  getDecimals,
  getPipMultiplier,
  normalizePairKey,
} from './mathHelpers';

export { getContractSize, getDecimals, getPipMultiplier };

/**
 * Compute position sizing, margin requirement, pip value, and risk metrics
 * using the exact margin formula enforced by backend tradeController:
 * margin = (lots * contractSize * livePrice) / leverage
 */
export const calculateTradeStats = (
  userBalance,
  activeSymbol,
  currentLotSize,
  livePrice,
  stopLossDistancePips,
  leverage = 500
) => {
  const pair = normalizePairKey(activeSymbol);
  const contractSize = getContractSize(pair);
  const pipUnit = getPipMultiplier(pair);
  const decimals = getDecimals(pair);

  const floatLots = parseFloat(currentLotSize) || 0;
  const price = parseFloat(livePrice) || 0;
  const lev = parseFloat(leverage) || 500;
  const slPips = parseFloat(stopLossDistancePips) || 0;
  const balance = parseFloat(userBalance) || 0;

  // 1. Required Margin (matches backend: (entry * lots * contractSize) / leverage)
  const margin = price > 0 ? (floatLots * contractSize * price) / lev : 0;

  // 2. Pip Value (USD per pip for standard USD-quoted pairs)
  const pipValueNum = floatLots * contractSize * pipUnit;
  const pipValueStr = `$${pipValueNum.toFixed(2)}`;

  // 3. Risk Percent & Dollar Risk
  const priceDiffLoss = slPips * pipUnit;
  const moneyAtRisk = floatLots * contractSize * priceDiffLoss;
  const riskPercent = balance > 0 && price > 0 ? (moneyAtRisk / balance) * 100 : 0;

  return {
    pair,
    contractSize,
    pipUnit,
    decimals,
    pipValue: pipValueStr,
    pipValueNum: Number(pipValueNum.toFixed(2)),
    riskPercent: Number(riskPercent.toFixed(2)),
    collateral: Number(margin.toFixed(2)),
    margin: Number(margin.toFixed(2)),
    moneyAtRisk: Number(moneyAtRisk.toFixed(2)),
  };
};
