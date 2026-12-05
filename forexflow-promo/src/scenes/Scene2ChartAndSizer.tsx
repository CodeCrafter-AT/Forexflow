import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT, SAFE_ZONE } from '../theme';

const CANDLES = [
  { x: 60, open: 260, close: 220, high: 205, low: 275, bull: true },
  { x: 120, open: 220, close: 238, high: 210, low: 252, bull: false },
  { x: 180, open: 238, close: 195, high: 185, low: 245, bull: true },
  { x: 240, open: 195, close: 170, high: 160, low: 208, bull: true },
  { x: 300, open: 170, close: 188, high: 158, low: 198, bull: false },
  { x: 360, open: 188, close: 145, high: 132, low: 195, bull: true },
  { x: 420, open: 145, close: 125, high: 112, low: 155, bull: true },
  { x: 480, open: 125, close: 140, high: 115, low: 150, bull: false },
  { x: 540, open: 140, close: 98, high: 88, low: 148, bull: true },
  { x: 600, open: 98, close: 78, high: 68, low: 108, bull: true },
  { x: 660, open: 78, close: 88, high: 65, low: 98, bull: false },
  { x: 720, open: 88, close: 54, high: 42, low: 94, bull: true },
  { x: 780, open: 54, close: 38, high: 28, low: 62, bull: true },
];

const EMA_20_PATH =
  'M 60 250 Q 180 215, 300 185 T 540 120 T 780 52';
const EMA_50_PATH =
  'M 60 275 Q 200 250, 360 220 T 600 165 T 780 118';

