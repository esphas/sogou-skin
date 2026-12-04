(function (root) {
  'use strict';

  var scenes = root.SkinScenes;

  function total(clip) {
    return clip.durations.reduce(function (sum, time) {
      return sum + time;
    }, 0);
  }

  function random(seed) {
    var value = (seed >>> 0) || 1;
    return function () {
      value ^= value << 13;
      value ^= value >>> 17;
      value ^= value << 5;
      return (value >>> 0) / 4294967296;
    };
  }

  function between(rng, range) {
    return range[0] + rng() * (range[1] - range[0]);
  }

  function round(value) {
    return Math.round(value * 1000) / 1000;
  }

  root.SkinAnimation = {
    duration: function (name) {
      return total(scenes.clips[name]);
    },
    random: random,
    between: between,
    create: function (options) {
      options = options || {};
      var rng = random(options.seed === undefined ? Math.random() * 4294967296 : options.seed);
      var mode = 'idle';
      var start = options.now || 0;
      var tracks = Object.create(null);
      var nextBlink = start + between(rng, scenes.blink.gap);
      var lastKey = null;
      var step = scenes.writing.initial;
      var phase = 0;
      var phaseTime = 0;

      function advancePhase(now) {
        if (mode === 'write') {
          phase += Math.max(0, now - phaseTime) / step;
        }
        phaseTime = now;
      }

      function blink(now) {
        var duration = scenes.blink.durations.reduce(function (a, b) {
          return a + b;
        }, 0);
        while (now >= nextBlink + duration) {
          nextBlink += duration + between(rng, scenes.blink.gap);
        }
        var t = now - nextBlink;
        if (t < 0) return 0;
        if (t < scenes.blink.durations[0]) return 1;
        return t < scenes.blink.durations[0] + scenes.blink.durations[1] ? 2 : 1;
      }

      function effectView(effect, entered, now, opacity, reduced) {
        var wave = reduced ? 0 : Math.sin(((now - entered) / effect.period) * Math.PI * 2);
        return {
          id: effect.id,
          asset: effect.asset,
          layer: effect.layer,
          x: round(effect.x + (wave * effect.dx) / 184),
          y: round(effect.y + (wave * effect.dy) / 168),
          size: effect.size,
          opacity: round(effect.opacity * opacity),
          rotation: round(effect.rotation + wave * effect.turn)
        };
      }

      function effectKey(effect) {
        return effect.asset + ':' + effect.layer + ':' + effect.id;
      }

      function gain(track, now) {
        var progress = Math.min(1, Math.max(0, (now - track.changed) / scenes.fade));
        return track.from + (track.to - track.from) * progress;
      }

      function transitionEffects(next, now) {
        var active = Object.create(null);
        (scenes.effects[next] || []).forEach(function (effect) {
          active[effectKey(effect)] = effect;
        });

        Object.keys(tracks).forEach(function (key) {
          var track = tracks[key];
          if (track.to === 0 && now - track.changed >= scenes.fade) {
            delete tracks[key];
            return;
          }
          var to = active[key] ? 1 : 0;
          if (to !== track.to) {
            track.from = gain(track, now);
            track.to = to;
            track.changed = now;
          }
        });

        Object.keys(active).forEach(function (key) {
          if (!tracks[key]) {
            tracks[key] = {
              effect: active[key],
              entered: now,
              from: 0,
              to: 1,
              changed: now
            };
          }
        });
      }

      return {
        enter: function (next, now) {
          if (next === mode) return;
          transitionEffects(next, now);
          mode = next;
          start = phaseTime = now;
          phase = 0;
        },
        key: function (now) {
          advancePhase(now);
          var gap = lastKey === null ? Infinity : now - lastKey;
          if (gap > scenes.writing.resetAfter) {
            step = scenes.writing.initial;
          } else if (gap > 0) {
            var target = Math.max(scenes.writing.min, Math.min(scenes.writing.max, gap / 2));
            step += (target - step) * scenes.writing.smoothing;
          }
          lastKey = now;
        },
        speed: function () {
          return step;
        },
        frame: function (now, reduced) {
          advancePhase(now);
          var clip = scenes.clips[mode];
          var t = Math.max(0, now - start);
          var index = 0;

          if (reduced) return clip.still;

          if (mode === 'idle' || mode === 'rest' || mode === 'write') {
            var eye = blink(now);
            if (eye) {
              return mode === 'idle' ? 'status_blink_0' + eye + '.png' : 'rest_0' + eye + '.png';
            }
            if (mode !== 'write') return clip.still;
          }

          if (mode === 'write') {
            return clip.frames[Math.floor(phase) % clip.frames.length];
          }

          var duration = total(clip);
          t = clip.once ? Math.min(t, duration - 1) : t % duration;
          while (index < clip.durations.length - 1 && t >= clip.durations[index]) {
            t -= clip.durations[index++];
          }
          return clip.frames[index];
        },
        effects: function (now, reduced) {
          if (reduced) {
            return (scenes.effects[mode] || []).map(function (effect) {
              return effectView(effect, start, now, 1, true);
            });
          }

          var output = [];
          Object.keys(tracks).forEach(function (key) {
            var track = tracks[key];
            if (track.to === 0 && now - track.changed >= scenes.fade) {
              delete tracks[key];
              return;
            }
            output.push(effectView(track.effect, track.entered, now, gain(track, now), false));
          });
          return output;
        }
      };
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
