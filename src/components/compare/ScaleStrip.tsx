import { useLayoutEffect, useRef, useState } from "react";
import type { Animal } from "../../types/animal";
import { displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { formatLength } from "../../utils/measures";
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

/** Animals and a person drawn to one scale. Nothing is drawn for an unrecorded length. */
export function ScaleStrip({ animals, title }: { animals: Animal[]; title: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const subjects = animals.map((animal) => {
    const length = animal.size.lengthCm && animal.size.lengthCm > 0 ? animal.size.lengthCm : null;
    return { animal, length, height: length ? animal.size.heightCm || length * FRAME_RATIO : null };
  });
  const drawn = subjects.filter((subject) => subject.length);
  if (drawn.length === 0) return null;

  const tallest = Math.max(HUMAN_CM, ...drawn.map((subject) => subject.height!));
  const widest = drawn.reduce((sum, subject) => sum + subject.length!, 62);
  const pxPerCm = Math.min(STAGE_HEIGHT / tallest, (width - 220) / widest);

  const figure = ({ animal, length, height }: (typeof subjects)[number]) =>
    length && height ? (
      <figure key={animal.id} className="flex shrink-0 flex-col items-center">
        <div style={{ width: Math.max(3, length * pxPerCm), height: Math.max(3, height * pxPerCm) }}>
          <LineageFrame shape={lineageShapeOf(animal)} plain className="h-full w-full">
            <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
          </LineageFrame>
        </div>
      </figure>
    ) : null;

  const caption = ({ animal, length }: (typeof subjects)[number]) =>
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
      </p>
    </section>
  );
}
