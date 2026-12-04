import { decode, encode } from '../../../../scripts/lib/png.mjs';

// Shared per-role crop coordinates; right/bottom are exclusive source pixels.
export const geometry = {
  status: {
    crop: [112, 40, 408, 368],
    scale: 0.5,
    width: 184,
    height: 168,
    sceneHeight: 168,
    left: 18,
    top: 4
  },
  candidate: {
    crop: [112, 40, 408, 352],
    scale: 0.3125,
    width: 100,
    height: 102,
    sceneHeight: 102,
    left: 3.75,
    top: 2.25
  }
};

for (const spec of Object.values(geometry)) {
  spec.frameWidth = spec.crop[2] - spec.crop[0];
  spec.frameHeight = spec.crop[3] - spec.crop[1];
  spec.imageWidth = spec.frameWidth * spec.scale;
  spec.imageHeight = spec.frameHeight * spec.scale;
}

export function cropFrame(bytes, role) {
  const image = decode(bytes);
  const spec = geometry[role];
  if (!spec) {
    throw Error('Unknown geometry role: ' + role);
  }
  if (image.width !== 512 || image.height !== 384) {
    throw Error('Source frame must be 512x384 RGBA8');
  }

  const [left, top, right, bottom] = spec.crop;
  // Fail loudly if later art grows beyond the accepted crop; never silently cut visible pixels.
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (
        (x < left || x >= right || y < top || y >= bottom) &&
        image.pixels[(y * image.width + x) * 4 + 3]
      ) {
        throw Error(`${role} crop would cut visible pixels at ${x},${y}`);
      }
    }
  }

  const pixels = Buffer.alloc(spec.frameWidth * spec.frameHeight * 4);
  for (let y = top; y < bottom; y++) {
    image.pixels.copy(
      pixels,
      (y - top) * spec.frameWidth * 4,
      (y * image.width + left) * 4,
      (y * image.width + right) * 4
    );
  }
  return encode(spec.frameWidth, spec.frameHeight, pixels);
}

export function geometryScript(role) {
  const spec = geometry[role];
  const cssKeys = ['width', 'height', 'sceneHeight', 'left', 'top', 'imageWidth', 'imageHeight'];
  return Buffer.from(
    `(function(){window.SkinGeometry=${JSON.stringify(spec)};` +
      'var g=SkinGeometry,s=document.documentElement.style;' +
      `${JSON.stringify(cssKeys)}.forEach(function(k){s.setProperty('--'+k,g[k]+'px');});` +
      '})();\n'
  );
}
