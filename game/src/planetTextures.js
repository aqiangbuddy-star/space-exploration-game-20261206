// Procedural per-pixel 3D ray-shaded planet sprites & planetary ring shadows
// Every celestial body is baked to an offscreen canvas with deterministic 3D FBM noise,
// directional starlight from Helios-9, Rayleigh Fresnel rim glow, and night-side emissives.

function hash3(ix, iy, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export function noise3D(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const fz = smoothstep(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * fx;
  const nx10 = n010 + (n110 - n010) * fx;
  const nx01 = n001 + (n101 - n001) * fx;
  const nx11 = n011 + (n111 - n011) * fx;

  const nxy0 = nx00 + (nx10 - nx00) * fy;
  const nxy1 = nx01 + (nx11 - nx01) * fy;

  return nxy0 + (nxy1 - nxy0) * fz;
}

export function fbm3D(x, y, z, seed, octaves = 4) {
  let value = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += noise3D(x * freq, y * freq, z * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.08;
  }
  return value / norm;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function mixRgb(a, b, t) {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function sampleBiomeColor(kind, nx, ny, nz, seed) {
  if (kind === 'star') {
    const gran = fbm3D(nx * 5.5, ny * 5.5, nz * 5.5, seed, 4);
    const flare = fbm3D(nx * 11, ny * 11, nz * 11, seed + 77, 3);
    const hot = Math.min(1, gran * 0.72 + flare * 0.42);
    const col = hot > 0.65
      ? mixRgb([255, 224, 122], [255, 253, 236], (hot - 0.65) / 0.35)
      : mixRgb([214, 78, 16], [255, 224, 122], hot / 0.65);
    return { albedo: col, emissive: col, spec: 0, rim: [255, 210, 110], rimPow: 1.5 };
  }

  if (kind === 'ringed') {
    // Sapphire gas giant with turbulent jet-stream bands and storm vortex
    const warp = fbm3D(nx * 3.1, ny * 3.1, nz * 3.1, seed, 4) * 0.42;
    const lat = ny * 5.4 + warp * 3.2;
    const band = 0.5 + 0.5 * Math.sin(lat * Math.PI);
    const swirl = fbm3D(nx * 6.0 + warp, ny * 12.0, nz * 6.0, seed + 19, 3);
    const dx = nx - 0.28;
    const dy = ny + 0.16;
    const storm = Math.exp(-(dx * dx * 16 + dy * dy * 38));
    let col = mixRgb([12, 54, 102], [44, 154, 218], band * 0.75 + swirl * 0.25);
    col = mixRgb(col, [186, 234, 255], Math.max(0, (band - 0.66) * 2.2));
    col = mixRgb(col, [235, 248, 255], storm * 0.75);
    return { albedo: col, emissive: [4, 20, 38], spec: 0.28, rim: [96, 216, 255], rimPow: 2.3 };
  }

  if (kind === 'volcanic') {
    // Obsidian basalt crust cracked with incandescent lava veins visible on night side
    const h = fbm3D(nx * 3.8, ny * 3.8, nz * 3.8, seed, 4);
    const ridgeRaw = fbm3D(nx * 6.8 + h * 1.1, ny * 6.8, nz * 6.8 - h * 0.9, seed + 53, 4);
    const crack = Math.max(0, 1 - Math.abs(ridgeRaw - 0.5) * 14.5);
    const magma = Math.pow(crack, 1.7);
    const rock = mixRgb([28, 20, 22], [92, 48, 34], h);
    const albedo = mixRgb(rock, [248, 128, 32], magma * 0.8);
    const emissive = [magma * 255, magma * 112 + Math.pow(magma, 3) * 120, magma * 18];
    return { albedo, emissive, spec: 0.14, rim: [255, 138, 62], rimPow: 2.5 };
  }

  if (kind === 'ocean') {
    // Bioluminescent archipelago world with specular seas, emerald highlands & clouds
    const cont = fbm3D(nx * 2.9, ny * 2.9, nz * 2.9, seed, 4);
    const cloud = fbm3D(nx * 4.4 + 3.1, ny * 6.2, nz * 4.4, seed + 91, 4);
    const isLand = cont > 0.53;
    let col = isLand
      ? mixRgb([22, 118, 86], [116, 214, 152], (cont - 0.53) / 0.47)
      : mixRgb([7, 46, 78], [16, 128, 148], cont / 0.53);
    const cloudAlpha = Math.max(0, (cloud - 0.55) * 2.1);
    col = mixRgb(col, [224, 252, 245], Math.min(0.82, cloudAlpha));
    const bioGlow = !isLand && cont > 0.44 ? (cont - 0.44) * 6.0 : 0;
    const emissive = [bioGlow * 12, bioGlow * 95, bioGlow * 80];
    return { albedo: col, emissive, spec: isLand ? 0.08 : 0.65, rim: [74, 232, 186], rimPow: 2.1 };
  }

  if (kind === 'ice') {
    // Europa-style glaciated world with turquoise tectonic lineae and polar sheen
    const base = fbm3D(nx * 3.4, ny * 3.4, nz * 3.4, seed, 4);
    const crackRaw = fbm3D(nx * 7.5, ny * 7.5 + base * 0.8, nz * 7.5, seed + 131, 3);
    const fissure = Math.max(0, 1 - Math.abs(crackRaw - 0.5) * 16);
    const frost = mixRgb([124, 186, 214], [234, 250, 255], base);
    const albedo = mixRgb(frost, [22, 158, 174], fissure * 0.72);
    const emissive = [fissure * 24, fissure * 165, fissure * 185];
    return { albedo, emissive, spec: 0.45, rim: [130, 240, 255], rimPow: 2.0 };
  }

  // Singularity / anomaly or fallback world
  const swirl = fbm3D(nx * 5.2, ny * 5.2, nz * 5.2, seed, 4);
  const col = mixRgb([24, 14, 58], [148, 86, 242], swirl);
  return { albedo: col, emissive: [swirl * 80, swirl * 28, swirl * 150], spec: 0.5, rim: [192, 132, 252], rimPow: 1.8 };
}

export function bakePlanetSprite(body, seed = 20261206) {
  const pad = Math.ceil(body.radius * 0.45);
  const r = Math.ceil(body.radius);
  const size = (r + pad) * 2;
  const cx = size * 0.5;
  const cy = size * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Light direction points from planet toward central star Helios-9 at (0, 0)
  const distToStar = Math.hypot(body.x, body.y) || 1;
  const lx = body.kind === 'star' ? 0 : (-body.x / distToStar) * 0.84;
  const ly = body.kind === 'star' ? 0 : (-body.y / distToStar) * 0.84;
  const lz = 0.54;
  const lLen = Math.hypot(lx, ly, lz) || 1;
  const dlx = lx / lLen;
  const dly = ly / lLen;
  const dlz = lz / lLen;

  // Half-vector for Blinn-Phong ocean/ice specular highlight (view is 0,0,1)
  const hx = dlx;
  const hy = dly;
  const hz = dlz + 1;
  const hLen = Math.hypot(hx, hy, hz) || 1;
  const nhx = hx / hLen;
  const nhy = hy / hLen;
  const nhz = hz / hLen;

  // Soft outer atmospheric bloom behind sphere
  const haloGrad = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r + pad);
  if (body.kind === 'star') {
    haloGrad.addColorStop(0, 'rgba(255, 224, 120, 0.85)');
    haloGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.34)');
    haloGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
  } else {
    haloGrad.addColorStop(0, body.atmosphere || 'rgba(56, 189, 248, 0.38)');
    haloGrad.addColorStop(0.55, (body.atmosphere || 'rgba(56, 189, 248, 0.2)').replace(/[\d.]+\)$/, '0.14)'));
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
  ctx.fill();

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const bodySeed = seed + body.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);

  for (let py = 0; py < size; py++) {
    const dy = (py + 0.5 - cy) / r;
    const dy2 = dy * dy;
    if (dy2 > 1.04) continue;
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - cx) / r;
      const d2 = dx * dx + dy2;
      if (d2 > 1.0) continue;

      const nz = Math.sqrt(Math.max(0, 1 - d2));
      const nx = dx;
      const ny = dy;

      const sample = sampleBiomeColor(body.kind, nx, ny, nz, bodySeed);
      const idx = (py * size + px) * 4;

      // Smooth anti-aliased edge alpha
      const edgeDist = (1 - Math.sqrt(d2)) * r;
      const alpha = edgeDist < 1.2 ? Math.max(0, edgeDist / 1.2) : 1;

      if (body.kind === 'star') {
        const limb = 0.58 + 0.42 * Math.pow(nz, 0.45);
        const rr = clampByte(sample.albedo[0] * limb);
        const gg = clampByte(sample.albedo[1] * limb);
        const bb = clampByte(sample.albedo[2] * limb);
        data[idx] = clampByte(data[idx] * (1 - alpha) + rr * alpha);
        data[idx + 1] = clampByte(data[idx + 1] * (1 - alpha) + gg * alpha);
        data[idx + 2] = clampByte(data[idx + 2] * (1 - alpha) + bb * alpha);
        data[idx + 3] = clampByte(Math.max(data[idx + 3], alpha * 255));
        continue;
      }

      const ndotl = nx * dlx + ny * dly + nz * dlz;
      // Soft atmospheric terminator wrap
      const diffuse = Math.max(0, Math.min(1, (ndotl + 0.12) / 1.12));
      const shade = 0.08 + Math.pow(diffuse, 0.88) * 1.04;

      // Soft feathered planetary ring shadow across gas giant equator
      let ringShadow = 1;
      if (body.kind === 'ringed') {
        const bandY = ny * Math.cos(-body.ringTilt) - nx * Math.sin(-body.ringTilt);
        const distFromBand = Math.abs(bandY - 0.16);
        if (distFromBand < 0.09 && ndotl > -0.1) {
          const edge = smoothstep(1 - distFromBand / 0.09);
          ringShadow = 1 - 0.28 * edge;
        }
      }

      // Specular glint on oceans/ice
      const ndoth = Math.max(0, nx * nhx + ny * nhy + nz * nhz);
      const spec = sample.spec * Math.pow(ndoth, 24) * Math.max(0, ndotl);

      // Sunlit Rayleigh Fresnel atmospheric rim glow
      const fresnel = Math.pow(1 - nz, sample.rimPow) * Math.max(0.18, diffuse * 1.15);
      // Night-side emissive (volcanic lava veins, bio-glow, cryo-fissures) boosted in shadow
      const nightFactor = Math.max(0.25, 1 - diffuse * 0.85);

      const rr = clampByte(
        sample.albedo[0] * shade * ringShadow +
          sample.emissive[0] * nightFactor +
          sample.rim[0] * fresnel * 0.85 +
          255 * spec
      );
      const gg = clampByte(
        sample.albedo[1] * shade * ringShadow +
          sample.emissive[1] * nightFactor +
          sample.rim[1] * fresnel * 0.85 +
          250 * spec
      );
      const bb = clampByte(
        sample.albedo[2] * shade * ringShadow +
          sample.emissive[2] * nightFactor +
          sample.rim[2] * fresnel * 0.85 +
          240 * spec
      );

      data[idx] = clampByte(data[idx] * (1 - alpha) + rr * alpha);
      data[idx + 1] = clampByte(data[idx + 1] * (1 - alpha) + gg * alpha);
      data[idx + 2] = clampByte(data[idx + 2] * (1 - alpha) + bb * alpha);
      data[idx + 3] = clampByte(Math.max(data[idx + 3], alpha * 255));
    }
  }

  ctx.putImageData(img, 0, 0);
  return { canvas, offset: size * 0.5, lightAngle: Math.atan2(-body.y, -body.x) };
}

