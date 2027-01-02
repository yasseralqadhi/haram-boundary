const $ = (s) => document.querySelector(s);
icons.gate =
  '<path d="M2 21h20M4 21V6h16v15M3 6V3h18v3M8 21v-6q0-3 4-5 4 2 4 5v6M6 3V1m12 2V1"/>';
function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
const groups = [atlas.gates, atlas.flags, atlas.peaks],
  symbols = ["gate", "flag", "mountain"];
const names = ["المداخل", "الأعلام", "الجبال"],
  tabs = [...document.querySelectorAll(".tabs button")];
const panel = $("aside"),
  query = $("#query"),
  list = $("#list"),
  detail = $("#detail");
$("#locate").setAttribute("aria-label", "تحديد موقعي");
const mobile = () => matchMedia("(max-width:850px)").matches;
const format = (n) => n.toLocaleString("en-US");
const normalize = (s) =>
  s
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ً-ْـ]/g, "")
    .replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c));
const items = groups.map((rows, g) =>
  rows.map((r, i) => {
    const title = [
      r.name,
      "العَلَم رقم " + r.n,
      (/^(جبل|الجبل)/.test(r.n) ? "" : "جبل ") + r.n,
    ][g];
    const sub = [r.road, r.area, r.h ? r.h + " م" : r.p || r.a || "جبال مكة"][
      g
    ];
    return {
      ...r,
      title,
      sub,
      g,
      i,
      id: g + "-" + i,
      search: normalize([title, sub, r.a, r.side, r.dir].join(" ")),
    };
  }),
);
let group = 0,
  selected = null,
  favorites = false,
  saved = new Set();
try {
  saved = new Set(JSON.parse(localStorage.getItem("places") || "[]"));
} catch {}
const map = L.map("map", {
  zoomControl: false,
  zoomSnap: 0.1,
  zoomDelta: 0.8,
  minZoom: 9,
  maxZoom: 19,
  attributionControl: false,
});
L.control.attribution({ prefix: false }).addTo(map);
const extent = L.latLngBounds(
  map.unproject([2496 * 256, 1795 * 256], 12),
  map.unproject([2507 * 256, 1802 * 256], 12),
);
L.imageOverlay("data/mecca.webp", extent, {
  attribution:
    '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · OpenFreeMap · Mapzen',
}).addTo(map);
const satellite = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { attribution: "Esri World Imagery", maxZoom: 19 },
);
const streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
});
const polygon = L.polygon(
  atlas.ring.map(([x, y]) => [y, x]),
  {
    color: "#08745c",
    weight: 3,
    fillColor: "#38af86",
    fillOpacity: 0.17,
    interactive: false,
    smoothFactor: 0.4,
  },
).addTo(map);
const pins = L.layerGroup().addTo(map),
  labels = L.layerGroup().addTo(map),
  dots = L.layerGroup();
const center = [21.42248, 39.82422];
function marker(pos, cls, html, size, title) {
  return L.marker(pos, {
    title,
    interactive: cls.includes("pin"),
    keyboard: cls.includes("pin"),
    icon: L.divIcon({ className: cls, html, iconSize: [size, size] }),
  });
}
marker(
  center,
  "holy",
  '<img src="kaaba.svg" alt=""><span>المسجد الحرام</span>',
  44,
  "المسجد الحرام",
)
  .setZIndexOffset(2000)
  .addTo(map);
