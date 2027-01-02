const $ = (s) => document.querySelector(s);
icons.gate = icons.route;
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
const terrainLayer = L.imageOverlay("data/relief.webp", extent, {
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
  icon("map-pin") + "<span>المسجد الحرام</span>",
  32,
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

  if (
    r.g === 2 &&
    r !== selected &&
    map.getZoom() < 14 &&
    ![0, 1, 17].includes(r.i)
  )
    label = "";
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
  updateBase();
}
function updateBase() {
  const detailed = map.getZoom() >= 13 || !extent.contains(map.getBounds());
  const dark = $("#relief").checked && !detailed;
  $("#map").classList.toggle("dark", dark || $("#sat").checked);
  polygon.setStyle(
    dark || $("#sat").checked
      ? { color: "#fbd78c", fillColor: "#ffcc6d", fillOpacity: 0.12 }
      : { color: "#08745c", fillColor: "#38af86", fillOpacity: 0.17 },
  );
  const base = $("#sat").checked ? satellite : detailed ? streets : null;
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
map.on("zoomend", renderMap).on("moveend", updateBase);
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
document.querySelectorAll("[name=base]").forEach(
  (el) =>
    (el.onchange = () => {
      terrainLayer.setUrl(
        $("#roads").checked ? "data/mecca.webp" : "data/relief.webp",
      );
      renderMap();
    }),
);
$("#dots").onchange = renderMap;
$("#outline").onchange = (e) =>
  e.target.checked ? polygon.addTo(map) : polygon.remove();
$("#handle").onclick = () => panel.classList.toggle("open");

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

$("#saved").onclick = () => {
  navigate(favorites && !front() ? "map" : "saved");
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
const archive = {
  "2-0": {
    file: "nour",
    label: "جبل النور (جبل حراء)",
    day: "١ يناير ٢٠٢٥",
    date: "2025-01-01",
    author: "Kaliper1",
    source: "Jabbal_An-Nour_(2024).jpg",
  },
  "0-0": {
    file: "taneem",
    label: "داخل مسجد السيدة عائشة بالتنعيم",
    day: "١ يناير ٢٠٢٥",
    date: "2025-01-01",
    author: "Kaliper1",
    source: "Masjid_al-Taneem_Interior.jpg",
  },
  "2-17": {
    file: "arafat",
    label: "جبل الرحمة في عرفات",
    day: "٢٥ أكتوبر ٢٠٢٥",
    date: "2025-10-25",
    author: "Edibiz",
    source: "Mount_Arafat(Jabal_ar-Ra%E1%B8%A5mah).jpg",
    cc0: true,
  },
};
function archivePhoto(id) {
  const photo = archive[id];
  if (!photo) return "";
  const cut = new Date();
  cut.setUTCFullYear(cut.getUTCFullYear() - 3);
  if (photo.date < cut.toISOString().slice(0, 10)) return "";
  return `<figure class="archive">
 <button class="scene" title="عرض الصورة الأرشيفية كاملة">
 <img src="data/archive/${photo.file}.jpg" alt="${photo.label}" />
 <span>${icon("maximize")}</span>
 </button>
 <figcaption><strong>صورة أرشيفية</strong><time datetime="${photo.date}">${photo.day}</time>
 <small>${photo.label} · <a href="https://commons.wikimedia.org/wiki/File:${photo.source}" target="_blank" rel="noopener">${photo.author}</a> · <a href="https://creativecommons.org/${photo.cc0 ? "publicdomain/zero/1.0/" : "licenses/by-sa/4.0/"}" target="_blank" rel="noopener">${photo.cc0 ? "CC0" : "CC BY-SA 4.0"}</a></small>
 </figcaption></figure>`;
}
function bindPhoto() {
  const photo = detail.querySelector(".archive");
  if (!photo) return;
  photo.querySelector("button").onclick = () => {
    const dialog = $("#photograph");
    dialog.replaceChildren(photo.cloneNode(true));
    const close = dialog.querySelector("button");
    close.title = "إغلاق";
    close.querySelector("span").innerHTML = icon("x");
    close.onclick = () => dialog.close();
    dialog.showModal();
  };
}

const viewer = $("#viewer");
const angles = ["الشمال", "الشرق", "الجنوب", "الغرب"];
const ranges = ["واسع", "متوسط", "قريب", "مرتفع"];
function viewsFor(r) {
  if (!grid[r.id]) return [];
  const overhead = {
    bearing: -1,
    level: 0,
    title: "من الأعلى",
    kind: "صورة فضائية · ٢٣ ديسمبر ٢٠٢٦",
    note: "صورة سينتينل ٢ لمحيط الموقع. الشمال أعلى الصورة، وعرض المشهد ٣٫٤ كم. دقة البكسل ١٠ أمتار، فلا تُرى الأعلام الفردية أو التفاصيل المعمارية.",
  };
  const note =
    "منظور محسوب من صورة سينتينل ٢ ونموذج ارتفاعات كوبرنيكوس الأقدم بدقة ٣٠ م. تمثل الدائرة مركز الإحداثيات وقد تحجب التضاريس الموقع. هذه محاكاة لتضاريس المنطقة، وليست لقطة درون.";
  return [
    overhead,
    ...angles.flatMap((angle, bearing) =>
      ranges.map((range, level) => ({
        bearing,
        level,
        title: "من " + angle + " · " + range,
        kind: "منظور تضاريسي",
        note,
      })),
    ),
  ];
}
function showGallery(r, views) {
  if (!views.length) return;
  let index = 0;
  const box = $("#gallery");
  const render = landscape(r.id);
  function draw(target, large) {
    const view = views[index];
    const aerial = view.bearing < 0;
    const label = aerial ? view.kind : view.kind + " " + view.title;
    target.innerHTML = `
   <button class="scene" title="${large ? "إغلاق" : "عرض المشهد كاملًا"}">
     <canvas width="800" height="440" aria-label="${r.title} · ${label}" role="img"></canvas>
     <i class="targetPoint" aria-hidden="true"></i>
     <span>${icon(large ? "x" : "maximize")}</span>
   </button>
   <div class="bearings" role="group" aria-label="اتجاه المشهد">
    ${["أعلى", ...angles].map((text, i) => `<button aria-pressed="${i === view.bearing + 1}" title="${i ? "من " + text : "من الأعلى"}">${text}</button>`).join("")}
   </div>
   <div class="caption">
     <span aria-live="polite">${label}</span>
     <div class="slides"><button title="المشهد السابق">${icon("chevron-right")}</button><b>${index + 1} / ${views.length}</b><button title="المشهد التالي">${icon("chevron-left")}</button></div>
   </div>
   ${aerial ? "" : `<div class="ranges" role="group" aria-label="زاوية التصوير">${ranges.map((range, i) => `<button aria-pressed="${i === view.level}">${range}</button>`).join("")}</div>`}
   ${large ? `<p>${view.note}</p><small>Contains modified Copernicus Sentinel data (2026)${aerial ? "" : " · Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA, all rights reserved"}</small>` : ""}`;
    const canvas = target.querySelector("canvas");
    render(canvas, view.bearing, view.level)
      .then(() => (canvas.dataset.ready = "true"))
      .catch(() => {
        if (canvas.isConnected)
          canvas.parentElement.innerHTML = "تعذّر تحميل المشهد";
      });
    target.querySelector(".scene").onclick = () => {
      if (large) return viewer.close();
      viewer.showModal();
      draw(viewer, true);
      viewer.querySelector(".scene").focus();
    };
    target.querySelectorAll(".bearings button").forEach(
      (b, i) =>
        (b.onclick = () => {
          const next = i === 0 ? 0 : 1 + (i - 1) * ranges.length + view.level;
          change(next - index, ".bearings button:nth-child(" + (i + 1) + ")");
        }),
    );
    target
      .querySelectorAll(".ranges button")
      .forEach(
        (b, i) =>
          (b.onclick = () =>
            change(
              i - view.level,
              ".ranges button:nth-child(" + (i + 1) + ")",
            )),
      );
    target
      .querySelectorAll(".slides button")
      .forEach((b, i) => (b.onclick = () => change(i ? 1 : -1)));
  }
  function change(delta, focus) {
    index = (index + delta + views.length) % views.length;
    const el = viewer.open ? viewer : box;
    draw(el, viewer.open);
    el.querySelector(
      focus ||
        (delta > 0
          ? ".slides button:last-child"
          : ".slides button:first-child"),
    )?.focus({ preventScroll: true });
  }
  viewer.onclose = () => {
    if (box.isConnected) {
      draw(box, false);
      box.querySelector(".scene").focus({ preventScroll: true });
    }
  };
  for (const el of [box, viewer]) {
    let start;
    el.ontouchstart = (e) => (start = e.touches[0]);
    el.ontouchend = (e) => {
      const delta = e.changedTouches[0].clientX - start.clientX;
      if (
        Math.abs(delta) > 45 &&
        Math.abs(delta) > Math.abs(e.changedTouches[0].clientY - start.clientY)
      )
        change(Math.sign(delta));
    };
    el.onkeydown = (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        change(e.key === "ArrowLeft" ? 1 : -1);
      }
    };
  }
  draw(box, false);
}
function openItem(r) {
  selected = r;
  $("#browse").hidden = true;
  detail.hidden = false;
  panel.classList.toggle("open", mobile() || !r.lat);
  let facts, description;
  if (r.g === 0) {
    facts = [
      ["الجهة", r.side],
      ["الطريق", r.road],
      ["المسافة بالطريق", r.km && r.km + " كم"],
      ["المسافة المباشرة", r.straight + " كم"],
      ["الشاخص في دراسة ٢٠٢٥", r.has ? "نعم" : "لا"],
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
  const views = viewsFor(r);
  const source = [
    "دراسة جامعة أم القرى · ٢٠٢٥",
    "مسح لجنة التحديد · ١٤١٧–١٤٣٠هـ",
    "دليل جبال مكة",
  ][r.g];
  const coords = r.lat ? `<bdi dir="ltr">${r.lat}, ${r.lng}</bdi>` : "";
  const metrics = facts.filter(
    ([k, v]) => v && k !== "مصدر الموقع" && !(r.g === 2 && k === "الارتفاع"),
  );
  const intro =
    r.id === "2-0"
      ? `<h3>الموقع والتضاريس</h3><p>يقع جبل النور على بُعد نحو ٤ كم شمال شرق المسجد الحرام، على يسار الطريق إلى الطائف. تبلغ مساحته نحو ٥ كم²، وتشتدّ انحداراته قرب القمة التي تشبه سنام الجمل.</p><h3>غار حراء</h3><p>في أعلى الجبل يقع غار حراء، حيث كان رسول الله ﷺ يتعبّد قبل البعثة، وفيه نزل عليه الوحي أول مرة.</p><details class="references"><summary>قراءة نص الدليل الأصلي</summary><p>${r.p}</p><p>${r.s}</p></details>`
      : `<p>${description}</p>`;
  detail.innerHTML = `
 <div class="actions"><button id="back" title="رجوع">${icon("arrow-right")}</button><span>${icon(symbols[r.g])}${["مداخل الحرم", "أعلام الحدود", "جبال مكة"][r.g]}</span><button id="save" title="حفظ المكان" class="${saved.has(r.id) ? "marked" : ""}">${icon("bookmark")}</button></div>
 ${views.length ? '<div id="gallery"></div>' : ""}
 <div class="cardHeading"><h2>${r.title}</h2>${r.g === 2 && r.h ? `<span title="الارتفاع">${icon("mountain")}${r.h} م</span>` : ""}</div>
 ${r.g === 2 ? "" : `<small class="source">${source}</small>`}
 ${metrics.map(([k, v]) => `<div class="between"><span>${k}</span><b>${v}</b></div>`).join("")}
 ${archivePhoto(r.id)}
 <div class="story">${intro}</div>
 <details class="references"><summary>المصادر${coords ? " والإحداثيات" : ""}</summary>
 <p>${source}</p>${r.src ? `<p>مصدر الموقع · ${r.src}</p>` : ""}${coords}
 ${
   views.length
     ? `<p>${views
         .map((v) => v.note)
         .filter((v, i, a) => a.indexOf(v) === i)
         .join("</p><p>")}</p>
 <a href="https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_37QED_20261223_0_L2A" target="_blank" rel="noopener">بيانات المشهد الفضائي ${icon("external-link")}</a>
 <small>Contains modified Copernicus Sentinel data (2026)</small>`
     : ""
 }
 </details>
 ${r.lat ? `<a class="primary" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}">${icon("navigation")}فتح في خرائط Google</a>` : ""}
 <div class="route"><button id="prev">${icon("chevron-right")}السابق</button><button id="next">التالي${icon("chevron-left")}</button></div>`;
  bindPhoto();
  showGallery(r, views);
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
    if (location.hash === "#jabal-al-nour")
      history.replaceState(null, "", "#peaks");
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
  if (front()) navigate("map");
  closeMenu();
  panel.classList.remove("open");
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

// The cover and interactive map share one boundary and Web Mercator projection.
function drawCover() {
  const origin = map.project([21.423, 39.8055], 12);
  const scale = 0.742;
  const point = (lat, lng) =>
    map
      .project([lat, lng], 12)
      .subtract(origin)
      .multiplyBy(scale)
      .add([510, 318]);
  const p = point(extent.getNorth(), extent.getWest());
  const path = atlas.ring
    .map(([lng, lat]) => {
      const q = point(lat, lng);
      return q.x.toFixed(1) + "," + q.y.toFixed(1);
    })
    .join(" ");
  const marks = atlas.gates
    .map((r, i) => {
      const { x, y } = point(r.lat, r.lng);
      const offset = {
        0: [0, -27],
        4: [24, 2],
        5: [30, 7],
        8: [0, 39],
        10: [-21, 34],
        11: [-8, -24],
        3: [-20, -23],
        2: [-12, -23],
      }[i];
      return `<g transform="translate(${x} ${y})"><circle r="11" fill="#f9ca6d" opacity=".22"/><circle r="6" fill="#ffdf93" stroke="#614323" stroke-width="2"/>${offset ? `<text text-anchor="${[4, 5].includes(i) ? "end" : "middle"}" x="${offset[0]}" y="${offset[1]}">${short[i]}</text>` : ""}</g>`;
    })
    .join("");
  const c = point(...center);
  $("#terrain").innerHTML =
    `<defs><filter id="light" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter></defs>
 <image x="${p.x}" y="${p.y}" width="${2816 * scale}" height="${1792 * scale}" href="data/relief.webp"/>
 <polygon points="${path}" fill="#ebbe61" fill-opacity=".08" stroke="#ffb641" stroke-width="9" filter="url(#light)"/>
 <polygon points="${path}" fill="#dbb16c" fill-opacity=".07" stroke="#ffdc8f" stroke-width="2.7" stroke-linejoin="round"/>
 ${marks}
 <g transform="translate(${c.x} ${c.y})"><circle r="31" fill="#ffc975" opacity=".2"/><circle r="19" fill="#ffc975" fill-opacity=".22" stroke="#ffe8ae"/><circle r="8" fill="#ffe0a2" stroke="white" stroke-width="2"/><text text-anchor="middle" y="61" style="font-size:29px">المسجد الحرام</text></g>`;
}
drawCover();
const front = () => document.body.classList.contains("front");
function closeMenu() {
  $("nav").classList.remove("expanded");
  $("#menu").setAttribute("aria-expanded", "false");
}
function navigate(page, push = true) {
  closeMenu();
  if (push && location.hash !== "#" + page)
    history.pushState(null, "", "#" + page);
  document.body.classList.toggle("front", page === "start");
  window.scrollTo(0, 0);
  if (front()) {
    $("#notice").hidden = true;
    locationLayer.clearLayers();
    return;
  }
  map.invalidateSize({ pan: false });
  panel.classList.remove("open");
  const savedGroup = items[group].some((r) => saved.has(r.id))
    ? group
    : Math.max(
        0,
        items.findIndex((rows) => rows.some((r) => saved.has(r.id))),
      );
  browse(
    page === "saved"
      ? savedGroup
      : Math.max(
          0,
          ["gates", "flags", "peaks"].indexOf(
            page === "jabal-al-nour" ? "peaks" : page,
          ),
        ),
    page === "saved",
  );
  if (
    page === "saved" ||
    page === "search" ||
    page === "peaks" ||
    page === "flags" ||
    page === "gates"
  )
    panel.classList.add("open");
  if (page === "jabal-al-nour") openItem(items[2][0]);
  if (page === "search") query.focus();
  $("#options").hidden = true;
}
$("#menu").onclick = () =>
  $("#menu").setAttribute(
    "aria-expanded",
    $("nav").classList.toggle("expanded"),
  );
$("#brand").onclick = $("#start").onclick = () => navigate("start");
$("#landscape").onclick =
  $("#home").onclick =
  $("#explore").onclick =
    () => navigate("map");
$("#verify").onclick = () => $("#locate").click();
$("#searchAll").onclick = () => navigate("search");
$("#about").onclick = () => {
  closeMenu();
  $("dialog").showModal();
};
document.querySelectorAll("[data-group]").forEach((button, i) => {
  button.insertAdjacentHTML("afterbegin", icon(symbols[i]));
  button.insertAdjacentHTML("beforeend", icon("chevron-left"));
  button.onclick = () => navigate(["gates", "flags", "peaks"][i]);
});
window.onpopstate = () => navigate(location.hash.slice(1) || "start", false);
window.onpopstate();
