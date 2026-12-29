import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { GEOLOGICAL_PERIODS, type GeologicalPeriod } from "../../data/geologicalPeriods";
import { assetUrl } from "../../services/assetPackLoader";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { Animal } from "../../types/animal";
import { FLORA_HEIGHT, FLORA_WIDTH, soilPath } from "../../utils/flora";
import { binomialOf, displayNameOf, lineageShapeOf } from "../../utils/lineage";
import { LineageFrame } from "../living/LineageFrame";
import { SpeciesImage } from "../SpeciesImage";

const POOL_PAGE = 200;
const POOL_PAGES = 5;
/** Youngest first, the way rock is laid down. */
const LAYERS = [...GEOLOGICAL_PERIODS].reverse();

function layerHeight(period: GeologicalPeriod): number {
  const [from, to] = period.ageRangeMa.match(/[\d.]+/g)!.map(Number);
  const span = from - (period.id === "quaternary" ? 0 : to);
  return 72 + Math.sqrt(span) * 3.2;
}

function useFossilRecord() {
  const [fossils, setFossils] = useState<Animal[] | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all(
      Array.from({ length: POOL_PAGES }, (_, page) => searchSpeciesLocal("", POOL_PAGE, page * POOL_PAGE, { extinctOnly: true })),
    ).then((responses) => {
      if (!active) return;
      const unique = new Map(responses.flatMap((response) => response.hits).map((hit) => [hit.id, hit]));
      // Illustrated species first. Order is otherwise the index's own.
      const ranked = [...unique.values()].sort((a, b) => Number(Boolean(b.image_url)) - Number(Boolean(a.image_url)));
      setFossils(ranked.map(previewAnimalFromHit));
    });
    return () => {
      active = false;
    };
  }, []);

  return fossils;
}

/** Geological time as the rock itself. Open a layer to see what is in it. */
export function DeepTimeExplorer() {
  const [openId, setOpenId] = useState("jurassic");
  const fossils = useFossilRecord();

  const byPeriod = useMemo(() => {
    const found = new Map<string, Animal[]>();
    for (const period of GEOLOGICAL_PERIODS) {
      found.set(
        period.id,
        (fossils ?? []).filter((fossil) => period.matchTokens.some((token) => fossil.geologicalEra?.toLowerCase().includes(token))),
      );
    }
    return found;
  }, [fossils]);

  return (
    <div className="pb-0">
      <div className="relative h-[clamp(11rem,27vh,17rem)] overflow-hidden">
        <img src={assetUrl("hero/prehistoric_world")} alt="Artist's impression of a prehistoric landscape" className="absolute inset-0 h-full w-full object-cover object-[50%_62%]" />
        <p className="absolute right-6 top-4 text-[0.78rem] text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,0.7)] sm:right-10 lg:right-14">Artist's impression, not evidence</p>
      </div>

      <ol className="relative -mt-7 text-[#F6F1E4]">
        {LAYERS.map((period, i) => {
          const open = period.id === openId;
          const taxa = byPeriod.get(period.id) ?? [];
          const deep = `color-mix(in srgb, ${period.rock} 82%, #15110c)`;
          return (
            <li key={period.id} className={`relative ${i > 0 ? "-mt-7" : ""}`} style={{ zIndex: i }}>
              <svg viewBox={`0 ${FLORA_HEIGHT - 48} ${FLORA_WIDTH} 48`} preserveAspectRatio="none" aria-hidden="true" className="block h-7 w-full" style={{ color: deep }}>
                <path d={soilPath(i * 17 + 5, 44)} fill="currentColor" />
              </svg>
              <div className="stratum relative -mt-px" style={{ backgroundColor: deep }}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? "" : period.id)}
                  className="group relative z-10 flex w-full cursor-pointer items-center gap-x-6 px-6 pb-5 text-left focus-visible:-outline-offset-4 sm:px-10 lg:px-14"
                  style={{ minHeight: layerHeight(period) }}
                >
                  <span className={`font-display font-medium leading-none tracking-[-0.02em] transition-all duration-300 ${open ? "text-[clamp(2.4rem,4.4vw,4rem)]" : "text-[1.4rem] group-hover:translate-x-2"}`}>{period.name}</span>
                  <span className="text-[0.88rem] text-[#F6F1E4]/75">{period.ageRangeMa}</span>
                  <span className="ml-auto text-[0.88rem] tabular-nums text-[#F6F1E4]/75">{fossils === null ? "" : taxa.length > 0 ? `${taxa.length} species found` : ""}</span>
                </button>
                <img src={assetUrl(period.fossil)} alt="" aria-hidden="true" loading="lazy" className={`stratum-fossil ${period.fossil.startsWith("engraving") ? "trait-engraving" : ""} ${open ? "is-open" : ""}`} style={{ left: `${44 + ((i * 23) % 34)}%`, rotate: `${((i * 47) % 50) - 25}deg` }} />

                {open && (
                  <div className="reveal-in relative z-10 px-6 pb-20 pt-1 sm:px-10 lg:px-14">
                    <p className="max-w-[38rem] font-display text-[1.24rem] leading-[1.5]">{period.summary}</p>
                    <p className="mt-2 text-[0.9rem] text-[#F6F1E4]/75">{period.era} era</p>
                    {taxa.length > 0 ? (
                      <>
                        <Link to={`/species?realm=Prehistoric&era=${period.id}`} className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#F6F1E4] px-5 py-2.5 text-[0.92rem] font-semibold text-[#1b1a14] transition hover:bg-white">
                          Explore {period.name} species <ArrowRight className="h-4 w-4" />
                        </Link>
                        <ul className="specimen-grid mt-9">
                          {taxa.slice(0, 12).map((fossil) => (
                            <li key={fossil.id}>
                              <Link to={`/species/${fossil.id}`} className="group block">
                                <LineageFrame shape={lineageShapeOf(fossil)} className="aspect-[5/4] w-full">
                                  <SpeciesImage animal={fossil} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                                </LineageFrame>
                                <span className="mt-3 block font-display text-[1.1rem] font-medium leading-tight">
                                  <span className="specimen-name">{displayNameOf(fossil)}</span>
                                </span>
                                <span className="scientific-name mt-0.5 block truncate text-[0.86rem] text-[#F6F1E4]/70">{binomialOf(fossil)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p className="mt-6 text-[0.96rem] text-[#F6F1E4]/80">{fossils === null ? "Digging through the index." : `No species in the local index are dated to the ${period.name} yet.`}</p>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="relative z-20 bg-[#1b1a14] px-6 py-5 text-[0.82rem] text-[#F6F1E4]/70 sm:px-10 lg:px-14">
        Dates follow the International Commission on Stratigraphy, 2024. Thicker layers lasted longer, though not to scale.
      </p>
    </div>
  );
}
