import React from 'react';
import { COLORS } from '../theme';

export const GridBackdrop: React.FC<{ dark?: boolean }> = ({ dark = false }) => {
  const line = dark ? COLORS.gridDark : COLORS.gridLight;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `
          linear-gradient(to right, ${line} 1px, transparent 1px),
          linear-gradient(to bottom, ${line} 1px, transparent 1px)
        `,
        backgroundSize: '120px 120px',
        pointerEvents: 'none',
      }}
    />
  );
};
