import { z } from "zod";

export const WASTE_CATEGORIES = [
  "plastic",
  "paper",
  "metal",
  "glass",
  "biodegradable",
  "electronic",
  "hazardous",
] as const;

export const WasteCategorySchema = z.enum(WASTE_CATEGORIES);
export type WasteCategory = z.infer<typeof WasteCategorySchema>;

export const DetectedItemSchema = z.object({
  name: z.string().min(1),
  category: WasteCategorySchema,
  material: z.string().min(1),
  confidence: z.number().min(0).max(1),
});
export type DetectedItem = z.infer<typeof DetectedItemSchema>;

export const ScanResultSchema = z.object({
  items: z.array(DetectedItemSchema),
  createdAt: z.string().min(1),
});
export type ScanResult = z.infer<typeof ScanResultSchema>;

export const DisposalLocationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  acceptedCategories: z.array(WasteCategorySchema),
  openingHours: z.string().min(1),
  lastVerified: z.string().min(1),
});
export type DisposalLocation = z.infer<typeof DisposalLocationSchema>;

export const PointsEntrySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  points: z.number().int(),
  reason: z.string().min(1),
  createdAt: z.string().min(1),
});
export type PointsEntry = z.infer<typeof PointsEntrySchema>;

export const MaterialRuleSchema = z.object({
  category: WasteCategorySchema,
  recyclable: z.boolean(),
  biodegradable: z.boolean(),
  binColor: z.string().min(1),
  disposalTip: z.string().min(1),
});
export type MaterialRule = z.infer<typeof MaterialRuleSchema>;

export const EnrichedDetectedItemSchema = DetectedItemSchema.extend({
  recyclable: z.boolean(),
  biodegradable: z.boolean(),
  binColor: z.string().min(1),
  disposalTip: z.string().min(1),
});
export type EnrichedDetectedItem = z.infer<typeof EnrichedDetectedItemSchema>;

export const EnrichedScanResultSchema = z.object({
  scanId: z.string().uuid().nullable().optional(),
  items: z.array(EnrichedDetectedItemSchema),
  isAuthenticated: z.boolean().optional(),
  pointsEarned: z.number().int().nonnegative().optional(),
  createdAt: z.string().min(1),
});
export type EnrichedScanResult = z.infer<typeof EnrichedScanResultSchema>;

export const CorrectionRequestSchema = z.object({
  originalCategory: WasteCategorySchema,
  correctedCategory: WasteCategorySchema,
  scanId: z.string().uuid().nullable().optional(),
});
export type CorrectionRequest = z.infer<typeof CorrectionRequestSchema>;
