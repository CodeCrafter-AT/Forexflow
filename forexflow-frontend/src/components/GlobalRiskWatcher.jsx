import React, { useEffect } from 'react';
import { X, Zap, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';

const AUTO_DISMISS_MS = 6000;

function formatEventNotice(event) {
  if (!event) return null;
  const payload = event.payload || {};

  if (event.type === 'AUTOMATION_TRIGGERED') {
    const pair = payload.pair || 'Market';
    const signal = payload.signal || 'SIGNAL';
    const timeframe = payload.timeframe ? ` (${payload.timeframe})` : '';
    return {
      tone: 'accent',
      title: `Automation ${signal}: ${pair}${timeframe}`,
      message: payload.reason || 'Rule executed server-side.',
    };
  }

  if (event.type === 'TRADE_CLOSED') {
    const trade = payload.trade || {};
    const reason = payload.reason || 'CLOSED';
    const pnl = Number(trade.pnl ?? payload.pnl ?? 0);
    const pnlStr = `${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`;

    let title = `Trade Closed (${trade.pair || 'Position'})`;
    let tone = pnl >= 0 ? 'success' : 'danger';

    if (reason === 'STOP_LOSS') {
      title = `Stop Loss Hit (${trade.pair || 'Position'})`;
      tone = 'danger';
    } else if (reason === 'TAKE_PROFIT') {
      title = `Take Profit Hit (${trade.pair || 'Position'})`;
      tone = 'success';
    } else if (reason === 'MARGIN_CALL') {
      title = `Margin Call Liquidation (${trade.pair || 'Position'})`;
      tone = 'danger';
    }

    return {
      tone,
      title,
      message: `${trade.type || ''} ${trade.lots ? `${trade.lots} lots • ` : ''}Realized PnL: ${pnlStr}`,
    };
  }

  return {
    tone: 'accent',
    title: event.type || 'Server Event',
    message: payload.reason || 'Portfolio updated.',
  };
}

const GlobalRiskWatcher = () => {
  const { user, lastAutomationEvent, clearAutomationEvent } = usePortfolio();

  useEffect(() => {
    if (!lastAutomationEvent) return undefined;
    const timer = setTimeout(() => {
      clearAutomationEvent?.();
    }, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [lastAutomationEvent, clearAutomationEvent]);

  if (!user || !lastAutomationEvent) return null;

  const notice = formatEventNotice(lastAutomationEvent);
  if (!notice) return null;

  const toneStyles = {
    success: 'border-emerald-500/40 bg-[#0b1712]/95 text-emerald-300',
    danger: 'border-rose-500/40 bg-[#180c10]/95 text-rose-300',
    accent: 'border-indigo-500/40 bg-[#0e101a]/95 text-indigo-300',
  }[notice.tone];

  const IconComponent =
    notice.tone === 'success'
      ? CheckCircle2
      : notice.tone === 'danger'
        ? ShieldAlert
        : Zap;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 max-w-sm w-full backdrop-blur-xl border rounded-2xl p-4 shadow-2xl transition-all ${toneStyles}`}
    >
      <div className="flex items-start gap-3">
        <IconComponent className="size-5 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black uppercase tracking-wider text-white">
            {notice.title}
          </p>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed break-words">
            {notice.message}
          </p>
        </div>
        <button
          type="button"
          onClick={clearAutomationEvent}
          aria-label="Dismiss notification"
          className="text-slate-400 hover:text-white transition-colors p-0.5"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
};

export default GlobalRiskWatcher;
