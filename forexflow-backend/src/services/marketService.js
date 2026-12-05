const { EventEmitter } = require('events');
const {
    getInstrument,
    isSupportedInstrument,
    listInstruments,
} = require('../config/instruments');

const QUOTE_CACHE_TTL_MS = 10_000;
const CANDLE_CACHE_TTL_MS = 60_000;
const UPSTREAM_TIMEOUT_MS = 6_000;
const RATE_LIMIT_COOLDOWN_MS = 30_000;

const INTERVAL_SECONDS = Object.freeze({
    '1min': 60,
    '5min': 300,
    '15min': 900,
    '30min': 1800,
    '45min': 2700,
    '1h': 3600,
    '2h': 7200,
    '4h': 14400,
    '8h': 28800,
    '1day': 86400,
    '1week': 604800,
    '1month': 2592000,
});

const INTERVAL_ALIASES = Object.freeze({
    '1m': '1min',
    '5m': '5min',
    '15m': '15min',
    '30m': '30min',
    '45m': '45min',
    '1h': '1h',
    '2h': '2h',
    '4h': '4h',
    '8h': '8h',
    '1d': '1day',
    '1w': '1week',
    '1mo': '1month',
});

const SEED_PRICES = Object.freeze({
    'BTC/USD': 95000.0,
    'ETH/USD': 3200.0,
    'EUR/USD': 1.085,
    'GBP/USD': 1.275,
    'USD/JPY': 149.5,
    'XAU/USD': 2650.0,
});

const marketEvents = new EventEmitter();
marketEvents.setMaxListeners(100);

const quoteCache = new Map();
const candleCache = new Map();
const inFlightRequests = new Map();
const simulatedPrices = new Map();

let rateLimitedUntil = 0;

/**
 * Read Twelve Data API key from environment without hardcoding any fallback.
 * @returns {string}
 */
function getApiKey() {
    return (process.env.TWELVE_DATA_API_KEY || process.env.TWELVEDATA_API_KEY || '').trim();
}

/**
 * Round a floating point value to the instrument's decimal precision.
 * @param {number} value
 * @param {number} decimals
 * @returns {number}
 */
