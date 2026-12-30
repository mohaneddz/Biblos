/** Fainter splats are haze around the animal, not part of it. */
const FAINTEST = 0.3;
/** Share of splats left out at each end. A few always stray far from the rest. */
const STRAYS = 0.001;

export type Bounds = { min: [number, number, number]; max: [number, number, number] };

/** Gathers splats one by one, then says how far the solid part of the model reaches. */
export function splatBounds(count: number) {
  const axes = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  let solid = 0;
  return {
    add(x: number, y: number, z: number, opacity: number) {
      if (opacity < FAINTEST) return;
      axes[0][solid] = x;
      axes[1][solid] = y;
      axes[2][solid] = z;
      solid += 1;
    },
    /** Null when nothing was solid enough to measure. */
    measure(): Bounds | null {
      if (solid === 0) return null;
      const skipped = Math.floor(solid * STRAYS);
      const ends = axes.map((axis) => {
        const sorted = axis.subarray(0, solid).sort();
        return [sorted[skipped], sorted[solid - 1 - skipped]];
      });
      return { min: [ends[0][0], ends[1][0], ends[2][0]], max: [ends[0][1], ends[1][1], ends[2][1]] };
    },
  };
}
