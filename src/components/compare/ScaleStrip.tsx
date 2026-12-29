import { useLayoutEffect, useRef, useState } from "react";
import type { Animal } from "../../types/animal";
import { displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { formatLength, knownNumber } from "../../utils/measures";
import { useCutout, type ShownCutout } from "../../hooks/useCutout";
import { CutoutCredits } from "../cutout/CutoutCredits";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

const HUMAN_CM = 170;
const STAGE_HEIGHT = 230;
/** Without a recorded height, the frame takes the proportions of its silhouette. */
const FRAME_RATIO = 0.66;

function Human({ height }: { height: number }) {
  return (
    <svg viewBox="0 0 62 170" height={height} width={(height * 62) / 170} aria-hidden="true" fill="var(--ink-secondary)">
      <ellipse cx="31" cy="12" rx="8.6" ry="11.4" />
      <path d="M27,22 h8 v5 c9,2 16,4 17,13 l4,34 c1,6 0,12 -1,16 c-1,4 -5,3 -5,-1 l-1,-15 l-5,-24 l-1,24 c3,12 3,22 1,36 l-2,28 c0,6 1,15 0,21 l6,6 c2,3 -1,4 -4,4 h-7 c-3,0 -4,-2 -4,-5 l-1,-31 l-1,-28 l-1,28 l-1,31 c0,3 -1,5 -4,5 h-7 c-3,0 -6,-1 -4,-4 l6,-6 c-1,-6 0,-15 0,-21 l-2,-28 c-2,-14 -2,-24 1,-36 l-1,-24 l-5,24 l-1,15 c0,4 -4,5 -5,1 c-1,-4 -2,-10 -1,-16 l4,-34 c1,-9 8,-11 17,-13z" />
    </svg>
  );
}

type Drawing = { animal: Animal; cutout: ShownCutout | null; length: number | null; width: number; height: number };

/**
 * Size on the ground in cm. A cut-out keeps the proportions of its photo, with its longest side
 * at the recorded length, and shrinks if that would lift it over the recorded height.
 */
function measure(animal: Animal, saved: ShownCutout | null): Drawing {
  const length = knownNumber(animal.size.lengthCm);
  const tall = knownNumber(animal.size.heightCm);
  const cutout = saved?.wholeAnimal ? saved : null;
  if (!length) return { animal, cutout: null, length, width: 0, height: 0 };
  if (!cutout) return { animal, cutout, length, width: length, height: tall ?? length * FRAME_RATIO };
  const scale = Math.min(length / Math.max(cutout.width, cutout.height), tall ? tall / cutout.height : Infinity);
  return { animal, cutout, length, width: cutout.width * scale, height: cutout.height * scale };
}

/** Animals and a person drawn to one scale. Nothing is drawn for an unrecorded length. */
export function ScaleStrip({ animals, title }: { animals: [Animal, Animal?]; title: string }) {
  const [first, second] = animals;
  const firstCutout = useCutout(first.id);
  const secondCutout = useCutout(second?.id ?? first.id);
  const stageRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const subjects = [measure(first, firstCutout), ...(second ? [measure(second, secondCutout)] : [])];
  const drawn = subjects.filter((subject) => subject.length);
  if (drawn.length === 0) return null;

  const tallest = Math.max(HUMAN_CM, ...drawn.map((subject) => subject.height));
  const widest = drawn.reduce((sum, subject) => sum + subject.width, 62);
  const pxPerCm = Math.min(STAGE_HEIGHT / tallest, (width - 220) / widest);

  const figure = ({ animal, cutout, length, width: across, height }: Drawing) =>
    length ? (
      <figure key={animal.id} className="flex shrink-0 flex-col items-center">
        {cutout ? (
          <img src={cutout.url} alt={displayNameOf(animal)} style={{ width: Math.max(3, across * pxPerCm) }} className="h-auto max-w-none" />
        ) : (
          <div style={{ width: Math.max(3, across * pxPerCm), height: Math.max(3, height * pxPerCm) }}>
            <LineageFrame shape={lineageShapeOf(animal)} plain className="h-full w-full">
              <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
            </LineageFrame>
          </div>
        )}
      </figure>
    ) : null;

  const caption = ({ animal, length }: Drawing) =>
    length ? `${displayNameOf(animal)} is ${formatLength(length)} long.` : `The length of ${displayNameOf(animal)} is not recorded.`;

  return (
    <section>
      <h2 className="section-heading text-center">{title}</h2>
      <div ref={stageRef} className="mt-8 flex items-end justify-center gap-14 border-b-2 border-[var(--ink-secondary)]" style={{ minHeight: STAGE_HEIGHT * 0.5 }}>
        {figure(subjects[0])}
        <Human height={HUMAN_CM * pxPerCm} />
        {subjects.slice(1).map(figure)}
      </div>
      <p className="mx-auto mt-4 max-w-[46rem] text-center text-[0.88rem] leading-relaxed text-[var(--ink-secondary)]">
        {subjects.map(caption).join(" ")} The person stands {HUMAN_CM} cm.
        {drawn.some(({ cutout }) => cutout) && " A cut-out keeps the pose in its photo, so it is sized to fit within the recorded length and height."}
      </p>
      <CutoutCredits cutouts={drawn.map(({ cutout }) => cutout)} className="mx-auto mt-2 max-w-[46rem] text-center text-[var(--ink-muted)]" />
    </section>
  );
}
