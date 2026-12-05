import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONT_FAMILY, MONO_FONT, SAFE_ZONE } from '../theme';

export const Scene4Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const lockupProgress = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 150 },
  });

  const badgeProgress = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 14, stiffness: 160 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.dark,
        fontFamily: FONT_FAMILY,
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
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: 32,
        }}
      >
        <div
          style={{
            transform: `scale(${interpolate(lockupProgress, [0, 1], [0.88, 1])})`,
            opacity: lockupProgress,
          }}
        >
          <div
            style={{
              fontSize: 108,
              fontWeight: 900,
              letterSpacing: '-0.05em',
              color: COLORS.white,
              lineHeight: 1,
            }}
          >
            FOREXFLOW
          </div>
          <div
            style={{
              fontSize: 32,
              fontWeight: 500,
              color: COLORS.mutedDark,
              marginTop: 22,
              lineHeight: 1.35,
              maxWidth: 760,
            }}
          >
            Multi-Asset Execution &amp; Automated Risk Terminal
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            marginTop: 24,
            transform: `translateY(${interpolate(
              badgeProgress,
              [0, 1],
              [40, 0]
            )}px)`,
            opacity: badgeProgress,
          }}
        >
          <div
            style={{
              fontFamily: MONO_FONT,
              fontSize: 30,
              fontWeight: 700,
              color: COLORS.black,
              backgroundColor: COLORS.white,
              padding: '20px 42px',
              letterSpacing: '0.02em',
            }}
          >
            forexflow-ochre.vercel.app
          </div>

          <div
            style={{
              fontFamily: MONO_FONT,
              fontSize: 22,
              fontWeight: 800,
              color: COLORS.emerald,
              border: `1px solid ${COLORS.emerald}`,
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              padding: '12px 26px',
              letterSpacing: '0.08em',
            }}
          >
            ANDROID SDK READY
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
