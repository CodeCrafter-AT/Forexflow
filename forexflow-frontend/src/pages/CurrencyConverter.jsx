import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  ArrowLeftRight,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Landmark,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { usePortfolio } from '../context/PortfolioContext';
import { useForexData } from '../hooks/useForexData';
import { INSTRUMENTS, getContractSize, formatPrice } from '../utils/mathHelpers';

const CurrencyConverter = () => {
  const navigate = useNavigate();
  const { user, balance, instruments, executeTrade, activeSymbol, setActiveSymbol } = usePortfolio();
  const { rates, quotes, leaderboard, isLoading } = useForexData(activeSymbol);

  const [sourceAmount, setSourceAmount] = useState('10000.00');
  const [lotSize, setLotSize] = useState('0.10');
  const [lotOverridden, setLotOverridden] = useState(false);
  const [convertedAmount, setConvertedAmount] = useState('0.00');
  const [copied, setCopied] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [tradeError, setTradeError] = useState('');
  const [justExecutedTrade, setJustExecutedTrade] = useState(null);

  const activePair = `${activeSymbol.base}/${activeSymbol.target}`;

  const supportedPairSet = useMemo(() => {
    if (Array.isArray(instruments) && instruments.length > 0) {
      return new Set(instruments.map((inst) => inst.symbol));
    }
    return new Set(Object.keys(INSTRUMENTS));
  }, [instruments]);

  const isSupportedPair = supportedPairSet.has(activePair);

  const numericSource = useMemo(() => {
    const parsed = Number.parseFloat(String(sourceAmount).replace(/,/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [sourceAmount]);

  const derivedLots = useMemo(() => {
    const contractSize = getContractSize(activePair);
    if (!numericSource || !contractSize) return 0.01;
    return Math.max(0.01, Number((numericSource / contractSize).toFixed(2)));
  }, [numericSource, activePair]);

  const effectiveLots = useMemo(() => {
    if (lotOverridden) {
      const parsed = Number.parseFloat(lotSize);
      return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : 0;
    }
    return derivedLots;
  }, [lotOverridden, lotSize, derivedLots]);

  useEffect(() => {
    if (!rates) return;
    const baseRate = rates[activeSymbol.base];
    const targetRate = rates[activeSymbol.target];
    if (numericSource > 0 && baseRate && targetRate) {
      const amountInUSD = numericSource / baseRate;
      const result = amountInUSD * targetRate;
      setConvertedAmount(
        result.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      );
    } else {
      setConvertedAmount('0.00');
    }
  }, [numericSource, activeSymbol.base, activeSymbol.target, rates]);

  const exchangeRate = useMemo(() => {
    if (!rates) return null;
    const baseRate = rates[activeSymbol.base];
    const targetRate = rates[activeSymbol.target];
    if (!baseRate || !targetRate) return null;
    return (1 / baseRate) * targetRate;
  }, [rates, activeSymbol.base, activeSymbol.target]);

  const handleSwap = () => {
    setTradeError('');
    setJustExecutedTrade(null);
    setActiveSymbol((prev) => ({ base: prev.target, target: prev.base }));
  };

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(`${convertedAmount} ${activeSymbol.target}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleExecuteTrade = async () => {
    setTradeError('');
    setJustExecutedTrade(null);

    if (!isSupportedPair) {
      setTradeError(
        `${activePair} is a conversion-only cross pair. Select a supported execution pair (${Array.from(supportedPairSet).join(', ')}).`
      );
      return;
    }

    if (!Number.isFinite(effectiveLots) || effectiveLots <= 0) {
      setTradeError('Please enter a valid positive lot size.');
      return;
    }

    setIsExecuting(true);
    try {
      const res = await executeTrade({
        pair: activePair,
        type: 'BUY',
        lots: effectiveLots,
      });
      if (res?.trade) {
        setJustExecutedTrade(res.trade);
      } else {
        setJustExecutedTrade({
          type: 'BUY',
          lots: effectiveLots,
          pair: activePair,
        });
      }
    } catch (err) {
      setTradeError(err?.message || 'Trade execution failed.');
    } finally {
      setIsExecuting(false);
    }
  };

  const tickerPairs = ['EUR/USD', 'GBP/USD', 'USD/JPY'];
  const userInitial = user?.username ? user.username.charAt(0).toUpperCase() : 'T';

  return (
    <div className="flex flex-col min-h-screen text-slate-200 bg-[#0a0a0c] font-sans antialiased">
      <nav className="bg-[#0a0a0c]/80 backdrop-blur-xl border-b border-white/5 sticky top-0 z-50">
        <div className="flex items-center justify-between px-6 h-16 max-w-[1600px] mx-auto">
          <div className="text-xs font-bold uppercase tracking-widest text-slate-400">
            Execution & FX Conversion Desk
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden xl:flex items-center bg-black/30 rounded-full border border-white/10 px-2">
              {tickerPairs.map((sym, idx) => {
                const quote = quotes?.[sym];
                const rateStr = quote?.mid ? formatPrice(quote.mid, sym) : '—';
                return (
                  <div
                    key={sym}
                    className={`flex items-center gap-2 px-4 py-1 text-[11px] font-bold tracking-tight ${
                      idx < tickerPairs.length - 1 ? 'border-r border-white/5' : ''
                    }`}
                  >
                    <span className="text-slate-400">{sym}</span>
                    <span className="text-emerald-400 tabular-nums">{rateStr}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-3 ml-2">
              <span className="text-xs font-bold text-slate-300 hidden sm:inline tabular-nums">
                ${Number(balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
              <div className="h-4 w-[1px] bg-white/10 hidden sm:block" />
              <div
                className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-xs font-black text-indigo-300"
                title={user?.username}
              >
                {userInitial}
              </div>
            </div>
          </div>
        </div>
      </nav>

      <main
        className="flex-1 flex"
        style={{
          background:
            'radial-gradient(circle at top right, rgba(59, 130, 246, 0.08), transparent 60%)',
        }}
      >
        <Sidebar />
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-5xl mx-auto p-6 lg:p-12 space-y-10">
            {justExecutedTrade && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-3.5 rounded-xl text-sm font-semibold flex items-center gap-3">
                <CheckCircle2 className="size-5 text-emerald-400 shrink-0" />
                <span>
                  Successfully executed {justExecutedTrade.type} order for{' '}
                  {justExecutedTrade.lots} lots on {justExecutedTrade.pair}
                  {justExecutedTrade.entry
                    ? ` @ ${formatPrice(justExecutedTrade.entry, justExecutedTrade.pair)}`
                    : ''}
                  .
                </span>
              </div>
            )}

            {tradeError && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3.5 rounded-xl text-sm font-semibold flex items-center gap-3">
                <AlertCircle className="size-5 text-rose-400 shrink-0" />
                <span>{tradeError}</span>
              </div>
            )}

            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-bold text-white tracking-tight">
                    Currency Converter
                  </h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Real-time conversion & one-click order routing for supported instruments.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-400/5 px-3 py-1.5 rounded-full border border-emerald-400/15">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE FEED ACTIVE
                </div>
              </div>

              <div className="bg-[#141416] border border-[#2a2a30] rounded-[2rem] p-6 md:p-8 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600/0 via-blue-600 to-blue-600/0" />

                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-6 items-center">
                  <div className="space-y-2.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1 block">
                      Source Amount
                    </label>
                    <div className="bg-[#1c1c21] border border-[#2a2a30] rounded-2xl p-5 focus-within:border-blue-500/60 transition-colors">
                      <div className="flex items-center justify-between gap-4">
                        <input
                          className="bg-transparent border-none p-0 text-2xl md:text-3xl font-bold text-white focus:ring-0 w-full outline-none tabular-nums"
                          type="text"
                          value={sourceAmount}
                          onChange={(e) => {
                            setSourceAmount(e.target.value);
                            setLotOverridden(false);
                          }}
                        />
                        <select
                          aria-label="Source currency"
                          className="bg-[#0a0a0c] px-3 py-2 rounded-xl border border-[#2a2a30] hover:bg-[#2a2a30] transition-colors shrink-0 font-bold text-sm text-white outline-none cursor-pointer"
                          value={activeSymbol.base}
                          onChange={(e) => {
                            setTradeError('');
                            setActiveSymbol((p) => ({ ...p, base: e.target.value }));
                          }}
                          disabled={isLoading}
                        >
                          {rates &&
                            Object.keys(rates).map((currency) => (
                              <option key={currency} value={currency}>
                                {currency}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-center md:pt-5">
                    <button
                      type="button"
                      onClick={handleSwap}
                      aria-label="Swap currencies"
                      className="bg-blue-600 text-white w-12 h-12 rounded-full flex items-center justify-center shadow-lg shadow-blue-600/20 hover:scale-105 active:scale-95 transition-all"
                    >
                      <ArrowLeftRight className="size-5" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1 block">
                      Converted Result
                    </label>
                    <div className="bg-[#1c1c21] border border-[#2a2a30] rounded-2xl p-5 relative">
                      <div className="flex items-center justify-between gap-4">
                        <div className="text-2xl md:text-3xl font-bold text-blue-400 tabular-nums truncate">
                          {isLoading ? '...' : convertedAmount}
                        </div>
                        <select
                          aria-label="Target currency"
                          className="bg-[#0a0a0c] px-3 py-2 rounded-xl border border-[#2a2a30] hover:bg-[#2a2a30] transition-colors shrink-0 font-bold text-sm text-white outline-none cursor-pointer"
                          value={activeSymbol.target}
                          onChange={(e) => {
                            setTradeError('');
                            setActiveSymbol((p) => ({ ...p, target: e.target.value }));
                          }}
                          disabled={isLoading}
                        >
                          {rates &&
                            Object.keys(rates).map((currency) => (
                              <option key={currency} value={currency}>
                                {currency}
                              </option>
                            ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyResult}
                        title="Copy converted amount"
                        className="absolute -top-3 -right-3 bg-[#1c1c21] border border-[#2a2a30] p-2 rounded-lg text-slate-400 hover:text-white transition-colors shadow-xl"
                      >
                        {copied ? (
                          <Check className="size-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Execution Lot Size & Action Bar */}
                <div className="mt-8 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6 pt-6 border-t border-[#2a2a30]">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Exchange Rate
                      </p>
                      <p className="text-sm font-semibold text-white tabular-nums">
                        {isLoading || !exchangeRate
                          ? 'Loading...'
                          : `1 ${activeSymbol.base} = ${formatPrice(exchangeRate, activePair)} ${activeSymbol.target}`}
                      </p>
                    </div>

                    <div className="h-8 w-[1px] bg-[#2a2a30] hidden sm:block" />

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">
                        Order Lot Size
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={lotOverridden ? lotSize : derivedLots}
                          onChange={(e) => {
                            setLotOverridden(true);
                            setLotSize(e.target.value);
                          }}
                          className="w-24 bg-[#0a0a0c] border border-[#2a2a30] rounded-lg px-2.5 py-1.5 text-sm font-bold text-white tabular-nums outline-none focus:border-blue-500"
                        />
                        <span className="text-xs text-slate-400 font-semibold">Lots</span>
                      </div>
                    </div>

                    <div className="h-8 w-[1px] bg-[#2a2a30] hidden sm:block" />

                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Execution Status
                      </p>
                      <p
                        className={`text-xs font-bold ${
                          isSupportedPair ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {isSupportedPair
                          ? `Tradable (${activePair})`
                          : 'Conversion-Only Cross Pair'}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={isExecuting || !isSupportedPair}
                      onClick={handleExecuteTrade}
                      className="flex-1 lg:flex-none px-7 py-3.5 bg-white text-[#0a0a0c] font-bold text-sm rounded-2xl hover:bg-slate-200 transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Landmark className="size-4" />
                      <span>
                        {isExecuting
                          ? 'Executing...'
                          : isSupportedPair
                            ? `Buy ${effectiveLots} Lots`
                            : 'Unsupported for Trade'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/analysis')}
                      title="Open chart analysis"
                      className="px-4 py-3.5 bg-[#1c1c21] border border-[#2a2a30] text-white font-bold rounded-2xl hover:bg-[#2a2a30] transition-all flex items-center justify-center"
                    >
                      <BarChart3 className="size-5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Supported Live Rates Table */}
            <div className="bg-[#141416] border border-[#2a2a30] rounded-3xl flex flex-col overflow-hidden">
              <div className="p-6 border-b border-[#2a2a30] flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                  Live Market Rates (Click to Select)
                </h3>
                <span className="text-[11px] font-medium text-slate-400">
                  {leaderboard.length} Pairs
                </span>
              </div>
              <div className="divide-y divide-[#2a2a30]/50 grid grid-cols-1 md:grid-cols-2">
                {leaderboard.length === 0 ? (
                  <div className="p-6 text-center text-xs font-bold text-slate-500 uppercase col-span-2">
                    Fetching live market quotes...
                  </div>
                ) : (
                  leaderboard.map((item) => {
                    const [b, t] = item.symbol.split('/');
                    const tradable = supportedPairSet.has(item.symbol);
                    return (
                      <button
                        type="button"
                        key={item.symbol}
                        onClick={() => {
                          setTradeError('');
                          setActiveSymbol({ base: b, target: t });
                        }}
                        className="p-4 hover:bg-white/[0.03] transition-colors flex items-center justify-between text-left border-b border-[#2a2a30]/40"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#0a0a0c] border border-[#2a2a30] flex items-center justify-center text-[11px] font-bold text-slate-300">
                            {b}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white flex items-center gap-2">
                              {item.symbol}
                              {tradable && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                  TRADE
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-slate-400 uppercase">
                              {item.source || 'market'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold text-white tabular-nums">{item.rate}</p>
                          <p
                            className={`text-[10px] font-bold flex items-center justify-end gap-0.5 ${
                              item.trend === 'UP' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.trend === 'UP' ? (
                              <TrendingUp className="size-3" />
                            ) : (
                              <TrendingDown className="size-3" />
                            )}
                            {item.trend}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CurrencyConverter;