export const Scene2ChartAndSizer: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterProgress = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 160 },
  });

  const sizerProgress = spring({
    frame: Math.max(0, frame - 22),
    fps,
    config: { damping: 16, stiffness: 140 },
  });

  const emaProgress = interpolate(frame, [10, 65], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const lotValue = interpolate(frame, [30, 65], [0.1, 0.42], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const exitProgress = interpolate(frame, [92, 105], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.dark,
        fontFamily: FONT_FAMILY,
        opacity: interpolate(exitProgress, [0, 1], [1, 0]),
        transform: `scale(${interpolate(exitProgress, [0, 1], [1, 0.96])})`,
      }}
    >
      {/* Crisp 1px Dark Hairline Grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            linear-gradient(to right, ${COLORS.gridDark} 1px, transparent 1px),
            linear-gradient(to bottom, ${COLORS.gridDark} 1px, transparent 1px)
          `,
          backgroundSize: '108px 108px',
        }}
      />

      {/* Safe Zone Container */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          bottom: SAFE_ZONE.bottom,
          display: 'flex',
          flexDirection: 'column',
          gap: 32,
        }}
      >
        {/* Upper Half: Animated SVG Candlestick Chart */}
        <div
          style={{
            flex: 1.15,
            backgroundColor: COLORS.darkCard,
            border: `1px solid ${COLORS.borderDark}`,
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transform: `translateY(${interpolate(enterProgress, [0, 1], [40, 0])}px)`,
            opacity: enterProgress,
          }}
        >
          {/* Chart Header */}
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
                  fontSize: 30,
                  fontWeight: 800,
                  color: COLORS.white,
                }}
              >
                EUR/USD • 15M
              </div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 20,
                  color: COLORS.mutedDark,
                  marginTop: 4,
                }}
              >
                EMA 20 / EMA 50 CROSSOVER
              </div>
            </div>

            <div
              style={{
                fontFamily: MONO_FONT,
                fontSize: 22,
                fontWeight: 800,
                color: COLORS.emerald,
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                border: `1px solid ${COLORS.emerald}`,
                padding: '10px 18px',
              }}
            >
              RSI 14 • BULLISH
            </div>
          </div>

          {/* SVG Chart */}
          <svg
            viewBox="0 0 840 310"
            style={{ width: '100%', height: '100%', overflow: 'visible' }}
          >
            {/* Horizontal Price Grid */}
            {[60, 130, 200, 270].map((y) => (
              <line
                key={y}
                x1={20}
                y1={y}
                x2={820}
                y2={y}
                stroke={COLORS.gridDark}
                strokeWidth={1}
              />
            ))}

            {/* EMA 50 */}
            <path
              d={EMA_50_PATH}
              fill="none"
              stroke="#71717A"
              strokeWidth={3}
              strokeDasharray={900}
              strokeDashoffset={900 * (1 - emaProgress)}
            />

            {/* EMA 20 */}
            <path
              d={EMA_20_PATH}
              fill="none"
              stroke={COLORS.emerald}
              strokeWidth={3.5}
              strokeDasharray={900}
              strokeDashoffset={900 * (1 - emaProgress)}
            />

            {/* Candlesticks */}
            {CANDLES.map((c, idx) => {
              const candleProgress = spring({
                frame: Math.max(0, frame - idx * 4),
                fps,
                config: { damping: 14, stiffness: 180 },
              });
              const color = c.bull ? COLORS.emerald : COLORS.crimson;
              const bodyTop = Math.min(c.open, c.close);
              const bodyHeight = Math.max(6, Math.abs(c.close - c.open));

              return (
                <g
                  key={c.x}
                  style={{
                    opacity: candleProgress,
                    transform: `scaleY(${candleProgress})`,
                    transformOrigin: `${c.x}px ${c.open}px`,
                  }}
                >
                  <line
                    x1={c.x}
                    y1={c.high}
                    x2={c.x}
                    y2={c.low}
                    stroke={color}
                    strokeWidth={3}
                  />
                  <rect
                    x={c.x - 13}
                    y={bodyTop}
                    width={26}
                    height={bodyHeight}
                    fill={color}
                  />
                </g>
              );
            })}
          </svg>

          {/* Legend */}
          <div
            style={{
              display: 'flex',
              gap: 28,
              fontFamily: MONO_FONT,
              fontSize: 20,
              color: COLORS.mutedDark,
              borderTop: `1px solid ${COLORS.borderDark}`,
              paddingTop: 16,
            }}
          >
            <span style={{ color: COLORS.emerald }}>— EMA 20</span>
            <span style={{ color: '#A1A1AA' }}>— EMA 50</span>
            <span style={{ marginLeft: 'auto', color: COLORS.white }}>
              1.08420
            </span>
          </div>
        </div>

        {/* Lower Half: Risk % Position Sizer Card */}
        <div
          style={{
            flex: 0.85,
            backgroundColor: COLORS.white,
            border: `1px solid ${COLORS.white}`,
            padding: 36,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transform: `translateY(${interpolate(
              sizerProgress,
              [0, 1],
              [90, 0]
            )}px)`,
            opacity: sizerProgress,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: `1px solid ${COLORS.borderLight}`,
              paddingBottom: 18,
            }}
          >
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 24,
                fontWeight: 800,
                color: COLORS.black,
                letterSpacing: '0.06em',
              }}
            >
              RISK % POSITION SIZER
            </span>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 20,
                fontWeight: 700,
                color: COLORS.emerald,
              }}
            >
              AUTO-CALCULATED
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              margin: '20px 0',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 22,
                  color: COLORS.mutedLight,
                }}
              >
                1.0% ACCOUNT RISK
              </div>
              <div
                style={{
                  fontSize: 64,
                  fontWeight: 900,
                  letterSpacing: '-0.03em',
                  color: COLORS.black,
                  marginTop: 6,
                }}
              >
                {lotValue.toFixed(2)} Lots
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 22,
                  color: COLORS.mutedLight,
                }}
              >
                REWARD : RISK
              </div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 52,
                  fontWeight: 900,
                  color: COLORS.emerald,
                  marginTop: 6,
                }}
              >
                1:3.2 R:R
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: MONO_FONT,
              fontSize: 22,
              color: COLORS.black,
              backgroundColor: COLORS.lightCard,
              border: `1px solid ${COLORS.borderLight}`,
              padding: '16px 22px',
            }}
          >
            <span>SL: 1.08120 (-30p)</span>
            <span style={{ color: COLORS.emerald, fontWeight: 700 }}>
              TP: 1.09380 (+96p)
            </span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
