import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Animal } from "../../types/animal";
import { displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { formatLength, knownNumber } from "../../utils/measures";
import { useCutoutState, type ShownCutout } from "../../hooks/useCutout";
import { CutoutCredits } from "../cutout/CutoutCredits";
import { HUMAN_WIDTH_CM, HumanFigure } from "./HumanFigure";

const HUMAN_CM = 170;
const STAGE_HEIGHT = 230;
/** Without a recorded height, the frame takes the proportions of its silhouette. */
const FRAME_RATIO = 0.66;

type Basis = "length" | "height" | "wingspan";

type Drawing = {
  animal: Animal;
  cutout: ShownCutout | null;
  referenceCm: number | null;
  basis: Basis | null;
  /** Visible opaque silhouette width on the ground in cm. */
  width: number;
  /** Visible opaque silhouette height above the ground in cm. */
  height: number;
  /** Centimetres per PNG pixel for cutouts (accounts for tight opaque bounds, tilt/diagonal span, and all recorded bounds). */
  cmPerPx: number;
};

/**
 * Computes the true physical scale of an animal on the ground in cm, accounting for:
 * - tight opaque silhouette bounds (stripping any transparent padding in the PNG),
 * - principal-axis body span (so diagonal or tilted animals are sized by their actual body length),
 * - all recorded dimensions (length, height, and wingspan).
 */
function measure(animal: Animal, saved: ShownCutout | null): Drawing {
  const length = knownNumber(animal.size.lengthCm);
  const tall = knownNumber(animal.size.heightCm);
  const wingspan = knownNumber(animal.size.wingspanCm);
  const cutout = saved?.wholeAnimal ? saved : null;

  if (!length && !tall && !wingspan) {
    return { animal, cutout: null, referenceCm: null, basis: null, width: 0, height: 0, cmPerPx: 0 };
  }

  if (!cutout) {
    const primary = length ?? wingspan ?? tall!;
    const basis: Basis = length ? "length" : wingspan ? "wingspan" : "height";
    const width = length ?? wingspan ?? tall! * (1 / FRAME_RATIO);
    const height = tall ?? primary * FRAME_RATIO;
    return { animal, cutout: null, referenceCm: primary, basis, width, height, cmPerPx: 0 };
  }

  const { contentWidth, contentHeight, majorSpanPx } = cutout.metrics;
  const safeContentW = Math.max(1, contentWidth);
  const safeContentH = Math.max(1, contentHeight);
  const safeMajorSpan = Math.max(1, majorSpanPx);

  // Pick the primary physical reference that matches the cutout's pose.
  const isSpreadWide = Boolean(wingspan && safeContentW > safeContentH * 1.15 && (!length || wingspan > length));
  let cmPerPx = Infinity;
  let referenceCm: number;
  let basis: Basis;

  if (isSpreadWide && wingspan) {
    cmPerPx = wingspan / safeContentW;
    referenceCm = wingspan;
    basis = "wingspan";
  } else if (length) {
    // Size along the silhouette's true principal body axis so tilted/diagonal poses aren't distorted.
    cmPerPx = length / safeMajorSpan;
    referenceCm = length;
    basis = "length";
  } else if (tall) {
    cmPerPx = tall / safeContentH;
    referenceCm = tall;
    basis = "height";
  } else {
    cmPerPx = wingspan! / safeMajorSpan;
    referenceCm = wingspan!;
    basis = "wingspan";
  }

  // Clamp against every other recorded dimension so no axis exceeds known measurements.
  if (tall) cmPerPx = Math.min(cmPerPx, tall / safeContentH);
  if (wingspan) cmPerPx = Math.min(cmPerPx, wingspan / safeContentW);
  if (length) cmPerPx = Math.min(cmPerPx, length / safeMajorSpan);

  return {
    animal,
    cutout,
    referenceCm,
    basis,
    width: safeContentW * cmPerPx,
    height: safeContentH * cmPerPx,
    cmPerPx,
  };
}

/** Animals and a person drawn to one scale. Waits until cutouts and silhouette metrics are measured before rendering. */
export function ScaleStrip({ animals, title }: { animals: [Animal, Animal?]; title: string }) {
  const [first, second] = animals;
  const firstState = useCutoutState(first.id);
  const secondState = useCutoutState(second?.id ?? null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const silhouetteId = `silhouette${useId().replace(/\W/g, "")}`;

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const cutoutsReady = firstState.ready && secondState.ready;
  const subjects = [measure(first, firstState.cutout), ...(second ? [measure(second, secondState.cutout)] : [])];
  const drawn = subjects.filter((subject) => subject.referenceCm);
  if (drawn.length === 0) return null;

  const stageWidth = width > 0 ? width : 1000;
  const gapPx = stageWidth < 520 ? 24 : 56;
  const gapsTotal = drawn.length * gapPx;
  const availableWidth = Math.max(120, stageWidth - gapsTotal - 32);

  const tallest = Math.max(HUMAN_CM, ...drawn.map((subject) => subject.height));
  const widest = drawn.reduce((sum, subject) => sum + subject.width, HUMAN_WIDTH_CM);
  const pxPerCm = Math.min(STAGE_HEIGHT / tallest, availableWidth / widest);

  const figure = ({ animal, cutout, referenceCm, width: across, height, cmPerPx }: Drawing) => {
    if (!referenceCm) return null;
    if (cutout) {
      const { contentLeft, contentTop, contentWidth, contentHeight } = cutout.metrics;
      const boxW = Math.max(3, across * pxPerCm);
      const boxH = Math.max(3, height * pxPerCm);
      const imgScale = cmPerPx * pxPerCm;
      const imgW = Math.max(boxW, cutout.width * imgScale);
      const imgH = Math.max(boxH, cutout.height * imgScale);
      const offsetX = -(contentLeft * imgScale);
      const offsetY = -(contentTop * imgScale);
      return (
        <figure key={animal.id} className="flex shrink-0 flex-col items-center">
          <div
            className="relative overflow-hidden"
            style={{ width: boxW, height: boxH }}
            title={`${displayNameOf(animal)} — tight silhouette ${contentWidth}×${contentHeight}px`}
          >
            <img
              src={cutout.url}
              alt={displayNameOf(animal)}
              style={{
                width: imgW,
                height: imgH,
                transform: `translate(${offsetX}px, ${offsetY}px)`,
                filter: `url(#${silhouetteId})`,
              }}
              className="block max-w-none"
            />
          </div>
        </figure>
      );
    }
    return (
      <figure key={animal.id} className="flex shrink-0 flex-col items-center">
        <div
          role="img"
          aria-label={displayNameOf(animal)}
          className="bg-[var(--ink-secondary)]"
          style={{ width: Math.max(3, across * pxPerCm), height: Math.max(3, height * pxPerCm), clipPath: `var(--shape-${lineageShapeOf(animal)})` }}
        />
      </figure>
    );
  };

  const caption = ({ animal, referenceCm, basis }: Drawing) => {
    if (!referenceCm) return `The size of ${displayNameOf(animal)} is not recorded.`;
    if (basis === "wingspan") return `${displayNameOf(animal)} has a ${formatLength(referenceCm)} wingspan.`;
    if (basis === "height") return `${displayNameOf(animal)} stands ${formatLength(referenceCm)} tall.`;
    return `${displayNameOf(animal)} is ${formatLength(referenceCm)} long.`;
  };

  const readyToDisplay = cutoutsReady && width > 0;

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
      <div
        ref={stageRef}
        className="mt-8 flex items-end justify-center border-b-2 border-[var(--ink-secondary)]"
        style={{ minHeight: STAGE_HEIGHT * 0.5, gap: gapPx }}
      >
        {readyToDisplay ? (
          <>
            {figure(subjects[0])}
            <HumanFigure height={HUMAN_CM * pxPerCm} />
            {subjects.slice(1).map(figure)}
          </>
        ) : null}
      </div>
      <p className="mx-auto mt-4 max-w-[46rem] text-center text-[0.88rem] leading-relaxed text-[var(--ink-secondary)]">
        {subjects.map(caption).join(" ")} The person stands {HUMAN_CM} cm.
        {drawn.some(({ cutout }) => cutout) &&
          " Cut-outs are trimmed to their solid silhouette and scaled along their body axis to fit recorded measurements."}
      </p>
      <CutoutCredits cutouts={drawn.map(({ cutout }) => cutout)} className="mx-auto mt-2 max-w-[46rem] text-center text-[var(--ink-muted)]" />
    </section>
  );
}
