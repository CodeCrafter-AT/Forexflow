import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT, SAFE_ZONE } from '../theme';

const EQUITY_POINTS =
  'M 30 220 L 140 205 L 240 212 L 350 170 L 460 176 L 580 120 L 690 95 L 820 35';

export const Scene3Execution: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bannerProgress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 14, stiffness: 170 },
  });

  const candlePierce = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 140 },
  });

  const curveProgress = interpolate(frame, [18, 60], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const exitProgress = interpolate(frame, [64, 75], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.white,
        fontFamily: FONT_FAMILY,
        opacity: interpolate(exitProgress, [0, 1], [1, 0]),
        transform: `scale(${interpolate(exitProgress, [0, 1], [1, 0.96])})`,
      }}
    >
      {/* Crisp 1px Hairline Grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            linear-gradient(to right, ${COLORS.gridLight} 1px, transparent 1px),
            linear-gradient(to bottom, ${COLORS.gridLight} 1px, transparent 1px)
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
          justifyContent: 'space-between',
          gap: 28,
        }}
      >
        {/* AutomationEngine Notification Banner */}
        <div
          style={{
            backgroundColor: COLORS.dark,
            color: COLORS.white,
            padding: '28px 34px',
            borderLeft: `8px solid ${COLORS.emerald}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            transform: `translateY(${interpolate(
              bannerProgress,
              [0, 1],
              [-90, 0]
            )}px)`,
            opacity: bannerProgress,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontFamily: MONO_FONT,
              fontSize: 20,
              color: COLORS.emerald,
              fontWeight: 700,
            }}
          >
            <span>AUTOMATION ENGINE</span>
            <span>IDEMPOTENT • 12ms</span>
          </div>
          <div
            style={{
              fontFamily: MONO_FONT,
              fontSize: 34,
              fontWeight: 900,
              letterSpacing: '-0.02em',
            }}
          >
            AUTO-CLOSED +$1,240.00
          </div>
        </div>

        {/* Take Profit Hit Visual */}
        <div
          style={{
            flex: 1,
            backgroundColor: COLORS.lightCard,
            border: `1px solid ${COLORS.borderLight}`,
            padding: 32,
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          {/* Glowing Green Take Profit Line */}
          <div
            style={{
              position: 'absolute',
              top: '34%',
              left: 32,
              right: 32,
              borderTop: `3px dashed ${COLORS.emerald}`,
              boxShadow: `0 0 18px ${COLORS.emerald}`,
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 20,
                fontWeight: 800,
                backgroundColor: COLORS.emerald,
                color: COLORS.white,
                padding: '6px 14px',
                transform: 'translateY(-100%)',
              }}
            >
              TAKE PROFIT HIT • 1.09380
            </span>
          </div>

          {/* Piercing Candle */}
          <svg viewBox="0 0 800 320" style={{ width: '100%', height: 320 }}>
            <rect x={220} y={190} width={38} height={80} fill={COLORS.emerald} />
            <rect x={320} y={150} width={38} height={60} fill={COLORS.emerald} />
            <rect x={420} y={165} width={38} height={35} fill={COLORS.crimson} />
            <g
              style={{
                transform: `translateY(${interpolate(
                  candlePierce,
                  [0, 1],
                  [110, 0]
                )}px)`,
              }}
            >
              <line
                x1={539}
                y1={42}
                x2={539}
                y2={195}
                stroke={COLORS.emerald}
                strokeWidth={5}
              />
              <rect
                x={520}
                y={64}
                width={38}
                height={110}
                fill={COLORS.emerald}
              />
            </g>
          </svg>
        </div>

        {/* Compact Equity Curve Card */}
        <div
          style={{
            backgroundColor: COLORS.dark,
            color: COLORS.white,
            padding: '28px 32px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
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
                fontSize: 22,
                fontWeight: 700,
                color: COLORS.mutedDark,
              }}
            >
              EQUITY CURVE
            </span>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 28,
                fontWeight: 900,
                color: COLORS.emerald,
              }}
            >
              $26,240.00 (+4.96%)
            </span>
          </div>

          <svg viewBox="0 0 860 240" style={{ width: '100%', height: 180 }}>
            <path
              d={EQUITY_POINTS}
              fill="none"
              stroke={COLORS.emerald}
              strokeWidth={5}
              strokeDasharray={1000}
              strokeDashoffset={1000 * (1 - curveProgress)}
            />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};
