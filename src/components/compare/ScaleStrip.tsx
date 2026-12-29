import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Animal } from "../../types/animal";
import { displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { formatLength, knownNumber } from "../../utils/measures";
import { useCutout, type ShownCutout } from "../../hooks/useCutout";
import { CutoutCredits } from "../cutout/CutoutCredits";
import { HUMAN_WIDTH_CM, HumanFigure } from "./HumanFigure";

const HUMAN_CM = 170;
const STAGE_HEIGHT = 230;
/** Without a recorded height, the frame takes the proportions of its silhouette. */
const FRAME_RATIO = 0.66;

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
  const silhouetteId = `silhouette${useId().replace(/\W/g, "")}`;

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
  const widest = drawn.reduce((sum, subject) => sum + subject.width, HUMAN_WIDTH_CM);
  const pxPerCm = Math.min(STAGE_HEIGHT / tallest, (width - 220) / widest);

  const figure = ({ animal, cutout, length, width: across, height }: Drawing) =>
    length ? (
      <figure key={animal.id} className="flex shrink-0 flex-col items-center">
        {cutout ? (
          <img src={cutout.url} alt={displayNameOf(animal)} style={{ width: Math.max(3, across * pxPerCm), filter: `url(#${silhouetteId})` }} className="h-auto max-w-none" />
        ) : (
          <div
            role="img"
            aria-label={displayNameOf(animal)}
            className="bg-[var(--ink-secondary)]"
            style={{ width: Math.max(3, across * pxPerCm), height: Math.max(3, height * pxPerCm), clipPath: `var(--shape-${lineageShapeOf(animal)})` }}
          />
        )}
      </figure>
    ) : null;

  const caption = ({ animal, length }: Drawing) =>
    length ? `${displayNameOf(animal)} is ${formatLength(length)} long.` : `The length of ${displayNameOf(animal)} is not recorded.`;

  return (
    <section className="min-w-0">
      <svg aria-hidden="true" className="absolute h-0 w-0">
        {/* Hardens the cut-out's soft edge, then fills what is left with the figure's ink. */}
        <filter id={silhouetteId} colorInterpolationFilters="sRGB">
          <feComponentTransfer result="edge">
            <feFuncA type="linear" slope="3" intercept="-1" />
          </feComponentTransfer>
          <feFlood style={{ floodColor: "var(--ink-secondary)" }} />
          <feComposite in2="edge" operator="in" />
        </filter>
      </svg>
      <h2 className="section-heading text-center">{title}</h2>
      <div ref={stageRef} className="mt-8 flex items-end justify-center gap-14 border-b-2 border-[var(--ink-secondary)]" style={{ minHeight: STAGE_HEIGHT * 0.5 }}>
        {figure(subjects[0])}
        <HumanFigure height={HUMAN_CM * pxPerCm} />
        {subjects.slice(1).map(figure)}
      </div>
      <p className="mx-auto mt-4 max-w-[46rem] text-center text-[0.88rem] leading-relaxed text-[var(--ink-secondary)]">
        {subjects.map(caption).join(" ")} The person stands {HUMAN_CM} cm.
        {drawn.some(({ cutout }) => cutout) && " A silhouette keeps the pose of its photo, so it is sized to fit within the recorded length and height."}
      </p>
      <CutoutCredits cutouts={drawn.map(({ cutout }) => cutout)} className="mx-auto mt-2 max-w-[46rem] text-center text-[var(--ink-muted)]" />
    </section>
  );
}