function roundToDecimals(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Normalize a raw pair string (e.g. "BTC-USD", "BTC%2FUSD", "eurusd") into canonical "BASE/QUOTE".
 * Throws a 400 error if the instrument is not supported.
 * @param {string} rawPair
 * @returns {string}
 */
function normalizePair(rawPair) {
    if (typeof rawPair !== 'string' || !rawPair.trim()) {
        const err = new Error('Instrument symbol is required.');
        err.statusCode = 400;
        throw err;
    }

    let decoded = rawPair.trim();
    try {
        decoded = decodeURIComponent(decoded);
    } catch {
        // Keep raw string if malformed URI component
    }

    let candidate = decoded.trim().toUpperCase().replace(/[-_]/g, '/');
    if (!candidate.includes('/') && candidate.length === 6) {
        candidate = `${candidate.slice(0, 3)}/${candidate.slice(3)}`;
    }

    if (!isSupportedInstrument(candidate)) {
        const err = new Error(`Unsupported instrument: ${rawPair}`);
        err.statusCode = 400;
        throw err;
    }

    return getInstrument(candidate).symbol;
}

/**
 * Validate and normalize candle interval string.
 * @param {string} rawInterval
 * @returns {string}
 */
function normalizeInterval(rawInterval = '1h') {
    if (typeof rawInterval !== 'string' || !rawInterval.trim()) {
        return '1h';
    }
    const trimmed = rawInterval.trim();
    if (INTERVAL_SECONDS[trimmed]) {
        return trimmed;
    }
    const lower = trimmed.toLowerCase();
    if (INTERVAL_SECONDS[lower]) {
        return lower;
    }
    if (INTERVAL_ALIASES[lower]) {
        return INTERVAL_ALIASES[lower];
    }

    const err = new Error(`Unsupported candle interval: ${rawInterval}`);
    err.statusCode = 400;
    throw err;
}

/**
 * Deduplicate concurrent requests and cache results in memory with TTL.
 * @template T
 * @param {Map<string, { data: T, expiresAt: number }>} cache
 * @param {number} ttlMs
 * @param {string} cacheKey
 * @param {() => Promise<T>} loader
 * @returns {Promise<T>}
 */
async function withCacheAndDedupe(cache, ttlMs, cacheKey, loader) {
    const now = Date.now();
    const cached = cache.get(cacheKey);
    if (cached && now < cached.expiresAt) {
        return cached.data;
    }

    const inflight = inFlightRequests.get(cacheKey);
    if (inflight) {
        return inflight;
    }

    const promise = (async () => {
        const data = await loader();
        cache.set(cacheKey, {
            data,
            expiresAt: Date.now() + ttlMs,
        });
        return data;
    })();

    inFlightRequests.set(cacheKey, promise);
    try {
        return await promise;
    } finally {
        inFlightRequests.delete(cacheKey);
    }
}

/**
 * Fetch JSON from Twelve Data with AbortController timeout and HTTP status validation.
 * @param {string} endpoint
 * @param {Record<string, string|number>} params
 * @returns {Promise<object>}
 */
async function fetchTwelveData(endpoint, params) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Twelve Data API key not configured.');
    }

    if (Date.now() < rateLimitedUntil) {
        throw new Error('Twelve Data rate-limit cooldown active.');
    }

    const search = new URLSearchParams({
        ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
        apikey: apiKey,
    });
    const url = `https://api.twelvedata.com/${endpoint}?${search.toString()}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
        const res = await fetch(url, { signal: controller.signal });
        if (res.status === 429) {
            rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
            throw new Error('Twelve Data HTTP 429 rate limit exceeded.');
        }
        if (!res.ok) {
            throw new Error(`Twelve Data HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data && data.status === 'error') {
            if (Number(data.code) === 429) {
                rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
            }
            throw new Error(data.message || 'Twelve Data API error');
        }

        return data;
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * Build a quote payload from a mid price and instrument specification.
 * @param {object} instrument
 * @param {number} rawMid
 * @param {'twelvedata' | 'simulated'} source
 * @returns {object}
 */
function formatQuote(instrument, rawMid, source) {
    const { symbol, decimals, contractSize, defaultSpread } = instrument;
    const mid = roundToDecimals(rawMid, decimals);
    const halfSpread = defaultSpread / 2;
    const bid = roundToDecimals(mid - halfSpread, decimals);
    const ask = roundToDecimals(bid + defaultSpread, decimals);
    const spread = roundToDecimals(ask - bid, decimals);

    return {
        symbol,
        bid,
        ask,
        mid,
        spread,
        decimals,
        contractSize,
        timestamp: Date.now(),
        source,
    };
}

/**
 * Deterministic hash helper for PRNG seeding.
 * @param {string} input
 * @returns {number}
 */
