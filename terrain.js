// Local Sentinel-2 true-colour and Copernicus DEM tiles, EPSG:32637.
// grid positions are measured in 10 m cells from (560000 E, 2390000 N).
const landscape = (() => {
  const side = 700;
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
  // Orthographic camera. All lengths use the same scale on all three axes.
  // Each column is traversed from the observer towards the far side.
  function project(ctx, photo, dem, bearing, level) {
    const rgb = photo.read(),
      z = dem.read();
    const { width: w, height: h } = ctx.canvas;
    const image = ctx.createImageData(w, h),
      pixels = image.data;
    const [span, pitch] = [
      [330, 42],
      [245, 35],
      [180, 29],
      [134, 52],
    ][level];
    const scale = w / span,
      rad = (pitch * Math.PI) / 180;
    const s = Math.sin(rad),
      c = Math.cos(rad);
    const [dx, dy] = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][bearing];
    const elevation = (x, y) =>
      sample(z, side / 2, x / 2 - 0.5, y / 2 - 0.5) * 0.4;
    const origin = elevation(photo.x, photo.y);
    for (let col = 0; col < w; col++) {
      const lateral = (col - w / 2) / scale;
      let edge = h;
      for (let d = 320; d >= -320 && edge > 0; d -= 0.3) {
        const x = photo.x + dx * d + dy * lateral,
          y = photo.y + dy * d - dx * lateral;
        const height = elevation(x, y);
        const row = Math.max(
          0,
          Math.round(h / 2 + scale * (d * s - (height - origin) * c)),
        );
        if (row >= edge) continue;
        const shade = Math.max(
          0.62,
          Math.min(1.22, 0.95 + 0.18 * (elevation(x - 1, y - 1) - height)),
        );
        const mist = Math.max(0, -d / 320) * 0.22;
        const r = sample(rgb, side, x - 0.5, y - 0.5) * shade;
        const g = sample(rgb, side, x - 0.5, y - 0.5, 1) * shade;
        const b = sample(rgb, side, x - 0.5, y - 0.5, 2) * shade;
        while (edge > row) {
          const k = (--edge * w + col) * 4;
          pixels[k] = r * (1 - mist) + 240 * mist;
          pixels[k + 1] = g * (1 - mist) + 225 * mist;
          pixels[k + 2] = b * (1 - mist) + 201 * mist;
          pixels[k + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return function create(id) {
    let photo, dem;
    return async (canvas, bearing, level) => {
      photo ??= mosaic(id, false);
      if (bearing >= 0) dem ??= mosaic(id, true);
      const [rgb, height] = await Promise.all([
        photo,
        bearing >= 0 ? dem : null,
      ]);
      if (!canvas.isConnected) return;
      const ctx = canvas.getContext("2d");
      if (bearing >= 0) project(ctx, rgb, height, bearing, level);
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
