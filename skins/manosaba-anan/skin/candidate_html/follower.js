/* A follower has no animation clock: it displays the leader's exact frame. */
(function () {
  'use strict';

  var host = SkinHost;
  var img = document.getElementById('character');
  var renderer = SkinRenderer.create(document.getElementById('scene'), img);
  var allowed = SkinScenes.candidateFrames;

  var ready = false;
  var latest = null;
  var epoch = -1;
  var sequence = -1;

  function display() {
    if (!ready || !latest) return;
    renderer.render(latest);
    document.body.dataset.effects = JSON.stringify(latest.effects || []);
    document.body.dataset.frame = latest.frame;
    document.body.dataset.state = latest.state;
    document.body.dataset.sync = 'received';
  }

  function requestSync() {
    host.broadcast('anan_request_v1', { role: 'candidate' });
  }

  host.onGlobal('anan_frame_v1', function (packet) {
    if (
      !packet ||
      allowed.indexOf(packet.frame) < 0 ||
      typeof packet.epoch !== 'number' ||
      !isFinite(packet.epoch) ||
      typeof packet.seq !== 'number' ||
      !isFinite(packet.seq) ||
      packet.seq < 0
    ) {
      return;
    }
    if (packet.epoch < epoch || (packet.epoch === epoch && packet.seq <= sequence)) return;
    epoch = packet.epoch;
    sequence = packet.seq;
    latest = packet;
    display();
  });

  host.onStatus = function (status) {
    if (status === 'compshow') requestSync();
  };
  host.onPause = function (paused) {
    if (!paused) requestSync();
  };

  host.start('candidate');
  requestSync();

  SkinRenderer.preload(allowed, function (result) {
    ready = result.ready;
    document.body.dataset.ready = String(ready);
    document.getElementById('failure').hidden = ready;
    if (ready) {
      display();
      requestSync();
    }
  });
})();
