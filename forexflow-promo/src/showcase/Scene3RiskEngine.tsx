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

export const Scene3RiskEngine: React.FC = () => {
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

  // Animated calculation ramp
  const calcProgress = interpolate(frame, [18, 65], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const lots = (0.42 * calcProgress).toFixed(2);
  const maxRisk = Math.round(1000 * calcProgress).toLocaleString();
  const margin = (2066.82 * calcProgress).toFixed(2);

  // Click sequence at frame 120
  const isClicked = frame >= 122;
  const buttonScale =
    frame >= 114 && frame < 124
      ? interpolate(frame, [114, 119, 124], [1, 0.96, 1])
      : 1;

  const receiptSpring = spring({
    frame: Math.max(0, frame - 124),
    fps,
    config: { damping: 15, stiffness: 170 },
  });

  const pointerX = interpolate(frame, [75, 114], [1480, 1340], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pointerY = interpolate(frame, [75, 114], [860, 748], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pointerOpacity = interpolate(frame, [75, 85, 135, 145], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.white,
        fontFamily: FONT_FAMILY,
        color: COLORS.black,
        opacity: enter * exitOpacity,
      }}
    >
      <GridBackdrop />

      <div
        style={{
          position: 'relative',
          height: '100%',
          padding: '54px 80px 115px',
          display: 'flex',
          flexDirection: 'column',
          gap: 28,
        }}
      >
        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: `1px solid ${COLORS.borderLight}`,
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
                color: COLORS.mutedLight,
              }}
            >
              03 / DETERMINISTIC RISK ENGINE
            </span>
            <span
              style={{
                fontFamily: MONO_FONT,
                fontSize: 14,
                padding: '4px 12px',
                border: `1px solid ${COLORS.borderLight}`,
                backgroundColor: COLORS.lightCard,
                color: COLORS.black,
              }}
            >
              PORTFOLIO EQUITY: $100,000.00
            </span>
          </div>

          <div
            style={{
              fontFamily: MONO_FONT,
              fontSize: 14,
              fontWeight: 700,
              color: COLORS.emerald,
              padding: '6px 14px',
              border: `1px solid ${COLORS.emerald}`,
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
            }}
          >
            SERVER-SIDE MARGIN &amp; LOT VERIFICATION
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.1fr 0.9fr',
            gap: 32,
            flex: 1,
          }}
        >
          {/* Left: Risk % Position Sizer */}
          <div
            style={{
              backgroundColor: COLORS.white,
              border: `1px solid ${COLORS.borderLight}`,
              padding: 36,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: '0 12px 36px rgba(0,0,0,0.05)',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 14,
                  color: COLORS.mutedLight,
                  letterSpacing: '0.08em',
                  marginBottom: 8,
                }}
              >
                RISK % POSITION SIZER
              </div>
              <div
                style={{
                  fontSize: 34,
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                }}
              >
                Exact Lot Size from Stop-Loss
              </div>
            </div>

            {/* Risk % Slider Bar */}
            <div
              style={{
                padding: 24,
                backgroundColor: COLORS.lightCard,
                border: `1px solid ${COLORS.borderLight}`,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                }}
              >
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 15,
                    fontWeight: 600,
                    color: COLORS.mutedLight,
                  }}
                >
                  ACCOUNT RISK ALLOCATION
                </span>
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 32,
                    fontWeight: 800,
                    color: COLORS.black,
                  }}
                >
                  1.0% Risk
                </span>
              </div>

              <div
                style={{
                  height: 10,
                  backgroundColor: 'rgba(0,0,0,0.08)',
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${38 * calcProgress}%`,
                    backgroundColor: COLORS.emerald,
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: MONO_FONT,
                  fontSize: 13,
                  color: COLORS.mutedLight,
                }}
              >
                <span>0.25% CONSERVATIVE</span>
                <span style={{ color: COLORS.emerald, fontWeight: 700 }}>
                  1.0% INSTITUTIONAL
                </span>
                <span>2.5% AGGRESSIVE</span>
              </div>
            </div>

            {/* Calculated Outputs Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 18,
              }}
            >
              <div
                style={{
                  padding: 24,
                  border: `2px solid ${COLORS.black}`,
                  backgroundColor: COLORS.white,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedLight,
                    marginBottom: 8,
                  }}
                >
                  CALCULATED POSITION
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 44,
                    fontWeight: 800,
                    letterSpacing: '-0.03em',
                    color: COLORS.black,
                  }}
                >
                  {lots} Lots
                </div>
              </div>

              <div
                style={{
                  padding: 24,
                  border: `1px solid ${COLORS.borderLight}`,
                  backgroundColor: COLORS.lightCard,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedLight,
                    marginBottom: 8,
                  }}
                >
                  MAX RISK (AT SL)
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 44,
                    fontWeight: 800,
                    letterSpacing: '-0.03em',
                    color: COLORS.crimson,
                  }}
                >
                  ${maxRisk}
                </div>
              </div>

              <div
                style={{
                  padding: 24,
                  border: `1px solid ${COLORS.borderLight}`,
                  backgroundColor: COLORS.lightCard,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedLight,
                    marginBottom: 8,
                  }}
                >
                  REQUIRED MARGIN (20:1)
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 34,
                    fontWeight: 700,
                    color: COLORS.black,
                  }}
                >
                  ${Number(margin).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div
                style={{
                  padding: 24,
                  border: `1px solid ${COLORS.emerald}`,
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 13,
                    color: COLORS.mutedLight,
                    marginBottom: 8,
                  }}
                >
                  RISK-TO-REWARD
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 34,
                    fontWeight: 800,
                    color: COLORS.emerald,
                  }}
                >
                  1 : 3.2
                </div>
              </div>
            </div>
          </div>

          {/* Right: Active Trade Ticket & Idempotent Execution */}
          <div
            style={{
              backgroundColor: COLORS.dark,
              color: COLORS.white,
              padding: 36,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              border: `1px solid ${COLORS.black}`,
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: `1px solid ${COLORS.borderDark}`,
                  paddingBottom: 18,
                  marginBottom: 24,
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
                    ACTIVE ORDER TICKET
                  </div>
                  <div style={{ fontSize: 30, fontWeight: 800, marginTop: 4 }}>
                    BTC/USD • LONG
                  </div>
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 14,
                    padding: '6px 12px',
                    border: `1px solid ${COLORS.emerald}`,
                    color: COLORS.emerald,
                  }}
                >
                  MARKET • 0.42 LOTS
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                  fontFamily: MONO_FONT,
                  fontSize: 18,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    borderBottom: `1px solid ${COLORS.borderDark}`,
                  }}
                >
                  <span style={{ color: COLORS.mutedDark }}>ENTRY PRICE</span>
                  <span style={{ fontWeight: 700 }}>$98,420.00</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    borderBottom: `1px solid ${COLORS.borderDark}`,
                  }}
                >
                  <span style={{ color: COLORS.mutedDark }}>STOP-LOSS (-1R)</span>
                  <span style={{ fontWeight: 700, color: COLORS.crimson }}>
                    $96,950.00
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    borderBottom: `1px solid ${COLORS.borderDark}`,
                  }}
                >
                  <span style={{ color: COLORS.mutedDark }}>TAKE-PROFIT (+3.2R)</span>
                  <span style={{ fontWeight: 700, color: COLORS.emerald }}>
                    $103,124.00
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                  }}
                >
                  <span style={{ color: COLORS.mutedDark }}>IDEMPOTENCY KEY</span>
                  <span style={{ fontSize: 14, color: COLORS.mutedDark }}>
                    ff_ord_9f82c1a4e7b0
                  </span>
                </div>
              </div>
            </div>

            {/* Action Button / 200 OK Confirmation */}
            {!isClicked ? (
              <div
                style={{
                  backgroundColor: COLORS.emerald,
                  color: COLORS.black,
                  padding: '24px 28px',
                  textAlign: 'center',
                  fontSize: 24,
                  fontWeight: 900,
                  letterSpacing: '0.02em',
                  transform: `scale(${buttonScale})`,
                }}
              >
                BUY BTC/USD • 0.42 LOTS
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  border: `2px solid ${COLORS.emerald}`,
                  padding: '22px 26px',
                  transform: `scale(${interpolate(receiptSpring, [0, 1], [0.95, 1])})`,
                  opacity: receiptSpring,
                }}
              >
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 22,
                    fontWeight: 800,
                    color: COLORS.emerald,
                    letterSpacing: '0.02em',
                  }}
                >
                  ✓ 200 OK • IDEMPOTENT EXECUTION
                </div>
                <div
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 14,
                    color: COLORS.white,
                    marginTop: 8,
                  }}
                >
                  FILLED 0.42 BTC/USD @ $98,420.00 • LEDGER COMMITTED
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Animated Pointer */}
      <div
        style={{
          position: 'absolute',
          left: pointerX,
          top: pointerY,
          opacity: pointerOpacity,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      >
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 3L20 11L12.5 13.5L9.5 21L4 3Z"
            fill={COLORS.white}
            stroke={COLORS.black}
            strokeWidth="1.8"
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
};
