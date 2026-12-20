import type { ComponentType } from 'react';

import { AlertScene } from './components/AlertScene';
import { MapScene } from './components/MapScene';
import type { SceneProps } from './components/scene';
import { ShareScene } from './components/ShareScene';

export type Slide = {
  key: string;
  Scene: ComponentType<SceneProps>;
  title: string;
  body: string;
  /** Widest the body may run, so its lines break where the PNG breaks them. */
  bodyWidth: number;
  hindi: string;
};

export const slides: readonly Slide[] = [
  {
    key: 'live',
    Scene: MapScene,
    title: 'Every bus, live.',
    body: 'See where your bus is right now, even on routes with no official tracking.',
    bodyWidth: 334,
    hindi: 'अपनी बस को लाइव देखें',
  },
  {
    key: 'alert',
    Scene: AlertScene,
    title: 'Know when to leave home.',
    body: 'Get a buzz before your bus reaches your stop. No more waiting in the cold.',
    bodyWidth: 312,
    hindi: 'बस आने से पहले अलर्ट पाएँ',
  },
  {
    key: 'share',
    Scene: ShareScene,
    title: 'Ride, share, help others.',
    body: 'On a bus? One tap shows it to everyone waiting ahead. That’s how the map stays live.',
    bodyWidth: 334,
    hindi: 'सफ़र करें, शेयर करें, मदद करें',
  },
];
