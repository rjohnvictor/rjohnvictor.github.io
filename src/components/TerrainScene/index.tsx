'use client';

/**
 * TerrainScene — Digitized 3D mountain terrain
 *
 * Architecture (back → front):
 *   1. Sky sphere    — gradient shader: day / sunset / night + stars
 *   2. Sun / Moon    — sphere mesh on real-clock celestial arc
 *   3. Terrain mesh  — displaced PlaneGeometry, neon shader + UV grid lines
 *   4. Grid floor    — perspective neon wireframe grid
 *   5. Path line     — glowing river-valley trail
 *   6. Flag          — pole + animated cloth flag at summit
 *   7. Clouds        — canvas sprites, scroll-boosted drift
 *   8. Rain drops    — LineSegments, driven by live weather
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/* ─── Scene config ────────────────────────────────────────── */

interface SceneConfig {
    neonPeak: number;
    neonMid: number;
    baseLow: number;
    gridColor: number;
    pathColor: number;
    flagColor: number;
    cloudColor: [number, number, number];
    cloudOpacity: number;
    lightning: boolean;
    ambientColor: number;
    ambientIntensity: number;
    sunColor: number;
    sunIntensity: number;
    fogColor: number;
    fogNear: number;
    fogFar: number;
}

const SCENE: SceneConfig = {
    neonPeak: 0x00d4ff,
    neonMid: 0x114488,
    baseLow: 0x010810,
    gridColor: 0x003366,
    pathColor: 0x00aaff,
    flagColor: 0x00d4ff,
    cloudColor: [0.7, 0.85, 1.0],
    cloudOpacity: 0.22,
    lightning: false,
    ambientColor: 0x224466,
    ambientIntensity: 0.55,
    sunColor: 0xfff0cc,
    sunIntensity: 1.2,
    fogColor: 0x010810,
    fogNear: 32,
    fogFar: 85,
};

