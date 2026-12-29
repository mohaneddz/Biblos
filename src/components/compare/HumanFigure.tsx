export const HUMAN_WIDTH_CM = 58;

/** Right half of a standing adult, 170 units tall, from the centre line outwards. It is mirrored to make the left. */
const HALF =
  "M-0.3 0.4C5.2 0.4 8.7 4.4 8.7 10.2C8.7 13.4 8.2 15.6 7.3 17.4C6.4 19.8 5.2 21.4 4.7 22.6L4.9 26.6C5.8 29 10 30 13.8 31.4C18.8 33 21.4 36 22 41.2C22.6 46.6 23 52 23.6 58C24.2 63 24.5 66 25.1 70.5C26.1 77 26.5 82 26.6 86.5C27.9 89.8 28.6 94 28 97.6C27.6 100.2 26.4 101.6 25.4 100.7C24.6 99.8 25 96.4 24.3 95C23.7 96.6 22.4 96.2 22 94.6C21.4 92 21.6 89 21.6 86.6C20.4 80 19 74 18.2 68.4C17.7 65.4 17.2 63.4 16.8 61C16 55.4 15.4 50.4 14.6 46C14.2 52.4 13 60 12.6 66C12.4 71 13.8 76.4 15 82C16.4 88.4 16.2 95.6 15.2 104C14.3 112 12.6 118 12.3 123C12.2 127.4 13.8 132 13.5 138C13.1 146.4 10.8 153 10 160C9.8 162.2 10 163.6 11 165C12.6 167 14.2 168 13.6 169.2C13 170.2 9.6 170 6.6 170C4.2 170 2.8 169.4 2.9 167L3 162C3.1 156 2.6 150 2.2 144C1.8 138 2.2 132.4 2.8 127C3.1 123 2.6 118 2.2 112C1.6 103 0.8 95 -0.3 89.5Z";

/** The 170 cm person the animals are measured against. */
export function HumanFigure({ height }: { height: number }) {
  return (
    <svg viewBox={`${-HUMAN_WIDTH_CM / 2} 0 ${HUMAN_WIDTH_CM} 170`} height={height} width={(height * HUMAN_WIDTH_CM) / 170} aria-hidden="true" fill="var(--ink-secondary)" className="shrink-0">
      <path d={HALF} />
      <path d={HALF} transform="scale(-1 1)" />
    </svg>
  );
}
