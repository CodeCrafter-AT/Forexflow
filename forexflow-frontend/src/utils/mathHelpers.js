/**
 * Authoritative frontend instrument specifications aligned with
 * forexflow-backend/src/config/instruments.js.
 */
export const INSTRUMENTS = Object.freeze({
  'BTC/USD': Object.freeze({
    symbol: 'BTC/USD',
    assetClass: 'crypto',
    decimals: 2,
    pipSize: 1.0,
    contractSize: 1,
    defaultSpread: 15.0,
    maxLeverage: 100,
  }),
  'ETH/USD': Object.freeze({
    symbol: 'ETH/USD',
    assetClass: 'crypto',
    decimals: 2,
    pipSize: 0.1,
    contractSize: 1,
    defaultSpread: 1.5,
    maxLeverage: 100,
  }),
  'EUR/USD': Object.freeze({
    symbol: 'EUR/USD',
    assetClass: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    defaultSpread: 0.0002,
    maxLeverage: 500,
  }),
  'GBP/USD': Object.freeze({
    symbol: 'GBP/USD',
    assetClass: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    defaultSpread: 0.0003,
    maxLeverage: 500,
  }),
  'USD/JPY': Object.freeze({
    symbol: 'USD/JPY',
    assetClass: 'forex',
    decimals: 3,
    pipSize: 0.01,
    contractSize: 100000,
    defaultSpread: 0.02,
    maxLeverage: 500,
  }),
  'XAU/USD': Object.freeze({
    symbol: 'XAU/USD',
    assetClass: 'commodity',
    decimals: 2,
    pipSize: 0.01,
    contractSize: 100,
    defaultSpread: 0.35,
    maxLeverage: 500,
  }),
});

export function normalizePairKey(pairOrSymbol, target) {
  if (pairOrSymbol && typeof pairOrSymbol === 'object') {
    const base = String(pairOrSymbol.base || 'EUR').trim().toUpperCase();
    const quote = String(pairOrSymbol.target || 'USD').trim().toUpperCase();
    return `${base}/${quote}`;
  }

  if (typeof pairOrSymbol !== 'string' || !pairOrSymbol.trim()) {
    return 'EUR/USD';
  }

  const cleaned = pairOrSymbol.trim().toUpperCase().replace(/[-_]/g, '/');
  if (cleaned.includes('/')) {
    return cleaned;
  }

  if (typeof target === 'string' && target.trim()) {
    return `${cleaned}/${target.trim().toUpperCase()}`;
  }

  if (cleaned === 'BTC') return 'BTC/USD';
  if (cleaned === 'ETH') return 'ETH/USD';
  if (cleaned === 'XAU') return 'XAU/USD';
  if (cleaned === 'USD') return 'USD/JPY';
  if (cleaned.length === 6) return `${cleaned.slice(0, 3)}/${cleaned.slice(3)}`;
  return `${cleaned}/USD`;
}

export function getInstrumentSpec(pairOrSymbol, target) {
  const pair = normalizePairKey(pairOrSymbol, target);
  if (INSTRUMENTS[pair]) {
    return INSTRUMENTS[pair];
  }

  const [base, quote] = pair.split('/');
  if (base === 'BTC') return INSTRUMENTS['BTC/USD'];
  if (base === 'ETH') return INSTRUMENTS['ETH/USD'];
  if (base === 'XAU') return INSTRUMENTS['XAU/USD'];
  if (quote === 'JPY') {
    return {
      symbol: pair,
      assetClass: 'forex',
      decimals: 3,
      pipSize: 0.01,
      contractSize: 100000,
      defaultSpread: 0.02,
      maxLeverage: 500,
    };
  }

  return {
    symbol: pair,
    assetClass: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    defaultSpread: 0.0002,
    maxLeverage: 500,
  };
}

export const getContractSize = (pairOrBase, target) => {
  return getInstrumentSpec(pairOrBase, target).contractSize;
};

export const getDecimals = (pairOrBase, target) => {
  return getInstrumentSpec(pairOrBase, target).decimals;
};

export const getPipMultiplier = (pairOrBase, target) => {
  return getInstrumentSpec(pairOrBase, target).pipSize;
};

export const formatPrice = (price, pairOrBase, target) => {
  const num = Number(price);
  if (!Number.isFinite(num)) return '—';
  return num.toFixed(getDecimals(pairOrBase, target));
};

export const calculateMarginRequired = (
  lotSize,
  leverage = 500,
  pairOrBase = 'EUR/USD',
  livePrice = 1
) => {
  const lots = Number(lotSize) || 0;
  const lev = Number(leverage) || 500;
  const price = Number(livePrice) || 1;
  return (lots * getContractSize(pairOrBase) * price) / lev;
};

export const calculateMaxFluxLoss = (equityBase, riskExposure) => {
  return equityBase * (riskExposure / 100);
};

export const getAlphaSignal = (currentPrice, yesterdayPrice) => {
  if (!yesterdayPrice) return { label: 'SCANNING...', color: 'text-gray-400', confidence: 0 };

  const changePercent = ((currentPrice - yesterdayPrice) / yesterdayPrice) * 100;

  if (changePercent > 0.5) return { label: 'STRONG BUY', color: 'text-emerald-400', confidence: 94 };
  if (changePercent > 0) return { label: 'BUY', color: 'text-green-400', confidence: 72 };
  if (changePercent < -0.5) return { label: 'STRONG SELL', color: 'text-rose-400', confidence: 91 };
  if (changePercent < 0) return { label: 'SELL', color: 'text-red-400', confidence: 68 };

  return { label: 'NEUTRAL', color: 'text-yellow-400', confidence: 50 };
};