const sides = [
  "up",
  "up",
  "left",
  "left",
  "right",
  "right",
  "right",
  "right",
  "",
  "",
  "left",
  "left",
  "right",
];
const short = [
  "التنعيم",
  "الفيحاء",
  "السلامة",
  "العسيلة",
  "الجعرانة",
  "طريق السيل",
  "الراشدية",
  "العابدية",
  "الحسينية",
  "العكيشية",
  "طريق الليث",
  "الحديبية",
  "الشميسي",
];
function showPin(r) {
  const small = map.getZoom() < 11.25;
  let label = r.g === 0 ? short[r.i] : r.title;
  if (
    r !== selected &&
    ((small && (mobile() || [1, 3, 11, 12].includes(r.i))) ||
      (r.g === 1 && favorites))
  )
    label = "";
  if (r.g === 1 && r !== selected) label = "";
  const side = r.g === 0 ? sides[r.i] : "up";
  const m = marker(
    [r.lat, r.lng],
    "pin " + side + (r === selected ? " chosen" : ""),
    icon(symbols[r.g]) + "<span>" + label + "</span>",
    small ? 27 : 35,
    r.title,
  );
  m.on("click", () => openItem(r)).addTo(pins);
  if (r.g === 0 && r.i >= 11) {
    const gap =
      map.latLngToLayerPoint(items[0][12]).x -
      map.latLngToLayerPoint(items[0][11]).x;
    m.getElement().style.translate =
      (r.i === 11 ? -1 : 1) * Math.max(0, ((small ? 30 : 38) - gap) / 2) + "px";
  }
  if (r === selected) m.setZIndexOffset(3000);
}
function renderMap() {
  pins.clearLayers();
  labels.clearLayers();
  const zoom = map.getZoom();
  const visible = favorites
    ? items.flat().filter((r) => saved.has(r.id))
    : items[group];
  visible
    .filter((r) => r.lat && (favorites || r.g !== 1) && r !== selected)
    .forEach(showPin);
  if (selected?.lat) showPin(selected);
  if (!mobile() && zoom >= 11.25 && zoom < 13 && !$("#sat").checked) {
    for (const [lat, lng, name] of [
      [21.39, 39.87, "العزيزية"],
      [21.413, 39.895, "مِنى"],
      [21.37, 39.91, "مزدلفة"],
      [21.36, 39.988, "عرفات"],
      [21.423, 39.74, "أم الجود"],
      [21.45, 39.865, "جبل النور"],
      [21.364, 39.73, "ولي العهد"],
    ]) {
      if (name === "جبل النور" && group === 2) continue;
      marker([lat, lng], "label", name, 0, name).addTo(labels);
    }
  }
  if ((group === 1 && !favorites) || $("#dots").checked) {
    if (!map.hasLayer(dots)) dots.addTo(map);
    dots.eachLayer((m) => m.setRadius(zoom > 14 ? 6 : zoom > 12 ? 4 : 3));
  } else dots.remove();
  const base = $("#sat").checked
    ? satellite
    : zoom >= 13 || !extent.contains(map.getBounds())
      ? streets
      : null;
  for (const layer of [satellite, streets]) {
    if (base === layer) layer.addTo(map);
    else layer.remove();
  }
}
map.createPane("survey").style.zIndex = 450;
const renderer = L.canvas({ pane: "survey", tolerance: 4 });
items[1].forEach((r) =>
  L.circleMarker([r.lat, r.lng], {
    pane: "survey",
    renderer,
    radius: 3,
    color: "#fff",
    weight: 1,
    fillColor: "#076857",
    fillOpacity: 1,
  })
    .on("click", () => openItem(r))
    .addTo(dots),
);
function padding() {
  return mobile()
    ? {
        paddingTopLeft: [22, 38],
        paddingBottomRight: [22, map.getSize().y * 0.34 + 68],
      }
    : {
        paddingTopLeft: [100, 65],
        paddingBottomRight: [panel.offsetWidth + 110, 112],
      };
}
function overview() {
  map.fitBounds(polygon.getBounds(), { ...padding(), animate: false });
}
function focusPoint(point, zoom) {
  const p = padding();
  map.setView(
    map.unproject(
      map
        .project(point, zoom)
        .add(
          L.point(p.paddingBottomRight).subtract(p.paddingTopLeft).divideBy(2),
        ),
      zoom,
    ),
    zoom,
    { animate: false },
  );
}
overview();
map.on("zoomend", renderMap).on("moveend", () => {
  if (!$("#sat").checked) {
    if (!extent.contains(map.getBounds())) streets.addTo(map);
    else if (map.getZoom() < 13) streets.remove();
  }
});
map.on("click", () => {
  $("#options").hidden = true;
  panel.classList.remove("open");
});
map.on("resize", () => {
  if (!selected) overview();
  renderMap();
});
$("#fit").onclick = () => {
  panel.classList.remove("open");
  overview();
};
$("#plus").onclick = () => map.zoomIn();
$("#minus").onclick = () => map.zoomOut();
$("#layers").onclick = () => ($("#options").hidden = !$("#options").hidden);
$("#sat").onchange = $("#dots").onchange = renderMap;
$("#outline").onchange = (e) =>
  e.target.checked ? polygon.addTo(map) : polygon.remove();
