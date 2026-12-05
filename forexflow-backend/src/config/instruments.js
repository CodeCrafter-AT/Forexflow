/**
 * Authoritative instrument specification registry for Forexflow.
 */

const INSTRUMENTS = Object.freeze({
    'BTC/USD': Object.freeze({
        symbol: 'BTC/USD',
        twelveDataSymbol: 'BTC/USD',
        assetClass: 'crypto',
        decimals: 2,
        pipSize: 1.0,
        contractSize: 1,
        defaultSpread: 15.0,
        maxLeverage: 100,
    }),
    'ETH/USD': Object.freeze({
        symbol: 'ETH/USD',
        twelveDataSymbol: 'ETH/USD',
        assetClass: 'crypto',
        decimals: 2,
        pipSize: 0.1,
        contractSize: 1,
        defaultSpread: 1.5,
        maxLeverage: 100,
    }),
    'EUR/USD': Object.freeze({
        symbol: 'EUR/USD',
        twelveDataSymbol: 'EUR/USD',
        assetClass: 'forex',
        decimals: 5,
        pipSize: 0.0001,
        contractSize: 100000,
        defaultSpread: 0.0002,
        maxLeverage: 500,
    }),
    'GBP/USD': Object.freeze({
        symbol: 'GBP/USD',
        twelveDataSymbol: 'GBP/USD',
        assetClass: 'forex',
        decimals: 5,
        pipSize: 0.0001,
        contractSize: 100000,
        defaultSpread: 0.0003,
        maxLeverage: 500,
    }),
    'USD/JPY': Object.freeze({
        symbol: 'USD/JPY',
        twelveDataSymbol: 'USD/JPY',
        assetClass: 'forex',
        decimals: 3,
        pipSize: 0.01,
        contractSize: 100000,
        defaultSpread: 0.02,
        maxLeverage: 500,
    }),
    'XAU/USD': Object.freeze({
        symbol: 'XAU/USD',
        twelveDataSymbol: 'XAU/USD',
        assetClass: 'commodity',
        decimals: 2,
        pipSize: 0.01,
        contractSize: 100,
        defaultSpread: 0.35,
        maxLeverage: 500,
    }),
});

/**
 * Look up an instrument definition by pair symbol (e.g. "EUR/USD").
 * @param {string} pair
 * @returns {object|null}
 */
function getInstrument(pair) {
    if (typeof pair !== 'string') return null;
    const normalized = pair.trim().toUpperCase();
    return INSTRUMENTS[normalized] || null;
}

/**
 * Check whether a pair symbol is in the supported registry.
 * @param {string} pair
 * @returns {boolean}
 */
function isSupportedInstrument(pair) {
    return getInstrument(pair) !== null;
}

/**
 * Return all supported instrument specifications as an array.
 * @returns {object[]}
 */
function listInstruments() {
    return Object.values(INSTRUMENTS);
}

module.exports = {
    INSTRUMENTS,
    getInstrument,
    isSupportedInstrument,
    listInstruments,
};
