import type { DisposalLocation, MaterialRule } from "@/types";
import locationsJson from "./locations.json";

export type DisposalLocationSeed = Omit<DisposalLocation, "id"> & {
  accepted_categories: DisposalLocation["acceptedCategories"];
  opening_hours: string;
  last_verified: string;
};

// Placeholder coordinates — replace with verified coordinates for your city or campus.
export const LOCATIONS_SEED = locationsJson as DisposalLocationSeed[];

export const MATERIAL_RULES_SEED: MaterialRule[] = [
  {
    category: "plastic",
    recyclable: true,
    biodegradable: false,
    binColor: "Blue",
    disposalTip:
      "Rinse containers and remove caps before placing in the blue recycling bin.",
  },
  {
    category: "paper",
    recyclable: true,
    biodegradable: true,
    binColor: "Blue",
    disposalTip:
      "Keep paper clean and dry, and flatten cardboard boxes before recycling.",
  },
  {
    category: "metal",
    recyclable: true,
    biodegradable: false,
    binColor: "Blue",
    disposalTip: "Rinse cans and tins before recycling; watch for sharp edges.",
  },
  {
    category: "glass",
    recyclable: true,
    biodegradable: false,
    binColor: "Green",
    disposalTip:
      "Rinse bottles and jars, remove lids, and do not mix in ceramics.",
  },
  {
    category: "biodegradable",
    recyclable: false,
    biodegradable: true,
    binColor: "Brown",
    disposalTip:
      "Place food scraps and yard waste in the compost or organics bin.",
  },
  {
    category: "electronic",
    recyclable: true,
    biodegradable: false,
    binColor: "Purple (E-Waste)",
    disposalTip:
      "Take to a certified e-waste drop-off point; never place in household bins.",
  },
  {
    category: "hazardous",
    recyclable: false,
    biodegradable: false,
    binColor: "Red (Special Drop-Off)",
    disposalTip:
      "Special drop-off only at a hazardous waste facility; keep in original container.",
  },
];