function hashString(input) {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG.
 * @param {number} seed
 * @returns {() => number}
 */
function createPrng(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Advance or initialize the simulated micro-walk price for an instrument.
 * @param {object} instrument
 * @returns {number}
 */
function nextSimulatedMid(instrument) {
    const seedPrice = SEED_PRICES[instrument.symbol] ?? 100.0;
    const existing = simulatedPrices.get(instrument.symbol);

    if (!existing) {
        const bucket = Math.floor(Date.now() / QUOTE_CACHE_TTL_MS);
        const rand = createPrng(hashString(`${instrument.symbol}:${bucket}`))();
        const initialDelta = (rand - 0.5) * 4 * instrument.pipSize;
        const initialPrice = roundToDecimals(seedPrice + initialDelta, instrument.decimals);
        simulatedPrices.set(instrument.symbol, { price: initialPrice, step: 1 });
        return initialPrice;
    }

    const stepSeed = hashString(`${instrument.symbol}:tick:${existing.step}`);
    const rand = createPrng(stepSeed)();
    const wave = Math.sin(existing.step * 0.45) * 0.35;
    const noise = (rand - 0.5) * 2.4;
    const stepMove = (wave + noise) * instrument.pipSize * 1.5;
    const meanReversion = (seedPrice - existing.price) * 0.04;
    const nextPrice = Math.max(
        instrument.pipSize,
        roundToDecimals(existing.price + stepMove + meanReversion, instrument.decimals)
    );

    simulatedPrices.set(instrument.symbol, {
        price: nextPrice,
        step: existing.step + 1,
    });
    return nextPrice;
}

/**
 * Emit a market price tick event to SSE listeners.
 * @param {object} quote
 */
function emitMarketTick(quote) {
    if (!quote || !quote.symbol) return;
    marketEvents.emit('PRICE_TICK', {
        type: 'PRICE_TICK',
        symbol: quote.symbol,
        quote,
        timestamp: quote.timestamp || Date.now(),
    });
}

/**
 * Emit a user-scoped event (e.g. TRADE_CLOSED, AUTOMATION_TRIGGERED) to SSE listeners.
 * @param {number|string} userId
 * @param {string} type
 * @param {object} payload
 */
function emitUserEvent(userId, type, payload = {}) {
    if (userId == null || !type) return;
    marketEvents.emit(type, {
        type,
        userId,
        payload,
        timestamp: Date.now(),
    });
}

/**
 * Get a live bid/ask/mid quote for a supported instrument (cached 10s, deduped in-flight).
 * Falls back to deterministic+micro-walk simulation when API key is missing or upstream fails.
 * @param {string} pair
 * @returns {Promise<{symbol: string, bid: number, ask: number, mid: number, spread: number, decimals: number, contractSize: number, timestamp: number, source: 'twelvedata'|'simulated'}>}
 */
async function getLiveQuote(pair = 'EUR/USD') {
    const symbol = normalizePair(pair);
    const instrument = getInstrument(symbol);
    const cacheKey = `quote:${symbol}`;

    return withCacheAndDedupe(quoteCache, QUOTE_CACHE_TTL_MS, cacheKey, async () => {
        let quote;
        try {
            const data = await fetchTwelveData('time_series', {
                symbol: instrument.twelveDataSymbol,
                interval: '1min',
                outputsize: 1,
            });
            const rawClose = data?.values?.[0]?.close;
            const parsedMid = Number.parseFloat(rawClose);
            if (!Number.isFinite(parsedMid) || parsedMid <= 0) {
                throw new Error(`Invalid price returned for ${symbol}`);
            }
            simulatedPrices.set(symbol, { price: parsedMid, step: 1 });
            quote = formatQuote(instrument, parsedMid, 'twelvedata');
        } catch {
            const simMid = nextSimulatedMid(instrument);
            quote = formatQuote(instrument, simMid, 'simulated');
        }

        emitMarketTick(quote);
        return quote;
    });
}

/**
 * Safely parse Twelve Data datetime strings (both intraday and daily/weekly) to UNIX seconds.
 * @param {string} rawDatetime
 * @returns {number|null}
 */
function parseCandleDatetime(rawDatetime) {
    if (typeof rawDatetime !== 'string') return null;
    const trimmed = rawDatetime.trim();
    if (!trimmed) return null;

    let iso = trimmed;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        iso = `${trimmed}T00:00:00Z`;
    } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
        const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
        iso = `${withSeconds.replace(' ', 'T')}Z`;
    } else if (!trimmed.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(trimmed)) {
        iso = trimmed.includes(' ') ? `${trimmed.replace(' ', 'T')}Z` : `${trimmed}Z`;
    }

    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    return Math.floor(ms / 1000);
}

/**
 * Format UNIX seconds into Twelve Data style datetime string.
 * @param {number} unixSec
 * @param {string} interval
 * @returns {string}
 */
