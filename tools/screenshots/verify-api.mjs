const API = "http://127.0.0.1:4000/api";

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function sumDayDistance(stops) {
  let total = 0;
  for (let i = 1; i < stops.length; i += 1) {
    total += haversineKm(stops[i - 1], stops[i]);
  }
  return Number(total.toFixed(2));
}

async function apiFetch(path, { method = "GET", body, cookie, lang = "en" } = {}) {
  const headers = { "Accept-Language": lang };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (cookie) {
    headers.Cookie = cookie;
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get("set-cookie");
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, setCookie };
}

async function main() {
  const stamp = Date.now();
  const email = `verify-${stamp}@example.com`;
  const password = `VerifyPass!${stamp}`;
  const nickname = `Verifier${String(stamp).slice(-4)}`;

  // 1. Register test user
  const reg = await apiFetch("/auth/register", {
    method: "POST",
    body: { email, password, nickname },
  });
  console.log("[REGISTER]", reg.status, reg.json?.user?.email, reg.json?.user?.role);
  if (reg.status !== 201 || !reg.setCookie) {
    throw new Error(`Register failed: ${JSON.stringify(reg.json)}`);
  }
  const cookie = reg.setCookie.split(";")[0];

  // 2. Create 2-day Seoul trip
  const created = await apiFetch("/trips", {
    method: "POST",
    cookie,
    body: {
      title: "Seoul 2-Day Verification Route",
      destination: "Seoul",
      startDate: "2026-07-20",
      days: 2,
      travelRegion: "korea",
      tags: ["Seoul", "City", "Cafe"],
    },
  });
  const tripId = created.json?.trip?.trip?.id ?? created.json?.trip?.id;
  console.log("[CREATE_TRIP]", created.status, tripId);

  const stopsToAdd = [
    // Day 1: Lodging first, then zig-zag
    {
      dayNumber: 1,
      name: "Shilla Stay Gwanghwamun",
      categoryKey: "lodging",
      address: "71 Sambong-ro, Jongno-gu, Seoul",
      lat: 37.5724,
      lng: 126.9815,
      time: "09:00",
      stayMinutes: 30,
    },
    {
      dayNumber: 1,
      name: "Lotte World Tower",
      categoryKey: "attraction",
      address: "300 Olympic-ro, Songpa-gu, Seoul",
      lat: 37.5125,
      lng: 127.1025,
      time: "10:30",
      stayMinutes: 90,
    },
    {
      dayNumber: 1,
      name: "Gyeongbokgung Palace",
      categoryKey: "attraction",
      address: "161 Sajik-ro, Jongno-gu, Seoul",
      lat: 37.5796,
      lng: 126.977,
      time: "13:00",
      stayMinutes: 90,
    },
    {
      dayNumber: 1,
      name: "N Seoul Tower",
      categoryKey: "view",
      address: "105 Namsangongwon-gil, Yongsan-gu, Seoul",
      lat: 37.5512,
      lng: 126.9882,
      time: "15:30",
      stayMinutes: 60,
    },
    {
      dayNumber: 1,
      name: "Seongsu Cafe Street",
      categoryKey: "cafe",
      address: "Yeonmujang-gil, Seongdong-gu, Seoul",
      lat: 37.5446,
      lng: 127.056,
      time: "17:30",
      stayMinutes: 60,
    },
    // Day 2: Zig-zag
    {
      dayNumber: 2,
      name: "Hongdae Street",
      categoryKey: "shopping",
      address: "Mapo-gu, Seoul",
      lat: 37.5563,
      lng: 126.9237,
      time: "10:00",
      stayMinutes: 90,
    },
    {
      dayNumber: 2,
      name: "COEX Mall",
      categoryKey: "shopping",
      address: "513 Yeongdong-daero, Gangnam-gu, Seoul",
      lat: 37.5116,
      lng: 127.0595,
      time: "12:30",
      stayMinutes: 90,
    },
    {
      dayNumber: 2,
      name: "Yeouido Hangang Park",
      categoryKey: "activity",
      address: "330 Yeouidong-ro, Yeongdeungpo-gu, Seoul",
      lat: 37.5284,
      lng: 126.9343,
      time: "15:00",
      stayMinutes: 60,
    },
    {
      dayNumber: 2,
      name: "Bukchon Hanok Village",
      categoryKey: "attraction",
      address: "Gyedong-gil, Jongno-gu, Seoul",
      lat: 37.5826,
      lng: 126.983,
      time: "17:00",
      stayMinutes: 60,
    },
  ];

  for (const stop of stopsToAdd) {
    const added = await apiFetch(`/trips/${tripId}/stops`, {
      method: "POST",
      cookie,
      body: stop,
    });
    if (added.status !== 201) {
      throw new Error(`Add stop failed: ${stop.name} -> ${JSON.stringify(added.json)}`);
    }
  }

  // Fetch before optimize (day 1 & day 2)
  const beforeDay1 = await apiFetch(`/trips/${tripId}?day=1`, { cookie });
  const beforeDay2 = await apiFetch(`/trips/${tripId}?day=2`, { cookie });
  const beforeSummary = {
    storedTotalDistanceKm: beforeDay1.json.summary?.totalDistanceKm ?? null,
    summary: beforeDay1.json.summary ?? null,
    day1Stops: beforeDay1.json.stops.map((s) => `${s.name}(${s.categoryKey})`),
    day2Stops: beforeDay2.json.stops.map((s) => `${s.name}(${s.categoryKey})`),
    day1HaversineKm: sumDayDistance(beforeDay1.json.stops),
    day2HaversineKm: sumDayDistance(beforeDay2.json.stops),
    totalHaversineKm: Number((sumDayDistance(beforeDay1.json.stops) + sumDayDistance(beforeDay2.json.stops)).toFixed(2)),
  };
  console.log("[BEFORE_OPTIMIZE]", JSON.stringify(beforeSummary, null, 2));

  // Call optimize
  const opt = await apiFetch(`/trips/${tripId}/optimize`, {
    method: "POST",
    cookie,
    body: { selectedDayNumber: 1 },
  });
  console.log("[OPTIMIZE_STATUS]", opt.status, opt.json?.message);

  const afterDay1 = await apiFetch(`/trips/${tripId}?day=1`, { cookie });
  const afterDay2 = await apiFetch(`/trips/${tripId}?day=2`, { cookie });
  const afterSummary = {
    storedTotalDistanceKm: afterDay1.json.summary?.totalDistanceKm ?? null,
    summary: afterDay1.json.summary ?? null,
    day1Stops: afterDay1.json.stops.map((s) => `${s.name}(${s.categoryKey}, leg=${s.distanceKm}km)`),
    day2Stops: afterDay2.json.stops.map((s) => `${s.name}(${s.categoryKey}, leg=${s.distanceKm}km)`),
    day1HaversineKm: sumDayDistance(afterDay1.json.stops),
    day2HaversineKm: sumDayDistance(afterDay2.json.stops),
    totalHaversineKm: Number((sumDayDistance(afterDay1.json.stops) + sumDayDistance(afterDay2.json.stops)).toFixed(2)),
  };
  console.log("[AFTER_OPTIMIZE]", JSON.stringify(afterSummary, null, 2));

  // 3. Test place extraction with a real public travel YouTube video
  const extract = await apiFetch("/place-extraction/extract", {
    method: "POST",
    cookie,
    body: {
      youtubeUrl: "https://www.youtube.com/watch?v=0nTO4zSEpOs",
      travelRegion: "korea",
    },
  });
  console.log("[EXTRACT_STATUS]", extract.status);
  console.log("[EXTRACT_RESPONSE]", JSON.stringify(extract.json, null, 2).slice(0, 1500));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
