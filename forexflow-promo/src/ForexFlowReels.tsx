import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Scene1Hook } from './scenes/Scene1Hook';
import { Scene2ChartAndSizer } from './scenes/Scene2ChartAndSizer';
import { Scene3Execution } from './scenes/Scene3Execution';
import { Scene4Outro } from './scenes/Scene4Outro';

export const ForexFlowReels: React.FC = () => {
  return (
    <AbsoluteFill>
      <Sequence from={0} durationInFrames={75}>
        <Scene1Hook />
      </Sequence>
      <Sequence from={75} durationInFrames={105}>
        <Scene2ChartAndSizer />
      </Sequence>
      <Sequence from={180} durationInFrames={75}>
        <Scene3Execution />
      </Sequence>
      <Sequence from={255} durationInFrames={45}>
        <Scene4Outro />
      </Sequence>
    </AbsoluteFill>
  );
};