function formatCandleDatetime(unixSec, interval) {
    const iso = new Date(unixSec * 1000).toISOString();
    if (interval === '1day' || interval === '1week' || interval === '1month') {
        return iso.slice(0, 10);
    }
    return iso.slice(0, 19).replace('T', ' ');
}

/**
 * Generate realistic deterministic simulated OHLCV candles when upstream is unavailable.
 * @param {object} instrument
 * @param {string} interval
 * @param {number} outputsize
 * @returns {Array<{time: number, open: number, high: number, low: number, close: number, volume: number, datetime: string}>}
 */
function generateSimulatedCandles(instrument, interval, outputsize) {
    const stepSec = INTERVAL_SECONDS[interval];
    const nowSec = Math.floor(Date.now() / 1000);
    const latestBucketSec = Math.floor(nowSec / stepSec) * stepSec;
    const seedPrice = SEED_PRICES[instrument.symbol] ?? 100.0;
    const anchorClose = simulatedPrices.get(instrument.symbol)?.price ?? seedPrice;

    // Volatility scaled to timeframe and asset
    const barVolatility = Math.max(
        instrument.pipSize * 4,
        seedPrice * 0.0012 * Math.sqrt(stepSec / 3600)
    );
    const prng = createPrng(hashString(`${instrument.symbol}:${interval}:${latestBucketSec}`));

    // Generate raw path ending at anchorClose
    const rawCloses = new Array(outputsize);
    let price = anchorClose;
    rawCloses[outputsize - 1] = price;

    for (let i = outputsize - 2; i >= 0; i -= 1) {
        const cycle = Math.sin((i + 1) * 0.14) * barVolatility * 0.45;
        const shock = (prng() - 0.5) * barVolatility * 1.4;
        const pull = (price - seedPrice) * 0.025;
        price = Math.max(instrument.pipSize * 10, price - cycle - shock - pull);
        rawCloses[i] = price;
    }

    const candles = [];
    let prevClose = rawCloses[0];
    for (let i = 0; i < outputsize; i += 1) {
        const time = latestBucketSec - (outputsize - 1 - i) * stepSec;
        const close = roundToDecimals(rawCloses[i], instrument.decimals);
        const open = i === 0
            ? roundToDecimals(close + (prng() - 0.5) * barVolatility * 0.5, instrument.decimals)
            : prevClose;
        const wickUp = prng() * barVolatility * 0.65;
        const wickDown = prng() * barVolatility * 0.65;
        const high = roundToDecimals(Math.max(open, close) + wickUp, instrument.decimals);
        const low = roundToDecimals(Math.max(instrument.pipSize, Math.min(open, close) - wickDown), instrument.decimals);
        const volume = Math.round(500 + prng() * 4500);

        candles.push({
            time,
            open,
            high,
            low,
            close,
            volume,
            datetime: formatCandleDatetime(time, interval),
        });
        prevClose = close;
    }

    return candles;
}

/**
 * Fetch OHLCV candles for an instrument (cached 60s, deduped in-flight).
 * @param {string} pair
 * @param {string} interval
 * @param {number} outputsize
 * @returns {Promise<{symbol: string, interval: string, candles: Array<{time: number, open: number, high: number, low: number, close: number, volume: number, datetime: string}>, source: 'twelvedata'|'simulated'}>}
 */
