// Local Sentinel-2 true-colour and Copernicus DEM tiles, EPSG:32637.
// grid positions are measured in 10 m cells from (560000 E, 2390000 N).
const landscape = (() => {
  const tileCache = new Map();
  function tile(path) {
    if (!tileCache.has(path)) {
      const img = new Image();
      img.src = "data/region/" + path;
      tileCache.set(
        path,
        img
          .decode()
          .then(() => img)
          .catch((error) => {
            tileCache.delete(path);
            throw error;
          }),
      );
      if (tileCache.size > 32) tileCache.delete(tileCache.keys().next().value);
    }
    return tileCache.get(path);
  }
  async function mosaic(id, dem) {
    const side = id === "2-0" ? 1000 : 700;
    const [x, y] = grid[id];
    const left = Math.floor((x - side / 2) / 2) * 2,
      top = Math.floor((y - side / 2) / 2) * 2;
    const step = dem ? 2 : 1;
    const surface = document.createElement("canvas");
    surface.width = surface.height = side / step;
    const ctx = surface.getContext("2d");
    const tasks = [];
    for (let i = Math.floor(left / 500); i * 500 < left + side; i++) {
      for (let j = Math.floor(top / 500); j * 500 < top + side; j++) {
        tasks.push(
          tile(i + "-" + j + (dem ? ".png" : ".webp")).then((img) =>
            ctx.drawImage(img, (500 * i - left) / step, (500 * j - top) / step),
          ),
        );
      }
    }
    await Promise.all(tasks);
    return {
      surface,
      x: x - left,
      y: y - top,
      read: () => ctx.getImageData(0, 0, surface.width, surface.height).data,
    };
  }
  function sample(data, size, x, y, channel = 0) {
    const left = Math.floor(x),
      top = Math.floor(y),
      fx = x - left,
      fy = y - top;
    const a = (top * size + left) * 4 + channel,
      b = a + size * 4;
    return (
      (data[a] * (1 - fx) + data[a + 4] * fx) * (1 - fy) +
      (data[b] * (1 - fx) + data[b + 4] * fx) * fy
    );
  }
  // Pinhole camera. One world unit represents 10 metres in every axis.
  function project(ctx, photo, dem, bearing, id) {
    const rgb = photo.read(),
      z = dem.read();
    const { width: w, height: h } = ctx.canvas;
    const size = photo.surface.width;
    const special = bearing === 4;
    // The atlas mosque marker projected into the same UTM grid as the mountain.
    const east = grid[id][0] - 2541.9018,
      north = 2086.9764 - grid[id][1];
    const baseline = Math.hypot(east, north);
    const [dx, dy] = [
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 0],
      [east / baseline, -north / baseline],
    ][bearing];
    const distance = special ? baseline : 145;
    const elevation = (x, y) =>
      sample(z, size / 2, x / 2 - 0.5, y / 2 - 0.5) * 0.4;
    const x0 = photo.x - dx * distance,
      y0 = photo.y - dy * distance;
    const summit = elevation(photo.x, photo.y);
    let eye = special ? 46 : elevation(x0, y0) + 3.5;
    // Raise the observer if a nearer ridge blocks the centre of the view.
    if (!special) {
      for (let t = 0.02; t < 0.9; t += 0.01) {
        const ground = elevation(
          x0 + dx * distance * t,
          y0 + dy * distance * t,
        );
        eye = Math.max(eye, (ground + 0.8 - t * summit) / (1 - t));
      }
    }
    const fov = special ? 13 : 42;
    const focal = w / (2 * Math.tan((fov * Math.PI) / 360));
    // Frame the upper slopes while leaving sky above the summit.
    const rise = Math.atan2(summit - eye, distance);
    const tilt =
      rise -
      Math.atan(
        ((special ? 0.22 : Math.min(0.22, Math.max(0.04, rise))) * h) / focal,
      );
    const st = Math.sin(tilt),
      ct = Math.cos(tilt);
    const frame = ctx.createImageData(w, h),
      pixels = frame.data;
    let seed = 9432;
    const grain = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
    for (let col = 0; col < w; col++) {
      const ray = (col + 0.5 - w / 2) / focal;
      let edge = h;
      for (
        let d = 4;
        d < (special ? 955 : 475) && edge > 0;
        d += Math.max(0.14, d * 0.0016)
      ) {
        const offset = (d * ray) / ct;
        const x = x0 + dx * d - dy * offset,
          y = y0 + dy * d + dx * offset;
        if (x < 4 || y < 4 || x > size - 4 || y > size - 4) break;
        const height = elevation(x, y);
        const v = height - eye;
        const depth = d * ct + v * st;
        if (depth <= 0) continue;
        const row = Math.max(
          0,
          Math.round(h / 2 - (focal * (v * ct - d * st)) / depth),
        );
        if (row >= edge) continue;
        const sx = (elevation(x + 1, y) - elevation(x - 1, y)) / 2;
        const sy = (elevation(x, y + 1) - elevation(x, y - 1)) / 2;
        const light = Math.max(
          0.15,
          (0.78 + 0.6 * sx + 0.32 * sy) / Math.hypot(1, sx, sy),
        );
        const fog = 1 - Math.exp(-Math.max(0, d - distance * 0.9) * 0.005);
        const red = sample(rgb, size, x - 0.5, y - 0.5);
        const green = sample(rgb, size, x - 0.5, y - 0.5, 1);
        const blue = sample(rgb, size, x - 0.5, y - 0.5, 2);
        const lum = (red + green + blue) / 3;
        const relief =
          height -
          (elevation(x - 3, y) +
            elevation(x + 3, y) +
            elevation(x, y - 3) +
            elevation(x, y + 3)) *
            0.25;
        const value =
          0.39 + 0.65 * light + Math.max(-0.15, Math.min(0.15, relief * 0.25));
        // Surface grain affects the colour only. It never shifts the skyline.
        const rough = Math.min(1, Math.hypot(sx, sy) * 2 + 0.18);
        const texture = rough * (grain() * 25 + grain() * 10);
        const r =
          (red * 0.28 + (0.47 * lum + 86) * value) * (1 - fog) + 188 * fog;
        const g =
          (green * 0.28 + (0.45 * lum + 69) * value) * (1 - fog) + 191 * fog;
        const b =
          (blue * 0.28 + (0.41 * lum + 57) * value) * (1 - fog) + 195 * fog;
        while (edge > row) {
          const k = (--edge * w + col) * 4;
          const noise = (texture + (grain() + grain()) * 19) * (1 - fog);
          pixels[k] = r + noise;
          pixels[k + 1] = g + noise;
          pixels[k + 2] = b + noise;
          pixels[k + 3] = 255;
        }
      }
      while (edge > 0) {
        const k = (--edge * w + col) * 4;
        const haze = Math.min(1, edge / (h * 0.64));
        const noise = grain() * 4;
        pixels[k] = 92 + 134 * haze + noise;
        pixels[k + 1] = 148 + 79 * haze + noise;
        pixels[k + 2] = 201 + 22 * haze + noise;
        pixels[k + 3] = 255;
      }
    }
    ctx.putImageData(frame, 0, 0);
  }
  return function create(id) {
    let photo, dem;
    return async (canvas, bearing) => {
      photo ??= mosaic(id, false);
      if (bearing >= 0) dem ??= mosaic(id, true);
      const [rgb, height] = await Promise.all([
        photo,
        bearing >= 0 ? dem : null,
      ]);
      if (!canvas.isConnected) return;
      const ctx = canvas.getContext("2d");
      if (bearing >= 0) project(ctx, rgb, height, bearing, id);
      else {
        const width = 340,
          h = (width * canvas.height) / canvas.width;
        ctx.drawImage(
          rgb.surface,
          rgb.x - width / 2,
          rgb.y - h / 2,
          width,
          h,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      }
    };
  };
})();
