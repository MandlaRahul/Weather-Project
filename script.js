// Skycast – Weather Forecasting Application
// Bootstrap 5 (UI) + GSAP (animations) + Open-Meteo API (free, no key needed).

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WX_URL = "https://api.open-meteo.com/v1/forecast";

const $ = (id) => document.getElementById(id);
const el = {
  form: $("searchForm"), input: $("cityInput"), locate: $("locateBtn"), recent: $("recent"),
  alertBox: $("alertBox"), alertText: $("alertText"), loader: $("loader"), weather: $("weather"),
  city: $("cityName"), dateTime: $("dateTime"), badge: $("conditionBadge"),
  heroIcon: $("heroIcon"), temp: $("temp"), hi: $("hi"), lo: $("lo"), sunrise: $("sunrise"),
  feels: $("feels"), humidity: $("humidity"), humBar: $("humBar"), wind: $("wind"), pressure: $("pressure"),
  forecast: $("forecast"),
};

let unit = "celsius";
let lastPlace = null;
let iconBob = null;

/* Weather code -> [description, day icon, night icon, theme, icon colour] */
const WMO = {
  0:  ["Clear sky",        "bi-sun-fill",                 "bi-moon-stars-fill",       "clear",  "#ffd54a"],
  1:  ["Mainly clear",     "bi-cloud-sun-fill",           "bi-cloud-moon-fill",       "clear",  "#ffe082"],
  2:  ["Partly cloudy",    "bi-cloud-sun-fill",           "bi-cloud-moon-fill",       "cloudy", "#ffe082"],
  3:  ["Overcast",         "bi-cloud-fill",               "bi-cloud-fill",            "cloudy", "#e3eaf5"],
  45: ["Fog",              "bi-cloud-fog2-fill",          "bi-cloud-fog2-fill",       "cloudy", "#dfe6ee"],
  48: ["Rime fog",         "bi-cloud-fog2-fill",          "bi-cloud-fog2-fill",       "cloudy", "#dfe6ee"],
  51: ["Light drizzle",    "bi-cloud-drizzle-fill",       "bi-cloud-drizzle-fill",    "rainy",  "#9fd3ff"],
  53: ["Drizzle",          "bi-cloud-drizzle-fill",       "bi-cloud-drizzle-fill",    "rainy",  "#9fd3ff"],
  55: ["Dense drizzle",    "bi-cloud-rain-fill",          "bi-cloud-rain-fill",       "rainy",  "#8ecbff"],
  61: ["Light rain",       "bi-cloud-rain-fill",          "bi-cloud-rain-fill",       "rainy",  "#8ecbff"],
  63: ["Rain",             "bi-cloud-rain-fill",          "bi-cloud-rain-fill",       "rainy",  "#7ec0ff"],
  65: ["Heavy rain",       "bi-cloud-rain-heavy-fill",    "bi-cloud-rain-heavy-fill", "rainy",  "#6fb5ff"],
  71: ["Light snow",       "bi-cloud-snow-fill",          "bi-cloud-snow-fill",       "snow",   "#ffffff"],
  73: ["Snow",             "bi-cloud-snow-fill",          "bi-cloud-snow-fill",       "snow",   "#ffffff"],
  75: ["Heavy snow",       "bi-snow2",                    "bi-snow2",                 "snow",   "#ffffff"],
  80: ["Rain showers",     "bi-cloud-rain-fill",          "bi-cloud-rain-fill",       "rainy",  "#8ecbff"],
  81: ["Rain showers",     "bi-cloud-rain-heavy-fill",    "bi-cloud-rain-heavy-fill", "rainy",  "#6fb5ff"],
  82: ["Violent showers",  "bi-cloud-lightning-rain-fill","bi-cloud-lightning-rain-fill","rainy","#ffd54a"],
  95: ["Thunderstorm",     "bi-cloud-lightning-rain-fill","bi-cloud-lightning-rain-fill","rainy","#ffd54a"],
  96: ["Thunderstorm, hail","bi-cloud-lightning-rain-fill","bi-cloud-lightning-rain-fill","rainy","#ffd54a"],
  99: ["Severe thunderstorm","bi-cloud-lightning-rain-fill","bi-cloud-lightning-rain-fill","rainy","#ffd54a"],
};
const wmo = (code) => WMO[code] || ["Unknown", "bi-thermometer-half", "bi-thermometer-half", "clear", "#fff"];