async function getCandles(pair = 'EUR/USD', interval = '1h', outputsize = 200) {
    const symbol = normalizePair(pair);
    const instrument = getInstrument(symbol);
    const normInterval = normalizeInterval(interval);
    const parsedSize = Number.parseInt(outputsize, 10);
    const safeSize = Number.isFinite(parsedSize)
        ? Math.min(Math.max(parsedSize, 1), 5000)
        : 200;

    const cacheKey = `candles:${symbol}:${normInterval}:${safeSize}`;

    return withCacheAndDedupe(candleCache, CANDLE_CACHE_TTL_MS, cacheKey, async () => {
        try {
            const data = await fetchTwelveData('time_series', {
                symbol: instrument.twelveDataSymbol,
                interval: normInterval,
                outputsize: safeSize,
            });

            if (data?.status !== 'ok' || !Array.isArray(data.values) || data.values.length === 0) {
                throw new Error(`No candle data returned for ${symbol}`);
            }

            const parsed = [];
            for (const bar of data.values) {
                const time = parseCandleDatetime(bar.datetime);
                const open = Number.parseFloat(bar.open);
                const high = Number.parseFloat(bar.high);
                const low = Number.parseFloat(bar.low);
                const close = Number.parseFloat(bar.close);
                const rawVolume = Number.parseFloat(bar.volume);

                if (
                    time === null
                    || !Number.isFinite(open)
                    || !Number.isFinite(high)
                    || !Number.isFinite(low)
                    || !Number.isFinite(close)
                ) {
                    continue;
                }

                parsed.push({
                    time,
                    open: roundToDecimals(open, instrument.decimals),
                    high: roundToDecimals(high, instrument.decimals),
                    low: roundToDecimals(low, instrument.decimals),
                    close: roundToDecimals(close, instrument.decimals),
                    volume: Number.isFinite(rawVolume) ? rawVolume : 0,
                    datetime: bar.datetime,
                });
            }

            parsed.sort((a, b) => a.time - b.time);

            // Ensure strictly increasing timestamps for lightweight-charts compatibility
            const candles = [];
            let lastTime = -1;
            for (const candle of parsed) {
                if (candle.time > lastTime) {
                    candles.push(candle);
                    lastTime = candle.time;
                }
            }

            if (candles.length === 0) {
                throw new Error(`Parsed 0 valid candles for ${symbol}`);
            }

            return {
                symbol,
                interval: normInterval,
                candles,
                source: 'twelvedata',
            };
        } catch {
            return {
                symbol,
                interval: normInterval,
                candles: generateSimulatedCandles(instrument, normInterval, safeSize),
                source: 'simulated',
            };
        }
    });
}

/**
 * Compute Exponential Moving Average series aligned with candle timestamps.
 * @param {Array<{time: number, close: number}>} candles
 * @param {number} period
 * @param {number} decimals
 * @returns {{ latest: number|null, series: Array<{time: number, value: number}> }}
 */
function computeEma(candles, period, decimals) {
    if (!candles.length) {
        return { latest: null, series: [] };
    }

    const multiplier = 2 / (period + 1);
    const series = [];

    if (candles.length < period) {
        let ema = candles[0].close;
        series.push({ time: candles[0].time, value: roundToDecimals(ema, decimals) });
        for (let i = 1; i < candles.length; i += 1) {
            ema = (candles[i].close - ema) * multiplier + ema;
            series.push({ time: candles[i].time, value: roundToDecimals(ema, decimals) });
        }
        return { latest: series[series.length - 1].value, series };
    }

    let sum = 0;
    for (let i = 0; i < period; i += 1) {
        sum += candles[i].close;
    }
    let ema = sum / period;
    series.push({
        time: candles[period - 1].time,
        value: roundToDecimals(ema, decimals),
    });

    for (let i = period; i < candles.length; i += 1) {
        ema = (candles[i].close - ema) * multiplier + ema;
        series.push({
            time: candles[i].time,
            value: roundToDecimals(ema, decimals),
        });
    }

    return {
        latest: series[series.length - 1].value,
        series,
    };
}

/**
 * Compute Wilder's Relative Strength Index (RSI).
 * @param {Array<{close: number}>} candles
 * @param {number} period
 * @returns {number|null}
 */
