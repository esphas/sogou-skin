/* Declarative clips and scene policy. Durations are milliseconds. */
(function (root) {
  'use strict';

  function numbered(prefix, count) {
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push(prefix + '_0' + i + '.png');
    }
    return out;
  }

  var frames = [
    'status_idle.png',
    'status_blink_01.png',
    'status_blink_02.png',
    'status_sleepy_00.png',
    'status_sleepy_01.png',
    'status_happy.png',
    'status_open_00.png'
  ];

  var groups = {
    rest: 3,
    write: 6,
    think_enter: 2,
    think: 3,
    think_exit: 2
  };
  Object.keys(groups).forEach(function (name) {
    frames = frames.concat(numbered(name, groups[name]));
  });

  var candidateFrames = frames.filter(function (file) {
    return /^(rest_|write_|think_)/.test(file) || file === 'status_open_00.png';
  });

  root.SkinScenes = {
    frames: frames,
    candidateFrames: candidateFrames,
    timing: {
      renderInterval: 33,
      opening: 90,
      closing: 100,
      writingHold: 650,
      directWait: 1000,
      thinkDelay: 5000,
      sleepDelay: 120000,
      thinkCycles: [2, 4],
      waitAgain: [4000, 8000]
    },
    blink: {
      gap: [3000, 6500],
      durations: [70, 100, 70]
    },
    writing: {
      initial: 110,
      min: 60,
      max: 180,
      smoothing: 0.25,
      resetAfter: 1500
    },
    fade: 250,
    clips: {
      idle: { frames: ['status_idle.png'], durations: [1], still: 'status_idle.png' },
      happy: { frames: ['status_happy.png'], durations: [1], still: 'status_happy.png' },
      opening: { frames: ['status_open_00.png'], durations: [90], still: 'status_open_00.png' },
      closing: { frames: ['status_open_00.png'], durations: [100], still: 'status_open_00.png' },
      rest: { frames: numbered('rest', 3), durations: [1], still: 'rest_00.png' },
      write: {
        frames: numbered('write', 6),
        durations: [110, 110, 110, 110, 110, 110],
        still: 'write_02.png'
      },
      think_enter: {
        frames: numbered('think_enter', 2),
        durations: [160, 160],
        still: 'think_00.png',
        once: true
      },
      think: {
        frames: numbered('think', 3),
        durations: [1400, 300, 900],
        still: 'think_00.png'
      },
      think_exit: {
        frames: numbered('think_exit', 2),
        durations: [90, 90],
        still: 'rest_00.png',
        once: true
      },
      sleepy: {
        frames: numbered('status_sleepy', 2),
        durations: [1200, 2000],
        still: 'status_sleepy_00.png'
      }
    },
    decorAssets: ['charm_moon.png', 'charm_star5.png', 'charm_sparkle4.png'],
    effects: {
      happy: [
        {
          id: 'greeting',
          asset: 'charm_sparkle4.png',
          layer: 'front',
          x: 0.88,
          y: 0.25,
          size: 12,
          opacity: 0.85,
          rotation: 8,
          turn: 12,
          dx: 1,
          dy: 3,
          period: 2200
        }
      ],
      think: [
        {
          id: 'thought',
          asset: 'charm_moon.png',
          layer: 'back',
          x: 0.12,
          y: 0.22,
          size: 14,
          opacity: 0.7,
          rotation: -15,
          turn: 6,
          dx: 2,
          dy: 2,
          period: 3200
        }
      ],
      write: [
        {
          id: 'writing',
          asset: 'charm_star5.png',
          layer: 'front',
          x: 0.88,
          y: 0.68,
          size: 8,
          opacity: 0.6,
          rotation: 12,
          turn: 15,
          dx: 1,
          dy: 1,
          period: 1600
        }
      ]
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
