import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const MotionDiv = motion.div;
import {
  ChevronDown,
  ChevronUp,
  Activity,
  TrendingUp,
  Cpu,
  History,
  RefreshCcw,
  AlertCircle,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { usePortfolio } from '../context/PortfolioContext';
import { useMarketData } from '../hooks/useMarketData';
import { apiFetch } from '../api/client';
import { getContractSize, formatPrice } from '../utils/mathHelpers';

function formatTimestamp(ts) {
  if (!ts) return '—';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return String(ts);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const EquityCurveChart = ({ equityCurve }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const chartData = useMemo(() => {
    if (!Array.isArray(equityCurve) || equityCurve.length === 0) {
      return null;
    }

    const points = equityCurve.map((pt, idx) => ({
      idx,
      equity: Number(pt.equity ?? 0),
      pnl: Number(pt.pnl ?? 0),
      pair: pt.pair || 'Initial',
      timestamp: pt.timestamp,
    }));

    const values = points.map((p) => p.equity);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal;
    const pad = range > 0 ? range * 0.15 : Math.max(100, Math.abs(maxVal) * 0.01);
    const yMin = minVal - pad;
    const yMax = maxVal + pad;
    const ySpan = yMax - yMin || 1;

    const width = 800;
    const height = 220;
    const padX = 16;
    const padY = 18;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? width / 2
          : padX + (idx / (points.length - 1)) * innerW;
      const y = padY + (1 - (p.equity - yMin) / ySpan) * innerH;
      return { ...p, x, y };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
        : '';

    const startEquity = points[0].equity;
    const endEquity = points[points.length - 1].equity;
    const isPositive = endEquity >= startEquity;
    const baselineY = padY + (1 - (startEquity - yMin) / ySpan) * innerH;

    return {
      width,
      height,
      coords,
      linePath,
      areaPath,
      minVal,
      maxVal,
      startEquity,
      endEquity,
      baselineY,
      isPositive,
    };
  }, [equityCurve]);

  if (!chartData) {
    return (
      <div className="h-52 flex items-center justify-center border border-dashed border-white/10 rounded-2xl bg-black/30 text-xs text-slate-500">
        No equity history points available yet.
      </div>
    );
  }

  const activePoint =
    hoveredIdx !== null && chartData.coords[hoveredIdx]
      ? chartData.coords[hoveredIdx]
      : chartData.coords[chartData.coords.length - 1];

  const strokeColor = chartData.isPositive ? '#10b981' : '#f43f5e';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-slate-500 uppercase font-bold tracking-wider text-[10px] block">
              {hoveredIdx !== null ? `Point #${activePoint.idx} (${activePoint.pair})` : 'Current Equity'}
            </span>
            <span className="text-lg font-black text-white tabular-nums">
              ${activePoint.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          {activePoint.idx > 0 && (
            <div>
              <span className="text-slate-500 uppercase font-bold tracking-wider text-[10px] block">
                Trade P&L
              </span>
              <span
                className={`text-sm font-black tabular-nums ${
                  activePoint.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {activePoint.pnl >= 0 ? '+' : '-'}${Math.abs(activePoint.pnl).toFixed(2)}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-400 tabular-nums">
          <span>Low: ${chartData.minVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span>High: ${chartData.maxVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </div>
      </div>

      <div className="relative w-full h-56 bg-[#07080b] border border-white/5 rounded-2xl p-2">
        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="equityAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <line
            x1="16"
            y1={chartData.baselineY}
            x2={chartData.width - 16}
            y2={chartData.baselineY}
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {chartData.areaPath && (
            <path d={chartData.areaPath} fill="url(#equityAreaGrad)" />
          )}

          {chartData.coords.length > 1 && (
            <path
              d={chartData.linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {chartData.coords.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 5.5 : chartData.coords.length <= 20 ? 3.5 : 2}
              fill={hoveredIdx === idx ? '#ffffff' : strokeColor}
              stroke={strokeColor}
              strokeWidth={hoveredIdx === idx ? 2 : 0}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(idx)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
};

const PnL = () => {
  const { tradeHistory, closeOpenTrade, user, lastAutomationEvent } = usePortfolio();
  const [stats, setStats] = useState(null);
  const [automationLogs, setAutomationLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('ledger'); // 'ledger' | 'automation'
  const [expandedTrade, setExpandedTrade] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchPnlData = useCallback(async () => {
    if (!user) return;
    setIsRefreshing(true);
    setErrorMsg('');
    try {
      const [statsRes, logsRes] = await Promise.all([
        apiFetch('/api/trades/stats'),
        apiFetch('/api/automation/logs?limit=50'),
      ]);
      setStats(statsRes?.stats || statsRes || null);
      setAutomationLogs(Array.isArray(logsRes?.logs) ? logsRes.logs : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load portfolio statistics.');
    } finally {
      setIsRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchPnlData();
  }, [fetchPnlData, tradeHistory, lastAutomationEvent]);

  const closedTrades = useMemo(
    () => tradeHistory.filter((t) => t.status === 'CLOSED'),
    [tradeHistory]
  );
  const openTrades = useMemo(
    () => tradeHistory.filter((t) => t.status === 'OPEN'),
    [tradeHistory]
  );

  const netPnl = Number(stats?.netPnl ?? user?.realized_pnl ?? 0);
  const winRate = Number(stats?.winRate ?? 0);
  const profitFactor = stats?.profitFactor;
  const maxDrawdown = Number(stats?.maxDrawdownPercent ?? 0);

  return (
    <div className="flex h-screen overflow-hidden bg-[#050505] text-slate-200 font-sans antialiased selection:bg-[#6366f1]/30">
      <Sidebar />

      <main className="flex-1 flex flex-col overflow-y-auto relative p-6 md:p-10 gap-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-white tracking-tighter uppercase italic">
              Profit & <span className="text-indigo-500">Loss</span>
            </h1>
            <p className="text-sm text-slate-400 mt-1.5 font-medium">
              Equity curve analytics, risk-adjusted KPIs, execution ledger, and automation audit log.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchPnlData}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors disabled:opacity-50"
          >
            <RefreshCcw className={`size-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>
        </header>

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2.5">
            <AlertCircle className="size-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* KPI Cards */}
        <MotionDiv
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          <div className="p-6 bg-gradient-to-br from-white/[0.05] to-transparent border border-white/10 rounded-3xl">
            <p className="text-[10px] text-indigo-400 font-black uppercase tracking-widest">
              Net Realized P&L
            </p>
            <p
              className={`text-3xl font-black mt-2 italic tracking-tighter tabular-nums ${
                netPnl >= 0 ? 'text-emerald-400' : 'text-rose-500'
              }`}
            >
              {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
              Gross +${Number(stats?.grossProfit ?? 0).toFixed(2)} / -$
              {Number(stats?.grossLoss ?? 0).toFixed(2)}
            </p>
          </div>

          <div className="p-6 bg-gradient-to-br from-white/[0.05] to-transparent border border-white/10 rounded-3xl">
            <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
              Win Rate
            </p>
            <p className="text-3xl font-black mt-2 italic tracking-tighter text-white tabular-nums">
              {winRate.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
              {stats?.winningTrades ?? 0} Wins / {stats?.losingTrades ?? 0} Losses
            </p>
          </div>

          <div className="p-6 bg-gradient-to-br from-white/[0.05] to-transparent border border-white/10 rounded-3xl">
            <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
              Profit Factor
            </p>
            <p className="text-3xl font-black mt-2 italic tracking-tighter text-emerald-400 tabular-nums">
              {profitFactor === null ? '∞' : Number(profitFactor ?? 0).toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
              {stats?.closedTradesCount ?? closedTrades.length} Closed Trades
            </p>
          </div>

          <div className="p-6 bg-gradient-to-br from-white/[0.05] to-transparent border border-white/10 rounded-3xl">
            <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
              Max Drawdown %
            </p>
            <p
              className={`text-3xl font-black mt-2 italic tracking-tighter tabular-nums ${
                maxDrawdown > 10 ? 'text-rose-500' : 'text-amber-400'
              }`}
            >
              {maxDrawdown.toFixed(2)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
              Peak-to-Trough Equity Drop
            </p>
          </div>
        </MotionDiv>

        {/* Equity Curve Card */}
        <section className="p-6 md:p-8 bg-gradient-to-b from-white/[0.03] to-transparent border border-white/10 rounded-[28px] shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-white uppercase tracking-widest italic flex items-center gap-2">
              <TrendingUp className="size-5 text-indigo-400" />
              Equity Curve
            </h2>
            <span className="text-[11px] text-slate-400 font-semibold">
              {stats?.equityCurve?.length || 0} checkpoints
            </span>
          </div>
          <EquityCurveChart equityCurve={stats?.equityCurve} />
        </section>

        {/* Live Active Positions */}
        {openTrades.length > 0 && (
          <section className="p-6 md:p-8 bg-gradient-to-b from-indigo-500/[0.03] to-transparent border border-indigo-500/20 rounded-[28px] flex flex-col gap-5 shadow-2xl">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-black text-indigo-400 uppercase tracking-widest italic flex items-center gap-2">
                <Activity className="size-5" /> Live Positions ({openTrades.length})
              </h2>
            </div>

            <div className="flex flex-col gap-4">
              {openTrades.map((trade, i) => (
                <LivePositionItem
                  key={trade.id}
                  trade={trade}
                  index={i}
                  expandedTrade={expandedTrade}
                  setExpandedTrade={setExpandedTrade}
                  closeOpenTrade={closeOpenTrade}
                  onError={setErrorMsg}
                />
              ))}
            </div>
          </section>
        )}

        {/* Execution Ledger & Automation Audit Log Tabs */}
        <section className="p-6 md:p-8 bg-gradient-to-b from-white/[0.03] to-transparent border border-white/10 rounded-[28px] flex flex-col gap-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                  activeTab === 'ledger'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <History className="size-4" />
                Execution Ledger ({closedTrades.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('automation')}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                  activeTab === 'automation'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <Cpu className="size-4" />
                Automation Audit Log ({automationLogs.length})
              </button>
            </div>
          </div>

          {activeTab === 'ledger' ? (
            <div className="flex flex-col gap-3">
              {closedTrades.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center border border-dashed border-white/10 rounded-2xl bg-black/30">
                  <p className="text-slate-500 text-sm font-medium">
                    Ledger is completely flat. No closed positions found.
                  </p>
                </div>
              ) : (
                closedTrades.map((trade, i) => {
                  const isExpanded = expandedTrade === trade.id;
                  const isBuy = trade.type === 'BUY';
                  const contractSize = getContractSize(trade.pair);
                  const pnlVal = Number(trade.pnl || 0);
                  const entryVal = Number(trade.entry || 0);
                  const lotsVal = Number(trade.lots || 1);
                  const exitVal =
                    trade.exit_price !== null && trade.exit_price !== undefined
                      ? Number(trade.exit_price)
                      : entryVal + (pnlVal / (lotsVal * contractSize)) * (isBuy ? 1 : -1);

                  return (
                    <MotionDiv
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: Math.min(i * 0.03, 0.3) }}
                      key={trade.id}
                      className="bg-[#0a0a0c] border border-white/5 rounded-2xl overflow-hidden hover:border-white/20 transition-all"
                    >
                      <div
                        onClick={() => setExpandedTrade(isExpanded ? null : trade.id)}
                        className="p-4 md:p-5 flex justify-between items-center cursor-pointer bg-gradient-to-r from-white/[0.02] to-transparent"
                      >
                        <div className="flex items-center gap-4 md:gap-6">
                          <div className="flex items-center gap-3 w-24 md:w-28 border-r border-white/5 pr-3">
                            <div
                              className={`w-1.5 h-8 rounded-full ${
                                isBuy ? 'bg-emerald-400' : 'bg-rose-500'
                              }`}
                            />
                            <span
                              className={`text-xs md:text-sm font-black tracking-widest ${
                                isBuy ? 'text-emerald-400' : 'text-rose-500'
                              }`}
                            >
                              {trade.type}
                            </span>
                          </div>
                          <div>
                            <h4 className="text-white font-black text-base md:text-lg italic tracking-tight">
                              {trade.pair}
                            </h4>
                            <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest mt-0.5">
                              {trade.lots} Lots • {contractSize.toLocaleString()} units/lot
                            </p>
                          </div>
                          <div className="hidden lg:block ml-4">
                            <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                              Executed
                            </p>
                            <p className="text-[11px] text-slate-300 font-semibold mt-0.5">
                              {formatTimestamp(trade.date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <p
                            className={`text-lg md:text-xl font-black italic tabular-nums ${
                              pnlVal >= 0 ? 'text-emerald-400' : 'text-rose-500'
                            }`}
                          >
                            {pnlVal >= 0 ? '+' : '-'}${Math.abs(pnlVal).toFixed(2)}
                          </p>
                          <div className="p-1.5 rounded-lg bg-white/5 text-slate-400">
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </div>
                        </div>
                      </div>

                      <AnimatePresence>
                        {isExpanded && (
                          <MotionDiv
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="border-t border-white/5 bg-black/60"
                          >
                            <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4">
                              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                                  Entry Price
                                </p>
                                <p className="text-sm font-mono text-white mt-1">
                                  {formatPrice(entryVal, trade.pair)}
                                </p>
                              </div>
                              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                                  Exit Price
                                </p>
                                <p className="text-sm font-mono text-white mt-1">
                                  {formatPrice(exitVal, trade.pair)}
                                </p>
                              </div>
                              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                                  Capital Margin
                                </p>
                                <p className="text-sm font-bold text-white mt-1">
                                  ${Number(trade.margin || 0).toFixed(2)}
                                </p>
                              </div>
                              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                                  Closed At
                                </p>
                                <p className="text-xs font-bold text-slate-300 mt-1">
                                  {formatTimestamp(trade.closed_at || trade.date)}
                                </p>
                              </div>
                            </div>
                          </MotionDiv>
                        )}
                      </AnimatePresence>
                    </MotionDiv>
                  );
                })
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {automationLogs.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center border border-dashed border-white/10 rounded-2xl bg-black/30">
                  <p className="text-slate-500 text-sm font-medium">
                    No automation events recorded yet (SL/TP triggers, Margin Calls, or Strategy Rules).
                  </p>
                </div>
              ) : (
                automationLogs.map((log) => {
                  const sig = String(log.signal || '').toUpperCase();
                  const badgeStyle =
                    sig.includes('TAKE_PROFIT') || sig === 'BUY'
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : sig.includes('STOP_LOSS') || sig.includes('MARGIN') || sig === 'SELL'
                        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';

                  return (
                    <div
                      key={log.id}
                      className="p-4 bg-[#0a0a0c] border border-white/10 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border shrink-0 ${badgeStyle}`}
                        >
                          {sig || 'EVENT'}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-white">
                            {log.pair}{' '}
                            {log.trade_id && (
                              <span className="text-[11px] font-mono text-slate-500 ml-1">
                                #{log.trade_id.slice(0, 8)}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-300 mt-0.5">{log.reason}</p>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 font-medium shrink-0">
                        {formatTimestamp(log.created_at)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

const LivePositionItem = ({
  trade,
  index,
  expandedTrade,
  setExpandedTrade,
  closeOpenTrade,
  onError,
}) => {
  const [isClosing, setIsClosing] = useState(false);
  const isExpanded = expandedTrade === trade.id;
  const isBuy = trade.type === 'BUY';
  const [base, target] = (trade.pair || 'EUR/USD').split('/');

  const { prices } = useMarketData(base, target, 30);

  const entryVal = Number(trade.entry || 0);
  const currentPrice = (isBuy ? prices.bid : prices.ask) || entryVal;
  const priceDiff = isBuy ? currentPrice - entryVal : entryVal - currentPrice;
  const contractSize = getContractSize(trade.pair);
  const livePnl = priceDiff * (Number(trade.lots || 0) * contractSize);

  const handleClose = async (e) => {
    e.stopPropagation();
    setIsClosing(true);
    try {
      await closeOpenTrade(trade.id);
    } catch (err) {
      onError?.(err?.message || `Failed to close ${trade.pair}`);
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <MotionDiv
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.25) }}
      className="bg-[#0a0a0c] border border-indigo-500/30 rounded-2xl overflow-hidden relative"
    >
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500" />
      <div
        onClick={() => setExpandedTrade(isExpanded ? null : trade.id)}
        className="p-4 md:p-5 pl-6 flex justify-between items-center cursor-pointer bg-gradient-to-r from-indigo-500/[0.05] to-transparent"
      >
        <div className="flex items-center gap-4 md:gap-6">
          <div className="flex items-center gap-3 w-24 md:w-28 border-r border-white/5 pr-3">
            <div
              className={`w-1.5 h-8 rounded-full ${
                isBuy ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
            />
            <span
              className={`text-xs md:text-sm font-black tracking-widest ${
                isBuy ? 'text-emerald-400' : 'text-rose-500'
              }`}
            >
              {trade.type}
            </span>
          </div>
          <div>
            <h4 className="text-white font-black text-base md:text-lg italic tracking-tight flex items-center gap-2">
              {trade.pair}
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </h4>
            <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest mt-0.5">
              {trade.lots} Lots
            </p>
          </div>
          <div className="hidden lg:block ml-4">
            <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
              Entry Price
            </p>
            <p className="text-xs text-white font-mono font-bold mt-0.5">
              {formatPrice(entryVal, trade.pair)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 md:gap-6">
          <div className="text-right">
            <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
              Floating PnL
            </p>
            <p
              className={`text-lg md:text-xl font-black italic tabular-nums ${
                livePnl >= 0 ? 'text-emerald-400' : 'text-rose-500'
              }`}
            >
              {livePnl >= 0 ? '+' : '-'}${Math.abs(livePnl).toFixed(2)}
            </p>
          </div>
          <button
            type="button"
            disabled={isClosing}
            onClick={handleClose}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg active:scale-95 transition-all disabled:opacity-50"
          >
            {isClosing ? 'Closing...' : 'Close'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <MotionDiv
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-t border-white/5 bg-black/60"
          >
            <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                  Live Market Price
                </p>
                <p className="text-sm font-mono text-white mt-1">
                  {formatPrice(currentPrice, trade.pair)}
                </p>
              </div>
              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                  SL / TP
                </p>
                <p className="text-xs font-mono text-slate-200 mt-1">
                  {trade.stop_loss ? formatPrice(trade.stop_loss, trade.pair) : '—'} /{' '}
                  {trade.take_profit ? formatPrice(trade.take_profit, trade.pair) : '—'}
                </p>
              </div>
              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                  Capital Margin
                </p>
                <p className="text-sm font-bold text-white mt-1">
                  ${Number(trade.margin || 0).toFixed(2)}
                </p>
              </div>
              <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">
                  Opened At
                </p>
                <p className="text-xs font-bold text-slate-300 mt-1">
                  {formatTimestamp(trade.date)}
                </p>
              </div>
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </MotionDiv>
  );
};

export default PnL;
