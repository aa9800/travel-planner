import { translate } from "@/i18n/LanguageProvider";
import type { PlaceCategoryKey } from "@travel/shared";

export const placeCategoryLabels: Record<PlaceCategoryKey, string> = {
  get restaurant() {
    return translate("category.restaurant");
  },
  get cafe() {
    return translate("category.cafe");
  },
  get attraction() {
    return translate("category.attraction");
  },
  get shopping() {
    return translate("category.shopping");
  },
  get transport() {
    return translate("category.transport");
  },
  get lodging() {
    return translate("category.lodging");
  },
  get activity() {
    return translate("category.activity");
  },
  get view() {
    return translate("category.view");
  },
};

export const editablePlaceCategories: PlaceCategoryKey[] = [
  "restaurant",
  "cafe",
  "attraction",
  "shopping",
  "transport",
  "lodging",
  "activity",
  "view",
];

export function normalizePlaceCategoryKey(value: string | undefined | null): PlaceCategoryKey {
  return editablePlaceCategories.includes(value as PlaceCategoryKey)
    ? (value as PlaceCategoryKey)
    : "activity";
}

export { inferPlaceCategory } from "./inferPlaceCategory.ts";
