export const ASSET_PACK_VERSION = "2.0.0";
export const ASSET_PACK_BASE_URL = "/asset-pack";

export type LocalPhotoAttribution = {
  assetId: string;
  speciesId: string;
  filepath: string;
  license: string;
  attribution: string;
  isEvidentiary: true;
};

/** Existing attributed local wildlife photographs bundled under public/images/home/ */
export const LOCAL_PHOTO_MANIFEST: LocalPhotoAttribution[] = [
  {
    assetId: "photo-african-lion",
    speciesId: "african-lion",
    filepath: "/images/home/hero-african-lion.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
  },
  {
    assetId: "photo-giant-pacific-octopus",
    speciesId: "giant-pacific-octopus",
    filepath: "/images/home/species-giant-pacific-octopus.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated marine photography",
    isEvidentiary: true,
  },
  {
    assetId: "photo-snow-leopard",
    speciesId: "snow-leopard",
    filepath: "/images/home/species-snow-leopard.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
  },
  {
    assetId: "photo-bald-eagle",
    speciesId: "bald-eagle",
    filepath: "/images/home/species-bald-eagle.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated avian photography",
    isEvidentiary: true,
  },
  {
    assetId: "photo-blue-whale",
    speciesId: "blue-whale",
    filepath: "/images/home/species-blue-whale.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated marine photography",
    isEvidentiary: true,
  },
  {
    assetId: "photo-red-panda",
    speciesId: "red-panda",
    filepath: "/images/home/animal-red-panda.jpg",
    license: "Pexels License (Free to use)",
    attribution: "Pexels curated wildlife photography",
    isEvidentiary: true,
  },
];
