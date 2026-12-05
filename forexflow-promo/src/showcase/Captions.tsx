import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT } from '../theme';

export interface CaptionCue {
  startFrame: number;
  endFrame: number;
  text: string;
  darkTheme: boolean;
}

export const CAPTION_CUES: CaptionCue[] = [
  // Scene 1 (0 - 150, Light)
  {
    startFrame: 4,
    endFrame: 78,
    text: 'Most retail trading apps leave position sizing and risk management to guesswork.',
    darkTheme: false,
  },
  {
    startFrame: 78,
    endFrame: 147,
    text: 'ForexFlow is built like an institutional execution terminal for Bitcoin, Forex, and Gold.',
    darkTheme: false,
  },
  // Scene 2 (150 - 360, Dark)
  {
    startFrame: 154,
    endFrame: 255,
    text: 'Inside the Historical Analysis desk, multi-timeframe candlestick charts pair with server-computed EMA overlays,',
    darkTheme: true,
  },
  {
    startFrame: 255,
    endFrame: 356,
    text: 'RSI, and ATR confluence so every setup is backed by real market structure.',
    darkTheme: true,
  },
  // Scene 3 (360 - 570, Light)
  {
    startFrame: 364,
    endFrame: 468,
    text: 'Before placing a single trade, the Risk Engine calculates your exact lot size, margin collateral,',
    darkTheme: false,
  },
  {
    startFrame: 468,
    endFrame: 566,
    text: 'and risk-to-reward ratio from your stop-loss — verified server-side with idempotent order protection.',
    darkTheme: false,
  },
  // Scene 4 (570 - 765, Dark)
  {
    startFrame: 574,
    endFrame: 672,
    text: 'Even when you close your browser, our background automation engine enforces stop-loss, take-profit,',
    darkTheme: true,
  },
  {
    startFrame: 672,
    endFrame: 762,
    text: 'and EMA crossover rules 24/7, logging every execution into your live P&L equity curve.',
    darkTheme: true,
  },
  // Scene 5 (765 - 900, Light)
  {
    startFrame: 769,
    endFrame: 896,
    text: 'Precision risk, automated execution, and real-time analytics. Explore ForexFlow live today.',
    darkTheme: false,
  },
];

export const LowerThirdCaptions: React.FC = () => {
  const frame = useCurrentFrame();

  const activeCue = CAPTION_CUES.find(
    (c) => frame >= c.startFrame && frame <= c.endFrame
  );

  if (!activeCue) {
    return null;
  }

  const fadeIn = interpolate(
    frame,
    [activeCue.startFrame, activeCue.startFrame + 6],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const fadeOut = interpolate(
    frame,
    [activeCue.endFrame - 6, activeCue.endFrame],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const opacity = Math.min(fadeIn, fadeOut);
  const translateY = interpolate(fadeIn, [0, 1], [6, 0]);

  const bg = activeCue.darkTheme
    ? 'rgba(9, 9, 11, 0.88)'
    : 'rgba(255, 255, 255, 0.92)';
  const fg = activeCue.darkTheme ? COLORS.white : COLORS.black;
  const border = activeCue.darkTheme ? COLORS.borderDark : COLORS.borderLight;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 36,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity,
        transform: `translateY(${translateY}px)`,
        zIndex: 50,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
          padding: '13px 26px',
          backgroundColor: bg,
          border: `1px solid ${border}`,
          boxShadow: activeCue.darkTheme
            ? '0 12px 32px rgba(0,0,0,0.45)'
            : '0 12px 32px rgba(0,0,0,0.08)',
          maxWidth: 1440,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            backgroundColor: COLORS.emerald,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: FONT_FAMILY,
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: fg,
            lineHeight: 1.3,
          }}
        >
          {activeCue.text}
        </span>
        <span
          style={{
            fontFamily: MONO_FONT,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: COLORS.emerald,
            textTransform: 'uppercase',
            flexShrink: 0,
          }}
        >
          CC
        </span>
      </div>
    </div>
  );
};
