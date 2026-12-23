import assert from "node:assert/strict";
import { test } from "node:test";
import { inferPlaceCategory } from "./inferPlaceCategory.ts";

test("the provider's category wins over words in the name", () => {
  assert.equal(inferPlaceCategory({ categoryGroupCode: "AD5", title: "신라스테이 역삼" }), "lodging");
  assert.equal(inferPlaceCategory({ categoryGroupCode: "AT4", title: "카페거리 전망대" }), "attraction");
  assert.equal(inferPlaceCategory({ types: ["lodging", "restaurant"], title: "Station Hotel" }), "lodging");
  assert.equal(inferPlaceCategory({ categoryName: "여행 > 공원 > 도시근린공원", title: "한식문화공원" }), "attraction");
  assert.equal(inferPlaceCategory({ types: ["cafe", "food", "store"] }), "cafe");
});

test("역 means a station only at the end of a word", () => {
  assert.equal(inferPlaceCategory({ title: "대한민국역사박물관" }), "attraction");
  assert.equal(inferPlaceCategory({ title: "서울역" }), "transport");
  assert.equal(inferPlaceCategory({ title: "강남역 2호선" }), "transport");
});
