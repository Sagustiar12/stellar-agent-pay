import { Composition } from 'remotion';
import { Demo } from './Demo.jsx';

// 82 seconds at 30fps.
export const Root = () => (
  <Composition
    id="AgentPayDemo"
    component={Demo}
    durationInFrames={2460}
    fps={30}
    width={1920}
    height={1080}
  />
);
