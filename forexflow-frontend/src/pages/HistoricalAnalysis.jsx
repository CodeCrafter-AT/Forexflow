import React, { useState, useEffect, useRef, useMemo, useCallback, Component } from 'react';
import { createChart, CandlestickSeries, LineSeries } from 'lightweight-charts';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const MotionDiv = motion.div;
import {
  Activity,
  LineChart,
  Crosshair,
  Zap,
  History,
  Target,
  TrendingUp,
  TrendingDown,
  RefreshCcw,
  Shield,
  Cpu,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { usePortfolio } from '../context/PortfolioContext';
import { useMarketData } from '../hooks/useMarketData';
import { apiFetch } from '../api/client';
import {
  INSTRUMENTS,
  getAlphaSignal,
  getContractSize,
  getDecimals,
  getPipMultiplier,
  formatPrice,
} from '../utils/mathHelpers';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen items-center justify-center bg-[#050505] text-slate-200">
          <div className="text-center space-y-4 max-w-md p-8 bg-[#0f0f13] border border-white/10 rounded-2xl">
            <AlertCircle className="size-10 text-rose-400 mx-auto" />
            <h2 className="text-xl font-bold text-white">Chart Render Error</h2>
            <p className="text-slate-400 text-sm">{this.state.error?.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TIMEFRAMES = ['1H', '24H', '1W', '1M', '3M', '6M', '1Y'];

const TIMEFRAME_TO_INTERVAL = {
  '1H': '1min',
  '24H': '15min',
  '1W': '1h',
  '1M': '4h',
  '3M': '1day',
  '6M': '1day',
  '1Y': '1week',
};

const RISK_PRESETS = [0.5, 1, 2];

function sanitizeLineSeries(rawSeries, minTime = null) {
  if (!Array.isArray(rawSeries) || rawSeries.length === 0) return [];
  const filtered = rawSeries
    .map((pt) => ({
      time: Number(pt?.time),
      value: Number(pt?.value),
    }))
    .filter(
      (pt) =>
        Number.isFinite(pt.time) &&
        Number.isFinite(pt.value) &&
        (minTime === null || pt.time >= minTime)
    )
    .sort((a, b) => a.time - b.time);

  const deduped = [];
  let lastTime = -1;
  for (const pt of filtered) {
    if (pt.time > lastTime) {
      deduped.push(pt);
      lastTime = pt.time;
    }
  }
  return deduped;
}

const HistoricalAnalysis = () => {
  const navigate = useNavigate();
  const {
    activeSymbol,
    setActiveSymbol,
    balance,
    tradeHistory,
    instruments,
    executeTrade,
    closeOpenTrade,
    user,
  } = usePortfolio();

  const activePair = `${activeSymbol.base}/${activeSymbol.target}`;
  const [timeframe, setTimeframe] = useState('1M');
  const [chartType, setChartType] = useState('candle');
  const [showEmas, setShowEmas] = useState(true);

  const {
    prices,
    ohlcData,
    analysis,
    isLoading,
    isLive,
    error: marketError,
    refetch,
  } = useMarketData(activeSymbol.base, activeSymbol.target, 30, timeframe);

  const activeInterval = analysis?.interval || TIMEFRAME_TO_INTERVAL[timeframe] || '4h';
  const decimals = prices?.decimals || getDecimals(activePair);
  const contractSize = prices?.contractSize || getContractSize(activePair);
  const pipSize = getPipMultiplier(activePair);
  const leverage = Number(user?.leverage || 500);

  // Order Ticket + Risk % Position Sizer state
  const [orderSide, setOrderSide] = useState('BUY');
  const [riskPercent, setRiskPercent] = useState(1);
  const [customRiskInput, setCustomRiskInput] = useState('1');
  const [stopLossInput, setStopLossInput] = useState('');
  const [takeProfitInput, setTakeProfitInput] = useState('');
  const [manualLots, setManualLots] = useState('');
  const [orderError, setOrderError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [closingTradeId, setClosingTradeId] = useState(null);

  // Automation Rules state
  const [rules, setRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState('');

  const supportedPairs = useMemo(() => {
    if (Array.isArray(instruments) && instruments.length > 0) {
      return instruments.map((inst) => inst.symbol);
    }
    return Object.keys(INSTRUMENTS);
  }, [instruments]);

  const currentPrice = prices?.mid || 0;
  const entryPrice =
    orderSide === 'BUY'
      ? prices?.ask || currentPrice
      : prices?.bid || currentPrice;

  const yesterdayPrice =
    ohlcData.length >= 2 ? ohlcData[ohlcData.length - 2]?.close || 0 : 0;
  const priceChange =
    currentPrice > 0 && yesterdayPrice > 0
      ? {
          value: currentPrice - yesterdayPrice,
          percent: ((currentPrice - yesterdayPrice) / yesterdayPrice) * 100,
        }
      : { value: 0, percent: 0 };

  const signal = getAlphaSignal(currentPrice, yesterdayPrice);

  // Auto-seed Stop Loss & Take Profit prices when pair, side, or initial quote changes
  const lastSeedKeyRef = useRef('');
  const applyDefaultLevels = useCallback(
    (side, refEntry) => {
      if (!refEntry || refEntry <= 0) return;
      const slDist = Math.max(pipSize * 30, (analysis?.atr14 || 0) * 1.5);
      const tpDist = slDist * 2;
      const defaultSl = side === 'BUY' ? refEntry - slDist : refEntry + slDist;
      const defaultTp = side === 'BUY' ? refEntry + tpDist : refEntry - tpDist;
      setStopLossInput(defaultSl.toFixed(decimals));
      setTakeProfitInput(defaultTp.toFixed(decimals));
      setManualLots('');
    },
    [analysis?.atr14, decimals, pipSize]
  );

  useEffect(() => {
    if (!entryPrice || entryPrice <= 0) return;
    const seedKey = `${activePair}:${orderSide}`;
    if (lastSeedKeyRef.current !== seedKey) {
      lastSeedKeyRef.current = seedKey;
      applyDefaultLevels(orderSide, entryPrice);
    }
  }, [activePair, orderSide, entryPrice, applyDefaultLevels]);

  const parsedSl = Number.parseFloat(stopLossInput);
  const parsedTp = Number.parseFloat(takeProfitInput);

  // Position Sizer Calculations
  const sizing = useMemo(() => {
    const safeBalance = Number(balance) || 0;
    const safeRiskPct = Number(riskPercent) || 0;
    const slDist =
      Number.isFinite(parsedSl) && parsedSl > 0 && entryPrice > 0
        ? orderSide === 'BUY'
          ? entryPrice - parsedSl
          : parsedSl - entryPrice
        : 0;
    const tpDist =
      Number.isFinite(parsedTp) && parsedTp > 0 && entryPrice > 0
        ? orderSide === 'BUY'
          ? parsedTp - entryPrice
          : entryPrice - parsedTp
        : 0;

    const targetDollarRisk = (safeBalance * safeRiskPct) / 100;
    const autoLots =
      slDist > 0 && contractSize > 0 && targetDollarRisk > 0
        ? Math.max(0.01, Number((targetDollarRisk / (slDist * contractSize)).toFixed(2)))
        : 0.1;

    const parsedManual = Number.parseFloat(manualLots);
    const effectiveLots =
      manualLots !== '' && Number.isFinite(parsedManual) && parsedManual > 0
        ? Number(parsedManual.toFixed(2))
        : autoLots;

    const actualDollarRisk =
      slDist > 0 ? Number((effectiveLots * contractSize * slDist).toFixed(2)) : 0;

    const requiredMargin =
      entryPrice > 0
        ? Number(((effectiveLots * contractSize * entryPrice) / leverage).toFixed(2))
        : 0;

    const spreadCost =
      prices?.ask > 0 && prices?.bid > 0
        ? Number(((prices.ask - prices.bid) * effectiveLots * contractSize).toFixed(2))
        : 0;

    const riskReward = slDist > 0 && tpDist > 0 ? Number((tpDist / slDist).toFixed(2)) : null;

    return {
      effectiveLots,
      autoLots,
      actualDollarRisk,
      requiredMargin,
      spreadCost,
      riskReward,
      slDist,
      tpDist,
    };
  }, [
    balance,
    riskPercent,
    parsedSl,
    parsedTp,
    entryPrice,
    orderSide,
    contractSize,
    manualLots,
    leverage,
    prices?.ask,
    prices?.bid,
  ]);

  // Fetch automation rules
  const loadRules = useCallback(async () => {
    if (!user) return;
    setRulesLoading(true);
    setRuleError('');
    try {
      const data = await apiFetch('/api/automation/rules');
      setRules(Array.isArray(data?.rules) ? data.rules : []);
    } catch (err) {
      setRuleError(err?.message || 'Unable to load automation rules');
    } finally {
      setRulesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const matchingRule = useMemo(
    () => rules.find((r) => r.pair === activePair && r.timeframe === activeInterval) || null,
    [rules, activePair, activeInterval]
  );

  const pairRules = useMemo(
    () => rules.filter((r) => r.pair === activePair),
    [rules, activePair]
  );

  const handleCreateRule = async () => {
    setRuleBusy(true);
    setRuleError('');
    try {
      const safeRuleRisk = Math.min(10, Math.max(0.1, Number(riskPercent) || 1));
      const res = await apiFetch('/api/automation/rules', {
        method: 'POST',
        body: {
          pair: activePair,
          timeframe: activeInterval,
          strategy_type: 'EMA_CROSS_RSI',
          risk_percent: safeRuleRisk,
          enabled: true,
        },
      });
      if (res?.rule) {
        setRules((prev) => [res.rule, ...prev.filter((r) => r.id !== res.rule.id)]);
      } else {
        await loadRules();
      }
    } catch (err) {
      setRuleError(err?.message || 'Failed to create automation rule');
    } finally {
      setRuleBusy(false);
    }
  };

  const handleToggleRule = async (rule) => {
    setRuleBusy(true);
    setRuleError('');
    try {
      const res = await apiFetch(`/api/automation/rules/${encodeURIComponent(rule.id)}/toggle`, {
        method: 'PATCH',
        body: { enabled: !rule.enabled },
      });
      if (res?.rule) {
        setRules((prev) => prev.map((r) => (r.id === rule.id ? res.rule : r)));
      }
    } catch (err) {
      setRuleError(err?.message || 'Failed to toggle automation rule');
    } finally {
      setRuleBusy(false);
    }
  };

  // Chart Refs
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const ema20SeriesRef = useRef(null);
  const ema50SeriesRef = useRef(null);
  const priceLinesRef = useRef([]);

  // Initialize lightweight-charts instance once
  useEffect(() => {
    if (!chartContainerRef.current) return undefined;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: 'solid', color: 'transparent' },
        textColor: '#94a3b8',
        fontFamily: 'Inter, system-ui, sans-serif',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)', style: 1 },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)', style: 1 },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#6366f1', width: 1, style: 3, labelBackgroundColor: '#6366f1' },
        horzLine: { color: '#6366f1', width: 1, style: 3, labelBackgroundColor: '#6366f1' },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        autoScale: true,
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight,
    });

    chartRef.current = chart;

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      seriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      priceLinesRef.current = [];
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  // Render candles/line + EMA 20 / EMA 50 overlays
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || ohlcData.length === 0) return;

    try {
      if (!seriesRef.current || seriesRef.current.chartType !== chartType) {
        if (seriesRef.current) {
          chart.removeSeries(seriesRef.current);
          priceLinesRef.current = [];
          seriesRef.current = null;
        }

        if (chartType === 'candle') {
          seriesRef.current = chart.addSeries(CandlestickSeries, {
            upColor: '#10b981',
            downColor: '#ef4444',
            borderVisible: false,
            wickUpColor: '#10b981',
            wickDownColor: '#ef4444',
            priceFormat: {
              type: 'price',
              precision: decimals,
              minMove: 1 / 10 ** decimals,
            },
          });
        } else {
          seriesRef.current = chart.addSeries(LineSeries, {
            color: '#10b981',
            lineWidth: 2,
            crosshairMarkerVisible: true,
            crosshairMarkerRadius: 5,
            crosshairMarkerBorderColor: '#ffffff',
            crosshairMarkerBackgroundColor: '#10b981',
            priceFormat: {
              type: 'price',
              precision: decimals,
              minMove: 1 / 10 ** decimals,
            },
          });
        }
        seriesRef.current.chartType = chartType;
      } else {
        seriesRef.current.applyOptions({
          priceFormat: {
            type: 'price',
            precision: decimals,
            minMove: 1 / 10 ** decimals,
          },
        });
      }

      seriesRef.current.setData(ohlcData);

      // Ensure EMA overlay series exist
      if (!ema20SeriesRef.current) {
        ema20SeriesRef.current = chart.addSeries(LineSeries, {
          color: '#38bdf8',
          lineWidth: 1.5,
          priceLineVisible: false,
          lastValueVisible: true,
          title: 'EMA 20',
        });
      }
      if (!ema50SeriesRef.current) {
        ema50SeriesRef.current = chart.addSeries(LineSeries, {
          color: '#f59e0b',
          lineWidth: 1.5,
          priceLineVisible: false,
          lastValueVisible: true,
          title: 'EMA 50',
        });
      }

      const minCandleTime = ohlcData[0]?.time ?? null;
      const ema20Data = showEmas
        ? sanitizeLineSeries(analysis?.emaSeries?.ema20, minCandleTime)
        : [];
      const ema50Data = showEmas
        ? sanitizeLineSeries(analysis?.emaSeries?.ema50, minCandleTime)
        : [];

      ema20SeriesRef.current.setData(ema20Data);
      ema50SeriesRef.current.setData(ema50Data);

      chart.timeScale().fitContent();
    } catch (err) {
      console.warn('[Chart] setData failed:', err.message);
    }
  }, [ohlcData, chartType, decimals, showEmas, analysis]);

  // Strict pair-scoped horizontal price lines (Open Trades Entry/SL/TP + Nearest S/R)
  const activePairOpenTrades = useMemo(
    () => tradeHistory.filter((t) => t.status === 'OPEN' && t.pair === activePair),
    [tradeHistory, activePair]
  );

  const recentClosedTrades = useMemo(
    () => tradeHistory.filter((t) => t.status === 'CLOSED').slice(0, 8),
    [tradeHistory]
  );

  const otherPairOpenTradesCount = useMemo(
    () => tradeHistory.filter((t) => t.status === 'OPEN' && t.pair !== activePair).length,
    [tradeHistory, activePair]
  );

  useEffect(() => {
    const mainSeries = seriesRef.current;
    if (!mainSeries) return;

    try {
      priceLinesRef.current.forEach((line) => mainSeries.removePriceLine(line));
      priceLinesRef.current = [];

      activePairOpenTrades.forEach((trade) => {
        const tradeEntry = Number(trade.entry);
        if (!Number.isFinite(tradeEntry) || tradeEntry <= 0) return;

        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: tradeEntry,
            color: '#22c55e',
            lineWidth: 2,
            lineStyle: 0,
            axisLabelVisible: true,
            title: `${trade.type} ENTRY`,
          })
        );

        const slVal = Number(trade.stop_loss ?? trade.stopLoss);
        if (Number.isFinite(slVal) && slVal > 0) {
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: slVal,
              color: '#ef4444',
              lineWidth: 1,
              lineStyle: 2,
              axisLabelVisible: true,
              title: 'SL',
            })
          );
        }

        const tpVal = Number(trade.take_profit ?? trade.takeProfit);
        if (Number.isFinite(tpVal) && tpVal > 0) {
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: tpVal,
              color: '#10b981',
              lineWidth: 1,
              lineStyle: 2,
              axisLabelVisible: true,
              title: 'TP',
            })
          );
        }
      });

      const supports = Array.isArray(analysis?.supports) ? analysis.supports : [];
      const resistances = Array.isArray(analysis?.resistances) ? analysis.resistances : [];

      if (supports[0]) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: Number(supports[0]),
            color: 'rgba(16, 185, 129, 0.5)',
            lineWidth: 1,
            lineStyle: 3,
            axisLabelVisible: false,
            title: 'S1',
          })
        );
      }
      if (resistances[0]) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: Number(resistances[0]),
            color: 'rgba(244, 63, 94, 0.5)',
            lineWidth: 1,
            lineStyle: 3,
            axisLabelVisible: false,
            title: 'R1',
          })
        );
      }
    } catch (err) {
      console.warn('[Chart] createPriceLine failed:', err.message);
    }
  }, [activePairOpenTrades, analysis?.supports, analysis?.resistances, chartType, ohlcData]);

  const handlePairChange = (pairStr) => {
    const [base, target] = pairStr.split('/');
    if (base && target) {
      setOrderError('');
      setOrderSuccess('');
      setActiveSymbol({ base, target });
    }
  };

  const handleExecuteOrder = async (e) => {
    e.preventDefault();
    setOrderError('');
    setOrderSuccess('');

    if (!entryPrice || entryPrice <= 0) {
      setOrderError('Waiting for live market quote before execution.');
      return;
    }

    const lots = sizing.effectiveLots;
    if (!Number.isFinite(lots) || lots <= 0) {
      setOrderError('Position size must be greater than 0 lots.');
      return;
    }

    const sl = Number.isFinite(parsedSl) && parsedSl > 0 ? parsedSl : null;
    const tp = Number.isFinite(parsedTp) && parsedTp > 0 ? parsedTp : null;

    if (orderSide === 'BUY') {
      if (sl !== null && sl >= entryPrice) {
        setOrderError(`BUY Stop Loss (${formatPrice(sl, activePair)}) must be below Ask (${formatPrice(entryPrice, activePair)}).`);
        return;
      }
      if (tp !== null && tp <= entryPrice) {
        setOrderError(`BUY Take Profit (${formatPrice(tp, activePair)}) must be above Ask (${formatPrice(entryPrice, activePair)}).`);
        return;
      }
    } else {
      if (sl !== null && sl <= entryPrice) {
        setOrderError(`SELL Stop Loss (${formatPrice(sl, activePair)}) must be above Bid (${formatPrice(entryPrice, activePair)}).`);
        return;
      }
      if (tp !== null && tp >= entryPrice) {
        setOrderError(`SELL Take Profit (${formatPrice(tp, activePair)}) must be below Bid (${formatPrice(entryPrice, activePair)}).`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await executeTrade({
        pair: activePair,
        type: orderSide,
        lots,
        stopLoss: sl,
        takeProfit: tp,
      });
      const fillPrice = res?.trade?.entry ?? entryPrice;
      setOrderSuccess(
        `${orderSide} ${lots} lots ${activePair} @ ${formatPrice(fillPrice, activePair)}`
      );
    } catch (err) {
      setOrderError(err?.message || 'Order execution failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClosePosition = async (tradeId) => {
    setClosingTradeId(tradeId);
    setOrderError('');
    try {
      await closeOpenTrade(tradeId);
    } catch (err) {
      setOrderError(err?.message || 'Failed to close position.');
    } finally {
      setClosingTradeId(null);
    }
  };

  const trendBadgeStyle =
    analysis?.trendBias === 'BULLISH'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : analysis?.trendBias === 'BEARISH'
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

  return (
    <div className="flex h-screen overflow-hidden bg-[#050505] text-slate-200 font-sans antialiased selection:bg-indigo-500/30">
      <Sidebar />

      <main className="flex-1 flex flex-col overflow-hidden relative">
        {/* Top Header */}
        <header className="h-20 border-b border-white/5 bg-[#0a0a0c]/85 backdrop-blur-md flex items-center justify-between px-6 lg:px-8 z-10 shrink-0 gap-4">
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <div className="flex items-center gap-2.5 bg-white/5 px-3.5 py-2 rounded-xl border border-white/10">
              <Activity className="size-4 text-indigo-400 shrink-0" />
              <select
                aria-label="Select trading instrument"
                className="bg-transparent text-white font-bold outline-none cursor-pointer text-sm"
                value={supportedPairs.includes(activePair) ? activePair : 'EUR/USD'}
                onChange={(e) => handlePairChange(e.target.value)}
              >
                {supportedPairs.map((sym) => (
                  <option key={sym} value={sym} className="bg-[#0a0a0c] text-white">
                    {sym}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:block h-6 w-[1px] bg-white/10" />

            {/* Live Bid/Mid/Ask Display */}
            <div className="flex items-center gap-4 lg:gap-5">
              <div className="text-center">
                <p className="text-[9px] text-rose-400 font-black uppercase tracking-widest">BID</p>
                <p className="text-base lg:text-lg font-black text-rose-400 tabular-nums">
                  {prices.bid > 0 ? formatPrice(prices.bid, activePair) : '—'}
                </p>
              </div>
              <div className="text-center hidden md:block">
                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">MID</p>
                <p className="text-lg font-bold text-white tabular-nums">
                  {currentPrice > 0 ? formatPrice(currentPrice, activePair) : '—'}
                </p>
              </div>
              <div className="text-center">
                <p className="text-[9px] text-emerald-400 font-black uppercase tracking-widest">ASK</p>
                <p className="text-base lg:text-lg font-black text-emerald-400 tabular-nums">
                  {prices.ask > 0 ? formatPrice(prices.ask, activePair) : '—'}
                </p>
              </div>
              <span
                className={`hidden md:flex text-xs font-semibold items-center gap-1 ${
                  priceChange.value >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {priceChange.value >= 0 ? (
                  <TrendingUp className="size-3.5" />
                ) : (
                  <TrendingDown className="size-3.5" />
                )}
                {Math.abs(priceChange.percent || 0).toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={refetch}
              title="Refresh chart & quote"
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-colors"
            >
              <RefreshCcw className={`size-4 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
            </button>
            <div
              className={`px-3 py-1.5 border rounded-full text-[11px] font-bold flex items-center gap-2 ${
                isLive
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-slate-500/10 text-slate-400 border-slate-500/20'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  isLive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              {isLive ? (prices?.source === 'simulated' ? 'SIM LIVE' : 'LIVE') : 'SYNCING'}
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                Available Balance
              </p>
              <p className="text-white font-bold tabular-nums">
                ${Number(balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>
        </header>

        {/* Main Workspace Grid */}
        <div className="flex-1 flex flex-col xl:flex-row overflow-hidden bg-[#050505]">
          {/* Left: Chart + Market Confluence */}
          <div className="flex-1 bg-[#0a0a0c] flex flex-col relative border-r border-white/5 min-h-[420px]">
            {/* Chart Toolbar */}
            <div className="p-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-3 bg-[#050505]/85 backdrop-blur-sm z-10">
              <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5 overflow-x-auto">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-2.5 py-1.5 text-xs font-bold rounded-md transition-all ${
                      timeframe === tf
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmas((prev) => !prev)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all flex items-center gap-2 ${
                    showEmas
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="inline-block size-2 rounded-full bg-sky-400" />
                  <span>EMA 20</span>
                  <span className="inline-block size-2 rounded-full bg-amber-400" />
                  <span>50</span>
                </button>

                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    className={`px-2.5 py-1.5 text-xs font-bold rounded-md transition-all flex items-center gap-1.5 ${
                      chartType === 'line'
                        ? 'bg-slate-800 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <LineChart className="size-3.5" /> Line
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('candle')}
                    className={`px-2.5 py-1.5 text-xs font-bold rounded-md transition-all flex items-center gap-1.5 ${
                      chartType === 'candle'
                        ? 'bg-slate-800 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Crosshair className="size-3.5" /> Candle
                  </button>
                </div>
              </div>
            </div>

            {/* Chart Canvas */}
            <div className="flex-1 relative w-full h-full overflow-hidden bg-[#0a0a0c]/20">
              {isLoading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0a0a0c]/75 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-3 text-indigo-400">
                    <RefreshCcw className="size-6 animate-spin" />
                    <span className="text-xs font-bold tracking-widest uppercase">
                      Syncing Market Candles...
                    </span>
                  </div>
                </div>
              )}
              {!isLoading && marketError && ohlcData.length === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0a0a0c]/85 backdrop-blur-sm text-center px-4">
                  <div className="flex flex-col items-center gap-3 text-amber-400 max-w-sm">
                    <AlertCircle className="size-8" />
                    <span className="text-sm font-bold tracking-wide uppercase">
                      Market Feed Unavailable
                    </span>
                    <p className="text-xs text-slate-400">{marketError}</p>
                    <button
                      type="button"
                      onClick={refetch}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}
              <div ref={chartContainerRef} className="absolute inset-0" />
            </div>

            {/* Market Confluence + Automation Bar */}
            <div className="border-t border-white/5 bg-[#090a0e] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 shrink-0">
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#121319] border border-white/5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Trend Bias
                  </p>
                  <span
                    className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-md border text-xs font-black tracking-wider ${trendBadgeStyle}`}
                  >
                    {analysis?.trendBias || 'NEUTRAL'}
                  </span>
                </div>

                <div className="bg-[#121319] border border-white/5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    RSI (14)
                  </p>
                  <p
                    className={`text-base font-black tabular-nums mt-1 ${
                      analysis?.rsi14 >= 70
                        ? 'text-rose-400'
                        : analysis?.rsi14 <= 30
                          ? 'text-emerald-400'
                          : 'text-white'
                    }`}
                  >
                    {analysis?.rsi14 !== null && analysis?.rsi14 !== undefined
                      ? Number(analysis.rsi14).toFixed(2)
                      : '—'}
                  </p>
                </div>

                <div className="bg-[#121319] border border-white/5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    ATR (14)
                  </p>
                  <p className="text-base font-black text-white tabular-nums mt-1">
                    {analysis?.atr14 ? formatPrice(analysis.atr14, activePair) : '—'}
                  </p>
                </div>

                <div className="bg-[#121319] border border-white/5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Nearest S / R
                  </p>
                  <div className="text-[11px] font-mono mt-1 space-y-0.5">
                    <p className="text-rose-400">
                      R:{' '}
                      {analysis?.resistances?.[0]
                        ? formatPrice(analysis.resistances[0], activePair)
                        : '—'}
                    </p>
                    <p className="text-emerald-400">
                      S:{' '}
                      {analysis?.supports?.[0]
                        ? formatPrice(analysis.supports[0], activePair)
                        : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Automation Rule Toggle Widget */}
              <div className="lg:col-span-5 bg-[#121319] border border-white/10 rounded-xl p-3.5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="size-4 text-indigo-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        Auto Strategy: EMA Cross + RSI
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {activePair} • {activeInterval}
                        {pairRules.length > 0 && ` • ${pairRules.filter((r) => r.enabled).length} active on pair`}
                      </p>
                    </div>
                  </div>

                  {matchingRule ? (
                    <button
                      type="button"
                      disabled={ruleBusy || rulesLoading}
                      onClick={() => handleToggleRule(matchingRule)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider border transition-all shrink-0 ${
                        matchingRule.enabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                          : 'bg-slate-700/40 border-white/15 text-slate-300 hover:bg-slate-700/60'
                      } disabled:opacity-50`}
                    >
                      {ruleBusy ? 'Saving...' : matchingRule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={ruleBusy || rulesLoading}
                      onClick={handleCreateRule}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider bg-indigo-600 hover:bg-indigo-500 text-white transition-all shrink-0 disabled:opacity-50"
                    >
                      {ruleBusy ? 'Creating...' : 'Enable Auto'}
                    </button>
                  )}
                </div>

                {ruleError && (
                  <p className="text-[11px] text-rose-400 font-medium">{ruleError}</p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Risk % Order Ticket + Active Pair Activity + Signal */}
          <div className="w-full xl:w-[380px] shrink-0 bg-[#0d0e12] flex flex-col overflow-y-auto no-scrollbar">
            <div className="p-5 space-y-5">
              {/* Order Execution Ticket with Risk % Position Sizer */}
              <form
                onSubmit={handleExecuteOrder}
                className="bg-[#16171d] border border-white/10 rounded-2xl p-5 shadow-2xl relative overflow-hidden space-y-4"
              >
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500/0 via-indigo-500 to-indigo-500/0" />

                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Zap className="size-4 text-indigo-400" />
                    Risk-Sized Order Ticket
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    1:{leverage}
                  </span>
                </div>

                {/* Direction Tabs */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#0a0a0d] rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSide('BUY');
                      setOrderError('');
                    }}
                    className={`py-2 rounded-lg text-xs font-black tracking-widest transition-all ${
                      orderSide === 'BUY'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    BUY {prices.ask > 0 ? formatPrice(prices.ask, activePair) : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSide('SELL');
                      setOrderError('');
                    }}
                    className={`py-2 rounded-lg text-xs font-black tracking-widest transition-all ${
                      orderSide === 'SELL'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    SELL {prices.bid > 0 ? formatPrice(prices.bid, activePair) : ''}
                  </button>
                </div>

                {/* Risk % Sizer */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Shield className="size-3 text-indigo-400" />
                      Risk % of Balance
                    </label>
                    <span className="text-xs font-bold text-indigo-300 tabular-nums">
                      ${sizing.actualDollarRisk.toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {RISK_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setRiskPercent(preset);
                          setCustomRiskInput(String(preset));
                          setManualLots('');
                        }}
                        className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                          Number(riskPercent) === preset
                            ? 'bg-indigo-600 text-white border-indigo-500'
                            : 'bg-[#0a0a0d] text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="25"
                        aria-label="Custom risk percent"
                        value={customRiskInput}
                        onChange={(e) => {
                          setCustomRiskInput(e.target.value);
                          const val = Number.parseFloat(e.target.value);
                          if (Number.isFinite(val) && val > 0) {
                            setRiskPercent(val);
                            setManualLots('');
                          }
                        }}
                        className="w-full h-full bg-[#0a0a0d] border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-white text-center outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Stop Loss & Take Profit Prices */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-rose-400 uppercase tracking-widest">
                        Stop Loss
                      </label>
                      <button
                        type="button"
                        onClick={() => applyDefaultLevels(orderSide, entryPrice)}
                        className="text-[9px] font-bold text-slate-400 hover:text-indigo-400 uppercase"
                      >
                        Auto
                      </button>
                    </div>
                    <input
                      type="number"
                      step={pipSize}
                      value={stopLossInput}
                      onChange={(e) => {
                        setStopLossInput(e.target.value);
                        setManualLots('');
                      }}
                      className="w-full bg-[#0a0a0d] border border-white/10 rounded-xl py-2 px-3 text-sm text-white font-mono font-bold outline-none focus:border-rose-500 transition-colors"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest block">
                      Take Profit
                    </label>
                    <input
                      type="number"
                      step={pipSize}
                      value={takeProfitInput}
                      onChange={(e) => setTakeProfitInput(e.target.value)}
                      className="w-full bg-[#0a0a0d] border border-white/10 rounded-xl py-2 px-3 text-sm text-white font-mono font-bold outline-none focus:border-emerald-500 transition-colors"
                    />
                  </div>
                </div>

                {/* Calculated Position Size */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Position Size (Lots)
                    </label>
                    {manualLots !== '' && (
                      <button
                        type="button"
                        onClick={() => setManualLots('')}
                        className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300"
                      >
                        Use Auto ({sizing.autoLots})
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={manualLots !== '' ? manualLots : sizing.autoLots}
                      onChange={(e) => setManualLots(e.target.value)}
                      className="w-full bg-[#0a0a0d] border border-white/10 rounded-xl py-2 px-3 pr-14 text-sm text-white font-bold tabular-nums outline-none focus:border-indigo-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 uppercase">
                      Lots
                    </span>
                  </div>
                </div>

                {/* Order Metrics Summary */}
                <div className="p-3 bg-[#0a0a0d] rounded-xl border border-white/5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Required Margin</span>
                    <span className="font-bold text-white tabular-nums">
                      ${sizing.requiredMargin.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Dollar Risk</span>
                    <span className="font-bold text-rose-400 tabular-nums">
                      -${sizing.actualDollarRisk.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Risk : Reward</span>
                    <span className="font-bold text-emerald-400 tabular-nums">
                      {sizing.riskReward ? `1 : ${sizing.riskReward.toFixed(2)}` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Est. Spread Cost</span>
                    <span className="font-bold text-amber-400 tabular-nums">
                      -${sizing.spreadCost.toFixed(2)}
                    </span>
                  </div>
                </div>

                {orderError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="size-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{orderError}</span>
                  </div>
                )}

                {orderSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-start gap-2">
                    <CheckCircle2 className="size-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{orderSuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || entryPrice <= 0}
                  className={`w-full py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-all active:scale-[0.98] disabled:opacity-50 ${
                    orderSide === 'BUY'
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-[#05120a]'
                      : 'bg-rose-500 hover:bg-rose-400 text-white'
                  }`}
                >
                  {isSubmitting
                    ? 'Executing...'
                    : `Execute ${orderSide} (${sizing.effectiveLots} Lots)`}
                </button>
              </form>

              {/* Active Pair Open Positions & Recent Activity */}
              <div className="bg-[#16171d] border border-white/10 rounded-2xl p-5 shadow-2xl flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <History className="size-4 text-indigo-400" />
                    {activePair} Activity
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('/pnl')}
                    className="text-[10px] text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 px-2.5 py-1 rounded-md uppercase tracking-wider font-bold transition-colors"
                  >
                    Full Ledger →
                  </button>
                </div>

                {otherPairOpenTradesCount > 0 && (
                  <p className="text-[11px] text-slate-400 mb-3 bg-white/[0.03] px-3 py-1.5 rounded-lg border border-white/5">
                    +{otherPairOpenTradesCount} open position{otherPairOpenTradesCount > 1 ? 's' : ''} on other pairs (view in PnL).
                  </p>
                )}

                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1 no-scrollbar">
                  <AnimatePresence>
                    {activePairOpenTrades.length === 0 && recentClosedTrades.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-5">
                        No positions on {activePair} yet.
                      </p>
                    ) : (
                      <>
                        {activePairOpenTrades.map((trade) => {
                          const tradeContract = getContractSize(trade.pair);
                          const liveExit = trade.type === 'BUY' ? prices.bid : prices.ask;
                          const hasQuote = liveExit > 0;
                          const floatingPnl = hasQuote
                            ? (trade.type === 'BUY'
                                ? liveExit - Number(trade.entry)
                                : Number(trade.entry) - liveExit) *
                              (Number(trade.lots) * tradeContract)
                            : null;

                          return (
                            <MotionDiv
                              key={trade.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="p-3 bg-[#0a0a0d] border border-indigo-500/25 rounded-xl"
                            >
                              <div className="flex justify-between items-start mb-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-[10px] font-black tracking-widest ${
                                      trade.type === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {trade.type}
                                  </span>
                                  <span className="text-xs font-bold text-white">{trade.pair}</span>
                                </div>
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                  OPEN
                                </span>
                              </div>
                              <div className="flex justify-between items-end">
                                <p className="text-[11px] text-slate-400 font-medium">
                                  {trade.lots} Lots @ {formatPrice(trade.entry, trade.pair)}
                                </p>
                                <div className="flex items-center gap-2">
                                  {floatingPnl !== null && (
                                    <span
                                      className={`text-xs font-black tabular-nums ${
                                        floatingPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {floatingPnl >= 0 ? '+' : '-'}$
                                      {Math.abs(floatingPnl).toFixed(2)}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    disabled={closingTradeId === trade.id}
                                    onClick={() => handleClosePosition(trade.id)}
                                    className="px-2.5 py-1 bg-rose-500/15 text-rose-400 border border-rose-500/30 rounded-md text-[10px] font-bold uppercase hover:bg-rose-500/25 transition-colors disabled:opacity-50"
                                  >
                                    {closingTradeId === trade.id ? '...' : 'Close'}
                                  </button>
                                </div>
                              </div>
                            </MotionDiv>
                          );
                        })}

                        {recentClosedTrades
                          .filter((t) => t.pair === activePair)
                          .slice(0, 4)
                          .map((trade) => {
                            const pnlVal = Number(trade.pnl || 0);
                            return (
                              <div
                                key={trade.id}
                                className="p-2.5 bg-[#0a0a0d] border border-white/5 rounded-xl flex items-center justify-between"
                              >
                                <div>
                                  <p className="text-xs font-bold text-white">
                                    <span
                                      className={
                                        trade.type === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                                      }
                                    >
                                      {trade.type}
                                    </span>{' '}
                                    {trade.lots} Lots
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    Entry {formatPrice(trade.entry, trade.pair)}
                                  </p>
                                </div>
                                <span
                                  className={`text-xs font-black tabular-nums ${
                                    pnlVal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {pnlVal >= 0 ? '+' : '-'}${Math.abs(pnlVal).toFixed(2)}
                                </span>
                              </div>
                            );
                          })}
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Alpha Signal Card */}
              <div className="bg-[#16171d] border border-white/10 p-4 rounded-2xl shadow-xl">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Target className="size-3.5 text-indigo-400" />
                    Momentum Pulse
                  </h3>
                  <span className="px-1.5 py-0.5 bg-indigo-500/10 text-indigo-400 text-[9px] font-bold rounded border border-indigo-500/20">
                    24H
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className={`text-lg font-black tracking-tight ${signal.color}`}>
                      {signal.label}
                    </p>
                    <p className="text-[10px] text-slate-500">Session Change</p>
                  </div>
                  <div className="size-11 rounded-full border-[3px] border-[#0a0a0c] flex items-center justify-center relative">
                    <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 44 44">
                      <circle
                        cx="22"
                        cy="22"
                        r="19"
                        stroke="currentColor"
                        strokeWidth="3"
                        fill="none"
                        className="text-white/5"
                      />
                      <circle
                        cx="22"
                        cy="22"
                        r="19"
                        stroke="currentColor"
                        strokeWidth="3"
                        fill="none"
                        className={signal.color}
                        strokeDasharray="119.4"
                        strokeDashoffset={119.4 - (119.4 * signal.confidence) / 100}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-[11px] font-bold text-white relative z-10">
                      {signal.confidence}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default function AnalysisPage() {
  return (
    <ErrorBoundary>
      <HistoricalAnalysis />
    </ErrorBoundary>
  );
}
