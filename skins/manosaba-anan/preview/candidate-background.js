export function mountCandidateBackground(candidateBox) {
  const canvas = candidateBox.querySelector('canvas');
  const artwork = new Image();

  function drawCandidate() {
    if (!artwork.complete || !artwork.naturalWidth || candidateBox.hidden) return;
    const width = candidateBox.offsetWidth;
    const height = candidateBox.offsetHeight;
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    // Mirror skin.ini: repeat x=[40,56), stretch y=[92,100).
    // Keep partial tiles exact rather than rounding the repeat count via CSS.
    const rows = [
      [0, 92, 0, 92],
      [92, 8, 92, height - 120],
      [100, 28, height - 28, 28]
    ];
    for (const [sourceY, sourceHeight, targetY, targetHeight] of rows) {
      context.drawImage(artwork, 0, sourceY, 40, sourceHeight, 0, targetY, 40, targetHeight);
      for (let x = 40; x < width - 80; x += 16) {
        const tileWidth = Math.min(16, width - 80 - x);
        context.drawImage(
          artwork,
          40,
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
        56,
        sourceY,
        80,
        sourceHeight,
        width - 80,
        targetY,
        80,
        targetHeight
      );
    }
  }

  artwork.onload = drawCandidate;
  artwork.src = '/skin/candidate-shared.png';
  new ResizeObserver(drawCandidate).observe(candidateBox);
  return drawCandidate;
}
