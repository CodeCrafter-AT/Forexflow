import React from 'react';
import { AbsoluteFill, interpolate, Sequence, staticFile } from 'remotion';
import { Audio } from '@remotion/media';
import { Scene1Hero } from './showcase/Scene1Hero';
import { Scene2Analysis } from './showcase/Scene2Analysis';
import { Scene3RiskEngine } from './showcase/Scene3RiskEngine';
import { Scene4Automation } from './showcase/Scene4Automation';
import { Scene5Outro } from './showcase/Scene5Outro';
import { LowerThirdCaptions } from './showcase/Captions';

const VO_SEGMENTS = [
  { start: 4, end: 145, src: 'vo/scene1.mp3', durationInFrames: 146 },
  { start: 154, end: 353, src: 'vo/scene2.mp3', durationInFrames: 206 },
  { start: 364, end: 564, src: 'vo/scene3.mp3', durationInFrames: 206 },
  { start: 574, end: 761, src: 'vo/scene4.mp3', durationInFrames: 191 },
  { start: 769, end: 895, src: 'vo/scene5.mp3', durationInFrames: 131 },
];

const getBgMusicVolume = (frame: number): number => {
  const fadeOut = interpolate(frame, [855, 900], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Duck smoothly to 0.12 when any VO is playing, 0.28 in gaps/outro
  let duck = 0.28;
  for (const seg of VO_SEGMENTS) {
    if (frame >= seg.start - 4 && frame <= seg.end + 4) {
      if (frame < seg.start) {
        duck = interpolate(frame, [seg.start - 4, seg.start], [0.28, 0.12]);
      } else if (frame > seg.end) {
        duck = interpolate(frame, [seg.end, seg.end + 4], [0.12, 0.28]);
      } else {
        duck = 0.12;
      }
      break;
    }
  }

  return duck * fadeOut;
};

export type ForexFlowShowcaseProps = {
  withVoiceover?: boolean;
};

const getCleanBgMusicVolume = (frame: number): number => {
  const fadeIn = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fadeOut = interpolate(frame, [864, 900], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return 0.85 * fadeIn * fadeOut;
};

export const ForexFlowShowcase: React.FC<ForexFlowShowcaseProps> = ({
  withVoiceover = true,
}) => {
  return (
    <AbsoluteFill>
      {/* Background Music */}
      <Audio
        src={staticFile(
          withVoiceover ? 'audio/bg-music.mp3' : 'audio/bg-music-clean.mp3',
        )}
        volume={withVoiceover ? getBgMusicVolume : getCleanBgMusicVolume}
      />

      {/* Voiceover Clips */}
      {withVoiceover &&
        VO_SEGMENTS.map((seg) => (
          <Sequence
            key={seg.src}
            from={seg.start}
            durationInFrames={seg.durationInFrames}
          >
            <Audio src={staticFile(seg.src)} volume={0.95} />
          </Sequence>
        ))}

      {/* Visual Scenes */}
      <Sequence from={0} durationInFrames={150}>
        <Scene1Hero />
      </Sequence>
      <Sequence from={150} durationInFrames={210}>
        <Scene2Analysis />
      </Sequence>
      <Sequence from={360} durationInFrames={210}>
        <Scene3RiskEngine />
      </Sequence>
      <Sequence from={570} durationInFrames={195}>
        <Scene4Automation />
      </Sequence>
      <Sequence from={765} durationInFrames={135}>
        <Scene5Outro />
      </Sequence>

      {/* Synced Lower-Third Subtitles */}
      <LowerThirdCaptions />
    </AbsoluteFill>
  );
};
