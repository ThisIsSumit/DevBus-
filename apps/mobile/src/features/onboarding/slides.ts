import type { ComponentType } from 'react';

import { AlertScene } from './components/AlertScene';
import { MapScene } from './components/MapScene';
import type { SceneProps } from './components/scene';
import { ShareScene } from './components/ShareScene';

export type Slide = {
  /** Its texts are onboarding.<key>.title, .body and .accent. */
  key: 'live' | 'alert' | 'share';
  Scene: ComponentType<SceneProps>;
  /** Widest the English body may run, so its lines break where the PNG breaks them. */
  bodyWidth: number;
};

export const slides: readonly Slide[] = [
  { key: 'live', Scene: MapScene, bodyWidth: 334 },
  { key: 'alert', Scene: AlertScene, bodyWidth: 312 },
  { key: 'share', Scene: ShareScene, bodyWidth: 334 },
];
