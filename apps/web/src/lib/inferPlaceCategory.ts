import type { PlaceCategoryKey } from "@travel/shared";

function includesAny(value: string, keywords: string[]) {
  return keywords.some((keyword) => value.includes(keyword));
}

const KAKAO_GROUP_CATEGORIES: Partial<Record<string, PlaceCategoryKey>> = {
  FD6: "restaurant",
  CE7: "cafe",
  SW8: "transport",
  AD5: "lodging",
  MT1: "shopping",
  AT4: "attraction",
};

const GOOGLE_TYPE_CATEGORIES: ReadonlyArray<[PlaceCategoryKey, readonly string[]]> = [
  ["lodging", ["lodging", "hotel"]],
  ["restaurant", ["restaurant", "meal_takeaway", "meal_delivery", "bar"]],
  ["cafe", ["cafe", "bakery"]],
  ["transport", ["subway_station", "train_station", "bus_station", "airport", "transit_station"]],
  ["attraction", ["tourist_attraction", "museum", "park", "aquarium", "zoo", "art_gallery"]],
  // Generic types that cafes and shops carry too, so they come last.
  ["restaurant", ["food"]],
  ["shopping", ["shopping_mall", "department_store", "store", "clothing_store"]],
];

function categoryFromText(text: string): PlaceCategoryKey | null {
  if (includesAny(text, ["음식", "맛집", "식당", "한식", "일식", "중식", "양식", "분식", "고기", "레스토랑", "restaurant", "food"])) {
    return "restaurant";
  }

  if (includesAny(text, ["카페", "커피", "디저트", "베이커리", "cafe", "coffee", "bakery", "dessert"])) {
    return "cafe";
  }

  // "역" counts only at the end of a word: 서울역 is a station, 역삼 and 역사박물관 are not.
  if (
    /[가-힣]역(?=\s|$)/.test(text) ||
    includesAny(text, ["지하철", "터미널", "공항", "정류장", "교통", "station", "airport", "terminal"])
  ) {
    return "transport";
  }

  if (includesAny(text, ["숙소", "호텔", "펜션", "리조트", "게스트하우스", "lodging", "hotel", "resort"])) {
    return "lodging";
  }

  if (includesAny(text, ["쇼핑", "백화점", "마트", "시장", "상점", "몰", "shopping", "market", "store"])) {
    return "shopping";
  }

  if (includesAny(text, ["관광", "명소", "박물관", "공원", "전시", "미술관", "tourist", "museum", "park", "gallery"])) {
    return "attraction";
  }

  if (includesAny(text, ["전망", "뷰", "해변", "바다", "산책", "view", "beach", "observatory"])) {
    return "view";
  }

  return null;
}

export function inferPlaceCategory(input: {
  provider?: string;
  categoryName?: string;
  categoryGroupCode?: string;
  types?: string[];
  title?: string;
  description?: string;
}): PlaceCategoryKey {
  const categoryGroupCode = String(input.categoryGroupCode ?? "").toUpperCase();
  const types = (input.types ?? []).map((type) => type.toLowerCase());

  // What the provider says about the place comes first; words in its name are only a guess.
  const groupCategory = KAKAO_GROUP_CATEGORIES[categoryGroupCode];
  if (groupCategory) return groupCategory;

  for (const [category, typeNames] of GOOGLE_TYPE_CATEGORIES) {
    if (types.some((type) => typeNames.includes(type))) return category;
  }

  const guess = (...words: Array<string | undefined>) => categoryFromText(words.filter(Boolean).join(" ").toLowerCase());
  return guess(input.categoryName) ?? guess(input.title, input.description, ...types) ?? "activity";
}
