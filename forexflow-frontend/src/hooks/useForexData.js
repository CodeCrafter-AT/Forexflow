import { useState, useEffect, useCallback, useRef } from 'react';
import { apiFetch } from '../api/client';

const DEFAULT_INSTRUMENTS = [
  'EUR/USD',
  'GBP/USD',
  'USD/JPY',
  'XAU/USD',
  'BTC/USD',
  'ETH/USD',
];

const FRANKFURTER_URL = 'https://api.frankfurter.app/latest?from=USD';
const FRANKFURTER_TIMEOUT_MS = 4000;

async function fetchFrankfurterRates() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FRANKFURTER_TIMEOUT_MS);

  try {
    const res = await fetch(FRANKFURTER_URL, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.rates && typeof data.rates === 'object' ? data.rates : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const useForexData = (activeSymbol) => {
  const [rates, setRates] = useState(null);
  const [quotes, setQuotes] = useState({});
  const [leaderboard, setLeaderboard] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const prevMidRef = useRef({});
  const activePair = activeSymbol?.base && activeSymbol?.target
    ? `${String(activeSymbol.base).toUpperCase()}/${String(activeSymbol.target).toUpperCase()}`
    : null;

  const fetchRates = useCallback(async () => {
    try {
      const [instrumentsData, fxRates] = await Promise.all([
        apiFetch('/api/market/instruments').catch(() => null),
        fetchFrankfurterRates(),
      ]);

      const instrumentList = Array.isArray(instrumentsData?.instruments) && instrumentsData.instruments.length > 0
        ? instrumentsData.instruments
        : DEFAULT_INSTRUMENTS.map((symbol) => ({ symbol, decimals: symbol.includes('JPY') ? 3 : symbol.endsWith('USD') && !['BTC/USD', 'ETH/USD', 'XAU/USD'].includes(symbol) ? 5 : 2 }));

      const quoteResults = await Promise.allSettled(
        instrumentList.map((inst) =>
          apiFetch(`/api/market/quote?symbol=${encodeURIComponent(inst.symbol)}`)
        )
      );

      const nextRates = {
        USD: 1,
        ...(fxRates || {}),
      };
      const nextQuotes = {};
      const nextLeaderboard = [];

      quoteResults.forEach((result, idx) => {
        if (result.status !== 'fulfilled' || !result.value) return;
        const quote = result.value;
        const sym = quote.symbol || instrumentList[idx].symbol;
        const mid = Number(quote.mid);
        if (!Number.isFinite(mid) || mid <= 0) return;

        nextQuotes[sym] = quote;

        const [baseCcy, quoteCcy] = sym.split('/');
        if (quoteCcy === 'USD') {
          nextRates[baseCcy] = 1 / mid;
        } else if (baseCcy === 'USD') {
          nextRates[quoteCcy] = mid;
        }

        const prevMid = prevMidRef.current[sym];
        const trend = prevMid !== undefined
          ? (mid >= prevMid ? 'UP' : 'DOWN')
          : 'UP';
        prevMidRef.current[sym] = mid;

        const decimals = Number.isFinite(quote.decimals)
          ? quote.decimals
          : (instrumentList[idx].decimals ?? 4);

        nextLeaderboard.push({
          symbol: sym,
          rate: mid.toFixed(decimals),
          mid,
          bid: quote.bid,
          ask: quote.ask,
          decimals,
          source: quote.source || 'market',
          trend,
        });
      });

      // Append additional fiat pairs from Frankfurter if available (e.g. CHF, AUD, CAD)
      if (fxRates) {
        ['CHF', 'AUD', 'CAD'].forEach((ccy) => {
          const sym = `USD/${ccy}`;
          const rateVal = Number(fxRates[ccy]);
          if (Number.isFinite(rateVal) && rateVal > 0 && !nextQuotes[sym]) {
            nextLeaderboard.push({
              symbol: sym,
              rate: rateVal.toFixed(4),
              mid: rateVal,
              decimals: 4,
              source: 'frankfurter',
              trend: rateVal >= 1 ? 'UP' : 'DOWN',
            });
          }
        });
      }

      if (Object.keys(nextQuotes).length === 0 && !fxRates) {
        setError('Unable to fetch live market rates.');
      } else {
        setError(null);
      }

      setRates(nextRates);
      setQuotes(nextQuotes);
      setLeaderboard(nextLeaderboard);
    } catch (err) {
      setError(err.message || 'Failed to load forex rates.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
    const timer = setInterval(fetchRates, 30000);
    return () => clearInterval(timer);
  }, [fetchRates, activePair]);

  return {
    rates,
    quotes,
    leaderboard,
    isLoading,
    error,
    refetch: fetchRates,
  };
};