export function buildPlanetTextureCache(bodies, seed = 20261206) {
  const cache = new Map();
  for (const body of bodies) {
    if (body.kind === 'station' || body.kind === 'derelict' || body.kind === 'gate') continue;
    cache.set(body.id, bakePlanetSprite(body, seed));
  }
  return cache;
}

export function drawPlanetaryRingHalf(ctx, body, isFrontHalf) {
  const tilt = body.ringTilt || -0.34;
  const rIn = body.ringInner || body.radius * 1.35;
  const rOut = body.ringOuter || body.radius * 2.05;
  const startA = isFrontHalf ? 0 : Math.PI;
  const endA = isFrontHalf ? Math.PI : Math.PI * 2;

  ctx.save();
  ctx.rotate(tilt);
  ctx.scale(1, 0.34);

  // Multi-band ice & silicate ring striations with Cassini-like division gap
  const bands = [
    { r0: 0.0, r1: 0.16, col: 'rgba(125, 211, 252, 0.18)' },
    { r0: 0.18, r1: 0.44, col: 'rgba(186, 230, 253, 0.42)' },
    { r0: 0.46, r1: 0.56, col: 'rgba(253, 230, 138, 0.24)' },
    { r0: 0.64, r1: 0.88, col: 'rgba(147, 197, 253, 0.34)' },
    { r0: 0.90, r1: 1.0, col: 'rgba(56, 189, 248, 0.16)' },
  ];

  for (const b of bands) {
    const midR = rIn + (rOut - rIn) * ((b.r0 + b.r1) * 0.5);
    const width = (rOut - rIn) * (b.r1 - b.r0);
    ctx.strokeStyle = b.col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, midR, startA, endA);
    ctx.stroke();
  }

  // Planet umbra shadow cast onto the far (back) side of the rings away from Helios-9
  if (!isFrontHalf) {
    const shadowAngle = Math.atan2(body.y, body.x) - tilt;
    const grad = ctx.createRadialGradient(0, 0, rIn * 0.9, 0, 0, rOut * 1.05);
    grad.addColorStop(0, 'rgba(3, 7, 18, 0.82)');
    grad.addColorStop(1, 'rgba(3, 7, 18, 0.62)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = rOut - rIn + 6;
    ctx.beginPath();
    ctx.arc(0, 0, (rIn + rOut) * 0.5, shadowAngle - 0.36, shadowAngle + 0.36);
    ctx.stroke();
  }

  ctx.restore();
}
