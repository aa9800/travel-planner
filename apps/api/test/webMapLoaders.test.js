import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webLibDir = join(here, "..", "..", "web", "src", "lib");

let moduleCounter = 0;

async function loadFreshMapModule(fileName) {
  const source = readFileSync(join(webLibDir, fileName), "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const patched = transpiled
    .replace(
      /import\s*\{\s*translate\s*\}\s*from\s*["']@\/i18n\/LanguageProvider["'];?/,
      "const translate = (key) => key;",
    )
    .replace(
      /import\s*\{\s*inferPlaceCategory\s*\}\s*from\s*["']\.\/placeCategories["'];?/,
      'const inferPlaceCategory = () => "activity";',
    )
    .replace(/import\.meta\.env\.VITE_GOOGLE_MAPS_API_KEY/g, "globalThis.__TEST_MAP_ENV__.VITE_GOOGLE_MAPS_API_KEY")
    .replace(/import\.meta\.env\.VITE_KAKAO_MAP_JS_KEY/g, "globalThis.__TEST_MAP_ENV__.VITE_KAKAO_MAP_JS_KEY")
    .concat(`\n// instance=${++moduleCounter}`);

  const dataUrl = `data:text/javascript;base64,${Buffer.from(patched, "utf8").toString("base64")}`;
  return import(dataUrl);
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

function createMockDom() {
  const scripts = [];
  const timers = new Map();
  let nextTimerId = 1;

  const fakeWindow = {
    google: undefined,
    kakao: undefined,
    setTimeout(fn) {
      const id = nextTimerId++;
      timers.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };

  const fakeDocument = {
    head: {
      appendChild(el) {
        scripts.push(el);
        return el;
      },
    },
    createElement(tag) {
      const listeners = new Map();
      const element = {
        tagName: String(tag).toUpperCase(),
        src: "",
        async: false,
        defer: false,
        dataset: {},
        addEventListener(type, handler, options) {
          const list = listeners.get(type) ?? [];
          list.push({ handler, once: Boolean(options?.once) });
          listeners.set(type, list);
        },
        removeEventListener(type, handler) {
          const list = listeners.get(type) ?? [];
          listeners.set(
            type,
            list.filter((entry) => entry.handler !== handler),
          );
        },
        dispatch(type) {
          const list = [...(listeners.get(type) ?? [])];
          for (const entry of list) {
            if (entry.once) {
              element.removeEventListener(type, entry.handler);
            }
            entry.handler();
          }
        },
        remove() {
          const index = scripts.indexOf(element);
          if (index >= 0) {
            scripts.splice(index, 1);
          }
        },
      };
      return element;
    },
    querySelector(selector) {
      if (selector.includes("data-google-maps-loader")) {
        return scripts.find((el) => el.dataset.googleMapsLoader === "true") ?? null;
      }
      if (selector.includes("data-kakao-maps-loader")) {
        return scripts.find((el) => el.dataset.kakaoMapsLoader === "true") ?? null;
      }
      return null;
    },
  };

  return {
    scripts,
    fakeWindow,
    fakeDocument,
    fireAllTimers() {
      const entries = [...timers.entries()];
      timers.clear();
      for (const [, fn] of entries) {
        fn();
      }
    },
  };
}

async function withMockDom(run) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevEnv = globalThis.__TEST_MAP_ENV__;
  const dom = createMockDom();
  globalThis.window = dom.fakeWindow;
  globalThis.document = dom.fakeDocument;
  globalThis.__TEST_MAP_ENV__ = {
    VITE_GOOGLE_MAPS_API_KEY: "test-google-key",
    VITE_KAKAO_MAP_JS_KEY: "test-kakao-key",
  };
  try {
    await run(dom);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.__TEST_MAP_ENV__ = prevEnv;
  }
}

test("map loaders F7: timed-out Google importLibrary resolution cannot mutate global Map on retry", async () => {
  await withMockDom(async (dom) => {
    const { loadGoogleMaps } = await loadFreshMapModule("googleMaps.ts");

    class StaleMap {}
    class FreshMap {}
    class FreshLatLng {}
    class FreshPlacesService {}

    const firstMapsLib = createDeferred();
    const sharedMaps = {
      LatLng: FreshLatLng,
      places: { PlacesService: FreshPlacesService },
      importLibrary(name) {
        if (name === "maps") return firstMapsLib.promise;
        return Promise.resolve({});
      },
    };

    dom.fakeWindow.google = { maps: sharedMaps };

    // Attempt 1 starts and enters importLibrary("maps")
    const p1 = loadGoogleMaps();
    assert.equal(dom.scripts.length, 1);
    dom.scripts[0].dispatch("load");
    await flushMicrotasks();

    // Attempt 1 times out
    dom.fireAllTimers();
    await assert.rejects(p1, /map\.google\.timeout/);

    // Attempt 2 starts while Attempt 1's importLibrary("maps") is still pending
    const secondMapsLib = createDeferred();
    sharedMaps.importLibrary = (name) => {
      if (name === "maps") return secondMapsLib.promise;
      return Promise.resolve({});
    };

    const p2 = loadGoogleMaps();
    assert.equal(dom.scripts.length, 1);
    dom.scripts[0].dispatch("load");
    await flushMicrotasks();

    // Late resolution of Attempt 1 must be ignored and must not assign StaleMap
    firstMapsLib.resolve({ Map: StaleMap });
    await flushMicrotasks();
    assert.equal(
      dom.fakeWindow.google.maps.Map,
      undefined,
      "stale timed-out importLibrary must not mutate window.google.maps.Map",
    );

    // Attempt 2 resolves cleanly with FreshMap
    secondMapsLib.resolve({ Map: FreshMap });
    const loaded = await p2;
    assert.equal(loaded.maps.Map, FreshMap);
  });
});

test("map loaders F8: Google loader rejects incomplete SDK (missing LatLng or Places) without caching failure", async () => {
  await withMockDom(async (dom) => {
    const { loadGoogleMaps } = await loadFreshMapModule("googleMaps.ts");

    class MapCtor {}
    class LatLngCtor {}
    class PlacesServiceCtor {}

    // 1) Map only, missing LatLng & places
    dom.fakeWindow.google = undefined;
    const pMissing = loadGoogleMaps();
    dom.fakeWindow.google = {
      maps: {
        Map: MapCtor,
      },
    };
    dom.scripts[0].dispatch("load");
    await assert.rejects(pMissing, /map\.google\.script/);

    // 2) Map + LatLng + empty places object (no Places constructors)
    dom.fakeWindow.google = undefined;
    const pEmptyPlaces = loadGoogleMaps();
    dom.fakeWindow.google = {
      maps: {
        Map: MapCtor,
        LatLng: LatLngCtor,
        places: {},
      },
    };
    dom.scripts[0].dispatch("load");
    await assert.rejects(pEmptyPlaces, /map\.google\.script/);

    // 3) Retry with full constructors succeeds (previous failures were not cached)
    dom.fakeWindow.google = {
      maps: {
        Map: MapCtor,
        LatLng: LatLngCtor,
        places: { PlacesService: PlacesServiceCtor },
      },
    };
    const loaded = await loadGoogleMaps();
    assert.equal(loaded.maps.Map, MapCtor);
    assert.equal(loaded.maps.LatLng, LatLngCtor);
  });
});

test("map loaders F8: Kakao loader requires Map, LatLng, and services.Places constructor before caching", async () => {
  await withMockDom(async (dom) => {
    const { loadKakaoMaps } = await loadFreshMapModule("kakaoMaps.ts");

    class KakaoMap {}
    class KakaoLatLng {}
    class KakaoPlaces {}

    // services object exists but services.Places constructor is missing
    dom.fakeWindow.kakao = undefined;
    const pIncomplete = loadKakaoMaps();
    dom.fakeWindow.kakao = {
      maps: {
        load(cb) {
          cb();
        },
        Map: KakaoMap,
        LatLng: KakaoLatLng,
        services: {},
      },
    };
    dom.scripts[0].dispatch("load");
    await assert.rejects(pIncomplete, /map\.kakao\.script/);

    // Retry with services.Places constructor succeeds
    dom.fakeWindow.kakao = {
      maps: {
        load(cb) {
          cb();
        },
        Map: KakaoMap,
        LatLng: KakaoLatLng,
        services: { Places: KakaoPlaces },
      },
    };

    const loaded = await loadKakaoMaps();
    assert.equal(loaded.maps.services.Places, KakaoPlaces);
  });
});

test("map loaders F7: timed-out Kakao maps.load callback cannot settle or poison retry attempt", async () => {
  await withMockDom(async (dom) => {
    const { loadKakaoMaps } = await loadFreshMapModule("kakaoMaps.ts");

    class KakaoMap {}
    class KakaoLatLng {}
    class KakaoPlaces {}

    let cb1 = null;
    let cb2 = null;

    dom.fakeWindow.kakao = undefined;
    const p1 = loadKakaoMaps();
    dom.fakeWindow.kakao = {
      maps: {
        load(cb) {
          cb1 = cb;
        },
      },
    };
    dom.scripts[0].dispatch("load");
    assert.equal(typeof cb1, "function");

    dom.fireAllTimers();
    await assert.rejects(p1, /map\.kakao\.timeout/);

    dom.fakeWindow.kakao = undefined;
    const p2 = loadKakaoMaps();
    dom.fakeWindow.kakao = {
      maps: {
        load(cb) {
          cb2 = cb;
        },
      },
    };
    dom.scripts[0].dispatch("load");
    assert.equal(typeof cb2, "function");

    // Late cb1 fires while Attempt 2 still lacks Map/LatLng/Places: must NOT fail p2
    let p2Settled = false;
    p2.then(
      () => {
        p2Settled = true;
      },
      () => {
        p2Settled = true;
      },
    );
    cb1();
    await flushMicrotasks();
    assert.equal(p2Settled, false, "stale Kakao load callback must be ignored");

    // Now Attempt 2 finishes loading constructors and invokes cb2
    dom.fakeWindow.kakao.maps.Map = KakaoMap;
    dom.fakeWindow.kakao.maps.LatLng = KakaoLatLng;
    dom.fakeWindow.kakao.maps.services = { Places: KakaoPlaces };
    cb2();
    const loaded = await p2;
    assert.equal(loaded.maps.Map, KakaoMap);
  });
});

test("map loaders G5: Google loader requires places.PlacesService constructor before resolving ready", async () => {
  await withMockDom(async (dom) => {
    const { loadGoogleMaps } = await loadFreshMapModule("googleMaps.ts");

    class MapCtor {}
    class LatLngCtor {}
    class AutocompleteServiceCtor {}
    class PlacesServiceCtor {}

    // places has only AutocompleteService, missing PlacesService required by createPlacesService
    dom.fakeWindow.google = undefined;
    const pMissingPlacesService = loadGoogleMaps();
    dom.fakeWindow.google = {
      maps: {
        Map: MapCtor,
        LatLng: LatLngCtor,
        places: {
          AutocompleteService: AutocompleteServiceCtor,
        },
      },
    };
    dom.scripts[0].dispatch("load");
    await assert.rejects(pMissingPlacesService, /map\.google\.script/);

    // Also reject fast-path when PlacesService is missing
    const pFastPathMissing = loadGoogleMaps();
    dom.scripts[0].dispatch("load");
    await assert.rejects(pFastPathMissing, /map\.google\.script/);

    // Once PlacesService is present, loadGoogleMaps succeeds
    dom.fakeWindow.google.maps.places.PlacesService = PlacesServiceCtor;
    const loaded = await loadGoogleMaps();
    assert.equal(loaded.maps.places.PlacesService, PlacesServiceCtor);
  });
});
