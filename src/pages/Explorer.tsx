import { useSearchParams } from "react-router-dom";
import { DeepTimeExplorer } from "../components/explorer/DeepTimeExplorer";
import { GeographyExplorer } from "../components/explorer/GeographyExplorer";
import { TraitExplorer } from "../components/explorer/TraitExplorer";
import type { Continent } from "../types/animal";

const MODES = [
  { id: "geography", label: "By place" },
  { id: "traits", label: "By way of life" },
  { id: "deeptime", label: "By age" },
] as const;

const SETTING = {
  geography: "explorer-space flex h-full min-h-[40rem] flex-col text-[#F2F0E6]",
  traits: "trait-world min-h-full text-[#F2F0E6]",
  deeptime: "",
};

export default function Explorer() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = MODES.find(({ id }) => id === searchParams.get("mode"))?.id ?? "geography";
  const continent = (searchParams.get("continent") as Continent | null) ?? "Africa";
  const country = searchParams.get("country") || null;

  const setParam = (key: string, value: string) =>
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set(key, value);
        return next;
      },
      { preventScrollReset: true },
    );

  const setLocation = (nextContinent: Continent, nextCountry: string | null) =>
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("continent", nextContinent);
        if (nextCountry) {
          next.set("country", nextCountry);
        } else {
          next.delete("country");
        }
        return next;
      },
      { preventScrollReset: true },
    );

  const onPaper = mode === "deeptime";

  return (
    <div className={SETTING[mode]}>
      <header className="flex flex-wrap items-end justify-between gap-x-12 gap-y-2 px-6 pt-5 sm:px-10 lg:px-14">
        <h1 className="font-display text-[clamp(2.4rem,4vw,3.8rem)] font-medium leading-[0.96] tracking-[-0.028em]">Explorer</h1>
        <div role="tablist" aria-label="Ways to explore" className="flex gap-x-8">
          {MODES.map(({ id, label }) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setParam("mode", id)} className={`ground-tab ${onPaper ? "on-paper" : ""}`}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {mode === "geography" && (
        <GeographyExplorer
          continent={continent}
          country={country}
          onContinent={(next) => setLocation(next, null)}
          onCountry={(nextCountry, nextContinent) => setLocation(nextContinent, nextCountry)}
        />
      )}
      {mode === "traits" && <TraitExplorer />}
      {mode === "deeptime" && (
        <div className="mt-4">
          <DeepTimeExplorer />
        </div>
      )}
    </div>
  );
}
