// The board library ships no types. Only what the panel uses is declared.
declare module 'cm-chessboard/src/Chessboard.js' {
  export class Chessboard {
    constructor(context: HTMLElement, props: Record<string, unknown>);
    setPosition(fen: string, animated?: boolean): Promise<void>;
    setOrientation(color: 'w' | 'b', animated?: boolean): Promise<void>;
    destroy(): void;
    // Added by the Arrows and Markers extensions.
    addArrow(type: { class: string }, from: string, to: string): void;
    removeArrows(): void;
    addMarker(type: { class: string; slice: string }, square: string): void;
    removeMarkers(): void;
  }
}
declare module 'cm-chessboard/src/extensions/arrows/Arrows.js' {
  export const Arrows: unknown;
}
declare module 'cm-chessboard/src/extensions/markers/Markers.js' {
  export const Markers: unknown;
}
