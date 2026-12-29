import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { TRAIT_SECTIONS, TRAITS } from "../../data/traits";
import { assetUrl } from "../../services/assetPackLoader";

/** Each trait is a pebble of its own sky. */
export function TraitExplorer() {
  return (
    <div className="grid gap-14 px-6 pb-20 pt-10 sm:px-10 lg:px-14">
      {TRAIT_SECTIONS.map(({ category, title, keys }) => (
        <section key={category}>
          <h2 className="section-heading mb-6">{title}</h2>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4 xl:grid-cols-8">
            {keys.map((key) => {
              const trait = TRAITS[key];
              return (
                <li key={key}>
                  <Link to={`/explore/${category}/${encodeURIComponent(key)}`} className="trait-pebble group block text-center" style={{ "--sky": trait.sky, "--soil": trait.ground } as CSSProperties}>
                    <span className="trait-stone flex aspect-square items-center justify-center">
                      <img src={assetUrl(trait.art)} alt="" loading="lazy" className="trait-engraving h-[58%] w-[62%] object-contain" />
                    </span>
                    <span className="mt-3 block font-display text-[1.1rem] font-medium leading-tight group-hover:text-[var(--accent-primary)]">{trait.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