/* Background gradients per theme */
const THEMES = {
  clear:  ["#1e90ff", "#48c6ef"],
  cloudy: ["#5c6b8a", "#8e9eb8"],
  rainy:  ["#2c3e50", "#4ca1af"],
  snow:   ["#7f9cc4", "#b6d4f0"],
  night:  ["#0f0c29", "#302b63"],
};

/* ---------------- GSAP helpers ---------------- */
function applyTheme(name) {
  const [c1, c2] = THEMES[name] || THEMES.clear;
  gsap.to(document.body, { "--bg1": c1, "--bg2": c2, duration: 1.4, ease: "power2.inOut" });
}

function countTo(node, to, suffix = "") {
  const state = { v: parseFloat(node.dataset.v) || 0 };
  node.dataset.v = to;
  gsap.to(state, {
    v: to, duration: 1.2, ease: "power2.out",
    onUpdate: () => (node.textContent = Math.round(state.v) + suffix),
  });
}

function introAnimation() {
  gsap.from("#header", { y: -30, opacity: 0, duration: 0.8, ease: "power3.out" });
  gsap.from("#searchForm", { y: 30, opacity: 0, duration: 0.8, delay: 0.15, ease: "power3.out" });

  // Floating background blobs
  document.querySelectorAll(".blob").forEach((b, i) => {
    gsap.to(b, {
      x: gsap.utils.random(-80, 80), y: gsap.utils.random(-60, 60),
      scale: gsap.utils.random(0.85, 1.25),
      duration: gsap.utils.random(6, 10), repeat: -1, yoyo: true, ease: "sine.inOut", delay: i * 0.4,
    });
  });

  // Subtle mouse parallax on blobs
  const movers = [...document.querySelectorAll(".blob")].map((b, i) => ({
    x: gsap.quickTo(b, "xPercent", { duration: 1.2, ease: "power3" }),
    y: gsap.quickTo(b, "yPercent", { duration: 1.2, ease: "power3" }),
    k: (i + 1) * 6,
  }));
  window.addEventListener("mousemove", (e) => {
    const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
    movers.forEach((m) => { m.x(nx * m.k); m.y(ny * m.k); });
  });
}

function animateWeather() {
  const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
  tl.fromTo("#heroCard", { y: 40, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.7, clearProps: "all" })
    .fromTo("#heroIcon", { scale: 0, rotation: -45 }, { scale: 1, rotation: 0, duration: 0.9, ease: "back.out(2)" }, "-=0.5")
    .fromTo(".stat-card", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.09, clearProps: "all" }, "-=0.5")
    .fromTo(".day-card", { y: 30, opacity: 0, scale: 0.9 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, stagger: 0.08, clearProps: "all" }, "-=0.3")
    .fromTo(".mini", { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.07, clearProps: "all" }, "-=1.2");

  // Gentle floating weather icon
  if (iconBob) iconBob.kill();
  iconBob = gsap.to("#heroIcon", { y: -10, duration: 2, repeat: -1, yoyo: true, ease: "sine.inOut" });
}

/* ---------------- UI state ---------------- */
function showError(msg) {
  el.alertText.textContent = msg;
  el.alertBox.classList.remove("d-none");
  gsap.fromTo(el.alertBox, { x: -12, opacity: 0 }, { x: 0, opacity: 1, duration: 0.8, ease: "elastic.out(1, 0.35)" });
}
function hideError() { el.alertBox.classList.add("d-none"); }
function setLoading(on) { el.loader.classList.toggle("d-none", !on); }

/* ---------------- API ---------------- */
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Network error (" + res.status + "). Please try again.");
  return res.json();
}

async function geocode(city) {
  const data = await getJSON(`${GEO_URL}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
  if (!data.results || !data.results.length) throw new Error(`Couldn't find "${city}". Check the spelling and try again.`);
  const r = data.results[0];
  return { name: [r.name, r.admin1, r.country].filter(Boolean).join(", "), latitude: r.latitude, longitude: r.longitude };
}

function fetchWeather(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise",
    forecast_days: 5,
    timezone: "auto",
    temperature_unit: unit,
    wind_speed_unit: unit === "celsius" ? "kmh" : "mph",
  });
  return getJSON(`${WX_URL}?${params}`);
}