function computeRsi(candles, period = 14) {
    if (candles.length < period + 1) {
        return null;
    }

    let gainSum = 0;
    let lossSum = 0;
    for (let i = 1; i <= period; i += 1) {
        const diff = candles[i].close - candles[i - 1].close;
        if (diff >= 0) gainSum += diff;
        else lossSum += Math.abs(diff);
    }

    let avgGain = gainSum / period;
    let avgLoss = lossSum / period;

    for (let i = period + 1; i < candles.length; i += 1) {
        const diff = candles[i].close - candles[i - 1].close;
        const gain = diff > 0 ? diff : 0;
        const loss = diff < 0 ? Math.abs(diff) : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
    }

    if (avgLoss === 0) {
        return avgGain === 0 ? 50 : 100;
    }

    const rs = avgGain / avgLoss;
    return roundToDecimals(100 - 100 / (1 + rs), 2);
}

/**
 * Compute Wilder's Average True Range (ATR).
 * @param {Array<{high: number, low: number, close: number}>} candles
 * @param {number} period
 * @param {number} decimals
 * @returns {number|null}
 */
function computeAtr(candles, period = 14, decimals = 5) {
    if (candles.length < period + 1) {
        return null;
    }

    const trs = [];
    for (let i = 1; i < candles.length; i += 1) {
        const curr = candles[i];
        const prevClose = candles[i - 1].close;
        const tr = Math.max(
            curr.high - curr.low,
            Math.abs(curr.high - prevClose),
            Math.abs(curr.low - prevClose)
        );
        trs.push(tr);
    }

    let atr = 0;
    for (let i = 0; i < period; i += 1) {
        atr += trs[i];
    }
    atr /= period;

    for (let i = period; i < trs.length; i += 1) {
        atr = (atr * (period - 1) + trs[i]) / period;
    }

    return roundToDecimals(atr, decimals);
}

/**
 * Cluster nearby price levels so S/R zones are distinct rather than near-duplicates.
 * @param {number[]} levels
 * @param {number} minGap
 * @param {number} limit
 * @returns {number[]}
 */
function clusterLevels(levels, minGap, limit = 3) {
    const selected = [];
    for (const level of levels) {
        if (selected.every((existing) => Math.abs(existing - level) >= minGap)) {
            selected.push(level);
            if (selected.length >= limit) break;
        }
    }
    return selected;
}

/**
 * Detect top 2-3 swing low supports and swing high resistances relative to latest price.
 * @param {Array<{high: number, low: number, close: number}>} candles
 * @param {number} currentPrice
 * @param {number} atr
 * @param {object} instrument
 * @returns {{ supports: number[], resistances: number[] }}
 */
function computeSupportResistance(candles, currentPrice, atr, instrument) {
    if (!candles.length) {
        return { supports: [], resistances: [] };
    }

    const lookback = candles.slice(-150);
    const pivotRadius = 3;
    const swingLows = [];
    const swingHighs = [];

    for (let i = pivotRadius; i < lookback.length - pivotRadius; i += 1) {
        const bar = lookback[i];
        let isSwingLow = true;
        let isSwingHigh = true;

        for (let j = i - pivotRadius; j <= i + pivotRadius; j += 1) {
            if (j === i) continue;
            if (lookback[j].low <= bar.low) isSwingLow = false;
            if (lookback[j].high >= bar.high) isSwingHigh = false;
        }

        if (isSwingLow && bar.low < currentPrice) {
            swingLows.push(roundToDecimals(bar.low, instrument.decimals));
        }
        if (isSwingHigh && bar.high > currentPrice) {
            swingHighs.push(roundToDecimals(bar.high, instrument.decimals));
        }
    }

    const minGap = Math.max((atr || 0) * 0.5, instrument.pipSize * 5);

    // Nearest supports first (highest below currentPrice)
    swingLows.sort((a, b) => b - a);
    let supports = clusterLevels(swingLows, minGap, 3);

    // Nearest resistances first (lowest above currentPrice)
    swingHighs.sort((a, b) => a - b);
    let resistances = clusterLevels(swingHighs, minGap, 3);

    if (supports.length < 2) {
        const candidateLows = lookback
            .map((c) => roundToDecimals(c.low, instrument.decimals))
            .filter((low) => low < currentPrice)
            .sort((a, b) => b - a);
        supports = clusterLevels([...supports, ...candidateLows], minGap, 3);
    }

    if (resistances.length < 2) {
        const candidateHighs = lookback
            .map((c) => roundToDecimals(c.high, instrument.decimals))
            .filter((high) => high > currentPrice)
            .sort((a, b) => a - b);
        resistances = clusterLevels([...resistances, ...candidateHighs], minGap, 3);
    }

    return { supports, resistances };
}

