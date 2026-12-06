import type { TravelRegion } from "@travel/shared";
import { translate } from "@/i18n/LanguageProvider";

export const travelRegionOptions: Array<{
  value: TravelRegion;
  label: string;
  description: string;
}> = [
  {
    value: "korea",
    get label() {
      return translate("region.korea.label");
    },
    get description() {
      return translate("region.korea.description");
    },
  },
  {
    value: "japan",
    get label() {
      return translate("region.japan.label");
    },
    get description() {
      return translate("region.japan.description");
    },
  },
  {
    value: "southeast_asia",
    get label() {
      return translate("region.southeast_asia.label");
    },
    get description() {
      return translate("region.southeast_asia.description");
    },
  },
  {
    value: "europe",
    get label() {
      return translate("region.europe.label");
    },
    get description() {
      return translate("region.europe.description");
    },
  },
  {
    value: "america",
    get label() {
      return translate("region.america.label");
    },
    get description() {
      return translate("region.america.description");
    },
  },
  {
    value: "greater_china",
    get label() {
      return translate("region.greater_china.label");
    },
    get description() {
      return translate("region.greater_china.description");
    },
  },
  {
    value: "oceania",
    get label() {
      return translate("region.oceania.label");
    },
    get description() {
      return translate("region.oceania.description");
    },
  },
];

export function getMapProvider(region: TravelRegion | undefined) {
  return region === "korea" || !region ? "kakao" : "google";
}

export function getTravelRegionLabel(region: TravelRegion | undefined) {
  return (
    travelRegionOptions.find((option) => option.value === region)?.label ?? translate("region.korea.label")
  );
}
