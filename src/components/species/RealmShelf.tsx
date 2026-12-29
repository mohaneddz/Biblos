import type { CSSProperties, ReactNode } from "react";
import { REALMS, realmById } from "../../data/realms";
import { assetUrl } from "../../services/assetPackLoader";
import { FloraBand } from "../living/FloraBand";

type RealmShelfProps = {
  realmId: string;
  onSelect: (id: string) => void;
  /** Sits in the soil under the shelf and stays in reach while scrolling. */
  children: ReactNode;
};

/** Px the plants may reach at the tall end. On the low side, under the title, they stay below 0.46 of it. */
const PLANT_RISE = 104;

/** Pick a realm by picking up its specimen. The ground they stand on changes with the choice. */
export function RealmShelf({ realmId, onSelect, children }: RealmShelfProps) {
  const realm = realmById(realmId);

  return (
    <>
      <header className="relative overflow-clip pt-6" style={{ "--realm-ground": realm.ground } as CSSProperties}>
        <div className="relative z-10 flex items-end justify-between gap-x-8 px-6 sm:px-10 lg:px-14">
          <div key={realm.id} className="reveal-in shrink-0 self-start pb-[5.6rem] pt-1 max-md:hidden">
            <h1 className="font-display text-[clamp(2.4rem,4.4vw,4.4rem)] font-medium leading-[0.96] tracking-[-0.028em]">{realm.label}</h1>
            <p className="scientific-name mt-2.5 max-w-[17rem] xl:max-w-[24rem] text-[1.04rem] leading-snug text-[var(--ink-secondary)]">{realm.description}</p>
          </div>
          <div role="group" aria-label="Realms" className="no-scrollbar -mr-6 flex min-w-0 items-end overflow-x-auto overflow-y-hidden px-6">
            {REALMS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === realm.id}
                onClick={() => onSelect(option.id)}
                className={`realm-specimen relative flex w-[6.1rem] shrink-0 cursor-pointer flex-col items-center justify-end 2xl:w-[7.4rem] ${option.id === realm.id ? "is-active" : ""}`}
              >
                <span aria-hidden="true" className="realm-backdrop" style={{ borderRadius: option.backdrop.shape }}>
                  <img src={assetUrl(option.backdrop.asset)} alt="" style={{ objectPosition: option.backdrop.position }} />
                </span>
                <img src={assetUrl(option.specimen)} alt="" style={{ height: `${option.height}rem` }} className="realm-cutout w-auto max-w-none object-contain" />
                <span className="realm-label flex h-9 items-center whitespace-nowrap text-[0.84rem] font-medium">{option.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-9 top-0 z-0">
          <FloraBand kind={realm.flora} seed={realm.floraSeed} ground={realm.ground} haze={realm.haze} rise={PLANT_RISE} low={0.34} soil={8} />
        </div>
        <div className="absolute inset-x-0 bottom-0 z-0 h-9 transition-colors duration-700" style={{ backgroundColor: realm.ground }} />
      </header>
      <div className="sticky top-0 z-30 text-[#F2F0E6] transition-colors duration-700" style={{ backgroundColor: realm.ground }}>
        <div className="px-6 pb-3 pt-2 sm:px-10 lg:px-14">{children}</div>
      </div>
    </>
  );
}
