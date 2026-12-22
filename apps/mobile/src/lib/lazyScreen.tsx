import type { ComponentType } from 'react';

/**
 * A route whose screen module is loaded the first time it is shown, not as the app starts. Expo
 * Router loads every route file at start-up, so a route file that only holds this keeps the start
 * light. `load` must `require` the screen inside it.
 */
export function lazyScreen(load: () => ComponentType) {
  let Screen: ComponentType | undefined;
  function LazyScreen() {
    Screen ??= load();
    return <Screen />;
  }
  return LazyScreen;
}
