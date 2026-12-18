import React from 'react';
import {Composition, staticFile} from 'remotion';
import {Video} from './Video';
import timeline from '../data/timeline.json';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Video"
        component={Video}
        durationInFrames={timeline.totalFrames}
        fps={timeline.fps}
        width={1920}
        height={1080}
      />
    </>
  );
};
