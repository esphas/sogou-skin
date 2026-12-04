const SPECS = {
  'merged-h1': {
    src: '/skin/candidate-h1.png',
    left: 40,
    tile: 16,
    right: 80,
    top: 86,
    stretch: 6,
    bottom: 36
  },
  'merged-v1': {
    src: '/skin/candidate-v1.png',
    left: 40,
    tile: 16,
    right: 80,
    top: 108,
    stretch: 8,
    bottom: 48
  },
  pinyin: {
    src: '/skin/pinyin-single.png',
    left: 40,
    tile: 16,
    right: 80,
    top: 96,
    stretch: 4,
    bottom: 28
  },
  'candidate-h2': {
    src: '/skin/candidate-single.png',
    left: 40,
    tile: 16,
    right: 16,
    top: 32,
    stretch: 4,
    bottom: 28
  },
  'candidate-v2': {
    src: '/skin/candidate-v2.png',
    left: 40,
    tile: 16,
    right: 16,
    top: 68,
    stretch: 8,
    bottom: 48
  }
};

export function mountCandidateBackground(box, initialKind = 'merged-h1') {
  let spec = SPECS[initialKind] || SPECS['merged-h1'];
  const canvas = box.querySelector('canvas');
  const cache = new Map();

  function getArtwork(src) {
    let image = cache.get(src);
    if (!image) {
      image = new Image();
      image.onload = draw;
      image.src = src;
      cache.set(src, image);
    }
    return image;
  }

  function draw(nextKind) {
    if (nextKind && SPECS[nextKind]) {
      spec = SPECS[nextKind];
    }
    const artwork = getArtwork(spec.src);
    if (!artwork.complete || !artwork.naturalWidth || box.hidden) return;
    const width = box.offsetWidth;
    const height = box.offsetHeight;
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    const midHeight = Math.max(0, height - spec.top - spec.bottom);
    const rows = [
      [0, spec.top, 0, spec.top],
      [spec.top, spec.stretch, spec.top, midHeight],
      [spec.top + spec.stretch, spec.bottom, height - spec.bottom, spec.bottom]
    ];

    const rightSrcX = spec.left + spec.tile;
    for (const [sourceY, sourceHeight, targetY, targetHeight] of rows) {
      if (!targetHeight) continue;
      context.drawImage(artwork, 0, sourceY, spec.left, sourceHeight, 0, targetY, spec.left, targetHeight);
      for (let x = spec.left; x < width - spec.right; x += spec.tile) {
        const tileWidth = Math.min(spec.tile, width - spec.right - x);
        context.drawImage(
          artwork,
          spec.left,
          sourceY,
          tileWidth,
          sourceHeight,
          x,
          targetY,
          tileWidth,
          targetHeight
        );
      }
      context.drawImage(
        artwork,
        rightSrcX,
        sourceY,
        spec.right,
        sourceHeight,
        width - spec.right,
        targetY,
        spec.right,
        targetHeight
      );
    }
  }

  getArtwork(spec.src);
  new ResizeObserver(() => draw()).observe(box);
  return draw;
}
