export type CutoutIssue = "cropped" | "several" | "soft";

export type MaskVerdict = {
  /** The mask with stray specks removed, 0 to 1. */
  mask: Float32Array;
  /** False when no animal could be told apart from the background. */
  found: boolean;
  issues: CutoutIssue[];
};

const SOLID = 0.5;
/** Blobs smaller than this share of the largest are specks, not part of the animal. */
const SPECK = 0.04;
/** A blob this close in size to the largest is a second subject. */
const SECOND_SUBJECT = 0.3;
/** Share of the animal's own extent that may lie on the edge of the photo. */
const EDGE_CONTACT = 0.12;
const SOFT_SHARE = 0.42;

/** Labels touching solid pixels. Returns the label per pixel and the size of each blob. */
function blobsOf(mask: Float32Array, size: number) {
  const labels = new Int32Array(mask.length).fill(-1);
  const sizes: number[] = [];
  const queue: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (mask[start] < SOLID || labels[start] >= 0) continue;
    const label = sizes.length;
    let count = 0;
    labels[start] = label;
    queue.push(start);
    while (queue.length > 0) {
      const at = queue.pop()!;
      count += 1;
      const x = at % size;
      const neighbours = [x > 0 ? at - 1 : -1, x < size - 1 ? at + 1 : -1, at - size, at + size];
      for (const next of neighbours) {
        if (next < 0 || next >= mask.length || labels[next] >= 0 || mask[next] < SOLID) continue;
        labels[next] = label;
        queue.push(next);
      }
    }
    sizes.push(count);
  }
  return { labels, sizes };
}

/** Cleans a square foreground mask and says what is wrong with it. */
export function judgeMask(raw: Float32Array, size: number): MaskVerdict {
  const mask = raw.slice();
  const { labels, sizes } = blobsOf(mask, size);
  const largest = Math.max(0, ...sizes);
  const covered = sizes.reduce((sum, count) => sum + count, 0) / mask.length;
  if (largest / mask.length < 0.01 || covered > 0.92) return { mask, found: false, issues: [] };

  let soft = 0;
  let solid = 0;
  let left = size;
  let right = 0;
  let top = size;
  let bottom = 0;
  const contact = { left: 0, right: 0, top: 0, bottom: 0 };
  for (let i = 0; i < mask.length; i += 1) {
    if (labels[i] >= 0 && sizes[labels[i]] < largest * SPECK) mask[i] = 0;
    if (mask[i] > 0.1 && mask[i] < 0.9) soft += 1;
    if (mask[i] < SOLID) continue;
    solid += 1;
    const x = i % size;
    const y = (i - x) / size;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    if (x === 0) contact.left += 1;
    if (x === size - 1) contact.right += 1;
    if (y === 0) contact.top += 1;
    if (y === size - 1) contact.bottom += 1;
  }

  const issues: CutoutIssue[] = [];
  const width = right - left + 1;
  const height = bottom - top + 1;
  if (Math.max(contact.left, contact.right) / height > EDGE_CONTACT || Math.max(contact.top, contact.bottom) / width > EDGE_CONTACT) issues.push("cropped");
  if (sizes.filter((count) => count >= largest * SECOND_SUBJECT).length > 1) issues.push("several");
  if (soft / solid > SOFT_SHARE) issues.push("soft");
  return { mask, found: true, issues };
}
