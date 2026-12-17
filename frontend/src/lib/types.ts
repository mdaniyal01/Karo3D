export type ModelCardData = {
  id: string; slug: string; title: string; category: string | null; tags: string[];
  dimensionsMm: { x: number; y: number; z: number } | null; featured: boolean;
  createdAt: string; publishedAt: string | null;
  visibility: "private" | "unlisted" | "public"; status: string;
  allowPrinting: "none" | "owner_only" | "anyone"; allowDownload: "none" | "free";
  hiddenByAdmin: boolean; allowRemix: boolean; ownerUsername: string; likes: number; comments: number; hasPreview: boolean;
};

export type ModelStats = { unit: string; triangles: number | null; closedMesh: boolean | null; openEdges: number | null; warnings: string[] };

export type ModelDetail = ModelCardData & { description: string | null; licence: string | null; stats: ModelStats | null; source: string };

export const CATEGORIES = ["Gadgets", "Home and decor", "Art", "Architecture", "Mechanical parts", "Gifts", "Toys and games", "Prototypes", "Other"];
