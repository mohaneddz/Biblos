export type ModelOrigin = "sketchfab" | "smithsonian" | "photo";

export type ModelCredit = {
  /** Who made it, as the source asks to be credited. */
  author: string;
  license: string;
  sourceUrl: string;
};

/** A model found in an online collection, not downloaded yet. */
export type ModelHit = ModelCredit & {
  uid: string;
  origin: Exclude<ModelOrigin, "photo">;
  title: string;
  thumbnailUrl: string;
  /** Size of the GLB, when the collection says. */
  bytes: number | null;
  faces: number | null;
  animated: boolean;
  /** Address of the file, for collections that need no account. */
  fileUrl?: string;
};

export type ModelPage = { hits: ModelHit[]; next: string | null };

export type SavedModel = ModelCredit & {
  id: string;
  speciesId: string;
  origin: ModelOrigin;
  title: string;
  /** Degrees to walk around the model to reach its front. */
  front?: number;
  bytes: number;
  savedAt: string;
};
