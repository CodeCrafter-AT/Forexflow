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

const CANDLES = [
  { o: 95200, h: 95800, l: 94900, c: 95600 },
  { o: 95600, h: 96050, l: 95300, c: 95420 },
  { o: 95420, h: 96200, l: 95350, c: 96080 },
  { o: 96080, h: 96650, l: 95900, c: 96450 },
  { o: 96450, h: 96700, l: 96000, c: 96150 },
  { o: 96150, h: 96950, l: 96100, c: 96840 },
  { o: 96840, h: 97400, l: 96700, c: 97280 },
  { o: 97280, h: 97600, l: 96950, c: 97050 },
  { o: 97050, h: 97950, l: 96980, c: 97820 },
  { o: 97820, h: 98350, l: 97650, c: 98190 },
  { o: 98190, h: 98600, l: 97850, c: 97960 },
  { o: 97960, h: 98900, l: 97900, c: 98740 },
  { o: 98740, h: 99300, l: 98500, c: 99120 },
  { o: 99120, h: 99850, l: 98980, c: 99640 },
  { o: 99640, h: 100400, l: 99450, c: 100250 },
  { o: 100250, h: 100950, l: 99980, c: 100780 },
  { o: 100780, h: 101600, l: 100600, c: 101420 },
  { o: 101420, h: 102200, l: 101200, c: 101980 },
];

const MIN_P = 94400;
const MAX_P = 103800;

const priceToY = (p: number, height: number) =>
  height - ((p - MIN_P) / (MAX_P - MIN_P)) * height;