/* ─── Sky shaders ─────────────────────────────────────────── */

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uSunHeight;  // -1..1 sin of solar arc — used for stars
  uniform float uSunPhase;   // 0=sunrise  0.25=noon  0.5=sunset  0.75=midnight
  uniform float uTime;
  uniform float uMorning;    // 0=evening theme → 1=morning theme (eased)
  varying vec3  vDir;

  float hash(vec3 p) {
    p = fract(p * vec3(234.34, 435.34, 238.34));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    // Day / night split
    float isDay = step(uSunPhase, 0.4999);
    // dayP: 0=sunrise → 0.5=noon → 1.0=sunset (only meaningful when isDay)
    float dayP  = clamp(uSunPhase * 2.0, 0.0, 1.0);

    // Golden-hour band: peaks at dawn (dayP≈0) and dusk (dayP≈1)
    float goldenRise = 1.0 - smoothstep(0.0, 0.32, dayP);   // fades by mid-morning
    float goldenSet  = smoothstep(0.68, 1.0,  dayP);         // builds toward dusk
    float golden     = max(goldenRise, goldenSet);            // 0 at noon, 1 at dusk/dawn

    // Night depth: 0=just turned night, peaks at midnight, 0=pre-dawn
    float nightP    = clamp((uSunPhase - 0.5) * 2.0, 0.0, 1.0);
    float deepNight = smoothstep(0.0, 0.35, nightP) * (1.0 - smoothstep(0.65, 1.0, nightP));

    // ── Color palette ──────────────────────────────────────────
    // Dawn (just-after-sunrise): purple zenith + vivid orange horizon
    vec3 dawn_z  = vec3(0.10, 0.06, 0.32);  vec3 dawn_h  = vec3(0.98, 0.42, 0.08);
    // Midday: clear deep blue zenith + pale haze horizon
    vec3 noon_z  = vec3(0.04, 0.18, 0.70);  vec3 noon_h  = vec3(0.35, 0.62, 0.92);
    // Dusk (pre-sunset): deeper purple + red-orange horizon
    vec3 dusk_z  = vec3(0.08, 0.04, 0.22);  vec3 dusk_h  = vec3(0.94, 0.26, 0.05);
    // Twilight (just after sunset / just before sunrise): dark indigo
    vec3 twil_z  = vec3(0.02, 0.01, 0.09);  vec3 twil_h  = vec3(0.06, 0.02, 0.18);
    // Deep night: near-black with slight blue
    vec3 night_z = vec3(0.005, 0.005, 0.022); vec3 night_h = vec3(0.010, 0.008, 0.040);

    vec3 zenith, horizon;
    if (isDay > 0.5) {
      // Blend dawn ↔ dusk within the golden zone depending on which side we're on
      // goldenSet / golden → 0 on morning side, 1 on evening side
      float duskSide  = goldenSet / max(golden, 0.001);
      vec3 golden_z = mix(dawn_z, dusk_z, duskSide);
      vec3 golden_h = mix(dawn_h, dusk_h, duskSide);
      zenith  = mix(noon_z, golden_z, golden);
      horizon = mix(noon_h, golden_h, golden);
    } else {
      // Night: twilight → deep night → twilight again near pre-dawn
      zenith  = mix(twil_z,  night_z, deepNight);
      horizon = mix(twil_h, night_h, deepNight);
    }

    // Morning theme: early dawn — indigo overhead, ember at the horizon
    float morning = uMorning;
    vec3 m_z = vec3(0.055, 0.051, 0.208); // #0e0d35
    vec3 m_h = vec3(0.416, 0.227, 0.118); // #6a3a1e
    zenith  = mix(zenith,  m_z, morning);
    horizon = mix(horizon, m_h, morning);

    // Vertical gradient
    vec3 sky;
    if (h >= 0.0) {
      sky = mix(horizon, zenith, pow(h, 0.38));
    } else {
      vec3 below = mix(night_z * 0.4, horizon * 0.85, morning);
      sky = mix(horizon, below, clamp(-h * 2.0, 0.0, 1.0));
    }

    // Stars — smooth independent twinkle, 2-3 at a time
    if (h > 0.05 && uSunHeight < 0.15) {
      float fade = clamp((0.15 - uSunHeight) / 0.4, 0.0, 1.0);
      vec3 sid = floor(d * 380.0);
      float h0 = hash(sid);
      if (h0 > 0.9978) {
        float phase = h0 * 83.7 + hash(sid + vec3(1.7, 3.3, 2.1)) * 61.4;
        float cycle = fract(uTime * 0.09 + phase);
        float pulse = exp(-70.0 * (cycle - 0.5) * (cycle - 0.5));
        float brightness = 0.18 + 0.82 * pulse;
        sky += vec3(0.78, 0.88, 1.0) * 0.90 * fade * brightness;
      }
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

/* ─── Terrain shaders ─────────────────────────────────────── */

const TERRAIN_VERT = /* glsl */ `
  varying float vHeight;
  varying vec2  vUv2;
  varying float vRiverProx;

  float riverCx(float z) {
    return sin(z * 0.18) * 3.5;
  }

  float terrainH(float x, float z) {
    float h = sin(x * 0.28 + 0.20) * 2.6
            + sin(z * 0.22 + 0.50) * 2.2
            + sin(x * 0.62 + z * 0.45) * 1.4
            + sin(x * 1.15 - z * 0.82) * 0.7
            + sin(x * 2.20 + z * 1.80) * 0.35;
    float dx = x;
    float dz = z + 2.0;
    h += 8.5 * exp(-0.06 * (dx * dx + dz * dz));
    float rx = riverCx(z);
    float rd = abs(x - rx);
    h -= 2.8 * exp(-rd * rd * 0.35);
    return h;
  }

  void main() {
    vUv2 = uv;
    float x = position.x;
    float z = position.z;
    float h = terrainH(x, z);
    vHeight = h;
    float rx = riverCx(z);
    float rd = abs(x - rx);
    vRiverProx = exp(-rd * rd * 0.35);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(x, h, z, 1.0);
  }
`;

const TERRAIN_FRAG = /* glsl */ `
  uniform vec3  uNeonPeak;
  uniform vec3  uNeonMid;
  uniform vec3  uBaseLow;
  uniform vec3  uGridCol;
  uniform float uSunPhase;   // 0=sunrise  0.25=noon  0.5=sunset  0.75=midnight
  uniform float uDayFactor;  // 0=night → 1=peak day
  uniform float uMorning;    // 0=evening theme → 1=morning theme (eased)
  varying float vHeight;
  varying vec2  vUv2;
  varying float vRiverProx;

  void main() {
    // Time-of-day blend factors
    float isDay  = step(uSunPhase, 0.4999);
    float dayP   = clamp(uSunPhase * 2.0, 0.0, 1.0); // 0=sunrise, 1=sunset

    // Golden-hour factor: 1 at dawn/dusk, 0 at noon
    float goldenRise = 1.0 - smoothstep(0.0, 0.32, dayP);
    float goldenSet  = smoothstep(0.68, 1.0, dayP);
    float golden     = max(goldenRise, goldenSet) * isDay;
    float midday     = (1.0 - golden) * isDay;

    // Time palette — warm amber at golden hour, soft gold at noon
    float duskSide = goldenSet / max(golden, 0.001); // 0=dawn side, 1=dusk side
    vec3 gPeak = mix(vec3(1.00, 0.52, 0.08), vec3(0.96, 0.30, 0.06), duskSide);
    vec3 gMid  = mix(vec3(0.52, 0.28, 0.04), vec3(0.38, 0.10, 0.02), duskSide);
    vec3 dayPeak = vec3(0.96, 0.86, 0.48);
    vec3 dayMid  = vec3(0.48, 0.36, 0.14);

    float splitT = midday / max(golden + midday, 0.001);
    float timeMix = golden * 0.90 + midday * 0.55;
    vec3 timePeak = mix(uNeonPeak, mix(gPeak, dayPeak, splitT), timeMix);
    vec3 timeMid  = mix(uNeonMid,  mix(gMid,  dayMid,  splitT), timeMix * 0.80);
    vec3 timeBase = mix(uBaseLow,  vec3(0.06, 0.03, 0.01), uDayFactor * 0.45);

    float t = clamp((vHeight - 0.5) / 8.5, 0.0, 1.0);
    vec3 col = mix(timeBase, mix(timeMid, timePeak, t), t * 0.85 + 0.15);

    // River water tint
    vec3 waterCol = timeBase * 0.4 + mix(vec3(0.01, 0.10, 0.28), vec3(0.04, 0.14, 0.22), uDayFactor * 0.5);
    col = mix(col, waterCol, vRiverProx * 0.55);

    // Peak glow — time-shifted color
    float peak = clamp((vHeight - 5.5) / 3.5, 0.0, 1.0);
    col += timePeak * peak * 0.30;

    // Slight dim at midday: bright sky stays dominant, text above stays readable
    col *= 1.0 - uDayFactor * 0.18;

    // Morning theme: land at dawn — plum-umber lowlands, first light
    // catching the peaks amber, water holding the indigo sky
    float m = uMorning;
    if (m > 0.0) {
      vec3 mLow  = vec3(0.09, 0.06, 0.11);
      vec3 mMid  = vec3(0.34, 0.19, 0.12);
      vec3 mPeak = vec3(1.00, 0.60, 0.28);
      vec3 mCol  = mix(mLow, mix(mMid, mPeak, t), t * 0.85 + 0.15);
      mCol = mix(mCol, vec3(0.14, 0.13, 0.30), vRiverProx * 0.6);
      mCol += mPeak * peak * 0.22;
      col = mix(col, mCol, m);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ─── JS terrain mirror (flag + path placement) ──────────── */

function riverCxJS(z: number): number {
    return Math.sin(z * 0.18) * 3.5;
}

function terrainHJS(x: number, z: number): number {
    let h =
        Math.sin(x * 0.28 + 0.2) * 2.6 +
        Math.sin(z * 0.22 + 0.5) * 2.2 +
        Math.sin(x * 0.62 + z * 0.45) * 1.4 +
        Math.sin(x * 1.15 - z * 0.82) * 0.7 +
        Math.sin(x * 2.2 + z * 1.8) * 0.35;
    const dx = x,
        dz = z + 2.0;
    h += 8.5 * Math.exp(-0.06 * (dx * dx + dz * dz));
    const rx = riverCxJS(z);
    const rd = Math.abs(x - rx);
    h -= 2.8 * Math.exp(-rd * rd * 0.35);
    return h;
}

function findPeak(): { x: number; y: number; z: number } {
    let px = 0,
        pz = -2,
        ph = -Infinity;
    for (let xi = -4; xi <= 4; xi += 0.4) {
        for (let zi = -6; zi <= 1; zi += 0.4) {
            const h = terrainHJS(xi, zi);
            if (h > ph) {
                ph = h;
                px = xi;
                pz = zi;
            }
        }
    }
    return { x: px, y: ph, z: pz };
}

/* ─── Texture factories ───────────────────────────────────── */

function makeCloudTexture(): THREE.Texture {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d')!;
    for (const b of [
        { x: 0.5, y: 0.48, r: 0.36 },
        { x: 0.32, y: 0.52, r: 0.26 },
        { x: 0.68, y: 0.52, r: 0.26 },
        { x: 0.42, y: 0.38, r: 0.2 },
        { x: 0.6, y: 0.38, r: 0.2 },
        { x: 0.22, y: 0.5, r: 0.18 },
        { x: 0.78, y: 0.5, r: 0.18 },
        { x: 0.5, y: 0.62, r: 0.16 },
    ]) {
        const cx = b.x * S,
            cy = b.y * S,
            r = b.r * S;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0.0, 'rgba(255,255,255,0.22)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.10)');
        g.addColorStop(1.0, 'rgba(255,255,255,0.00)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    return tex;
}

/* ─── Solar helpers ───────────────────────────────────────── */

const SOLAR_LATITUDE_DEG = 13;
const MORNING_WARP_ENABLED_KEY = 'portfolio-sky-morning-warp-enabled';
const MORNING_WARP_HOUR_KEY = 'portfolio-sky-morning-warp-hour';
const WEATHER_REFRESH_MS = 8 * 60 * 1000;
const FALLBACK_WEATHER_COORDS = { lat: 12.97, lon: 77.59 };

interface LiveWeather {
    precip01: number;
    cloud01: number;
    wind01: number;
    storm: boolean;
}

function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

async function getBrowserCoords(): Promise<{ lat: number; lon: number }> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return FALLBACK_WEATHER_COORDS;
    }

    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({
                    lat: pos.coords.latitude,
                    lon: pos.coords.longitude,
                });
            },
            () => resolve(FALLBACK_WEATHER_COORDS),
            {
                enableHighAccuracy: false,
                timeout: 4500,
                maximumAge: 20 * 60 * 1000,
            },
        );
    });
}

async function fetchLiveWeather(
    lat: number,
    lon: number,
    signal: AbortSignal,
): Promise<LiveWeather> {
    const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}` +
        `&longitude=${lon}` +
        '&current=precipitation,cloud_cover,wind_speed_10m,weather_code' +
        '&timezone=auto';

    const response = await fetch(url, { signal, cache: 'no-store' });
    if (!response.ok) {
        throw new Error(`weather http ${response.status}`);
    }

    const data = (await response.json()) as {
        current?: {
            precipitation?: number;
            cloud_cover?: number;
            wind_speed_10m?: number;
            weather_code?: number;
        };
    };

    const current = data.current ?? {};
    const code = Number(current.weather_code ?? 0);
    const precipitation = Math.max(0, Number(current.precipitation ?? 0));
    const cloud = Math.max(0, Number(current.cloud_cover ?? 0));
    const wind = Math.max(0, Number(current.wind_speed_10m ?? 0));

    return {
        precip01: clamp01(precipitation / 3.5),
        cloud01: clamp01(cloud / 100),
        wind01: clamp01(wind / 45),
        storm: code === 95 || code === 96 || code === 99,
    };
}

interface SolarClock {
    rise: number;
    set: number;
    hour: number;
    isDay: boolean;
    sunPhase: number;
    moonPhase: number;
    sunHeight: number;
}

function getSolarClock(
    date: Date = new Date(),
    hourOverride?: number,
): SolarClock {
    const clockHour =
        date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    const hour = hourOverride ?? clockHour;

    const start = new Date(date.getFullYear(), 0, 0);
    const doy = Math.floor((date.getTime() - start.getTime()) / 86_400_000);
    const decl = 23.45 * Math.sin(((284 + doy) / 365) * 2 * Math.PI);
    const latRad = SOLAR_LATITUDE_DEG * (Math.PI / 180);
    const declRad = decl * (Math.PI / 180);
    const cosHA = -Math.tan(latRad) * Math.tan(declRad);
    const ha = (Math.acos(Math.max(-1, Math.min(1, cosHA))) * 180) / Math.PI;
    const rise = 12 - ha / 15;
    const set = 12 + ha / 15;

    const dayLen = set - rise;
    const nightLen = 24 - dayLen;
    const isDay = hour >= rise && hour < set;

    const dayProgress = Math.max(0, Math.min(1, (hour - rise) / dayLen));
    const nightSinceSet = hour >= set ? hour - set : hour + 24 - set;
    const nightProgress = Math.max(0, Math.min(1, nightSinceSet / nightLen));

    // 0.00 sunrise → 0.25 noon → 0.50 sunset → 0.75 midnight
    const sunPhase = isDay ? dayProgress * 0.5 : 0.5 + nightProgress * 0.5;
    const moonPhase = (sunPhase + 0.5) % 1;
    const sunHeight = Math.sin(sunPhase * Math.PI * 2);

    return { rise, set, hour, isDay, sunPhase, moonPhase, sunHeight };
}

/*
 * Morning theme: the sky is always early dawn. Evening follows the live
 * clock at night, and shows early night during real daytime.
 */
const THEME_MORNING_AFTER_SUNRISE_H = 0.75;
const THEME_EVENING_AFTER_SUNSET_H = 1.5;
// Morning flag, pole and trail share one sunrise yellow
const MORNING_TRAIL_YELLOW = 0xffc61a;

function getThemedSolarClock(date: Date = new Date()): SolarClock {
    const live = getSolarClock(date);
    const theme = document.documentElement.getAttribute('data-theme');
    // Morning is always early dawn, whatever the hour
    if (theme === 'light')
        return getSolarClock(date, live.rise + THEME_MORNING_AFTER_SUNRISE_H);
    // Evening during real daytime shows early night; at night, the live sky
    if (theme === 'dark' && live.isDay)
        return getSolarClock(
            date,
            (live.set + THEME_EVENING_AFTER_SUNSET_H) % 24,
        );
    return live;
}

/*
 * Where the sun or moon sits on its arc (0 = rising, 0.5 = setting), taken
 * from the live clock: the sun's real place by day, the moon's by night.
 * The theme only picks the sky; the body always follows the current time,
 * so a theme that doesn't match the real hour uses the same progress.
 */
function liveArcPhase(date: Date = new Date()): number {
    return getSolarClock(date).sunPhase % 0.5;
}

function celestialPos(
    phase: number,
    radius: number,
    alt: number,
): THREE.Vector3 {
    const a = phase * Math.PI * 2;
    return new THREE.Vector3(
        Math.cos(Math.PI - a) * radius,
        Math.sin(a) * alt + 1.5,
        -20,
    );
}

/* ─── Component ───────────────────────────────────────────── */

export default function TerrainScene() {
    const containerRef = useRef<HTMLDivElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const morningWarpRef = useRef(false);
    const morningWarpHourRef = useRef<number | null>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const weatherRef = {
            precip01: 0,
            cloud01: 0.4,
            wind01: 0.2,
            storm: false,
        } as LiveWeather;
        const weatherCoords = {
            lat: FALLBACK_WEATHER_COORDS.lat,
            lon: FALLBACK_WEATHER_COORDS.lon,
        };
        let weatherTimer: number | null = null;
        let weatherController: AbortController | null = null;
        let disposed = false;

        const refreshLiveWeather = async (resolveCoords: boolean) => {
            try {
                if (resolveCoords) {
                    const coords = await getBrowserCoords();
                    weatherCoords.lat = coords.lat;
                    weatherCoords.lon = coords.lon;
                }
                if (disposed) return;

                weatherController?.abort();
                weatherController = new AbortController();
                const weather = await fetchLiveWeather(
                    weatherCoords.lat,
                    weatherCoords.lon,
                    weatherController.signal,
                );
                if (disposed) return;
                weatherRef.precip01 = weather.precip01;
                weatherRef.cloud01 = weather.cloud01;
                weatherRef.wind01 = weather.wind01;
                weatherRef.storm = weather.storm;
            } catch {
                // Keep previous values when weather lookup fails.
            }
        };

        void refreshLiveWeather(true);
        weatherTimer = window.setInterval(() => {
            void refreshLiveWeather(false);
        }, WEATHER_REFRESH_MS);

        const readMorningWarpFromStorage = () => {
            const enabled =
                localStorage.getItem(MORNING_WARP_ENABLED_KEY) === '1';
            const parsedHour = Number(
                localStorage.getItem(MORNING_WARP_HOUR_KEY),
            );
            morningWarpRef.current = enabled;
            morningWarpHourRef.current = Number.isFinite(parsedHour)
                ? parsedHour
                : null;
        };

        readMorningWarpFromStorage();

        const rm = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;

        /* ── Renderer ─────────────────────────────────────── */
        // Phones and tablets: a lighter scene for mid-range devices — lower
        // pixel ratio (no visible loss at phone densities), no antialiasing,
        // 30 fps, and less geometry (see LITE below). Desktop is unchanged.
        const LITE = window.matchMedia('(max-width: 1023px)').matches;
        const renderer = new THREE.WebGLRenderer({
            antialias: !LITE,
            alpha: false,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(
            Math.min(window.devicePixelRatio, LITE ? 1.5 : 2),
        );
        renderer.setClearColor(0x000000, 1);
        container.appendChild(renderer.domElement);

        /* ── Scene + Camera ───────────────────────────────── */
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 150);
        camera.position.set(5.0, 9.5, 23);
        camera.lookAt(0, 7.0, -2);

        const cfg = SCENE;

        /* ── Sky sphere ────────────────────────────────────── */
        const skyMat = new THREE.ShaderMaterial({
            uniforms: {
                uSunHeight: { value: getThemedSolarClock().sunHeight },
                uSunPhase: { value: getThemedSolarClock().sunPhase },
                uTime: { value: 0 },
                uMorning: { value: 0 },
            },
            vertexShader: SKY_VERT,
            fragmentShader: SKY_FRAG,
            side: THREE.BackSide,
            depthWrite: false,
        });
        const skySphere = new THREE.Mesh(
            new THREE.SphereGeometry(120, 32, 32),
            skyMat,
        );
        scene.add(skySphere);

        /* ── Lights ───────────────────────────────────────── */
        const ambient = new THREE.AmbientLight(
            cfg.ambientColor,
            cfg.ambientIntensity,
        );
        scene.add(ambient);
        const sunLight = new THREE.DirectionalLight(
            cfg.sunColor,
            cfg.sunIntensity,
        );
        sunLight.castShadow = false;
        scene.add(sunLight);
        const flash = new THREE.PointLight(0xaaccff, 0, 70);
        flash.position.set(0, 22, -5);
        scene.add(flash);

        /* ── Fog ──────────────────────────────────────────── */
        scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

        /* ── Sun mesh ─────────────────────────────────────── */
        const sunGeo = new THREE.SphereGeometry(0.9, 20, 20);
        const sunMesh = new THREE.Mesh(
            sunGeo,
            new THREE.MeshBasicMaterial({ color: 0xfff8c0 }),
        );
        const sunGlowCv = document.createElement('canvas');
        sunGlowCv.width = sunGlowCv.height = 256;
        {
            const cx = sunGlowCv.getContext('2d')!;
            const g = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
            g.addColorStop(0.0, 'rgba(255,255,200,0.85)');
            g.addColorStop(0.2, 'rgba(255,220,80,0.45)');
            g.addColorStop(0.55, 'rgba(255,160,30,0.12)');
            g.addColorStop(1.0, 'rgba(255,80,0,0)');
            cx.fillStyle = g;
            cx.fillRect(0, 0, 256, 256);
        }
        const sunGlowTex = new THREE.CanvasTexture(sunGlowCv);
        const sunGlowMat = new THREE.SpriteMaterial({
            map: sunGlowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.58,
        });
        const sunGlowSprite = new THREE.Sprite(sunGlowMat);
        sunGlowSprite.scale.set(8, 8, 1);
        scene.add(sunMesh);
        scene.add(sunGlowSprite);

        /* ── Moon mesh ────────────────────────────────────── */
        // Crescent moon (as in the RJV logo): a disc with an offset disc cut
        // out, on a sprite so it always faces the camera
        const moonCv = document.createElement('canvas');
        moonCv.width = moonCv.height = 256;
        {
            const cx = moonCv.getContext('2d')!;
            cx.fillStyle = '#d8e8ff';
            cx.beginPath();
            cx.arc(128, 128, 112, 0, Math.PI * 2);
            cx.fill();
            cx.globalCompositeOperation = 'destination-out';
            cx.beginPath();
            cx.arc(128 + 58, 128 - 34, 100, 0, Math.PI * 2);
            cx.fill();
        }
        const moonTex = new THREE.CanvasTexture(moonCv);
        const moonMesh = new THREE.Sprite(
            new THREE.SpriteMaterial({
                map: moonTex,
                transparent: true,
                depthWrite: false,
            }),
        );
        moonMesh.scale.set(1.25, 1.25, 1);
        const moonGlowCv = document.createElement('canvas');
        moonGlowCv.width = moonGlowCv.height = 192;
        {
            const cx = moonGlowCv.getContext('2d')!;
            const g = cx.createRadialGradient(96, 96, 0, 96, 96, 96);
            g.addColorStop(0.0, 'rgba(210,225,255,0.80)');
            g.addColorStop(0.3, 'rgba(170,195,255,0.30)');
            g.addColorStop(0.65, 'rgba(120,150,220,0.08)');
            g.addColorStop(1.0, 'rgba(80,100,180,0)');
            cx.fillStyle = g;
            cx.fillRect(0, 0, 192, 192);
        }
        const moonGlowTex = new THREE.CanvasTexture(moonGlowCv);
        const moonGlowSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
                map: moonGlowTex,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }),
        );
        moonGlowSprite.scale.set(5, 5, 1);
        scene.add(moonMesh);
        scene.add(moonGlowSprite);

        /* ── Terrain mesh ─────────────────────────────────── */
        const terrainGeo = new THREE.PlaneGeometry(
            44,
            44,
            LITE ? 56 : 80,
            LITE ? 56 : 80,
        );
        terrainGeo.rotateX(-Math.PI / 2);

        const terrainMat = new THREE.ShaderMaterial({
            uniforms: {
                uNeonPeak: { value: new THREE.Color(cfg.neonPeak) },
                uNeonMid: { value: new THREE.Color(cfg.neonMid) },
                uBaseLow: { value: new THREE.Color(cfg.baseLow) },
                uGridCol: { value: new THREE.Color(cfg.gridColor) },
                uSunPhase: { value: getThemedSolarClock().sunPhase },
                uDayFactor: { value: 0 },
                uMorning: { value: 0 },
            },
            vertexShader: TERRAIN_VERT,
            fragmentShader: TERRAIN_FRAG,
            side: THREE.DoubleSide,
        });

        const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
        scene.add(terrainMesh);

        /* ── Grid floor ───────────────────────────────────── */
        const gridGeo = new THREE.PlaneGeometry(46, 22, 28, 14);
        gridGeo.rotateX(-Math.PI / 2);
        const gridMat = new THREE.MeshBasicMaterial({
            color: cfg.gridColor,
            wireframe: true,
            transparent: true,
            opacity: 0.1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const gridMesh = new THREE.Mesh(gridGeo, gridMat);
        gridMesh.position.set(0, -1.5, -3);
        gridMesh.visible = false;
        scene.add(gridMesh);

        /* ── Flag at summit ───────────────────────────────── */
        const peak = findPeak();

        /* ── Scroll camera path: terrain-following trail → summit ── */
        // Mirrors the exact same x/z formula as the glowing path line
        const pathX = (t: number) =>
            peak.x * t + Math.sin(t * Math.PI * 1.2) * 1.2 * (1 - t);
        const pathZ = (t: number) => 12 + (peak.z - 12) * t;

        const camPts: THREE.Vector3[] = [];
        const lookPts: THREE.Vector3[] = [];

        // ── Phase 1: Mountain showcase — slow cinematic arc (5 pts ≈ 20% scroll)
        // Camera drifts from right-elevated to centered, always gazing at peak
        for (const [cx, cy, cz] of [
            [5.0, 9.5, 23],
            [3.5, 9.0, 21],
            [1.5, 8.0, 19],
            [0.5, 7.0, 17],
            [0.0, 6.5, 15],
        ] as [number, number, number][]) {
            camPts.push(new THREE.Vector3(cx, cy, cz));
            lookPts.push(new THREE.Vector3(peak.x, peak.y + 0.5, peak.z));
        }

        // ── Phase 2: Descend + pan to path start (4 pts ≈ 16% scroll)
        // Camera drops to terrain level, lookAt transitions from peak → path ahead
        const ps0x = pathX(0),
            ps0z = pathZ(0);
        const ps0y = terrainHJS(ps0x, ps0z);
        const transFrames: [number, number, number][] = [
            [0, 6.0, 14],
            [0, ps0y + 6.0, 13],
            [0, ps0y + 5.0, 12.5],
            [0, ps0y + 4.5, 12],
        ];
        const transLooks: [number, number, number][] = [
            [peak.x, peak.y * 0.8, peak.z + 1],
            [peak.x * 0.5, peak.y * 0.55, peak.z + 3],
            [
                pathX(0.08),
                terrainHJS(pathX(0.08), pathZ(0.08)) + 2.0,
                pathZ(0.08),
            ],
            [pathX(0.1), terrainHJS(pathX(0.1), pathZ(0.1)) + 1.5, pathZ(0.1)],
        ];
        for (let i = 0; i < transFrames.length; i++) {
            camPts.push(new THREE.Vector3(...transFrames[i]));
            lookPts.push(new THREE.Vector3(...transLooks[i]));
        }

        // ── Phase 3: Terrain climb → side-front flag view (16 pts ≈ 64% scroll)
        // Last 18% blends camera from path to a side-front position beside the flag
        const CLIMB_STEPS = 16;
        for (let i = 1; i <= CLIMB_STEPS; i++) {
            const t = i / CLIMB_STEPS;
            const x = pathX(t);
            const z = pathZ(t);
            const blend = t > 0.82 ? (t - 0.82) / 0.18 : 0;

            // Terrain-following → side-front: camera arrives beside/forward of pole
            const hover = 4.0 * (1 - t) + 2.5 * t;
            const tc = new THREE.Vector3(x, terrainHJS(x, z) + hover, z);
            const sc = new THREE.Vector3(
                peak.x + 1.5,
                peak.y + 0.8,
                peak.z + 2.2,
            );
            camPts.push(blend > 0 ? tc.lerp(sc, blend) : tc);

            // Look-ahead → center of flag cloth
            const lt = Math.min(1, t + 0.12);
            const lx = pathX(lt),
                lz = pathZ(lt);
            const tl = new THREE.Vector3(lx, terrainHJS(lx, lz) + 1.2, lz);
            const sl = new THREE.Vector3(peak.x + 0.28, peak.y + 0.5, peak.z);
            lookPts.push(blend > 0 ? tl.lerp(sl, blend) : tl);
        }

        const camPath = new THREE.CatmullRomCurve3(camPts);
        const lookPath = new THREE.CatmullRomCurve3(lookPts);

        // Snap camera to path start so no jarring fly-in on load
        camera.position.copy(camPts[0]);
        camera.lookAt(lookPts[0].x, lookPts[0].y, lookPts[0].z);

        // Pole — shorter (1.4 → 0.9 height)
        const POLE_H = 0.9;
        const SUMMIT_SINK = 0.06;
        const summitX = peak.x;
        const summitY = peak.y - SUMMIT_SINK;
        const summitZ = peak.z;
        const poleGeo = new THREE.CylinderGeometry(0.025, 0.04, POLE_H, 6);
        const poleMat = new THREE.MeshBasicMaterial({
            color: cfg.flagColor,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
        });
        const poleMesh = new THREE.Mesh(poleGeo, poleMat);
        poleMesh.position.set(summitX, summitY + POLE_H / 2, summitZ);
        scene.add(poleMesh);

        // Summit point light — makes flag + pole glow onto terrain
        const summitLight = new THREE.PointLight(cfg.flagColor, 4, 5);
        summitLight.position.set(summitX, summitY + POLE_H * 0.75, summitZ);
        scene.add(summitLight);

        // Flag cloth — 3:2 rectangle with dense enough segments for smooth motion
        const FLAG_W = 0.72,
            FLAG_H = 0.48;
        const FLAG_SEG_W = 15,
            FLAG_SEG_H = 10;
        const flagGeo = new THREE.PlaneGeometry(
            FLAG_W,
            FLAG_H,
            FLAG_SEG_W,
            FLAG_SEG_H,
        );
        const flagMat = new THREE.MeshPhongMaterial({
            color: cfg.flagColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.96,
            blending: THREE.NormalBlending,
            emissive: cfg.flagColor,
            emissiveIntensity: 0.22,
            shininess: 24,
        });
        let flagYaw = -0.42;
        const flagAttachHalfW = FLAG_W / 2 - 0.02;
        const flagMesh = new THREE.Mesh(flagGeo, flagMat);
        // Place mesh so the pinned (left) edge stays exactly on the pole after yaw.
        flagMesh.position.set(
            summitX + flagAttachHalfW * Math.cos(flagYaw),
            summitY + POLE_H - FLAG_H / 2,
            summitZ - flagAttachHalfW * Math.sin(flagYaw),
        );
        // Slight yaw keeps cloth face visible from the default camera path.
        flagMesh.rotation.y = flagYaw;
        scene.add(flagMesh);

        const updateFlagFacing = () => {
            const toCamX = camera.position.x - summitX;
            const toCamZ = camera.position.z - summitZ;
            const targetYaw = Math.atan2(toCamX, toCamZ);
            // Always face the user camera so the flag surface stays visible.
            flagYaw = targetYaw;

            flagMesh.rotation.y = flagYaw;
            flagMesh.position.x = summitX + flagAttachHalfW * Math.cos(flagYaw);
            flagMesh.position.z = summitZ - flagAttachHalfW * Math.sin(flagYaw);
        };

        const flagPos = flagGeo.attributes.position as THREE.BufferAttribute;

        // Cloth simulation — Verlet integration + structural/shear/bend constraints
        const CW = FLAG_SEG_W + 1,
            CH = FLAG_SEG_H + 1;
        const clothRestH = FLAG_W / (CW - 1);
        const clothRestV = FLAG_H / (CH - 1);
        const clothRestD = Math.sqrt(clothRestH ** 2 + clothRestV ** 2);

        interface ClothPt {
            pos: THREE.Vector3;
            prev: THREE.Vector3;
            rest: THREE.Vector3;
            pinned: boolean;
        }
        const clothPts: ClothPt[] = [];
        for (let i = 0; i < flagPos.count; i++) {
            const p = new THREE.Vector3(flagPos.getX(i), flagPos.getY(i), 0);
            // Pin left column (ix=0, x=-FLAG_W/2) — the pole edge
            clothPts.push({
                pos: p.clone(),
                prev: p.clone(),
                rest: p.clone(),
                pinned: i % CW === 0,
            });
        }

        interface ClothSpring {
            a: number;
            b: number;
            rest: number;
        }
        const clothSprings: ClothSpring[] = [];
        for (let row = 0; row < CH; row++) {
            for (let col = 0; col < CW; col++) {
                const idx = row * CW + col;
                // Structural
                if (col < CW - 1)
                    clothSprings.push({ a: idx, b: idx + 1, rest: clothRestH });
                if (row < CH - 1)
                    clothSprings.push({
                        a: idx,
                        b: idx + CW,
                        rest: clothRestV,
                    });
                // Shear (diagonals) — resist fabric skewing
                if (col < CW - 1 && row < CH - 1)
                    clothSprings.push({
                        a: idx,
                        b: idx + CW + 1,
                        rest: clothRestD,
                    });
                if (col > 0 && row < CH - 1)
                    clothSprings.push({
                        a: idx,
                        b: idx + CW - 1,
                        rest: clothRestD,
                    });
                // Bend springs — help preserve natural rectangular silhouette
                if (col < CW - 2)
                    clothSprings.push({
                        a: idx,
                        b: idx + 2,
                        rest: clothRestH * 2,
                    });
                if (row < CH - 2)
                    clothSprings.push({
                        a: idx,
                        b: idx + CW * 2,
                        rest: clothRestV * 2,
                    });
            }
        }

        /* ── Glowing path: front-center → summit ─────────── */
        // Starts at scene center (z=12, x=0), climbs mountain face to flag
        const PATH_PTS: THREE.Vector3[] = [];
        for (let i = 0; i <= 80; i++) {
            const t = i / 80;
            // Linear x/z toward peak with gentle trail winding (fades out near summit)
            const x = peak.x * t + Math.sin(t * Math.PI * 1.2) * 1.2 * (1 - t);
            const z = 12 + (peak.z - 12) * t;
            let y = terrainHJS(x, z) + 0.18;
            // Last 15%: blend terrain surface up to exact peak height
            if (t > 0.85) {
                const blend = (t - 0.85) / 0.15;
                y = y + (peak.y - y) * blend;
            }
            PATH_PTS.push(new THREE.Vector3(x, y, z));
        }
        // Terminate exactly at pole base
        PATH_PTS.push(new THREE.Vector3(peak.x, peak.y, peak.z));

        const pathCurve = new THREE.CatmullRomCurve3(PATH_PTS);
        const pathLineGeo = new THREE.BufferGeometry().setFromPoints(
            pathCurve.getPoints(200),
        );
        const pathLineMat = new THREE.LineBasicMaterial({
            color: cfg.pathColor,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const pathLine = new THREE.Line(pathLineGeo, pathLineMat);
        scene.add(pathLine);

        // Outer glow passes — stack two for brighter halo
        const pathGlowMat = new THREE.LineBasicMaterial({
            color: cfg.pathColor,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const pathGlow = new THREE.Line(pathLineGeo, pathGlowMat);
        scene.add(pathGlow);
        const pathGlowMat2 = new THREE.LineBasicMaterial({
            color: cfg.pathColor,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const pathGlow2 = new THREE.Line(pathLineGeo, pathGlowMat2);
        scene.add(pathGlow2);

        /* ── Clouds ───────────────────────────────────────── */
        const cloudTex = makeCloudTexture();
        interface Cloud {
            sprite: THREE.Sprite;
            speed: number;
            wrapX: number;
        }
        const clouds: Cloud[] = [];
        for (const d of [
            { x: -10, y: 5.5, z: -8, sx: 14, sy: 4.5, speed: 0.01 },
            { x: 4, y: 4.0, z: -5, sx: 10, sy: 3.5, speed: 0.007 },
            { x: -4, y: 6.5, z: -12, sx: 18, sy: 5.5, speed: 0.005 },
            { x: 12, y: 3.5, z: -3, sx: 8, sy: 2.8, speed: 0.012 },
            { x: -16, y: 5.0, z: -6, sx: 12, sy: 4.0, speed: 0.009 },
            { x: 8, y: 7.0, z: -15, sx: 20, sy: 6.0, speed: 0.004 },
            { x: -6, y: 3.0, z: -2, sx: 7, sy: 2.5, speed: 0.014 },
        ]) {
            const mat = new THREE.SpriteMaterial({
                map: cloudTex,
                transparent: true,
                depthWrite: false,
                color: new THREE.Color(...cfg.cloudColor),
                opacity: cfg.cloudOpacity,
                blending: THREE.NormalBlending,
            });
            const sprite = new THREE.Sprite(mat);
            sprite.scale.set(d.sx, d.sy, 1);
            sprite.position.set(d.x, d.y, d.z);
            scene.add(sprite);
            clouds.push({ sprite, speed: d.speed, wrapX: 28 });
        }

        /* ── Trees (both themes); morning only: leaves and birds ── */
        // Trees are tinted per theme in applyMorning; leaves and birds fade
        // in with the morning blend and are hidden at night.

        // Deterministic scatter, so the forest is the same on every load
        let seed = 7;
        const rand = () => {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };

        // Trees: low-poly pines on the slopes, clear of the trail, the river
        // and the summit, thinning out with height like a real tree line
        const pathXAt = (z: number) => {
            const t = (12 - z) / (12 - peak.z);
            return peak.x * t + Math.sin(t * Math.PI * 1.2) * 1.2 * (1 - t);
        };
        const treeGeo = new THREE.ConeGeometry(0.26, 0.95, 6);
        treeGeo.translate(0, 0.47, 0); // base on the ground
        const treeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
        // Night: a cool dark-blue cast; morning: the dawn greens as they are
        const treeNightTint = new THREE.Color(0x4a5d80);
        const treeDayTint = new THREE.Color(0xffffff);
        const TREE_COUNT = LITE ? 200 : 360;
        const trees = new THREE.InstancedMesh(treeGeo, treeMat, TREE_COUNT);
        const treeTones = [0x2c3a2a, 0x34452f, 0x263224, 0x3d4a2c, 0x2f3b33];
        {
            const m = new THREE.Matrix4();
            const q = new THREE.Quaternion();
            const tint = new THREE.Color();
            let placed = 0;
            for (let tries = 0; placed < TREE_COUNT && tries < 6000; tries++) {
                const x = -19 + rand() * 38;
                const z = -18 + rand() * 29; // keep clear of the camera
                const h = terrainHJS(x, z);
                if (h < -0.6) continue; // river bed
                if (Math.abs(x - riverCxJS(z)) < 1.3) continue;
                if (
                    z > peak.z - 1 &&
                    z < 12.5 &&
                    Math.abs(x - pathXAt(z)) < 0.9
                )
                    continue;
                if (h > peak.y - 2.2) continue; // bare summit
                if (rand() > 1 - h / (peak.y + 1)) continue; // tree line
                const sc = 0.65 + rand() * 0.75;
                q.setFromAxisAngle(
                    new THREE.Vector3(0, 1, 0),
                    rand() * Math.PI,
                );
                m.compose(
                    new THREE.Vector3(x, h - 0.05, z),
                    q,
                    new THREE.Vector3(sc, sc * (0.85 + rand() * 0.4), sc),
                );
                trees.setMatrixAt(placed, m);
                trees.setColorAt(
                    placed,
                    tint.setHex(
                        treeTones[Math.floor(rand() * treeTones.length)],
                    ),
                );
                placed++;
            }
            trees.count = placed;
        }
        treeMat.color.copy(treeNightTint);
        scene.add(trees);

        // Leaves: small tumbling leaves carried across on the breeze
        const leafCv = document.createElement('canvas');
        leafCv.width = 64;
        leafCv.height = 32;
        {
            const cx = leafCv.getContext('2d')!;
            cx.fillStyle = '#ffffff';
            cx.beginPath();
            cx.moveTo(2, 16);
            cx.quadraticCurveTo(32, -6, 62, 16);
            cx.quadraticCurveTo(32, 38, 2, 16);
            cx.fill();
        }
        const leafTex = new THREE.CanvasTexture(leafCv);
        const leafGeo = new THREE.PlaneGeometry(0.2, 0.1);
        const leafMat = new THREE.MeshBasicMaterial({
            map: leafTex,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const LEAF_COUNT = LITE ? 40 : 70;
        const leaves = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_COUNT);
        const leafTones = [0xe0892b, 0xc96a1f, 0xd9a441, 0x9c7a2a, 0xb4471b];
        const leafState = Array.from({ length: LEAF_COUNT }, () => ({
            x: -16 + rand() * 32,
            y: 0.5 + rand() * 8.5,
            z: -6 + rand() * 20,
            vx: 0.9 + rand() * 1.1, // breeze, left to right
            vy: -(0.15 + rand() * 0.35),
            sway: rand() * Math.PI * 2,
            spin: 1.5 + rand() * 3,
            rx: rand() * Math.PI,
            rz: rand() * Math.PI,
        }));
        {
            const tint = new THREE.Color();
            leafState.forEach((_, i) =>
                leaves.setColorAt(
                    i,
                    tint.setHex(
                        leafTones[Math.floor(rand() * leafTones.length)],
                    ),
                ),
            );
        }
        leaves.visible = false;
        scene.add(leaves);

        // Birds: a loose V of silhouettes with flapping wings, crossing the sky
        const wingGeo = new THREE.BufferGeometry();
        wingGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
                [0, 0, 0, 0.55, 0.1, 0, 0.2, -0.06, 0],
                3,
            ),
        );
        const birdMat = new THREE.MeshBasicMaterial({
            color: 0x1b1020,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            fog: false,
        });
        const BIRD_OFFSETS = [
            [0, 0],
            [-0.9, -0.45],
            [-1.8, -0.9],
            [-0.9, 0.45],
            [-1.8, 0.9],
            [-2.8, -1.3],
            [-2.6, 1.4],
        ];
        const birds = BIRD_OFFSETS.map(([dx, dz], i) => {
            const bird = new THREE.Group();
            const left = new THREE.Mesh(wingGeo, birdMat);
            const right = new THREE.Mesh(wingGeo, birdMat);
            right.scale.x = -1;
            bird.add(left, right);
            bird.scale.setScalar(0.55 + (i % 3) * 0.08);
            scene.add(bird);
            return { bird, left, right, dx, dz, phase: rand() * Math.PI * 2 };
        });
        // Bats: the night form of the same flock. Scalloped wings, a dusky
        // grey-violet (pure black would vanish in the night sky)
        const batWingShape = new THREE.Shape();
        batWingShape.moveTo(0, 0);
        batWingShape.lineTo(0.18, 0.13);
        batWingShape.lineTo(0.4, 0.18);
        batWingShape.lineTo(0.6, 0.07);
        batWingShape.lineTo(0.5, -0.01);
        batWingShape.lineTo(0.42, 0.04);
        batWingShape.lineTo(0.33, -0.05);
        batWingShape.lineTo(0.25, 0.01);
        batWingShape.lineTo(0.15, -0.06);
        batWingShape.lineTo(0, 0);
        const batWingGeo = new THREE.ShapeGeometry(batWingShape);
        const batMat = new THREE.MeshBasicMaterial({
            color: 0x4a4e6e,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            fog: false,
        });
        const bats = BIRD_OFFSETS.map((_, i) => {
            const bat = new THREE.Group();
            const left = new THREE.Mesh(batWingGeo, batMat);
            const right = new THREE.Mesh(batWingGeo, batMat);
            right.scale.x = -1;
            bat.add(left, right);
            bat.scale.setScalar(0.5 + (i % 3) * 0.07);
            bat.visible = false;
            scene.add(bat);
            return { bat, left, right };
        });

        // One flock for both themes: birds by morning, bats by night, at the
        // same positions, so a theme switch cross-fades them mid-flight
        const flock = { x: -24, y: 8.2, z: -9 };
        let morningTime = 0;

        // Runs in both themes, so leaves, clouds and the flock keep moving
        // through a switch and pick up where they are
        function updateMorningLife(dt: number) {
            morningTime += dt;
            // Leaves drift right and down, swaying and tumbling; wrap around
            const m = new THREE.Matrix4();
            const q = new THREE.Quaternion();
            const e = new THREE.Euler();
            const one = new THREE.Vector3(1, 1, 1);
            leafState.forEach((l, i) => {
                l.x += l.vx * dt;
                l.y +=
                    l.vy * dt +
                    Math.sin(morningTime * 1.3 + l.sway) * 0.25 * dt;
                l.rx += l.spin * dt;
                l.rz += l.spin * 0.6 * dt;
                if (l.x > 17 || l.y < -0.5) {
                    l.x = -17 + rand() * 4;
                    l.y = 3 + rand() * 6.5;
                }
                e.set(l.rx, morningTime * 0.4 + l.sway, l.rz);
                q.setFromEuler(e);
                m.compose(new THREE.Vector3(l.x, l.y, l.z), q, one);
                leaves.setMatrixAt(i, m);
            });
            leaves.instanceMatrix.needsUpdate = true;

            // The flock crosses left to right with a gentle rise and fall
            flock.x += 1.7 * dt;
            if (flock.x > 26) flock.x = -26;
            const bob = Math.sin(morningTime * 0.5) * 0.4;
            for (const b of birds) {
                b.bird.position.set(
                    flock.x + b.dx,
                    flock.y +
                        bob +
                        Math.sin(morningTime * 0.9 + b.phase) * 0.12,
                    flock.z + b.dz,
                );
                // Wings flap up and down about the axis facing the camera;
                // the mirrored right wing turns the other way so both lift
                const flap = Math.sin(morningTime * 9 + b.phase) * 0.6;
                b.left.rotation.z = flap;
                b.right.rotation.z = -flap;
            }
            // Bats share each bird's spot, with a quicker flutter and a
            // small erratic wobble
            bats.forEach((v, i) => {
                const b = birds[i];
                v.bat.position.set(
                    b.bird.position.x +
                        Math.sin(morningTime * 3.1 + b.phase) * 0.18,
                    b.bird.position.y +
                        Math.sin(morningTime * 4.3 + b.phase * 2) * 0.12,
                    b.bird.position.z,
                );
                const flutter =
                    Math.sin(morningTime * 17 + b.phase) * 0.75 +
                    Math.sin(morningTime * 31 + b.phase) * 0.12;
                v.left.rotation.z = flutter;
                v.right.rotation.z = -flutter;
            });
        }

        /* ── Rain (Power mode) ────────────────────────────── */
        const RAIN_COUNT = 600;
        interface RainDrop {
            x: number;
            y: number;
            z: number;
            speed: number;
        }
        const rainDrops: RainDrop[] = Array.from(
            { length: RAIN_COUNT },
            () => ({
                x: (Math.random() - 0.5) * 44,
                y: Math.random() * 22 - 2,
                z: (Math.random() - 0.5) * 32 - 4,
                speed: 0.18 + Math.random() * 0.14,
            }),
        );
        const rainPos = new Float32Array(RAIN_COUNT * 6);
        for (let i = 0; i < RAIN_COUNT; i++) {
            const d = rainDrops[i];
            rainPos[i * 6] = d.x;
            rainPos[i * 6 + 1] = d.y;
            rainPos[i * 6 + 2] = d.z;
            rainPos[i * 6 + 3] = d.x + 0.12;
            rainPos[i * 6 + 4] = d.y - 0.5;
            rainPos[i * 6 + 5] = d.z;
        }
        const rainGeo = new THREE.BufferGeometry();
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        const rainMat = new THREE.LineBasicMaterial({
            color: 0x7799cc,
            transparent: true,
            opacity: 0.38,
        });
        const rainLines = new THREE.LineSegments(rainGeo, rainMat);
        rainLines.visible = false;
        scene.add(rainLines);

        /* ── Resize ───────────────────────────────────────── */
        const resize = () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        };
        resize();
        window.addEventListener('resize', resize);

        /* ── Mouse ────────────────────────────────────────── */
        const mouse = { x: 0, y: 0 };
        const onMouse = (e: MouseEvent) => {
            mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
            mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
        };
        window.addEventListener('mousemove', onMouse, { passive: true });

        /* ── Scroll → cloud boost ─────────────────────────── */
        let scrollVel = 0;
        let lastScrollY = window.scrollY;
        const onScroll = () => {
            scrollVel = window.scrollY - lastScrollY;
            lastScrollY = window.scrollY;
        };
        window.addEventListener('scroll', onScroll, { passive: true });

        /* ── Smooth scroll state ──────────────────────────── */
        let smoothScrollT = 0;

        /* ── State ────────────────────────────────────────── */
        let nextFlash = 4 + Math.random() * 5;
        let flashTimer = 0;
        let flashing = false;
        let skyTimer = 0;

        const onMorningWarp = (event: Event) => {
            const detail = (
                event as CustomEvent<{
                    enabled?: boolean;
                    hour?: number;
                }>
            ).detail;
            const enabled = detail?.enabled;
            morningWarpRef.current = Boolean(enabled);
            morningWarpHourRef.current =
                typeof detail?.hour === 'number' ? detail.hour : null;
            // Apply immediately — don't wait for skyTimer interval
            updateCelestial();
        };
        window.addEventListener(
            'sky-morning-warp',
            onMorningWarp as EventListener,
        );
        const onThemeChange = () => {
            const to = targetSolar().hour;
            if (!rm && shownHour !== null) {
                const span = (((to - shownHour) % 24) + 24) % 24;
                if (span > 0.01) {
                    const fromSolar = getSolarClock(new Date(), shownHour);
                    sweep = {
                        from: shownHour,
                        span,
                        start: performance.now(),
                        fromIsDay: fromSolar.isDay,
                        q0: fromSolar.sunPhase % 0.5,
                        q1: targetSolar().sunPhase % 0.5,
                    };
                    sweepHour = shownHour;
                }
            }
            updateCelestial();
        };
        window.addEventListener('themechange', onThemeChange);

        /* ── Morning theme blend (eased in the animate loop) ── */
        const isMorningTheme = () =>
            document.documentElement.getAttribute('data-theme') === 'light';
        let morningTarget = isMorningTheme() ? 1 : 0;
        let morningMix = morningTarget;
        // The morning blend keeps its own frame time (wall clock), so it also
        // runs under reduced motion, where the scene's delta is held at 0
        let morningLastTs = performance.now();

        /* Theme switch: sweep the sky forward through time, from the hour
           on show to the new theme's hour (sun sets / night rolls to dawn) */
        const SKY_SWEEP_MS = 1600;
        let shownHour: number | null = null;
        let sweep: {
            from: number;
            span: number;
            start: number;
            fromIsDay: boolean;
            // Sky arc phase at the start / end of the sweep
            q0: number;
            q1: number;
        } | null = null;
        let sweepHour: number | null = null;
        let lastWash = '';
        const easeInOut = (t: number) =>
            t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        let sunUp = 1;
        let sunUpTarget = 1;
        const fogNight = new THREE.Color(cfg.fogColor);
        const fogHaze = new THREE.Color(0.3, 0.17, 0.1);
        const cloudNight = new THREE.Color(...cfg.cloudColor);
        const cloudDay = new THREE.Color(1, 0.8, 0.66);
        const flagNight = new THREE.Color(cfg.flagColor);
        const flagDay = new THREE.Color(MORNING_TRAIL_YELLOW);
        const pathNight = new THREE.Color(cfg.pathColor);
        let flagDayBlend = false;

        function applyMorning() {
            const k = morningMix * sunUp;
            skyMat.uniforms.uMorning.value = morningMix;
            terrainMat.uniforms.uMorning.value = morningMix;
            (scene.fog as THREE.Fog).color.copy(fogNight).lerp(fogHaze, k);
            for (const { sprite } of clouds)
                (sprite.material as THREE.SpriteMaterial).color
                    .copy(cloudNight)
                    .lerp(cloudDay, k);

            // Morning: clouds clear, leaves and birds appear; trees warm up
            const life = k > 0.01;
            treeMat.color.copy(treeNightTint).lerp(treeDayTint, k);
            leaves.visible = life && !rm;
            leafMat.opacity = 0.9 * k;
            birdMat.opacity = 0.85 * k;
            for (const b of birds) b.bird.visible = life && !rm;
            batMat.opacity = 0.9 * (1 - k);
            for (const v of bats) v.bat.visible = k < 0.99 && !rm;
            for (const { sprite } of clouds) sprite.visible = k < 0.99;

            // Trail: the same 1px line in both themes. By morning it turns
            // sunrise yellow and its glow passes hide (additive light can't
            // show on a bright ground; see the blending switch below)
            pathLineMat.color.copy(pathNight).lerp(flagDay, k);
            const neon = k < 0.6;
            pathGlow.visible = neon;
            pathGlow2.visible = neon;

            // Flag + pole: additive cyan can't show on a bright sky
            flagMat.color.copy(flagNight).lerp(flagDay, k);
            flagMat.emissive.copy(flagNight).lerp(flagDay, k);
            poleMat.color.copy(flagNight).lerp(flagDay, k);
            const day = k > 0.5;
            if (day !== flagDayBlend) {
                flagDayBlend = day;
                const blend = day
                    ? THREE.NormalBlending
                    : THREE.AdditiveBlending;
                poleMat.blending = blend;
                poleMat.needsUpdate = true;
                pathLineMat.blending = blend;
                pathLineMat.needsUpdate = true;
            }
        }

        /* ── Celestial ────────────────────────────────────── */
        function targetSolar() {
            const warpHour = morningWarpHourRef.current;
            return morningWarpRef.current && typeof warpHour === 'number'
                ? getSolarClock(new Date(), warpHour)
                : getThemedSolarClock();
        }

        function updateCelestial() {
            const solar =
                sweepHour !== null
                    ? getSolarClock(new Date(), sweepHour)
                    : targetSolar();
            shownHour = solar.hour;
            const dayFactor = clamp01((solar.sunHeight + 0.12) / 1.05);
            const glareCut = 1 - dayFactor * 0.35;
            morningTarget = isMorningTheme() ? 1 : 0;
            sunUpTarget = solar.isDay ? 1 : 0;
            if (rm) {
                morningMix = morningTarget;
                sunUp = sunUpTarget;
            }
            applyMorning();

            // Sun / moon follow the live clock (the sky keeps the theme's hour).
            // The warp slider sets the time on purpose, so it keeps its own.
            const warping =
                morningWarpRef.current &&
                typeof morningWarpHourRef.current === 'number';
            let arc = warping ? solar.sunPhase % 0.5 : liveArcPhase();
            if (sweep && sweepHour !== null && !warping) {
                // Theme switch: the old body sets from its live place, then
                // the new one rises up to the same live place
                const q = solar.sunPhase % 0.5;
                arc =
                    solar.isDay === sweep.fromIsDay
                        ? arc +
                          (0.5 - arc) *
                              clamp01(
                                  (q - sweep.q0) /
                                      Math.max(1e-3, 0.5 - sweep.q0),
                              )
                        : arc * clamp01(q / Math.max(1e-3, sweep.q1));
            }
            const sunPhase = solar.isDay ? arc : arc + 0.5;
            const moonPhase = solar.isDay ? arc + 0.5 : arc;

            const sp = celestialPos(sunPhase, 18, 12);
            sunMesh.position.copy(sp);
            sunGlowSprite.position.copy(sp);
            sunLight.position.copy(sp);
            sunMesh.visible = solar.isDay;
            sunGlowSprite.visible = solar.isDay;
            sunGlowMat.opacity = 0.48 * glareCut;
            sunGlowSprite.scale.set(
                7.2 - dayFactor * 1.4,
                7.2 - dayFactor * 1.4,
                1,
            );
            sunLight.intensity = cfg.sunIntensity * (0.72 + dayFactor * 0.38);
            const mp = celestialPos(moonPhase, 18, 10);
            moonMesh.position.copy(mp);
            moonGlowSprite.position.copy(mp);
            moonMesh.visible = !solar.isDay;
            moonGlowSprite.visible = !solar.isDay;

            // Readability tuning: reduce haze and lift guide lines under strong daylight.
            (scene.fog as THREE.Fog).near = cfg.fogNear + dayFactor * 6;
            (scene.fog as THREE.Fog).far = cfg.fogFar + dayFactor * 10;
            gridMat.opacity = 0.1 + dayFactor * 0.08;
            pathGlowMat.opacity = 0.55 + dayFactor * 0.08;
            pathGlowMat2.opacity = 0.28 + dayFactor * 0.05;

            skyMat.uniforms.uSunHeight.value = solar.sunHeight;
            skyMat.uniforms.uSunPhase.value = solar.sunPhase;
            terrainMat.uniforms.uSunPhase.value = solar.sunPhase;
            terrainMat.uniforms.uDayFactor.value = dayFactor;
            // Darken background during day so text above stays readable
            if (overlayRef.current) {
                const morning =
                    document.documentElement.getAttribute('data-theme') ===
                    'light';
                const wash = morning
                    ? 'rgba(0,0,0,0)'
                    : `rgba(0,0,0,${(dayFactor * 0.28).toFixed(3)})`;
                // Written every frame during a sky sweep: skip no-op restyles
                if (wash !== lastWash) {
                    lastWash = wash;
                    overlayRef.current.style.background = wash;
                }
            }
        }
        updateCelestial();

        /* ── Animate ──────────────────────────────────────── */
        const clock = new THREE.Timer();
        let rafId: number;

        // LITE: draw every other display frame (~30 fps)
        const LITE_FRAME_MS = 1000 / 31;
        let lastFrameTs = 0;

        const animate = (ts = 0) => {
            rafId = requestAnimationFrame(animate);
            if (document.hidden) return;
            if (LITE) {
                if (ts - lastFrameTs < LITE_FRAME_MS) return;
                lastFrameTs = ts;
            }

            // Hold the scene still while the page's theme reveal runs, so the
            // reveal has the main thread; the sky sweep starts after it
            if (
                document.documentElement.classList.contains('theme-revealing')
            ) {
                const held = performance.now();
                morningLastTs = held;
                if (sweep) sweep.start = held;
                return;
            }

            // Poll shared storage so sky/terrain stay in sync even if an event was missed.
            readMorningWarpFromStorage();

            // THREE.Timer only advances when update() is called each frame.
            // Cap the step so the gap after a pause (hidden tab, theme reveal)
            // doesn't arrive as one huge jump.
            clock.update();
            const delta = rm ? 0 : Math.min(clock.getDelta(), 1 / 20);
            const elapsed = rm ? 2.5 : clock.getElapsed();

            const morningNow = performance.now();
            if (sweep) {
                const p = Math.min(
                    1,
                    (morningNow - sweep.start) / SKY_SWEEP_MS,
                );
                sweepHour = (sweep.from + sweep.span * easeInOut(p)) % 24;
                if (p >= 1) {
                    sweep = null;
                    sweepHour = null;
                }
                updateCelestial();
            }
            const morningDt = Math.min(
                0.1,
                (morningNow - morningLastTs) / 1000,
            );
            morningLastTs = morningNow;
            if (!rm) updateMorningLife(morningDt);
            if (morningMix !== morningTarget || sunUp !== sunUpTarget) {
                morningMix +=
                    (morningTarget - morningMix) * Math.min(1, morningDt * 2.5);
                if (Math.abs(morningTarget - morningMix) < 0.002)
                    morningMix = morningTarget;
                sunUp += (sunUpTarget - sunUp) * Math.min(1, morningDt * 4);
                if (Math.abs(sunUpTarget - sunUp) < 0.002) sunUp = sunUpTarget;
                applyMorning();
            }

            /* Cloth physics — Verlet integration + spring constraints */
            // gustEnv min 0.7 — wind never stops, only gusts
            const gustEnv = Math.sin(elapsed * 0.55) * 0.3 + 1.0;
            // Constant dominant base + two incommensurate modulations → never settles
            const baseWind =
                0.048 * gustEnv +
                Math.sin(elapsed * 1.8) * 0.016 * gustEnv +
                Math.sin(elapsed * 0.31 + 1.7) * 0.009 * gustEnv;
            // Integrate each particle
            for (let i = 0; i < clothPts.length; i++) {
                const p = clothPts[i];
                if (p.pinned) continue;
                const row = Math.floor(i / CW);
                const col = i % CW;
                // Per-row turbulence — rows move independently
                const turb =
                    Math.sin(elapsed * 5.0 + row * 1.5) * 0.013 * gustEnv;
                const windZ = baseWind + turb;
                const windX =
                    Math.sin(elapsed * 2.5 + row * 0.8) * 0.004 * gustEnv;
                // Dual-freq Y: primary wave + high-freq flutter — prevents equilibrium
                // Two incommensurate frequencies (3.5 & 7.3) never cancel together
                const windY =
                    (Math.sin(elapsed * 3.5 - row * 1.4 + col * 0.2) * 0.03 +
                        Math.sin(elapsed * 7.3 - row * 2.9 + col * 0.4) *
                            0.012) *
                    gustEnv;
                const vx = (p.pos.x - p.prev.x) * 0.97;
                const vy = (p.pos.y - p.prev.y) * 0.97;
                const vz = (p.pos.z - p.prev.z) * 0.97;
                p.prev.copy(p.pos);
                p.pos.x += vx + windX;
                p.pos.y += vy - 0.0015 + windY;
                p.pos.z += vz + windZ;
                // Pull gently back toward rest grid to keep a rectangular silhouette.
                p.pos.lerp(p.rest, 0.055);
            }
            // Slightly tighter constraints for natural cloth continuity.
            for (let iter = 0; iter < 4; iter++) {
                for (const s of clothSprings) {
                    const a = clothPts[s.a],
                        b = clothPts[s.b];
                    const dx = b.pos.x - a.pos.x;
                    const dy = b.pos.y - a.pos.y;
                    const dz = b.pos.z - a.pos.z;
                    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
                    const c = ((dist - s.rest) / dist) * 0.5;
                    if (!a.pinned) {
                        a.pos.x += dx * c;
                        a.pos.y += dy * c;
                        a.pos.z += dz * c;
                    }
                    if (!b.pinned) {
                        b.pos.x -= dx * c;
                        b.pos.y -= dy * c;
                        b.pos.z -= dz * c;
                    }
                }
            }
            // Upload to GPU
            for (let i = 0; i < clothPts.length; i++) {
                const { pos } = clothPts[i];
                flagPos.setXYZ(i, pos.x, pos.y, pos.z);
            }
            flagPos.needsUpdate = true;

            /* Lightning */
            const stormActive =
                !rm && weatherRef.storm && weatherRef.precip01 > 0.2;
            if (stormActive) {
                flashTimer += delta;
                if (!flashing && flashTimer >= nextFlash) {
                    flashing = true;
                    flashTimer = 0;
                    flash.intensity = 8 + Math.random() * 14;
                    const fade = () => {
                        flash.intensity *= 0.8;
                        if (flash.intensity > 0.1) setTimeout(fade, 16);
                        else {
                            flash.intensity = 0;
                            flashing = false;
                            nextFlash = 3 + Math.random() * 6;
                        }
                    };
                    setTimeout(fade, 16);
                }
            } else if (flash.intensity > 0) {
                flash.intensity = 0;
            }

            /* Clouds + scroll boost */
            if (!rm) {
                const boost = Math.max(0, scrollVel * 0.025);
                scrollVel *= 0.88;
                for (const { sprite, speed, wrapX } of clouds) {
                    sprite.position.x += speed * (1 + boost);
                    const m = sprite.material as THREE.SpriteMaterial;
                    const cloudLift = weatherRef.cloud01 * 0.42;
                    // Clouds clear away in the morning theme
                    m.opacity =
                        Math.min(0.85, cfg.cloudOpacity + cloudLift) *
                        (1 - morningMix * sunUp);
                    if (sprite.position.x > wrapX) sprite.position.x = -wrapX;
                }
            }

            /* Rain */
            const rainActive = !rm && weatherRef.precip01 > 0.16;
            rainLines.visible = rainActive;
            if (rainActive) {
                const rainBoost =
                    weatherRef.precip01 * 0.8 + weatherRef.wind01 * 0.35;
                rainMat.opacity = 0.15 + weatherRef.precip01 * 0.32;
                for (let i = 0; i < RAIN_COUNT; i++) {
                    const d = rainDrops[i];
                    d.y -= d.speed * (1 + rainBoost);
                    d.x += 0.009 + weatherRef.wind01 * 0.03;
                    if (d.y < -8) {
                        d.y = 16 + Math.random() * 6;
                        d.x = (Math.random() - 0.5) * 44;
                    }
                    rainPos[i * 6] = d.x;
                    rainPos[i * 6 + 1] = d.y;
                    rainPos[i * 6 + 2] = d.z;
                    rainPos[i * 6 + 3] = d.x + 0.12;
                    rainPos[i * 6 + 4] = d.y - 0.5;
                    rainPos[i * 6 + 5] = d.z;
                }
                (
                    rainGeo.attributes.position as THREE.BufferAttribute
                ).needsUpdate = true;
            }

            /* Star twinkle time */
            skyMat.uniforms.uTime.value = elapsed;

            /* Celestial (every 1s) */
            skyTimer += delta;
            if (skyTimer >= 1.0) {
                skyTimer = 0;
                updateCelestial();
            }

            /* Camera */
            const maxScroll = Math.max(
                1,
                document.documentElement.scrollHeight - window.innerHeight,
            );
            const rawScrollT = Math.min(1, window.scrollY / maxScroll);
            // Very slow ease — glides, not flies
            smoothScrollT += (rawScrollT - smoothScrollT) * 0.018;
            const camBase = camPath.getPoint(smoothScrollT);
            const lookAt = lookPath.getPoint(smoothScrollT);
            // Reduced mouse parallax
            const tgtX = camBase.x + mouse.x * 0.7;
            const tgtY = camBase.y - mouse.y * 0.3;
            camera.position.x += (tgtX - camera.position.x) * 0.03;
            camera.position.y += (tgtY - camera.position.y) * 0.03;
            camera.position.z += (camBase.z - camera.position.z) * 0.03;
            camera.lookAt(lookAt.x, lookAt.y, lookAt.z);

            // Keep cloth surface readable for users while staying attached to pole.
            updateFlagFacing();

            renderer.render(scene, camera);
        };

        animate();

        /* ── Cleanup ──────────────────────────────────────── */
        return () => {
            disposed = true;
            if (weatherTimer !== null) {
                window.clearInterval(weatherTimer);
            }
            weatherController?.abort();
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', resize);
            window.removeEventListener('mousemove', onMouse);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener(
                'sky-morning-warp',
                onMorningWarp as EventListener,
            );
            window.removeEventListener('themechange', onThemeChange);
            skyMat.dispose();
            (sunMesh.material as THREE.Material).dispose();
            sunGeo.dispose();
            sunGlowTex.dispose();
            (sunGlowSprite.material as THREE.SpriteMaterial).dispose();
            moonMesh.material.dispose();
            moonTex.dispose();
            moonGlowTex.dispose();
            (moonGlowSprite.material as THREE.SpriteMaterial).dispose();
            terrainGeo.dispose();
            terrainMat.dispose();
            gridGeo.dispose();
            gridMat.dispose();
            poleGeo.dispose();
            poleMat.dispose();
            flagGeo.dispose();
            flagMat.dispose();
            scene.remove(summitLight);
            pathLineGeo.dispose();
            pathLineMat.dispose();
            pathGlowMat.dispose();
            pathGlowMat2.dispose();
            treeGeo.dispose();
            treeMat.dispose();
            trees.dispose();
            leafGeo.dispose();
            leafMat.dispose();
            leafTex.dispose();
            leaves.dispose();
            wingGeo.dispose();
            birdMat.dispose();
            batWingGeo.dispose();
            batMat.dispose();

            cloudTex.dispose();
            for (const { sprite } of clouds)
                (sprite.material as THREE.SpriteMaterial).dispose();
            rainGeo.dispose();
            rainMat.dispose();
            renderer.dispose();
            if (container.contains(renderer.domElement))
                container.removeChild(renderer.domElement);
        };
    }, []);

    return (
        <div
            ref={containerRef}
            style={{
                position: 'fixed',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 0,
            }}
        >
            {/* Day-time readability overlay — darkens background so text above stays legible */}
            <div
                ref={overlayRef}
                style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0,0,0,0)',
                    pointerEvents: 'none',
                    transition: 'background 3s ease',
                }}
            />
        </div>
    );
}
