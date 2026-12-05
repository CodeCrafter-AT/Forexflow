/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_BASE, apiFetch, getToken, setToken, clearToken } from '../api/client';

const PortfolioContext = createContext(null);

const DEFAULT_SYMBOL = { base: 'EUR', target: 'USD' };

function clearLegacyStorage() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {
    // Ignore storage errors
  }
}

function normalizeSymbol(rawSymbol, fallbackUser) {
  if (rawSymbol && rawSymbol.base && rawSymbol.target) {
    return {
      base: String(rawSymbol.base).trim().toUpperCase(),
      target: String(rawSymbol.target).trim().toUpperCase(),
    };
  }
  if (fallbackUser?.active_base && fallbackUser?.active_target) {
    return {
      base: String(fallbackUser.active_base).trim().toUpperCase(),
      target: String(fallbackUser.active_target).trim().toUpperCase(),
    };
  }
  return DEFAULT_SYMBOL;
}

export function PortfolioProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [realizedPnl, setRealizedPnl] = useState(0);
  const [activeSymbol, setActiveSymbolState] = useState(DEFAULT_SYMBOL);
  const [tradeHistory, setTradeHistory] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [isLoading, setIsLoading] = useState(() => Boolean(getToken()));
  const [lastAutomationEvent, setLastAutomationEvent] = useState(null);

  const resetAuthState = useCallback(() => {
    clearToken();
    clearLegacyStorage();
    setTokenState(null);
    setUser(null);
    setBalance(0);
    setRealizedPnl(0);
    setTradeHistory([]);
    setLastAutomationEvent(null);
  }, []);

  const applyPortfolioPayload = useCallback((data) => {
    if (!data?.user) {
      throw new Error('User data missing from response');
    }
    setUser(data.user);
    setBalance(Number(data.user.balance ?? data.balance ?? 0));
    setRealizedPnl(Number(data.user.realized_pnl ?? data.realized_pnl ?? 0));
    setActiveSymbolState(normalizeSymbol(data.user.activeSymbol || data.activeSymbol, data.user));
    setTradeHistory(Array.isArray(data.trades) ? data.trades : []);
  }, []);

  const refreshPortfolio = useCallback(async () => {
    const activeToken = getToken();
    if (!activeToken) {
      resetAuthState();
      return null;
    }

    try {
      const data = await apiFetch('/api/auth/me');
      applyPortfolioPayload(data);
      return data;
    } catch (err) {
      if (err.status === 401 || err.status === 403 || err.status === 404) {
        resetAuthState();
      }
      throw err;
    }
  }, [applyPortfolioPayload, resetAuthState]);

  useEffect(() => {
    let cancelled = false;

    apiFetch('/api/market/instruments')
      .then((data) => {
        if (!cancelled && Array.isArray(data?.instruments)) {
          setInstruments(data.instruments);
        }
      })
      .catch(() => {});

    const existingToken = getToken();
    if (!existingToken) {
      return () => {
        cancelled = true;
      };
    }

    apiFetch('/api/auth/me')
      .then((data) => {
        if (!cancelled) {
          applyPortfolioPayload(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          resetAuthState();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyPortfolioPayload, resetAuthState]);

  const authenticate = useCallback(async (mode, username, password) => {
    const normalizedMode = String(mode || 'login').trim().toLowerCase();
    const endpoint = normalizedMode === 'signup' || normalizedMode === 'register'
      ? '/api/auth/signup'
      : '/api/auth/login';

    const data = await apiFetch(endpoint, {
      method: 'POST',
      body: { username, password },
    });

    if (!data?.token || !data?.user) {
      throw new Error(data?.error || 'Authentication failed');
    }

    setToken(data.token);
    setTokenState(data.token);
    applyPortfolioPayload(data);
    setIsLoading(false);
    return data;
  }, [applyPortfolioPayload]);

  const logout = useCallback(() => {
    resetAuthState();
    setIsLoading(false);
  }, [resetAuthState]);

  const setActiveSymbol = useCallback((newSymbolOrUpdater) => {
    setActiveSymbolState((prev) => {
      const rawNext = typeof newSymbolOrUpdater === 'function'
        ? newSymbolOrUpdater(prev)
        : newSymbolOrUpdater;
      const nextSymbol = normalizeSymbol(rawNext, null);

      if (getToken()) {
        apiFetch('/api/users/me/symbol', {
          method: 'PUT',
          body: nextSymbol,
        }).catch((err) => {
          console.error('[PortfolioContext] Failed to persist activeSymbol:', err.message);
        });
      }

      return nextSymbol;
    });
  }, []);

  const executeTrade = useCallback(async (orderOrType, ...legacyArgs) => {
    let payload;

    if (orderOrType && typeof orderOrType === 'object') {
      const pair = orderOrType.pair || `${activeSymbol.base}/${activeSymbol.target}`;
      const rawSl = orderOrType.stopLoss ?? orderOrType.stop_loss;
      const rawTp = orderOrType.takeProfit ?? orderOrType.take_profit;

      payload = {
        pair,
        type: orderOrType.type,
        lots: Number(orderOrType.lots ?? orderOrType.lotSize),
        stopLoss: rawSl ? Number(rawSl) : null,
        takeProfit: rawTp ? Number(rawTp) : null,
      };
    } else {
      const [lots, , , stopLoss, takeProfit] = legacyArgs;
      payload = {
        pair: `${activeSymbol.base}/${activeSymbol.target}`,
        type: orderOrType,
        lots: Number(lots),
        stopLoss: stopLoss ? Number(stopLoss) : null,
        takeProfit: takeProfit ? Number(takeProfit) : null,
      };
    }

    const data = await apiFetch('/api/trades', {
      method: 'POST',
      body: payload,
      idempotency: true,
    });

    const nextBalance = data?.newBalance ?? data?.balance;
    if (nextBalance !== undefined) {
      setBalance(Number(nextBalance));
    }

    if (data?.trade) {
      setTradeHistory((prev) => {
        const filtered = prev.filter((t) => t.id !== data.trade.id);
        return [data.trade, ...filtered];
      });
    }

    return data;
  }, [activeSymbol]);

  const closeOpenTrade = useCallback(async (tradeId) => {
    const data = await apiFetch(`/api/trades/${encodeURIComponent(tradeId)}/close`, {
      method: 'PUT',
      idempotency: true,
    });

    const nextBalance = data?.newBalance ?? data?.balance;
    if (nextBalance !== undefined) {
      setBalance(Number(nextBalance));
    }

    if (data?.realizedPnl !== undefined) {
      setRealizedPnl(Number(data.realizedPnl));
    }

    setTradeHistory((prev) => prev.map((t) => {
      if (t.id !== tradeId) return t;
      if (data?.trade) return data.trade;
      return {
        ...t,
        status: 'CLOSED',
        pnl: data?.pnl ?? t.pnl,
        exit_price: data?.exitPrice ?? t.exit_price,
        closed_at: new Date().toISOString(),
      };
    }));

    return data;
  }, []);

  const resetAccount = useCallback(async () => {
    const data = await apiFetch('/api/users/reset', {
      method: 'POST',
    });

    const nextBalance = data?.balance ?? data?.newBalance ?? 100000;
    setBalance(Number(nextBalance));
    setRealizedPnl(Number(data?.realized_pnl ?? 0));
    setTradeHistory(Array.isArray(data?.trades) ? data.trades : []);

    return data;
  }, []);

  const clearAutomationEvent = useCallback(() => {
    setLastAutomationEvent(null);
  }, []);

  // Live SSE subscription for server-side SL/TP closes and automation triggers
  useEffect(() => {
    if (!user || !token || typeof EventSource === 'undefined') {
      return undefined;
    }

    const streamUrl = `${API_BASE}/api/market/stream?token=${encodeURIComponent(token)}`;
    const eventSource = new EventSource(streamUrl);

    const handleEvent = (eventType) => (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setLastAutomationEvent({
          ...parsed,
          type: parsed?.type || eventType,
          receivedAt: Date.now(),
        });
      } catch {
        setLastAutomationEvent({
          type: eventType,
          payload: {},
          timestamp: Date.now(),
          receivedAt: Date.now(),
        });
      }

      refreshPortfolio().catch((err) => {
        console.warn('[PortfolioContext] SSE portfolio refresh failed:', err.message);
      });
    };

    const onTradeClosed = handleEvent('TRADE_CLOSED');
    const onAutomationTriggered = handleEvent('AUTOMATION_TRIGGERED');

    eventSource.addEventListener('TRADE_CLOSED', onTradeClosed);
    eventSource.addEventListener('AUTOMATION_TRIGGERED', onAutomationTriggered);

    return () => {
      eventSource.removeEventListener('TRADE_CLOSED', onTradeClosed);
      eventSource.removeEventListener('AUTOMATION_TRIGGERED', onAutomationTriggered);
      eventSource.close();
    };
  }, [user, token, refreshPortfolio]);

  // Backwards-compatible raw Response helper during page upgrades
  const authFetch = useCallback((url, options = {}) => {
    const activeToken = getToken();
    const headers = { ...options.headers };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (activeToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
    return fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
    });
  }, []);

  if (isLoading) {
    return (
      <div className="h-screen bg-[#0a120d] flex items-center justify-center text-[#13ec5b] font-black uppercase tracking-widest text-[10px] animate-pulse relative z-50">
        Initializing Secure Handshake...
      </div>
    );
  }

  return (
    <PortfolioContext.Provider
      value={{
        token,
        user,
        balance,
        realizedPnl,
        activeSymbol,
        setActiveSymbol,
        tradeHistory,
        instruments,
        isLoading,
        isLoaded: !isLoading,
        lastAutomationEvent,
        clearAutomationEvent,
        authenticate,
        logout,
        executeTrade,
        closeOpenTrade,
        resetAccount,
        refreshPortfolio,
        authFetch,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}

export const usePortfolio = () => useContext(PortfolioContext);