/* ---------------- Render ---------------- */
function render(place, data) {
  const c = data.current, d = data.daily;
  const deg = unit === "celsius" ? "°C" : "°F";
  const windUnit = unit === "celsius" ? "km/h" : "mph";
  const [desc, dayIcon, nightIcon, theme, color] = wmo(c.weather_code);

  el.city.textContent = place.name;
  el.dateTime.textContent = new Date(c.time).toLocaleString(undefined, {
    weekday: "long", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  el.badge.textContent = desc;
  el.heroIcon.className = "bi hero-icon " + (c.is_day ? dayIcon : nightIcon);
  el.heroIcon.style.color = c.is_day ? color : "#f1f1ff";

  el.hi.textContent = Math.round(d.temperature_2m_max[0]) + "°";
  el.lo.textContent = Math.round(d.temperature_2m_min[0]) + "°";
  el.sunrise.textContent = new Date(d.sunrise[0]).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  el.pressure.textContent = Math.round(c.pressure_msl) + " hPa";
  el.wind.textContent = Math.round(c.wind_speed_10m) + " " + windUnit;

  el.forecast.innerHTML = d.time.map((day, i) => {
    const name = i === 0 ? "Today" : new Date(day + "T00:00").toLocaleDateString(undefined, { weekday: "short" });
    const [, ic, , , col] = wmo(d.weather_code[i]);
    return `<div class="col">
      <div class="glass day-card">
        <div class="d">${name}</div>
        <i class="bi ${ic} i" style="color:${col}"></i>
        <div class="t">${Math.round(d.temperature_2m_max[i])}° <span>${Math.round(d.temperature_2m_min[i])}°</span></div>
      </div>
    </div>`;
  }).join("");

  el.weather.classList.remove("d-none");
  applyTheme(c.is_day ? theme : "night");
  animateWeather();

  // Animated numbers
  countTo(el.temp, Math.round(c.temperature_2m), deg);
  countTo(el.feels, Math.round(c.apparent_temperature), deg);
  countTo(el.humidity, c.relative_humidity_2m, "%");
  gsap.to(el.humBar, { width: c.relative_humidity_2m + "%", duration: 1.2, ease: "power2.out" });
}

/* ---------------- Flow ---------------- */
async function loadPlace(place) {
  hideError();
  setLoading(true);
  try {
    const data = await fetchWeather(place);
    lastPlace = place;
    setLoading(false);
    render(place, data);
    saveRecent(place);
  } catch (err) {
    setLoading(false);
    showError(err.message || "Something went wrong.");
  }
}

async function searchCity(city) {
  hideError();
  setLoading(true);
  try {
    const place = await geocode(city);
    await loadPlace(place);
  } catch (err) {
    setLoading(false);
    el.weather.classList.add("d-none");
    showError(err.message || "Something went wrong.");
  }
}

/* ---------------- Recent searches ---------------- */
function getRecent() {
  try { return JSON.parse(localStorage.getItem("skycastRecent")) || []; } catch { return []; }
}
function saveRecent(place) {
  try {
    const list = getRecent().filter((p) => p.name !== place.name);
    list.unshift(place);
    localStorage.setItem("skycastRecent", JSON.stringify(list.slice(0, 5)));
  } catch { /* storage unavailable */ }
  renderRecent();
}
function renderRecent() {
  el.recent.innerHTML = "";
  getRecent().forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "recent-chip";
    b.innerHTML = `<i class="bi bi-clock-history me-1"></i>${p.name.split(",")[0]}`;
    b.title = p.name;
    b.addEventListener("click", () => loadPlace(p));
    el.recent.appendChild(b);
  });
  gsap.from(".recent-chip", { scale: 0.8, opacity: 0, duration: 0.4, stagger: 0.06, ease: "back.out(2)", clearProps: "all" });
}

/* ---------------- Events ---------------- */
el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = el.input.value.trim();
  if (city) searchCity(city);
});

document.querySelectorAll('input[name="unit"]').forEach((r) =>
  r.addEventListener("change", () => {
    unit = r.value;
    if (lastPlace) loadPlace(lastPlace);
  })
);

el.locate.addEventListener("click", () => {
  if (!navigator.geolocation) return showError("Geolocation is not supported by your browser.");
  hideError();
  setLoading(true);
  navigator.geolocation.getCurrentPosition(
    (pos) => loadPlace({ name: "Your location", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    () => { setLoading(false); showError("Location access denied. Try searching by city instead."); }
  );
});

// Button press micro-interaction
document.querySelectorAll(".btn").forEach((b) => {
  b.addEventListener("mousedown", () => gsap.to(b, { scale: 0.94, duration: 0.1 }));
  ["mouseup", "mouseleave"].forEach((ev) => b.addEventListener(ev, () => gsap.to(b, { scale: 1, duration: 0.3, ease: "back.out(3)" })));
});

/* ---------------- Init ---------------- */
introAnimation();
renderRecent();
searchCity("Hyderabad");