$("#handle").onclick = () => panel.classList.toggle("open");
$("#about").onclick = () => $("dialog").showModal();
function results() {
  const term = normalize(query.value.trim());
  const words = term.split(/\s+/);
  const rows = (term ? items.flat() : items[group]).filter(
    (r) =>
      (!favorites || saved.has(r.id)) &&
      (/^\d+$/.test(term)
        ? r.g === 1 && r.n === +term
        : words.every((w) => r.search.includes(w))),
  );
  $("#count").textContent = term
    ? "نتائج البحث (" + format(rows.length) + ")"
    : (favorites
        ? "المحفوظات"
        : ["مداخل الحرم", "أعلام الحد", "جبال مكة"][group]) +
      " (" +
      format(rows.length) +
      ")";
  list.innerHTML =
    rows
      .map(
        (r) =>
          `<button class="row" data-id="${r.id}"><i>${r.g === 1 ? r.n : icon(symbols[r.g])}</i><span><strong>${r.title}<small>${r.sub || ""}</small></strong>${icon("chevron-left")}</span></button>`,
      )
      .join("") ||
    '<p class="empty">' +
      (term
        ? "لا توجد نتائج مطابقة"
        : "لا توجد محفوظات في هذا القسم. افتح بطاقة واضغط على رمز الحفظ.") +
      "</p>";
  list.scrollTop = 0;
}
function browse(g = 0, onlySaved = false) {
  group = g;
  favorites = onlySaved;
  selected = null;
  $("#title").textContent = favorites ? "المحفوظات" : "استكشف الحرم";
  $("#home").classList.toggle("active", !favorites);
  $("#saved").classList.toggle("active", favorites);
  $("#key").textContent = favorites ? "المحفوظات" : names[g];
  tabs.forEach((el, i) => el.classList.toggle("active", i === g));
  query.value = "";
  detail.hidden = true;
  $("#browse").hidden = false;
  results();
  overview();
  renderMap();
}
tabs.forEach(
  (el, i) =>
    (el.onclick = () => {
      browse(i, favorites);
      panel.classList.add("open");
    }),
);
$("#home").onclick = () => browse();
$("#saved").onclick = () => {
  browse(group, !favorites);
  panel.classList.add("open");
};
query.oninput = results;
query.onfocus = () => panel.classList.add("open");
list.onclick = (e) => {
  const id = e.target.closest("button")?.dataset.id;
  if (id) {
    const [g, i] = id.split("-");
    openItem(items[g][i]);
  }
};
function openItem(r) {
  selected = r;
  $("#browse").hidden = true;
  detail.hidden = false;
  panel.classList.toggle("open", !r.lat);
  let facts, description;
  if (r.g === 0) {
    facts = [
      ["الجهة", r.side],
      ["الطريق", r.road],
      ["المسافة بالطريق", r.km && r.km + " كم"],
      ["المسافة المباشرة", r.straight + " كم"],
      ["وجود الشاخص", r.has ? "نعم" : "لا"],
    ];
    description =
      r.note + (r.miles ? "<p>في كتب الفقه&#58; " + r.miles + "</p>" : "");
  } else if (r.g === 1) {
    const value = (n, bit) =>
      n != null && format(n) + " م" + (r.unc & bit ? " (قراءة غير مؤكدة)" : "");
    facts = [
      ["المنطقة", r.area],
      ["الجهة", r.dir],
      ["الارتفاع", value(r.elev, 1)],
      ["البعد عن الكعبة", value(r.kaaba, 2)],
      ["عن العَلَم السابق", value(r.prev, 4)],
      ["صفحة الجدول", r.page],
      ["صفحة الوصف", r.desc.page],
    ];
    description =
      r.desc.text +
      (r.desc.quality === 1 ? " (قراءة غير مؤكدة)" : "") +
      "<p>الوصف حسب المسح الميداني ١٤١٧–١٤٣٠هـ.</p>";
  } else {
    facts = [
      ["الارتفاع", r.h && r.h + " م"],
      ["مصدر الموقع", r.src],
    ];
    description = [
      r.p,
      r.s,
      !r.lat ? "لا تتوفر إحداثيات موثقة لهذا الجبل." : "",
    ]
      .filter(Boolean)
      .join("</p><p>");
  }
  detail.innerHTML = `<div class="actions"><button id="back" title="رجوع">${icon("arrow-right")}</button><button id="save" title="حفظ المكان" class="${saved.has(r.id) ? "marked" : ""}">${icon("bookmark")}</button></div>
 <h2>${r.title}</h2>${facts
   .filter((f) => f[1])
   .map(
     ([k, v]) =>
       '<div class="between"><span>' + k + "</span><b>" + v + "</b></div>",
   )
   .join("")}
 <p>${description}</p>${r.lat ? `<div dir="ltr">${r.lat}, ${r.lng}</div><a class="primary" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}">${icon("navigation")}فتح في خرائط Google</a>` : ""}
 <div class="route"><button id="prev">${icon("chevron-right")}السابق</button><button id="next">التالي${icon("chevron-left")}</button></div>`;
  detail.scrollTop = 0;
  $("#save").onclick = (e) => {
    if (saved.has(r.id)) saved.delete(r.id);
    else saved.add(r.id);
    e.currentTarget.classList.toggle("marked", saved.has(r.id));
    try {
      localStorage.setItem("places", JSON.stringify([...saved]));
    } catch {
      notice("تعذّر الحفظ الدائم على الجهاز.");
    }
    if (favorites) results();
  };
  $("#back").onclick = () => {
    selected = null;
    detail.hidden = true;
    $("#browse").hidden = false;
    overview();
    renderMap();
    panel.classList.add("open");
  };
  const arr = items[r.g];
  $("#prev").onclick = () => openItem(arr[(r.i + arr.length - 1) % arr.length]);
  $("#next").onclick = () => openItem(arr[(r.i + 1) % arr.length]);
  if (r.lat) focusPoint([r.lat, r.lng], r.g === 1 ? 16 : 12.8);
  else overview();
  renderMap();
}
browse();

// Project each segment onto the local tangent plane to measure the shortest distance.
function measure(lat, lng) {
  let inside = false,
    nearest = Infinity;
  const ring = atlas.ring,
    scale = (6371000 * Math.PI) / 180,
    dx = scale * Math.cos((lat * Math.PI) / 180);
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [u, v] = ring[j];
    if (y > lat !== v > lat && lng < x + ((u - x) * (lat - y)) / (v - y))
      inside = !inside;
    const ax = (x - lng) * dx,
      ay = (y - lat) * scale,
      bx = (u - x) * dx,
      by = (v - y) * scale;
    const t = Math.max(
      0,
      Math.min(1, -(ax * bx + ay * by) / (bx * bx + by * by || 1)),
    );
    nearest = Math.min(nearest, Math.hypot(ax + t * bx, ay + t * by));
  }
  return { inside, nearest };
}
const locationLayer = L.layerGroup().addTo(map);
function notice(message) {
  const box = $("#notice");
  box.hidden = false;
  box.innerHTML = '<button title="إغلاق">' + icon("x") + "</button>" + message;
  box.querySelector("button").onclick = () => {
    box.hidden = true;
    locationLayer.clearLayers();
  };
}
function distance(n) {
  return n >= 1000 ? (n / 1000).toFixed(2) + " كم" : Math.round(n) + " م";
}
$("#locate").onclick = () => {
  if (!navigator.geolocation)
    return notice("يتطلب تحديد الموقع اتصالًا آمنًا ومتصفحًا يدعم الموقع.");
  $("#locate").disabled = true;
  notice("جارٍ تحديد موقعك…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      $("#locate").disabled = false;
      if ($("#notice").hidden) return;
      const { latitude: lat, longitude: lng, accuracy } = coords;
      const point = [lat, lng];
      const { inside, nearest } = measure(lat, lng);
      const status =
        nearest <= accuracy + 30
          ? "لا يمكن الجزم بموقعك بالنسبة للحد"
          : inside
            ? "أنت داخل الحرم بحسب الخريطة"
            : "أنت خارج الحرم بحسب الخريطة";
      const d =
        nearest > 60000
          ? Math.min(...atlas.ring.map(([x, y]) => map.distance(point, [y, x])))
          : nearest;
      notice(
        "<b>" +
          status +
          "</b><br>أقرب حد على بُعد " +
          distance(d) +
          " تقريبًا<br>دقة الموقع ± " +
          distance(accuracy) +
          " · النتيجة استرشادية",
      );
      panel.classList.remove("open");
      locationLayer.clearLayers();
      L.circle(point, { radius: accuracy, color: "#2671c9", weight: 1 }).addTo(
        locationLayer,
      );
      L.circleMarker(point, {
        color: "white",
        radius: 9,
        weight: 3,
        fillColor: "#2671c9",
        fillOpacity: 1,
      }).addTo(locationLayer);
      focusPoint(point, nearest < 500 ? 15 : 12);
    },
    (err) => {
      $("#locate").disabled = false;
      if (!$("#notice").hidden)
        notice(
          err.code === 1
            ? "لم يُسمح بالوصول إلى الموقع. فعّل إذن الموقع في المتصفح ثم أعد المحاولة."
            : "تعذّر تحديد موقعك. تأكد من تشغيل خدمات الموقع وأعد المحاولة.",
        );
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
  );
};
let startY;
panel.addEventListener(
  "touchstart",
  (e) => {
    startY = e.touches[0].clientY;
  },
  { passive: true },
);
panel.addEventListener("touchend", (e) => {
  const dy = e.changedTouches[0].clientY - startY;
  if (dy < -40) panel.classList.add("open");
  if (dy > 40 && !(detail.hidden ? list : detail).scrollTop)
    panel.classList.remove("open");
});