/**
 * Determine overall directional trend bias from EMAs, price, and RSI.
 * @param {number} price
 * @param {number|null} ema20
 * @param {number|null} ema50
 * @param {number|null} ema200
 * @param {number|null} rsi14
 * @returns {'BULLISH' | 'BEARISH' | 'NEUTRAL'}
 */
function computeTrendBias(price, ema20, ema50, ema200, rsi14) {
    let score = 0;

    if (ema20 !== null) {
        score += price > ema20 ? 1 : -1;
    }
    if (ema20 !== null && ema50 !== null) {
        score += ema20 > ema50 ? 1 : -1;
    }
    if (ema50 !== null && ema200 !== null) {
        score += ema50 > ema200 ? 1 : -1;
    }
    if (rsi14 !== null) {
        if (rsi14 >= 55) score += 1;
        else if (rsi14 <= 45) score -= 1;
    }

    if (score >= 2) return 'BULLISH';
    if (score <= -2) return 'BEARISH';
    return 'NEUTRAL';
}

/**
 * Compute server-side technical analysis (EMA20/50/200 + overlay series, RSI14, ATR14,
 * trendBias, support/resistance swing levels, and latest quote).
 * @param {string} pair
 * @param {string} interval
 * @returns {Promise<object>}
 */
async function getMarketAnalysis(pair = 'EUR/USD', interval = '1h') {
    const symbol = normalizePair(pair);
    const instrument = getInstrument(symbol);
    const normInterval = normalizeInterval(interval);

    const [candleData, quote] = await Promise.all([
        getCandles(symbol, normInterval, 250),
        getLiveQuote(symbol),
    ]);

    const { candles } = candleData;
    const latestClose = candles.length ? candles[candles.length - 1].close : quote.mid;

    const ema20Data = computeEma(candles, 20, instrument.decimals);
    const ema50Data = computeEma(candles, 50, instrument.decimals);
    const ema200Data = computeEma(candles, 200, instrument.decimals);
    const rsi14 = computeRsi(candles, 14);
    const atr14 = computeAtr(candles, 14, instrument.decimals);
    const trendBias = computeTrendBias(
        latestClose,
        ema20Data.latest,
        ema50Data.latest,
        ema200Data.latest,
        rsi14
    );
    const { supports, resistances } = computeSupportResistance(
        candles,
        latestClose,
        atr14,
        instrument
    );

    return {
        symbol,
        interval: normInterval,
        source: candleData.source,
        quote,
        ema20: ema20Data.latest,
        ema50: ema50Data.latest,
        ema200: ema200Data.latest,
        emaSeries: {
            ema20: ema20Data.series,
            ema50: ema50Data.series,
            ema200: ema200Data.series,
        },
        rsi14,
        atr14,
        trendBias,
        supports,
        resistances,
        candleCount: candles.length,
        timestamp: Date.now(),
    };
}

/**
 * Clear in-memory caches and simulated state (useful for unit tests).
 */
function clearMarketCache() {
    quoteCache.clear();
    candleCache.clear();
    inFlightRequests.clear();
    simulatedPrices.clear();
    rateLimitedUntil = 0;
}

module.exports = {
    marketEvents,
    emitMarketTick,
    emitUserEvent,
    normalizePair,
    normalizeInterval,
    getLiveQuote,
    getLivePrice: getLiveQuote,
    getCandles,
    getMarketAnalysis,
    clearMarketCache,
};
