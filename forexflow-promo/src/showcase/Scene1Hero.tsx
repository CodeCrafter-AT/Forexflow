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

const INSTRUMENTS = [
  {
    pair: 'BTC/USD',
    contract: '1 BTC Contract',
    basePrice: 98420.5,
    decimals: 2,
    prefix: '$',
    delta: '+4.28%',
    positive: true,
    spread: '0.80',
    delay: 26,
  },
  {
    pair: 'EUR/USD',
    contract: '100,000 FX',
    basePrice: 1.08425,
    decimals: 5,
    prefix: '',
    delta: '+0.64%',
    positive: true,
    spread: '0.4 PIP',
    delay: 34,
  },
  {
    pair: 'GBP/USD',
    contract: '100,000 FX',
    basePrice: 1.2691,
    decimals: 5,
    prefix: '',
    delta: '-0.22%',
    positive: false,
    spread: '0.6 PIP',
    delay: 42,
  },
  {
    pair: 'XAU/USD',
    contract: '100 oz',
    basePrice: 2642.8,
    decimals: 2,
    prefix: '$',
    delta: '+1.14%',
    positive: true,
    spread: '0.25',
    delay: 50,
  },
];

export const Scene1Hero: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleReveal = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 140, mass: 0.9 },
  });

  const subReveal = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 18, stiffness: 140, mass: 0.9 },
  });

  const ruleWidth = interpolate(frame, [6, 36], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const exitOpacity = interpolate(frame, [138, 150], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.white,
        fontFamily: FONT_FAMILY,
        opacity: exitOpacity,
      }}
    >
      <GridBackdrop />

      <div
        style={{
          position: 'relative',
          height: '100%',
          padding: '64px 96px 120px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Top Swiss Editorial Meta Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: `1px solid ${COLORS.borderLight}`,
            paddingBottom: 20,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              fontFamily: MONO_FONT,
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '0.12em',
              color: COLORS.mutedLight,
            }}
          >
            <span style={{ color: COLORS.black }}>01</span>
            <span>/</span>
            <span>INSTITUTIONAL EXECUTION TERMINAL</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 14px',
              border: `1px solid ${COLORS.borderLight}`,
              backgroundColor: COLORS.lightCard,
              fontFamily: MONO_FONT,
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: '0.08em',
              color: COLORS.black,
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
            LIVE SSE FEED • 4 ASSETS
          </div>
        </div>

        {/* Center Hero Lockup */}
        <div style={{ marginTop: 12 }}>
          <div style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontSize: 148,
                fontWeight: 900,
                letterSpacing: '-0.055em',
                lineHeight: 0.92,
                color: COLORS.black,
                transform: `translateY(${interpolate(titleReveal, [0, 1], [120, 0])}px)`,
                opacity: titleReveal,
              }}
            >
              FOREXFLOW
            </div>
          </div>

          <div
            style={{
              height: 2,
              width: `${ruleWidth}%`,
              backgroundColor: COLORS.black,
              marginTop: 28,
              marginBottom: 24,
            }}
          />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              opacity: subReveal,
              transform: `translateY(${interpolate(subReveal, [0, 1], [24, 0])}px)`,
            }}
          >
            <div
              style={{
                fontSize: 34,
                fontWeight: 500,
                letterSpacing: '-0.02em',
                color: COLORS.black,
              }}
            >
              Multi-Asset Execution &amp; Automated Risk Terminal
            </div>
            <div
              style={{
                fontFamily: MONO_FONT,
                fontSize: 16,
                fontWeight: 600,
                letterSpacing: '0.08em',
                color: COLORS.emerald,
                padding: '10px 18px',
                border: `1px solid ${COLORS.emerald}`,
                backgroundColor: 'rgba(16, 185, 129, 0.06)',
              }}
            >
              ZERO GUESSWORK • SERVER-VERIFIED RISK
            </div>
          </div>
        </div>

        {/* 4 Live Instrument Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 24,
          }}
        >
          {INSTRUMENTS.map((inst, idx) => {
            const cardSpring = spring({
              frame: Math.max(0, frame - inst.delay),
              fps,
              config: { damping: 16, stiffness: 150, mass: 0.8 },
            });
            const tickOffset =
              Math.sin((frame + idx * 17) * 0.22) *
              (inst.decimals === 5 ? 0.00018 : inst.basePrice * 0.0004);
            const livePrice = (inst.basePrice + tickOffset).toFixed(inst.decimals);

            return (
              <div
                key={inst.pair}
                style={{
                  backgroundColor: COLORS.white,
                  border: `1px solid ${COLORS.borderLight}`,
                  padding: '26px 28px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  opacity: cardSpring,
                  transform: `translateY(${interpolate(cardSpring, [0, 1], [36, 0])}px)`,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.04)',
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
                      fontSize: 24,
                      fontWeight: 800,
                      letterSpacing: '-0.02em',
                      color: COLORS.black,
                    }}
                  >
                    {inst.pair}
                  </span>
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 15,
                      fontWeight: 700,
                      color: inst.positive ? COLORS.emerald : COLORS.crimson,
                      backgroundColor: inst.positive
                        ? 'rgba(16, 185, 129, 0.1)'
                        : 'rgba(239, 68, 68, 0.1)',
                      padding: '4px 10px',
                    }}
                  >
                    {inst.delta}
                  </span>
                </div>

                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 36,
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: COLORS.black,
                  }}
                >
                  {inst.prefix}
                  {Number(livePrice).toLocaleString('en-US', {
                    minimumFractionDigits: inst.decimals,
                    maximumFractionDigits: inst.decimals,
                  })}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: `1px solid ${COLORS.borderLight}`,
                    paddingTop: 12,
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedLight,
                    fontWeight: 600,
                  }}
                >
                  <span>{inst.contract}</span>
                  <span>SPREAD {inst.spread}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
