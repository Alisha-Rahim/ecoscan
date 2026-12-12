import "server-only";

import { MATERIAL_RULES_SEED } from "@/data/seed";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import {
  WasteCategorySchema,
  type MaterialRule,
  type WasteCategory,
} from "@/types";

interface MaterialRuleRow {
  category: string;
  recyclable: boolean;
  biodegradable: boolean;
  bin_color: string;
  disposal_tip: string;
}

const DEFAULT_RULES_MAP: Record<WasteCategory, MaterialRule> = Object.fromEntries(
  MATERIAL_RULES_SEED.map((rule) => [rule.category, rule]),
) as Record<WasteCategory, MaterialRule>;

/**
 * Loads waste disposal rules from the Supabase `material_rules` table,
 * falling back to local seed rules for any missing categories or on error.
 */
export async function getMaterialRulesMap(): Promise<
  Record<WasteCategory, MaterialRule>
> {
  const rulesMap: Record<WasteCategory, MaterialRule> = { ...DEFAULT_RULES_MAP };

  try {
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("material_rules")
      .select("category, recyclable, biodegradable, bin_color, disposal_tip");

    if (error || !data) {
      return rulesMap;
    }

    for (const row of data as MaterialRuleRow[]) {
      const parsedCategory = WasteCategorySchema.safeParse(row.category);
      if (!parsedCategory.success) {
        continue;
      }

      const category = parsedCategory.data;
      rulesMap[category] = {
        category,
        recyclable: row.recyclable,
        biodegradable: row.biodegradable,
        binColor: row.bin_color,
        disposalTip: row.disposal_tip,
      };
    }
  } catch {
    return rulesMap;
  }

  return rulesMap;
}

/**
 * Enriches detected items with `recyclable`, `biodegradable`, `binColor`,
 * and `disposalTip` from `material_rules`.
 */
export async function enrichDetectedItems<
  T extends { category: WasteCategory },
>(
  items: T[],
): Promise<
  Array<
    T & {
      recyclable: boolean;
      biodegradable: boolean;
      binColor: string;
      disposalTip: string;
    }
  >
> {
  const rulesMap = await getMaterialRulesMap();

  return items.map((item) => {
    const rule = rulesMap[item.category];
    return {
      ...item,
      recyclable: rule.recyclable,
      biodegradable: rule.biodegradable,
      binColor: rule.binColor,
      disposalTip: rule.disposalTip,
    };
  });
}
