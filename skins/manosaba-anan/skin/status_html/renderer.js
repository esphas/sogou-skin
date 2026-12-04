/* DOM presentation only. Follower renders the same snapshot; it owns no clock. */
(function (root) {
  'use strict';

  var assets = root.SkinScenes.decorAssets;
  var EFFECT_NUMERIC_KEYS = ['x', 'y', 'size', 'opacity', 'rotation'];

  function finite(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  root.SkinRenderer = {
    create: function (container, image) {
      var layers = {};
      var nodes = {};
      var spec = root.SkinGeometry;

      ['back', 'front'].forEach(function (name) {
        var layer = document.createElement('div');
        layer.className = 'decor-layer decor-' + name;
        container.appendChild(layer);
        layers[name] = layer;
      });

      return {
        render: function (snapshot) {
          if (
            root.SkinScenes.frames.indexOf(snapshot.frame) >= 0 &&
            image.getAttribute('src') !== 'frames/' + snapshot.frame
          ) {
            image.src = 'frames/' + snapshot.frame;
          }

          var used = {};
          var list = Array.isArray(snapshot.effects) ? snapshot.effects.slice(0, 6) : [];
          list.forEach(function (effect) {
            var valid =
              effect &&
              assets.indexOf(effect.asset) >= 0 &&
              EFFECT_NUMERIC_KEYS.every(function (key) {
                return finite(effect[key]);
              });
            if (!valid) return;

            var layerName = effect.layer === 'front' ? 'front' : 'back';
            var key = effect.asset + ':' + layerName + ':' + String(effect.id || effect.asset);
            var node = nodes[key];
            if (!node) {
              node = document.createElement('img');
              node.className = 'decor-piece';
              node.src = 'decor/' + effect.asset;
              nodes[key] = node;
              layers[layerName].appendChild(node);
            }
            used[key] = true;

            var size = (clamp(effect.size, 1, 20) * spec.scale) / 0.5;
            // Keep the complete ornament and its motion inside the contracted viewport.
            node.style.width = node.style.height = size + 'px';
            node.style.left = clamp(effect.x * spec.width, size / 2, spec.width - size / 2) + 'px';
            node.style.top =
              clamp(effect.y * spec.sceneHeight, size / 2, spec.sceneHeight - size / 2) + 'px';
            node.style.opacity = String(clamp(effect.opacity, 0, 1));
            node.style.transform = 'translate(-50%,-50%) rotate(' + effect.rotation + 'deg)';
          });

          Object.keys(nodes).forEach(function (key) {
            if (!used[key]) {
              nodes[key].remove();
              delete nodes[key];
            }
          });
        }
      };
    },

    preload: function (frames, callback) {
      var spec = root.SkinGeometry;
      var images = {};
      var failed = [];
      var loaded = 0;
      var settled = false;

      var entries = frames
        .map(function (name) {
          return {
            name: name,
            path: 'frames/' + name,
            width: spec.frameWidth,
            height: spec.frameHeight
          };
        })
        .concat(
          assets.map(function (name) {
            return { name: 'decor/' + name, path: 'decor/' + name, width: 32, height: 32 };
          })
        );

      var remaining = entries.length;

      function finish(timeout) {
        if (settled) return;
        settled = true;
        clearTimeout(deadline);
        callback({
          ready: !timeout && !failed.length,
          timeout: !!timeout,
          images: images,
          failed: failed,
          loaded: loaded
        });
      }

      var deadline = setTimeout(function () {
        finish(true);
      }, 10000);

      entries.forEach(function (entry) {
        var image = new Image();
        var done = false;
        images[entry.name] = image;

        function complete(ok) {
          if (done || settled) return;
          done = true;
          if (!ok) failed.push(entry.name);
          else if (entry.path.indexOf('frames/') === 0) loaded++;
          if (--remaining === 0) finish(false);
        }

        image.onload = function () {
          complete(image.naturalWidth === entry.width && image.naturalHeight === entry.height);
        };
        image.onerror = function () {
          complete(false);
        };
        image.src = entry.path;
      });
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