export const Scene2Analysis: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 140, mass: 0.85 },
  });

  const exitOpacity = interpolate(frame, [198, 210], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const chartW = 1040;
  const chartH = 540;

  const ema20Points = CANDLES.map((c, idx) => {
    const x = 36 + idx * 55 + 16;
    const avg = c.c - 420 + idx * 12;
    return `${x},${priceToY(avg, chartH)}`;
  }).join(' ');

  const ema50Points = CANDLES.map((c, idx) => {
    const x = 36 + idx * 55 + 16;
    const avg = c.c - 1150 + idx * 18;
    return `${x},${priceToY(avg, chartH)}`;
  }).join(' ');

  const emaDraw = interpolate(frame, [18, 90], [1200, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const levelsOpacity = interpolate(frame, [45, 70], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const activeTf = frame < 95 ? '1H' : frame < 155 ? '1D' : '1H';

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
        {/* Top Terminal Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: `1px solid ${COLORS.borderDark}`,
            paddingBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: '0.12em',
                color: COLORS.mutedDark,
              }}
            >
              02 / HISTORICAL ANALYSIS DESK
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
              /analysis • BTC/USD
            </span>
          </div>

          {/* Timeframe Pills */}
          <div style={{ display: 'flex', gap: 8 }}>
            {['1H', '1D', '1Y'].map((tf) => {
              const isActive = tf === activeTf;
              return (
                <div
                  key={tf}
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 15,
                    fontWeight: 700,
                    padding: '8px 18px',
                    border: `1px solid ${isActive ? COLORS.emerald : COLORS.borderDark}`,
                    backgroundColor: isActive
                      ? 'rgba(16, 185, 129, 0.14)'
                      : COLORS.darkCard,
                    color: isActive ? COLORS.emerald : COLORS.mutedDark,
                  }}
                >
                  {tf}
                </div>
              );
            })}
          </div>
        </div>

        {/* Widescreen Split: Left 65% Chart / Right 35% Confluence */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '65fr 35fr',
            gap: 24,
            flex: 1,
          }}
        >
          {/* Left 65%: Candlestick Chart + EMA Overlays */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: `1px solid ${COLORS.borderDark}`,
              padding: 28,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                <span style={{ fontSize: 30, fontWeight: 800 }}>BTC/USD</span>
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 24,
                    fontWeight: 700,
                    color: COLORS.emerald,
                  }}
                >
                  $101,980.00
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 20,
                  fontFamily: MONO_FONT,
                  fontSize: 14,
                }}
              >
                <span style={{ color: COLORS.emerald }}>● EMA 20: $99,840</span>
                <span style={{ color: '#F59E0B' }}>● EMA 50: $98,120</span>
              </div>
            </div>

            <svg
              width={chartW}
              height={chartH}
              viewBox={`0 0 ${chartW} ${chartH}`}
              style={{ width: '100%', height: 'auto', overflow: 'visible' }}
            >
              {/* Horizontal Grid */}
              {[95000, 97000, 99000, 101000, 103000].map((lvl) => {
                const y = priceToY(lvl, chartH);
                return (
                  <g key={lvl}>
                    <line
                      x1={0}
                      y1={y}
                      x2={chartW}
                      y2={y}
                      stroke={COLORS.gridDark}
                      strokeWidth={1}
                    />
                    <text
                      x={chartW - 8}
                      y={y - 6}
                      textAnchor="end"
                      fill={COLORS.mutedDark}
                      fontFamily={MONO_FONT}
                      fontSize={12}
                    >
                      ${lvl.toLocaleString()}
                    </text>
                  </g>
                );
              })}

              {/* Entry / SL / TP Horizontal Lines */}
              <g opacity={levelsOpacity}>
                {/* TP */}
                <line
                  x1={0}
                  y1={priceToY(103124, chartH)}
                  x2={chartW}
                  y2={priceToY(103124, chartH)}
                  stroke={COLORS.emerald}
                  strokeWidth={1.5}
                  strokeDasharray="6 6"
                />
                <rect
                  x={12}
                  y={priceToY(103124, chartH) - 24}
                  width={158}
                  height={22}
                  fill={COLORS.emerald}
                />
                <text
                  x={20}
                  y={priceToY(103124, chartH) - 9}
                  fill={COLORS.black}
                  fontFamily={MONO_FONT}
                  fontSize={12}
                  fontWeight={700}
                >
                  TP $103,124 (+3.2R)
                </text>

                {/* ENTRY */}
                <line
                  x1={0}
                  y1={priceToY(98420, chartH)}
                  x2={chartW}
                  y2={priceToY(98420, chartH)}
                  stroke={COLORS.white}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
                <rect
                  x={12}
                  y={priceToY(98420, chartH) - 24}
                  width={132}
                  height={22}
                  fill={COLORS.white}
                />
                <text
                  x={20}
                  y={priceToY(98420, chartH) - 9}
                  fill={COLORS.black}
                  fontFamily={MONO_FONT}
                  fontSize={12}
                  fontWeight={700}
                >
                  ENTRY $98,420
                </text>

                {/* SL */}
                <line
                  x1={0}
                  y1={priceToY(96950, chartH)}
                  x2={chartW}
                  y2={priceToY(96950, chartH)}
                  stroke={COLORS.crimson}
                  strokeWidth={1.5}
                  strokeDasharray="6 6"
                />
                <rect
                  x={12}
                  y={priceToY(96950, chartH) + 4}
                  width={124}
                  height={22}
                  fill={COLORS.crimson}
                />
                <text
                  x={20}
                  y={priceToY(96950, chartH) + 19}
                  fill={COLORS.white}
                  fontFamily={MONO_FONT}
                  fontSize={12}
                  fontWeight={700}
                >
                  SL $96,950 (-1R)
                </text>
              </g>

              {/* Candlesticks */}
              {CANDLES.map((c, idx) => {
                const candleAppear = spring({
                  frame: Math.max(0, frame - idx * 3),
                  fps,
                  config: { damping: 16, stiffness: 180 },
                });
                const isBull = c.c >= c.o;
                const color = isBull ? COLORS.emerald : COLORS.crimson;
                const x = 36 + idx * 55;
                const yTop = priceToY(Math.max(c.o, c.c), chartH);
                const yBot = priceToY(Math.min(c.o, c.c), chartH);
                const bodyH = Math.max(4, yBot - yTop);
                const wickTop = priceToY(c.h, chartH);
                const wickBot = priceToY(c.l, chartH);

                return (
                  <g key={idx} opacity={candleAppear}>
                    <line
                      x1={x + 16}
                      y1={wickTop}
                      x2={x + 16}
                      y2={wickBot}
                      stroke={color}
                      strokeWidth={2}
                    />
                    <rect
                      x={x + 4}
                      y={yTop}
                      width={24}
                      height={bodyH * candleAppear}
                      fill={color}
                    />
                  </g>
                );
              })}

              {/* EMA 20 & EMA 50 */}
              <polyline
                fill="none"
                stroke={COLORS.emerald}
                strokeWidth={2.5}
                points={ema20Points}
                strokeDasharray={1200}
                strokeDashoffset={emaDraw}
              />
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth={2.5}
                points={ema50Points}
                strokeDasharray={1200}
                strokeDashoffset={emaDraw}
              />
            </svg>
          </div>

          {/* Right 35%: Market Confluence Panel */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: `1px solid ${COLORS.borderDark}`,
              padding: 32,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 14,
                  letterSpacing: '0.1em',
                  color: COLORS.mutedDark,
                  marginBottom: 8,
                }}
              >
                SERVER-COMPUTED SIGNALS
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  paddingBottom: 20,
                  borderBottom: `1px solid ${COLORS.borderDark}`,
                }}
              >
                Market Confluence Panel
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Trend */}
              <div
                style={{
                  padding: '18px 20px',
                  border: `1px solid ${COLORS.emerald}`,
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 15,
                    color: COLORS.mutedDark,
                  }}
                >
                  TREND
                </span>
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 22,
                    fontWeight: 800,
                    color: COLORS.emerald,
                  }}
                >
                  BULLISH (EMA 20 &gt; 50)
                </span>
              </div>

              {/* RSI 14 */}
              <div
                style={{
                  padding: '18px 20px',
                  border: `1px solid ${COLORS.borderDark}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 15,
                      color: COLORS.mutedDark,
                    }}
                  >
                    RSI 14
                  </span>
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 22,
                      fontWeight: 700,
                      color: COLORS.white,
                    }}
                  >
                    61.4 • MOMENTUM
                  </span>
                </div>
                <div
                  style={{
                    height: 6,
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    width: '100%',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${interpolate(frame, [20, 60], [0, 61.4], {
                        extrapolateLeft: 'clamp',
                        extrapolateRight: 'clamp',
                      })}%`,
                      backgroundColor: COLORS.emerald,
                    }}
                  />
                </div>
              </div>

              {/* ATR 14 */}
              <div
                style={{
                  padding: '18px 20px',
                  border: `1px solid ${COLORS.borderDark}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 15,
                    color: COLORS.mutedDark,
                  }}
                >
                  ATR 14 (VOLATILITY)
                </span>
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 22,
                    fontWeight: 700,
                    color: COLORS.white,
                  }}
                >
                  $1,480.00
                </span>
              </div>

              {/* Support / Resistance */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    padding: '16px 18px',
                    border: `1px solid ${COLORS.borderDark}`,
                  }}
                >
                  <div
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 12,
                      color: COLORS.mutedDark,
                      marginBottom: 6,
                    }}
                  >
                    SUPPORT
                  </div>
                  <div
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 20,
                      fontWeight: 700,
                      color: COLORS.emerald,
                    }}
                  >
                    $96,800
                  </div>
                </div>
                <div
                  style={{
                    padding: '16px 18px',
                    border: `1px solid ${COLORS.borderDark}`,
                  }}
                >
                  <div
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 12,
                      color: COLORS.mutedDark,
                      marginBottom: 6,
                    }}
                  >
                    RESISTANCE
                  </div>
                  <div
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 20,
                      fontWeight: 700,
                      color: COLORS.crimson,
                    }}
                  >
                    $103,200
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                fontFamily: MONO_FONT,
                fontSize: 13,
                color: COLORS.mutedDark,
                borderTop: `1px solid ${COLORS.borderDark}`,
                paddingTop: 16,
              }}
            >
              CONFLUENCE SCORE: 4/4 ALIGNED • READY FOR SIZING
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
