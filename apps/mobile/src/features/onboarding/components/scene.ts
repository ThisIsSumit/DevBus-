/** Every illustration is drawn on this area, 35 pt from each side of the 390 pt design. */
export const SCENE = { width: 320, height: 300 } as const;

export type SceneProps = {
  /** Plays from the start each time this turns true. False shows only the backdrop. */
  playing: boolean;
};
