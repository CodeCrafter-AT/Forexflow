import { useState, useEffect, useRef, useCallback } from 'react';
import { apiFetch } from '../api/client';

const TIMEFRAME_MAP = {
  '1H': { interval: '1min', outputsize: 60 },
  '24H': { interval: '15min', outputsize: 96 },
  '1W': { interval: '1h', outputsize: 168 },
  '1M': { interval: '4h', outputsize: 180 },
  '3M': { interval: '1day', outputsize: 90 },
  '6M': { interval: '1day', outputsize: 180 },
  '1Y': { interval: '1week', outputsize: 52 },
  '1m': { interval: '1min', outputsize: 200 },
  '1min': { interval: '1min', outputsize: 200 },
  '5m': { interval: '5min', outputsize: 200 },
  '5min': { interval: '5min', outputsize: 200 },
  '15m': { interval: '15min', outputsize: 200 },
  '15min': { interval: '15min', outputsize: 200 },
  '30m': { interval: '30min', outputsize: 200 },
  '30min': { interval: '30min', outputsize: 200 },
  '45min': { interval: '45min', outputsize: 200 },
  '1h': { interval: '1h', outputsize: 200 },
  '2h': { interval: '2h', outputsize: 200 },
  '4h': { interval: '4h', outputsize: 200 },
  '8h': { interval: '8h', outputsize: 200 },
  '1d': { interval: '1day', outputsize: 200 },
  '1day': { interval: '1day', outputsize: 200 },
  '1w': { interval: '1week', outputsize: 100 },
  '1week': { interval: '1week', outputsize: 100 },
  '1mo': { interval: '1month', outputsize: 60 },
  '1month': { interval: '1month', outputsize: 60 },
};

function resolveTimeframeParams(timeframe) {
  if (!timeframe) return { interval: '4h', outputsize: 180 };
  return TIMEFRAME_MAP[timeframe] || TIMEFRAME_MAP[String(timeframe).toUpperCase()] || { interval: '1h', outputsize: 200 };
}

function parseCandleTime(c) {
  if (typeof c?.time === 'number' && Number.isFinite(c.time)) {
    return c.time;
  }
  const dt = c?.datetime;
  if (typeof dt !== 'string' || !dt.trim()) return null;
  const trimmed = dt.trim();

  let iso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    iso = `${trimmed}T00:00:00Z`;
  } else if (trimmed.includes(' ')) {
    iso = `${trimmed.replace(' ', 'T')}Z`;
  } else if (trimmed.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    iso = trimmed;
  } else {
    iso = `${trimmed}Z`;
  }

  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

function normalizeCandles(rawCandles) {
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) return [];

  const parsed = [];
  for (const c of rawCandles) {
    const time = parseCandleTime(c);
    const open = Number.parseFloat(c?.open);
    const high = Number.parseFloat(c?.high);
    const low = Number.parseFloat(c?.low);
    const close = Number.parseFloat(c?.close);
    const volume = Number.parseFloat(c?.volume);

    if (
      time === null ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close)
    ) {
      continue;
    }

    parsed.push({
      time,
      open,
      high,
      low,
      close,
      value: close,
      volume: Number.isFinite(volume) ? volume : 0,
    });
  }

  parsed.sort((a, b) => a.time - b.time);

  const deduped = [];
  let lastTime = -1;
  for (const bar of parsed) {
    if (bar.time > lastTime) {
      deduped.push(bar);
      lastTime = bar.time;
    }
  }

  return deduped;
}

const EMPTY_PRICES = {
  bid: 0,
  ask: 0,
  mid: 0,
  spread: 0,
  decimals: 5,
  contractSize: 100000,
  source: null,
};

/**
 * useMarketData — fetches live quotes, OHLCV candles, and technical analysis
 * from backend /api/market endpoints.
 */
export function useMarketData(
  base = 'EUR',
  target = 'USD',
  intervalSeconds = 30,
  timeframe = '1M'
) {
  const symbol = typeof base === 'string' && base.includes('/')
    ? base.trim().toUpperCase()
    : `${String(base || 'EUR').trim().toUpperCase()}/${String(target || 'USD').trim().toUpperCase()}`;

  const currentKey = `${symbol}:${timeframe}`;
  const [data, setData] = useState([]);
  const [prices, setPrices] = useState(EMPTY_PRICES);
  const [analysis, setAnalysis] = useState(null);
  const [loadedKey, setLoadedKey] = useState(null);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const requestIdRef = useRef(0);
  const isLoading = loadedKey !== currentKey;

  const fetchMarketData = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    const { interval, outputsize } = resolveTimeframeParams(timeframe);

    const encodedSymbol = encodeURIComponent(symbol);
    const encodedInterval = encodeURIComponent(interval);

    const [candlesRes, quoteRes, analysisRes] = await Promise.allSettled([
      apiFetch(`/api/market/candles?symbol=${encodedSymbol}&interval=${encodedInterval}&outputsize=${outputsize}`),
      apiFetch(`/api/market/quote?symbol=${encodedSymbol}`),
      apiFetch(`/api/market/analysis?symbol=${encodedSymbol}&interval=${encodedInterval}`),
    ]);

    if (reqId !== requestIdRef.current) return;

    let nextCandles = null;
    if (candlesRes.status === 'fulfilled') {
      nextCandles = normalizeCandles(candlesRes.value?.candles);
      setData(nextCandles);
    }

    let nextQuote = null;
    if (quoteRes.status === 'fulfilled' && quoteRes.value) {
      nextQuote = quoteRes.value;
    } else if (analysisRes.status === 'fulfilled' && analysisRes.value?.quote) {
      nextQuote = analysisRes.value.quote;
    }

    if (nextQuote) {
      setPrices({
        bid: Number(nextQuote.bid ?? 0),
        ask: Number(nextQuote.ask ?? 0),
        mid: Number(nextQuote.mid ?? 0),
        spread: Number(nextQuote.spread ?? 0),
        decimals: Number(nextQuote.decimals ?? 5),
        contractSize: Number(nextQuote.contractSize ?? 100000),
        timestamp: nextQuote.timestamp ?? Date.now(),
        source: nextQuote.source || null,
      });
    }

    if (analysisRes.status === 'fulfilled' && analysisRes.value) {
      setAnalysis(analysisRes.value);
    }

    const allFailed =
      candlesRes.status === 'rejected' &&
      quoteRes.status === 'rejected' &&
      analysisRes.status === 'rejected';

    if (allFailed) {
      const firstErr =
        quoteRes.reason?.message ||
        candlesRes.reason?.message ||
        'Failed to fetch market data';
      setError(firstErr);
    } else if (candlesRes.status === 'rejected' && quoteRes.status === 'rejected') {
      setError(candlesRes.reason?.message || 'Market feed unavailable');
    } else {
      setError(null);
      setLastUpdated(new Date());
    }

    setLoadedKey(currentKey);
  }, [symbol, timeframe, currentKey]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      fetchMarketData();
    }, 0);

    if (!intervalSeconds || intervalSeconds <= 0) {
      return () => clearTimeout(initialTimer);
    }

    const pollTimer = setInterval(fetchMarketData, intervalSeconds * 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(pollTimer);
    };
  }, [fetchMarketData, intervalSeconds]);

  return {
    data,
    ohlcData: data,
    prices,
    analysis,
    isLoading,
    isLive: !error && (prices.mid > 0 || data.length > 0),
    error,
    lastUpdated,
    refetch: fetchMarketData,
  };
}
