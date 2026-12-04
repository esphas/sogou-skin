(function () {
  'use strict';

  var skin = document.getElementById('skin');
  var scene = document.getElementById('scene');
  var pet = document.getElementById('pet');
  var img = document.getElementById('character');

  var host = SkinHost;
  var geometry = SkinGeometry;
  var offset = 0;
  var state = SkinState.create({ now: Date.now() });
  var timer = null;
  var ready = false;
  var failed = [];
  var loaded = 0;
  var loadError = '';
  var nativePaused = false;
  var previewPaused = false;
  var paused = false;
  var epoch = Date.now();
  var sequence = 0;
  var lastView = '';
  var lastHit = false;
  var currentFrame = 'status_idle.png';
  var masks = {};

  var renderer = SkinRenderer.create(pet, img);
  var ui;
  var controls = SkinControls.create(host, function () {
    if (ui) ui.render();
    render(true);
  });
  ui = SkinControls.mount(skin, controls, function () {
    state.activity(now());
  });

  function now() {
    return Date.now() + offset;
  }

  function render(force) {
    var view = state.view(now(), false);
    var effectsJson = JSON.stringify(view.effects);
    var id = [view.state, view.frame, false, paused, ready, view.composition, effectsJson].join(':');
    if (id === lastView && !force) return;

    lastView = id;
    currentFrame = view.frame;

    var compState = host.compositionState();
    skin.dataset.group = view.group;
    skin.dataset.composition = String(view.composition);
    skin.dataset.candidateVisible = String(compState.candidateVisible);
    skin.dataset.state = view.state;
    skin.dataset.frame = view.frame;
    skin.dataset.paused = String(paused);
    skin.dataset.reduced = 'false';
    skin.dataset.effects = effectsJson;
    skin.dataset.writingFrameMs = String(view.writingFrameMs);

    renderer.render(view);

    if (ready) {
      host.broadcast('anan_frame_v1', {
        epoch: epoch,
        seq: ++sequence,
        state: view.state,
        frame: view.frame,
        group: view.group,
        effects: view.effects,
        composition: view.composition,
        reduced: false,
        paused: paused
      });
    }

    if (host.mode === 'preview' && window.parent !== window) {
      window.parent.postMessage(
        {
          source: 'sogou-starter',
          state: view.state,
          frame: view.frame,
          paused: paused,
          reduced: false,
          composition: view.composition,
          hasComp: compState.hasComp,
          candidateVisible: compState.candidateVisible,
          group: view.group,
          ready: ready,
          loaded: loaded,
          failed: failed,
          error: loadError
        },
        location.origin
      );
    }
  }

  function schedule() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    if (ready && !paused) {
      timer = setInterval(render, SkinScenes.timing.renderInterval);
    }
  }

  function syncPause() {
    var composing = host.compositionState().active;
    var nextPaused = previewPaused || ((nativePaused || document.hidden) && !composing);
    if (nextPaused !== paused) {
      lastHit = false;
      paused = nextPaused;
      state.pause(nextPaused, now());
      schedule();
      render();
    }
  }

  function handleKey(type, name) {
    if (!ready || paused) return;
    state.key(type, name, now());
    render();
  }

  function pointHit(event) {
    return SkinHit.contains(
      masks[currentFrame],
      event.clientX,
      event.clientY,
      img.getBoundingClientRect()
    );
  }

  function handlePointer(event) {
    var hit = pointHit(event);
    var button = event.target.closest('.status-button');
    ui.hover(hit || !!button);
    scene.style.cursor = hit ? 'pointer' : 'default';
    if (hit !== lastHit) {
      lastHit = hit;
      state.hover(hit, now());
    } else if (hit) {
      state.activity(now());
    }
    render();
  }

  function buildHitMasks(images) {
    try {
      var canvas = document.createElement('canvas');
      canvas.width = geometry.frameWidth;
      canvas.height = geometry.frameHeight;
      var context = canvas.getContext('2d');
      SkinState.frames.forEach(function (file) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(images[file], 0, 0);
        masks[file] = SkinHit.create(canvas.width, canvas.height, [
          context.getImageData(0, 0, canvas.width, canvas.height).data
        ]);
      });
      skin.dataset.hit = 'alpha';
    } catch (error) {
      skin.dataset.hit = 'unavailable';
    }
  }

  function bindPreviewBridge() {
    document.addEventListener('keydown', function (event) {
      if (event.target.tagName === 'BUTTON') return;
      handleKey(event.repeat ? 'Continue' : 'Down', event.key === ' ' ? 'Space' : event.key);
    });
    document.addEventListener('keyup', function (event) {
      handleKey('Up', event.key);
    });

    window.addEventListener('message', function (event) {
      if (
        event.origin !== location.origin ||
        event.source !== window.parent ||
        !event.data ||
        event.data.source !== 'sogou-starter-preview'
      ) {
        return;
      }
      var data = event.data;
      if (data.action === 'sync') render(true);
      if (data.action === 'key') {
        handleKey(data.type === 'Up' ? 'Up' : data.repeat ? 'Continue' : 'Down', data.key);
      }
      if (
        data.action === 'advance' &&
        typeof data.ms === 'number' &&
        isFinite(data.ms) &&
        data.ms >= 0 &&
        data.ms <= 180000
      ) {
        offset += data.ms;
        render();
      }
      if (data.action === 'pause') {
        previewPaused = !!data.value;
        syncPause();
      }
      if (data.action === 'composition') {
        window.ImeStringChange('comp', data.active ? 'preview' : '');
      }
      if (data.action === 'candidate') {
        window.ImeStatusChange(data.visible ? 'compshow' : 'comphide');
      }
      if (data.action === 'reset') {
        host.onComposition(false);
        window.ImeStringChange('comp', '');
        window.ImeStatusChange('comphide');
        state = SkinState.create({ now: now() });
        state.pause(paused, now());
        render(true);
      }
    });
  }

  host.onKey = handleKey;
  host.onComposition = function (active) {
    state.composition(active, now());
    syncPause();
    render(true);
  };
  host.onGlobal('anan_request_v1', function () {
    if (ready) render(true);
  });
  host.onStatus = controls.status;
  host.onPause = function (value) {
    nativePaused = !!value;
    syncPause();
  };

  scene.addEventListener('mousemove', handlePointer);
  scene.addEventListener('mouseenter', handlePointer);
  scene.addEventListener('mouseleave', function () {
    lastHit = false;
    ui.hover(false);
    state.hover(false, now());
    scene.style.cursor = 'default';
    render();
  });

  // The artwork paints over the controls; its opaque pixels also win hit testing.
  skin.addEventListener(
    'click',
    function (event) {
      if (event.detail === 0 || ui.containsPanel(event.target) || !pointHit(event)) return;
      event.preventDefault();
      event.stopPropagation();
      state.click(now());
      render();
    },
    true
  );

  document.addEventListener('visibilitychange', syncPause);
  window.addEventListener('blur', function () {
    state.resetModifiers();
  });

  host.start();
  controls.load();
  if (host.mode === 'preview') bindPreviewBridge();

  SkinRenderer.preload(SkinState.frames, function (result) {
    ready = result.ready;
    loaded = result.loaded;
    failed = result.failed;
    skin.dataset.ready = String(ready);
    skin.dataset.loaded = String(loaded);

    if (!ready) {
      var error = document.getElementById('load-error');
      error.hidden = false;
      loadError = result.timeout
        ? '素材加载超时，请刷新重试。'
        : '素材缺失或尺寸不符：' + failed.join('、');
      error.textContent = loadError;
    } else {
      state = SkinState.create({ now: now() });
      state.composition(host.compositionState().active, now());
      state.pause(paused, now());
      buildHitMasks(result.images);
    }

    lastView = '';
    render();
    schedule();
  });

  syncPause();
  render();
})();
