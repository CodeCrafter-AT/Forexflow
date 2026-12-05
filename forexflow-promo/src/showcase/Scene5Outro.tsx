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

const BADGES = [
  'REST + SSE Streaming',
  'SQLite ACID Ledger',
  'Android SDK Ready',
];

export const Scene5Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoSpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 140, mass: 0.9 },
  });

  const urlSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 18, stiffness: 140 },
  });

  const badgesSpring = spring({
    frame: Math.max(0, frame - 24),
    fps,
    config: { damping: 18, stiffness: 140 },
  });

  const ruleWidth = interpolate(frame, [6, 38], [0, 760], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.white,
        fontFamily: FONT_FAMILY,
        color: COLORS.black,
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
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {/* Top Tag */}
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: '0.16em',
            color: COLORS.emerald,
            marginBottom: 24,
            opacity: logoSpring,
          }}
        >
          05 / PRECISION RISK • AUTOMATED EXECUTION • REAL-TIME ANALYTICS
        </div>

        {/* Main FOREXFLOW Lockup */}
        <div
          style={{
            fontSize: 156,
            fontWeight: 900,
            letterSpacing: '-0.055em',
            lineHeight: 0.92,
            color: COLORS.black,
            opacity: logoSpring,
            transform: `scale(${interpolate(logoSpring, [0, 1], [0.94, 1])})`,
          }}
        >
          FOREXFLOW
        </div>

        <div
          style={{
            height: 2,
            width: ruleWidth,
            backgroundColor: COLORS.black,
            marginTop: 30,
            marginBottom: 30,
          }}
        />

        {/* URL Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 14,
            padding: '18px 38px',
            backgroundColor: COLORS.black,
            color: COLORS.white,
            fontFamily: MONO_FONT,
            fontSize: 32,
            fontWeight: 700,
            letterSpacing: '-0.01em',
            opacity: urlSpring,
            transform: `translateY(${interpolate(urlSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              backgroundColor: COLORS.emerald,
            }}
          />
          forexflow-ochre.vercel.app
        </div>

        {/* Architecture Badges */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            marginTop: 38,
            opacity: badgesSpring,
            transform: `translateY(${interpolate(badgesSpring, [0, 1], [16, 0])}px)`,
          }}
        >
          {BADGES.map((badge) => (
            <div
              key={badge}
              style={{
                fontFamily: MONO_FONT,
                fontSize: 17,
                fontWeight: 600,
                padding: '12px 22px',
                border: `1px solid ${COLORS.borderLight}`,
                backgroundColor: COLORS.lightCard,
                color: COLORS.black,
              }}
            >
              {badge}
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
