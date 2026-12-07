import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const WEB = "http://127.0.0.1:5173";
const API = "http://127.0.0.1:4000/api";
const OUT_DIR = path.resolve(process.cwd(), "docs/screenshots");
const LOCAL_GLOBAL_CSS_PATH = path.resolve(process.cwd(), "apps/web/src/styles/global.css");
const MODE = process.argv[2] || "all"; // "check-mobile" | "all"

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDevTools(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await sleep(200);
  }
  throw new Error("Timed out waiting for Chrome DevTools");
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        const list = this.listeners.get(msg.method) || [];
        for (const fn of list) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ""}`,
      );
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function launchChrome(port) {
  const userDataDir = `/tmp/tripflow-chrome-${Date.now()}`;
  const proc = spawn(
    "/usr/bin/google-chrome",
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  await waitForDevTools(port);
  const targetsRes = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = await targetsRes.json();
  const page = targets.find((t) => t.type === "page") || targets[0];
  return { proc, wsUrl: page.webSocketDebuggerUrl, userDataDir };
}

async function setViewport(cdp, width, height, mobile = false) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
}

async function goto(cdp, url, waitMs = 2500) {
  await cdp.send("Page.navigate", { url });
  await sleep(waitMs);
}

async function capturePng(cdp, filePath) {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
  });
  await fs.writeFile(filePath, Buffer.from(data, "base64"));
}

async function applyLocalGlobalCss(cdp, cssText) {
  await cdp.eval(`(() => {
    const style = document.querySelector('style[data-vite-dev-id*="global.css"]');
    if (style) {
      style.textContent = ${JSON.stringify(cssText)};
      return true;
    }
    return false;
  })()`);
  await sleep(300);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const localGlobalCss = await fs.readFile(LOCAL_GLOBAL_CSS_PATH, "utf8");
  const port = 9222 + Math.floor(Math.random() * 500);
  const { proc, wsUrl, userDataDir } = await launchChrome(port);
  const cdp = new CDPClient(wsUrl);
  const issues = {};
  let currentLabel = "init";

  const recordIssue = (type, detail) => {
    if (!issues[currentLabel]) issues[currentLabel] = [];
    issues[currentLabel].push({ type, detail });
  };

  try {
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Log.enable");

    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error" || p.type === "warning") {
        const text = (p.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        recordIssue(`console.${p.type}`, text);
      }
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      recordIssue(
        "exception",
        p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "unknown",
      );
    });
    cdp.on("Log.entryAdded", (p) => {
      if (p.entry?.level === "error") {
        recordIssue("log.error", `${p.entry.text} (${p.entry.url || ""})`);
      }
    });
    cdp.on("Network.responseReceived", (p) => {
      if (p.response.status >= 400) {
        recordIssue("http", `${p.response.status} ${p.response.url}`);
      }
    });

    if (MODE === "check-mobile") {
      currentLabel = "community-mobile-before";
      await setViewport(cdp, 390, 844, true);
      await goto(cdp, `${WEB}/community`, 3000);
      const mobileInfo = await cdp.eval(`(() => {
        const btns = [...document.querySelectorAll('button')].filter(b => {
          const text = (b.textContent || '').trim();
          const rect = b.getBoundingClientRect();
          const style = getComputedStyle(b);
          return /write|글쓰기/i.test(text) && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
        });
        return {
          visibleWriteButtons: btns.map(b => ({
            text: b.textContent.trim(),
            className: b.className,
            rect: { x: Math.round(b.getBoundingClientRect().x), y: Math.round(b.getBoundingClientRect().y), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }
          })),
          horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth
        };
      })()`);
      console.log("[MOBILE_BEFORE]", JSON.stringify(mobileInfo, null, 2));
      return;
    }

    // 1. Home (1440x900)
    currentLabel = "home";
    await setViewport(cdp, 1440, 900, false);
    await goto(cdp, `${WEB}/home`, 3000);
    const homeCheck = await cdp.eval(`(() => {
      const lang = document.documentElement.lang;
      const headings = [...document.querySelectorAll('h1,h2,h3')].map(el => el.textContent.trim()).filter(Boolean);
      const bodyText = document.body.innerText;
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      return { lang, headings: headings.slice(0, 20), overflow, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, sampleText: bodyText.slice(0, 800) };
    })()`);
    console.log("[HOME_CHECK]", JSON.stringify(homeCheck, null, 2));
    await capturePng(cdp, path.join(OUT_DIR, "home.png"));

    // 2. Community (1440x900)
    currentLabel = "community";
    await setViewport(cdp, 1440, 900, false);
    await goto(cdp, `${WEB}/community`, 3000);
    await applyLocalGlobalCss(cdp, localGlobalCss);
    const commCheck = await cdp.eval(`(() => {
      const titles = [...document.querySelectorAll('.community-post-feed h2, .community-post-feed h3, article h2, article h3')].map(el => el.textContent.trim()).filter(Boolean);
      const writeBtns = [...document.querySelectorAll('button')].filter(b => {
        const text = (b.textContent || '').trim();
        const rect = b.getBoundingClientRect();
        const style = getComputedStyle(b);
        return /write|글쓰기/i.test(text) && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
      }).length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      return { titles, visibleWriteButtons: writeBtns, overflow, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth };
    })()`);
    console.log("[COMMUNITY_CHECK]", JSON.stringify(commCheck, null, 2));
    await capturePng(cdp, path.join(OUT_DIR, "community.png"));

    // 3. Community mobile (390x844)
    currentLabel = "community-mobile";
    await setViewport(cdp, 390, 844, true);
    await goto(cdp, `${WEB}/community`, 3000);
    await applyLocalGlobalCss(cdp, localGlobalCss);
    const mobileAfter = await cdp.eval(`(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => {
        const text = (b.textContent || '').trim();
        const rect = b.getBoundingClientRect();
        const style = getComputedStyle(b);
        return /write|글쓰기/i.test(text) && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
      });
      return {
        visibleWriteButtons: btns.map(b => ({
          text: b.textContent.trim(),
          className: b.className,
          rect: { x: Math.round(b.getBoundingClientRect().x), y: Math.round(b.getBoundingClientRect().y), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }
        })),
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      };
    })()`);
    console.log("[MOBILE_AFTER]", JSON.stringify(mobileAfter, null, 2));
    await capturePng(cdp, path.join(OUT_DIR, "community-mobile.png"));

    // Register & create optimized trip in browser session (same origin -> httpOnly cookie set)
    currentLabel = "auth-setup";
    await setViewport(cdp, 1440, 900, false);
    const stamp = Date.now();
    const setupResult = await cdp.eval(`(async () => {
      const API = '${API}';
      const stamp = ${stamp};
      const regRes = await fetch(API + '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' },
        credentials: 'include',
        body: JSON.stringify({
          email: 'shot-' + stamp + '@example.com',
          password: 'ShotUser!' + stamp,
          nickname: 'Traveler' + String(stamp).slice(-4)
        })
      });
      const reg = await regRes.json();
      const createRes = await fetch(API + '/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' },
        credentials: 'include',
        body: JSON.stringify({
          title: 'Seoul 2-Day Field Route',
          destination: 'Seoul',
          startDate: '2026-07-20',
          days: 2,
          travelRegion: 'korea',
          tags: ['Seoul', 'City', 'Cafe']
        })
      });
      const created = await createRes.json();
      const tripId = created.trip?.trip?.id || created.trip?.id;
      const stops = [
        { dayNumber: 1, name: 'Shilla Stay Gwanghwamun', categoryKey: 'lodging', address: '71 Sambong-ro, Jongno-gu, Seoul', lat: 37.5724, lng: 126.9815, time: '09:00', stayMinutes: 30 },
        { dayNumber: 1, name: 'Lotte World Tower', categoryKey: 'attraction', address: '300 Olympic-ro, Songpa-gu, Seoul', lat: 37.5125, lng: 127.1025, time: '10:30', stayMinutes: 90 },
        { dayNumber: 1, name: 'Gyeongbokgung Palace', categoryKey: 'attraction', address: '161 Sajik-ro, Jongno-gu, Seoul', lat: 37.5796, lng: 126.977, time: '13:00', stayMinutes: 90 },
        { dayNumber: 1, name: 'N Seoul Tower', categoryKey: 'view', address: '105 Namsangongwon-gil, Yongsan-gu, Seoul', lat: 37.5512, lng: 126.9882, time: '15:30', stayMinutes: 60 },
        { dayNumber: 1, name: 'Seongsu Cafe Street', categoryKey: 'cafe', address: 'Yeonmujang-gil, Seongdong-gu, Seoul', lat: 37.5446, lng: 127.056, time: '17:30', stayMinutes: 60 },
        { dayNumber: 2, name: 'Hongdae Street', categoryKey: 'shopping', address: 'Mapo-gu, Seoul', lat: 37.5563, lng: 126.9237, time: '10:00', stayMinutes: 90 },
        { dayNumber: 2, name: 'COEX Mall', categoryKey: 'shopping', address: '513 Yeongdong-daero, Gangnam-gu, Seoul', lat: 37.5116, lng: 127.0595, time: '12:30', stayMinutes: 90 },
        { dayNumber: 2, name: 'Yeouido Hangang Park', categoryKey: 'activity', address: '330 Yeouidong-ro, Yeongdeungpo-gu, Seoul', lat: 37.5284, lng: 126.9343, time: '15:00', stayMinutes: 60 },
        { dayNumber: 2, name: 'Bukchon Hanok Village', categoryKey: 'attraction', address: 'Gyedong-gil, Jongno-gu, Seoul', lat: 37.5826, lng: 126.983, time: '17:00', stayMinutes: 60 }
      ];
      for (const s of stops) {
        await fetch(API + '/trips/' + tripId + '/stops', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' },
          credentials: 'include',
          body: JSON.stringify(s)
        });
      }
      await fetch(API + '/trips/' + tripId + '/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' },
        credentials: 'include',
        body: JSON.stringify({ selectedDayNumber: 1 })
      });
      return { userEmail: reg.user?.email, tripId };
    })()`);
    console.log("[AUTH_SETUP]", JSON.stringify(setupResult));

    // 4. Planner (1440x1150 so the full SchematicRouteMap is clearly visible)
    currentLabel = "planner";
    await setViewport(cdp, 1440, 1150, false);
    await goto(cdp, `${WEB}/planner?tripId=${setupResult.tripId}`, 3500);
    await applyLocalGlobalCss(cdp, localGlobalCss);
    await cdp.eval("window.scrollTo(0, 260)");
    await sleep(300);
    const plannerCheck = await cdp.eval(`(() => {
      const svgCount = document.querySelectorAll('svg').length;
      const schematic = document.querySelector('.schematic-map, [class*="schematic"], [aria-label*="map" i], [aria-label*="schematic" i]');
      const text = document.body.innerText;
      return {
        hasSchematicClass: Boolean(schematic),
        schematicClassName: schematic ? schematic.className : null,
        svgCount,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        sampleText: text.slice(0, 700)
      };
    })()`);
    console.log("[PLANNER_CHECK]", JSON.stringify(plannerCheck, null, 2));
    await capturePng(cdp, path.join(OUT_DIR, "planner.png"));

    // 5. Extractor (1440x900) - run extraction via UI form so unverified candidates render
    currentLabel = "extractor";
    await goto(cdp, `${WEB}/place-extraction`, 2500);
    // Fill YouTube URL and submit via React input value setter
    await cdp.eval(`(() => {
      const input = document.querySelector('input[type="url"]');
      if (input) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'https://www.youtube.com/watch?v=0nTO4zSEpOs');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const btn = document.querySelector('form button[type="submit"]');
      if (btn) btn.click();
    })()`);
    // Wait until results or feedback appear (up to 25s)
    for (let i = 0; i < 25; i += 1) {
      await sleep(1000);
      const done = await cdp.eval(`(() => {
        const btn = document.querySelector('form button[type="submit"]');
        const hasItems = document.querySelectorAll('.lab-stop-list:not(.lab-stop-list--example) .lab-stop-item').length > 0;
        const hasFeedback = Boolean(document.querySelector('.form-feedback'));
        return (!btn?.disabled) && (hasItems || hasFeedback);
      })()`);
      if (done) break;
    }
    await sleep(500);
    const extractorCheck = await cdp.eval(`(() => {
      const feedback = [...document.querySelectorAll('.form-feedback')].map(e => ({ cls: e.className, text: e.textContent.trim() }));
      const items = [...document.querySelectorAll('.lab-stop-list:not(.lab-stop-list--example) .lab-stop-item')].map(li => {
        const btn = li.querySelector('button');
        return {
          text: li.innerText.replace(/\\s+/g, ' ').trim(),
          buttonText: btn ? btn.textContent.trim() : null,
          buttonDisabled: btn ? btn.disabled : null
        };
      });
      return {
        feedback,
        itemCount: items.length,
        items: items.slice(0, 6),
        overflow: document.documentElement.scrollWidth > window.innerWidth
      };
    })()`);
    console.log("[EXTRACTOR_CHECK]", JSON.stringify(extractorCheck, null, 2));
    await capturePng(cdp, path.join(OUT_DIR, "extractor.png"));

    console.log("[ISSUES]", JSON.stringify(issues, null, 2));
  } finally {
    cdp.close();
    proc.kill("SIGTERM");
    await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
