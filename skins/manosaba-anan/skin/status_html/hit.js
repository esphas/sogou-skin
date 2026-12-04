(function (root) {
  'use strict';

  var ALPHA_THRESHOLD = 32;

  root.SkinHit = {
    create: function (width, height, samples) {
      var mask = new Uint8Array(width * height);
      samples.forEach(function (data) {
        if (data.length !== width * height * 4) {
          throw Error('Invalid alpha sample');
        }
        for (var i = 0; i < mask.length; i++) {
          if (data[i * 4 + 3] >= ALPHA_THRESHOLD) mask[i] = 1;
        }
      });
      return { width: width, height: height, pixels: mask };
    },

    contains: function (mask, clientX, clientY, rect) {
      if (!mask || !rect.width || !rect.height) return false;
      var x = Math.floor(((clientX - rect.left) * mask.width) / rect.width);
      var y = Math.floor(((clientY - rect.top) * mask.height) / rect.height);
      return x >= 0 && y >= 0 && x < mask.width && y < mask.height && mask.pixels[y * mask.width + x] === 1;
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
