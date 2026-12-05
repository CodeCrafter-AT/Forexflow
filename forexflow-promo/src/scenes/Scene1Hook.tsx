import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT, SAFE_ZONE } from '../theme';

const TICKERS = [
  {
    pair: 'BTC/USD',
    price: '$98,420.00',
    delta: '+4.28%',
    positive: true,
    delay: 18,
  },
  {
    pair: 'EUR/USD',
    price: '1.08420',
    delta: '+0.64%',
    positive: true,
    delay: 28,
  },
  {
    pair: 'XAU/USD',
    price: '2,642.50',
    delta: '-0.18%',
    positive: false,
    delay: 38,
  },
];

export const Scene1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const line1Progress = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 160, mass: 0.8 },
  });

  const line2Progress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 16, stiffness: 160, mass: 0.8 },
  });

  const exitProgress = interpolate(frame, [62, 75], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const containerScale = interpolate(exitProgress, [0, 1], [1, 0.94]);
  const containerOpacity = interpolate(exitProgress, [0, 1], [1, 0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.white,
        fontFamily: FONT_FAMILY,
        transform: `scale(${containerScale})`,
        opacity: containerOpacity,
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
        }}
      >
        {/* Top Editorial Tag */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: `1px solid ${COLORS.borderLight}`,
            paddingBottom: 20,
            opacity: line1Progress,
          }}
        >
          <span
            style={{
              fontFamily: MONO_FONT,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '0.14em',
              color: COLORS.black,
            }}
          >
            FOREXFLOW // TERMINAL
          </span>
          <span
            style={{
              fontFamily: MONO_FONT,
              fontSize: 20,
              fontWeight: 600,
              color: COLORS.emerald,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                backgroundColor: COLORS.emerald,
                display: 'inline-block',
              }}
            />
            LIVE FEED
          </span>
        </div>

        {/* Bold Stacked Kinetic Headline */}
        <div style={{ marginTop: 40, marginBottom: 40 }}>
          <div style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontSize: 96,
                fontWeight: 900,
                lineHeight: 0.98,
                letterSpacing: '-0.04em',
                color: COLORS.black,
                transform: `translateY(${interpolate(line1Progress, [0, 1], [110, 0])}px)`,
                opacity: line1Progress,
              }}
            >
              TRADE BTC &amp; EUR
            </div>
          </div>
          <div style={{ overflow: 'hidden', marginTop: 14 }}>
            <div
              style={{
                fontSize: 82,
                fontWeight: 900,
                lineHeight: 0.98,
                letterSpacing: '-0.04em',
                color: COLORS.black,
                transform: `translateY(${interpolate(line2Progress, [0, 1], [110, 0])}px)`,
                opacity: line2Progress,
              }}
            >
              WITH ZERO GUESSWORK
            </div>
          </div>
        </div>

        {/* Three Vertically Stacked Live Ticker Pills */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
          }}
        >
          {TICKERS.map((ticker) => {
            const pillProgress = spring({
              frame: Math.max(0, frame - ticker.delay),
              fps,
              config: { damping: 15, stiffness: 150, mass: 0.8 },
            });

            return (
              <div
                key={ticker.pair}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '28px 34px',
                  backgroundColor: COLORS.lightCard,
                  border: `1px solid ${COLORS.borderLight}`,
                  borderLeft: `6px solid ${
                    ticker.positive ? COLORS.emerald : COLORS.crimson
                  }`,
                  transform: `translateX(${interpolate(
                    pillProgress,
                    [0, 1],
                    [120, 0]
                  )}px)`,
                  opacity: pillProgress,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 34,
                      fontWeight: 800,
                      color: COLORS.black,
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {ticker.pair}
                  </span>
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 22,
                      color: COLORS.mutedLight,
                    }}
                  >
                    SPOT • INSTANT EXECUTION
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 24,
                  }}
                >
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 34,
                      fontWeight: 700,
                      color: COLORS.black,
                    }}
                  >
                    {ticker.price}
                  </span>
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 26,
                      fontWeight: 800,
                      padding: '10px 18px',
                      backgroundColor: ticker.positive
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'rgba(239, 68, 68, 0.12)',
                      color: ticker.positive ? COLORS.emerald : COLORS.crimson,
                      border: `1px solid ${
                        ticker.positive ? COLORS.emerald : COLORS.crimson
                      }`,
                    }}
                  >
                    {ticker.delta}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
