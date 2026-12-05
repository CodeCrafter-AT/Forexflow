import React from 'react';
import { Composition } from 'remotion';
import { ForexFlowReels } from './ForexFlowReels';
import { ForexFlowShowcase } from './ForexFlowShowcase';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ForexFlowReels"
        component={ForexFlowReels}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="ForexFlowShowcase"
        component={ForexFlowShowcase}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ withVoiceover: true }}
      />
      <Composition
        id="ForexFlowShowcaseMusicOnly"
        component={ForexFlowShowcase}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ withVoiceover: false }}
      />
    </>
  );
};
