/** A crop inside a photo. Every value is a share of the photo's width or height. */
export type CropFrame = { x: number; y: number; width: number; height: number };

/** Which edges a drag moves: -1 the left or top edge, 1 the right or bottom one, 0 neither. */
export type CropHandle = { horizontal: -1 | 0 | 1; vertical: -1 | 0 | 1 };

export const FULL_FRAME: CropFrame = { x: 0, y: 0, width: 1, height: 1 };

/** A smaller crop leaves too few pixels to rebuild an animal from. */
export const SMALLEST_SIDE = 0.12;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function moveFrame(frame: CropFrame, dx: number, dy: number): CropFrame {
  return { ...frame, x: clamp(frame.x + dx, 0, 1 - frame.width), y: clamp(frame.y + dy, 0, 1 - frame.height) };
}

function resizeSide(start: number, length: number, edge: -1 | 0 | 1, delta: number): [start: number, length: number] {
  const end = start + length;
  if (edge === -1) {
    const next = clamp(start + delta, 0, end - SMALLEST_SIDE);
    return [next, end - next];
  }
  if (edge === 1) return [start, clamp(end + delta, start + SMALLEST_SIDE, 1) - start];
  return [start, length];
}

export function resizeFrame(frame: CropFrame, handle: CropHandle, dx: number, dy: number): CropFrame {
  const [x, width] = resizeSide(frame.x, frame.width, handle.horizontal, dx);
  const [y, height] = resizeSide(frame.y, frame.height, handle.vertical, dy);
  return { x, y, width, height };
}

/** The crop in whole pixels, never reaching outside the photo. */
export function framePixels(frame: CropFrame, photoWidth: number, photoHeight: number) {
  const left = Math.round(frame.x * photoWidth);
  const top = Math.round(frame.y * photoHeight);
  return {
    left,
    top,
    width: Math.max(1, Math.min(photoWidth - left, Math.round(frame.width * photoWidth))),
    height: Math.max(1, Math.min(photoHeight - top, Math.round(frame.height * photoHeight))),
  };
}
