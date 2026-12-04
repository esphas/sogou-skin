/* Timestamp-driven controller: composition ownership is independent of window visibility. */
(function (root) {
  'use strict';

  var frames = root.SkinScenes.frames;

  var NON_WRITING_KEYS =
    /^(tab|capslock|capital|numlock|scrolllock|escape|esc|delete|del|insert|ins|home|end|pageup|pagedown|pgup|pgdn|prior|next|arrowleft|arrowright|arrowup|arrowdown|left|right|up|down|printscreen|snapshot|prtsc|pause|break|apps|menu|contextmenu|clear|process|unidentified|f([1-9]|1[0-9]|2[0-4]))$/;

  function normalized(key) {
    return key.toLowerCase().replace(/[ _-]/g, '');
  }

  function modifier(key) {
    if (/^(ctrl|control|lcontrol|rcontrol|lctrl|rctrl|controlleft|controlright)$/.test(key)) {
      return 'ctrl';
    }
    if (/^(alt|lalt|ralt|lmenu|rmenu|altleft|altright|altgraph)$/.test(key)) {
      return 'alt';
    }
    if (/^(meta|win|lwin|rwin|os|super|metaleft|metaright)$/.test(key)) {
      return 'meta';
    }
    if (/^(shift|lshift|rshift|shiftleft|shiftright)$/.test(key)) {
      return 'shift';
    }
    return '';
  }

  function writingKey(key, blocked) {
    var name = normalized(key);
    if (/^(backspace|back|enter|return)$/.test(name)) return true;
    if (blocked || modifier(name)) return false;
    return !NON_WRITING_KEYS.test(name);
  }

  root.SkinState = {
    frames: frames,
    create: function (options) {
      options = options || {};
      var timing = root.SkinScenes.timing;
      var start = options.now || 0;
      var lastActivity = start;
      var lastInput = start;
      var lastKey = -Infinity;
      var mode = 'idle';
      var target = 'write';
      var composing = false;
      var hovering = false;
      var happyUntil = -Infinity;
      var paused = false;
      var frozen = 0;
      var held = {};

      var thinkMs = options.thinkMs || timing.thinkDelay;
      var sleepMs = options.sleepMs || timing.sleepDelay;
      var seed =
        options.seed === undefined ? Math.floor(Math.random() * 4294967296) : options.seed;
      var player = root.SkinAnimation.create({ seed: seed, now: start });
      var random = root.SkinAnimation.random(seed ^ 0x9e3779b9);
      var between = root.SkinAnimation.between;
      var nextThinkAt = start + thinkMs;
      var thinkLoops = 1;
      var cycleRange = options.thinkCycles || timing.thinkCycles;
      var waitRange = options.waitAgain || timing.waitAgain;

      function enter(next, time) {
        if (next === 'rest' && mode === 'think_exit') {
          nextThinkAt = time + between(random, waitRange);
        }
        mode = next;
        start = time;
        player.enter(next, time);
        if (next === 'think') {
          thinkLoops = Math.floor(between(random, [cycleRange[0], cycleRange[1] + 1]));
        }
      }

      function freeMode() {
        return mode === 'idle' || mode === 'happy' || mode === 'sleepy';
      }

      function idleMode(time) {
        return hovering || time < happyUntil ? 'happy' : 'idle';
      }

      function advance(now) {
        // Consume every elapsed transition so sparse wake-ups match regular ticks.
        while (true) {
          var end = Infinity;
          var next = mode;

          if (mode === 'opening') {
            end = start + timing.opening;
            next = target;
          } else if (mode === 'write') {
            end = lastKey + timing.writingHold;
            next = 'rest';
          } else if (mode === 'rest') {
            if (composing) {
              end = Math.max(start, nextThinkAt);
              next = 'think_enter';
            } else {
              end = start + timing.directWait;
              next = 'closing';
              target = 'idle';
            }
          } else if (mode === 'closing') {
            end = start + timing.closing;
            next = idleMode(end);
            if (now >= end) lastActivity = end;
          } else if (mode === 'think_enter') {
            end = start + root.SkinAnimation.duration('think_enter');
            next = 'think';
          } else if (mode === 'think') {
            end = start + root.SkinAnimation.duration('think') * thinkLoops;
            next = 'think_exit';
            if (now >= end) target = 'rest';
          } else if (mode === 'think_exit') {
            end = start + root.SkinAnimation.duration('think_exit');
            next = target;
          } else if (mode === 'happy' && !hovering) {
            end = Math.max(start, happyUntil);
            next = 'idle';
          } else if (mode === 'idle') {
            if (hovering || now < happyUntil) {
              enter('happy', now);
              continue;
            }
            end = lastActivity + sleepMs;
            next = 'sleepy';
          }

          if (now < end || next === mode) break;
          enter(next, end);
        }
      }

      return {
        key: function (type, key, now) {
          if (paused || typeof key !== 'string' || !key || ['Down', 'Continue', 'Up'].indexOf(type) < 0) {
            return;
          }
          var name = normalized(key);
          var mod = modifier(name);
          if (mod) {
            if (type === 'Up') delete held[name];
            else held[name] = mod;
            return;
          }
          if (type === 'Up') return;

          var blocked = Object.keys(held).some(function (heldKey) {
            return held[heldKey] !== 'shift';
          });
          if (!writingKey(key, blocked)) return;

          advance(now);
          player.key(now);
          lastActivity = lastInput = lastKey = now;
          nextThinkAt = now + thinkMs;

          if (
            mode === 'write' ||
            (mode === 'opening' && target === 'write') ||
            (mode === 'think_exit' && target === 'write')
          ) {
            return;
          }
          if (mode === 'think' || mode === 'think_enter' || mode === 'think_exit') {
            target = 'write';
            enter('think_exit', now);
          } else if (mode === 'rest') {
            enter('write', now);
          } else {
            target = 'write';
            enter('opening', now);
          }
        },

        composition: function (active, now) {
          active = !!active;
          if (active === composing) return;
          if (!paused) advance(now);
          composing = active;
          if (paused) return;

          if (active) {
            lastInput = now;
            nextThinkAt = now + thinkMs;
            if (mode === 'think_exit' && target === 'closing') {
              target = 'rest';
            }
            if (freeMode() || mode === 'closing') {
              target = now < lastKey + timing.writingHold ? 'write' : 'rest';
              enter('opening', now);
            }
          } else if (now >= lastKey + timing.writingHold) {
            if (mode === 'think' || mode === 'think_enter' || mode === 'think_exit') {
              target = 'closing';
              enter('think_exit', now);
            } else if (mode === 'rest' || mode === 'opening') {
              enter('closing', now);
            }
          }
        },

        hover: function (active, now) {
          if (paused) return;
          advance(now);
          hovering = !!active;
          if (!active) happyUntil = -Infinity;
          if (freeMode()) {
            lastActivity = now;
            enter(idleMode(now), now);
          }
        },

        click: function (now) {
          if (paused) return;
          advance(now);
          if (freeMode()) {
            lastActivity = now;
            happyUntil = now + 900;
            enter('happy', now);
          }
        },

        activity: function (now) {
          if (!paused) {
            advance(now);
            if (freeMode()) lastActivity = now;
          }
        },

        resetModifiers: function () {
          held = {};
        },

        pause: function (value, now) {
          if (!!value === paused) return;
          if (value) {
            advance(now);
            frozen = now;
            paused = true;
            held = {};
          } else {
            paused = false;
            hovering = false;
            happyUntil = lastKey = -Infinity;
            lastActivity = lastInput = now;
            nextThinkAt = now + thinkMs;
            enter(composing ? 'rest' : 'idle', now);
          }
        },

        view: function (now, reduced) {
          now = paused ? frozen : now;
          if (!paused) advance(now);
          return {
            state: mode,
            frame: player.frame(now, !!reduced),
            effects: player.effects(now, !!reduced),
            writingFrameMs: player.speed(),
            paused: paused,
            composition: composing,
            group: freeMode()
              ? 'free'
              : mode === 'opening' || mode === 'closing'
                ? 'transition'
                : 'input'
          };
        }
      };
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
