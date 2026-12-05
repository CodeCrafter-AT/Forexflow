import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT } from '../theme';
import { GridBackdrop } from './GridBackdrop';

const EQUITY_POINTS = [
  [0, 210],
  [70, 198],
  [140, 204],
  [210, 178],
  [280, 162],
  [350, 170],
  [420, 140],
  [490, 118],
  [560, 125],
  [630, 88],
  [700, 62],
  [780, 26],
];

const AUDIT_LOGS = [
  {
    time: '04:12:08 UTC',
    rule: 'EMA_CROSS_RSI',
    action: 'AUTO-CLOSE BTC/USD',
    pnl: '+$3,200.00',
    positive: true,
  },
  {
    time: '02:45:19 UTC',
    rule: 'ATR_TRAIL_SL',
    action: 'AUTO-CLOSE XAU/USD',
    pnl: '+$1,480.00',
    positive: true,
  },
  {
    time: '00:18:44 UTC',
    rule: 'STOP_LOSS_GUARD',
    action: 'AUTO-CLOSE EUR/USD',
    pnl: '-$500.00',
    positive: false,
  },
];

export const Scene4Automation: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 140, mass: 0.85 },
  });

  const exitOpacity = interpolate(frame, [183, 195], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Left: price piercing TP line
  const priceProgress = interpolate(frame, [10, 85], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const tpHit = frame >= 60;
  const bannerSpring = spring({
    frame: Math.max(0, frame - 62),
    fps,
    config: { damping: 15, stiffness: 160 },
  });

  // Right: Equity curve draw
  const curveOffset = interpolate(frame, [24, 120], [1100, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const polylineStr = EQUITY_POINTS.map(([x, y]) => `${x},${y}`).join(' ');
  const areaStr = `0,240 ${polylineStr} 780,240`;

  const pricePath = `M 30 340 Q 190 310, 310 245 T 520 155 T 760 ${interpolate(
    priceProgress,
    [0, 1],
    [220, 72]
  )}`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.dark,
        fontFamily: FONT_FAMILY,
        color: COLORS.white,
        opacity: enter * exitOpacity,
      }}
    >
      <GridBackdrop dark />

      <div
        style={{
          position: 'relative',
          height: '100%',
          padding: '54px 80px 115px',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: `1px solid ${COLORS.borderDark}`,
            paddingBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: '0.12em',
                color: COLORS.mutedDark,
              }}
            >
              04 / 24/7 BACKGROUND AUTOMATION &amp; ANALYTICS
            </span>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 14,
                padding: '4px 12px',
                border: `1px solid ${COLORS.borderDark}`,
                backgroundColor: COLORS.darkCard,
                color: COLORS.emerald,
              }}
            >
              AutomationEngine • /pnl
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontFamily: MONO_FONT,
              fontSize: 14,
              fontWeight: 700,
              color: COLORS.emerald,
              padding: '6px 14px',
              border: `1px solid ${COLORS.emerald}`,
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: COLORS.emerald,
              }}
            />
            HEADLESS WORKER ACTIVE • 24/7
          </div>
        </div>

        {/* Split View */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 28,
            flex: 1,
          }}
        >
          {/* Left: Take Profit Hit + AutomationEngine Banner */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: `1px solid ${tpHit ? COLORS.emerald : COLORS.borderDark}`,
              padding: 32,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: tpHit ? '0 0 48px rgba(16, 185, 129, 0.16)' : 'none',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedDark,
                  }}
                >
                  LIVE EXECUTION MONITOR
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>
                  BTC/USD • 0.42 LOTS
                </div>
              </div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 15,
                  fontWeight: 800,
                  padding: '8px 14px',
                  backgroundColor: tpHit
                    ? COLORS.emerald
                    : 'rgba(255,255,255,0.08)',
                  color: tpHit ? COLORS.black : COLORS.white,
                }}
              >
                {tpHit ? 'TAKE PROFIT HIT' : 'MONITORING TP...'}
              </div>
            </div>

            {/* Price Piercing TP Chart */}
            <svg
              width="780"
              height="380"
              viewBox="0 0 780 380"
              style={{ width: '100%', height: 'auto' }}
            >
              {/* TP Line */}
              <line
                x1={0}
                y1={120}
                x2={780}
                y2={120}
                stroke={COLORS.emerald}
                strokeWidth={2.5}
                strokeDasharray="8 6"
              />
              {tpHit && (
                <line
                  x1={0}
                  y1={120}
                  x2={780}
                  y2={120}
                  stroke={COLORS.emerald}
                  strokeWidth={10}
                  opacity={0.22}
                />
              )}
              <rect x={12} y={88} width={228} height={24} fill={COLORS.emerald} />
              <text
                x={22}
                y={104}
                fill={COLORS.black}
                fontFamily={MONO_FONT}
                fontSize={13}
                fontWeight={800}
              >
                TAKE PROFIT $103,124.00
              </text>

              {/* Price Line */}
              <path
                d={pricePath}
                fill="none"
                stroke={COLORS.white}
                strokeWidth={3.5}
              />
              <circle
                cx={760}
                cy={interpolate(priceProgress, [0, 1], [220, 72])}
                r={8}
                fill={COLORS.emerald}
              />
            </svg>

            {/* AutomationEngine Banner */}
            <div
              style={{
                padding: '22px 24px',
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                border: `1px solid ${COLORS.emerald}`,
                opacity: bannerSpring,
                transform: `translateY(${interpolate(bannerSpring, [0, 1], [18, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 13,
                  fontWeight: 700,
                  color: COLORS.emerald,
                  letterSpacing: '0.08em',
                  marginBottom: 6,
                }}
              >
                AutomationEngine
              </div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 22,
                  fontWeight: 800,
                  color: COLORS.white,
                }}
              >
                AUTO-CLOSED +$3,200.00 • EMA_CROSS_RSI RULE ACTIVE
              </div>
            </div>
          </div>

          {/* Right: /pnl Analytics & Audit Log */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: `1px solid ${COLORS.borderDark}`,
              padding: 32,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 18,
            }}
          >
            {/* Top KPI Row */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 16,
              }}
            >
              <div
                style={{
                  padding: '18px 20px',
                  border: `1px solid ${COLORS.borderDark}`,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedDark,
                  }}
                >
                  WIN RATE
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 40,
                    fontWeight: 800,
                    color: COLORS.emerald,
                    marginTop: 4,
                  }}
                >
                  68.4%
                </div>
              </div>

              <div
                style={{
                  padding: '18px 20px',
                  border: `1px solid ${COLORS.borderDark}`,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedDark,
                  }}
                >
                  PROFIT FACTOR
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 40,
                    fontWeight: 800,
                    color: COLORS.white,
                    marginTop: 4,
                  }}
                >
                  2.41
                </div>
              </div>
            </div>

            {/* Equity Curve SVG */}
            <div
              style={{
                padding: '18px 20px',
                border: `1px solid ${COLORS.borderDark}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                  fontFamily: MONO_FONT,
                  fontSize: 13,
                }}
              >
                <span style={{ color: COLORS.mutedDark }}>LIVE EQUITY CURVE</span>
                <span style={{ color: COLORS.emerald, fontWeight: 700 }}>
                  $100,000 → $114,820 (+14.8%)
                </span>
              </div>
              <svg
                width="780"
                height="240"
                viewBox="0 0 780 240"
                style={{ width: '100%', height: 'auto' }}
              >
                <defs>
                  <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.emerald} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={COLORS.emerald} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <polygon points={areaStr} fill="url(#eqFill)" />
                <polyline
                  fill="none"
                  stroke={COLORS.emerald}
                  strokeWidth={3.5}
                  points={polylineStr}
                  strokeDasharray={1100}
                  strokeDashoffset={curveOffset}
                />
              </svg>
            </div>

            {/* Automation Audit Log */}
            <div
              style={{
                border: `1px solid ${COLORS.borderDark}`,
                padding: '16px 20px',
              }}
            >
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 13,
                  color: COLORS.mutedDark,
                  marginBottom: 10,
                }}
              >
                AUTOMATION AUDIT LOG
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {AUDIT_LOGS.map((log) => (
                  <div
                    key={log.time}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontFamily: MONO_FONT,
                      fontSize: 14,
                      paddingTop: 8,
                      borderTop: `1px solid ${COLORS.borderDark}`,
                    }}
                  >
                    <span style={{ color: COLORS.mutedDark }}>{log.time}</span>
                    <span style={{ color: COLORS.white, fontWeight: 600 }}>
                      {log.rule}
                    </span>
                    <span style={{ color: COLORS.mutedDark }}>{log.action}</span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: log.positive ? COLORS.emerald : COLORS.crimson,
                      }}
                    >
                      {log.pnl}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
