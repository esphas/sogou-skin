/* Independently written adapter; wire format derived from shipped Sogou SDK.
   Composition strings are inspected only for emptiness and are never retained. */
(function (w) {
  'use strict';

  var native = !!(w.__ssrMeta__ && w.external && typeof w.external.FsCommand === 'function');
  var pending = Object.create(null);
  var listeners = Object.create(null);
  var started = false;
  var hasComp = false;
  var candidateVisible = false;
  var compKnown = false;

  var ALLOWED_BUTTONS = ['cn', 'en', 'full', 'half', 'jian', 'fan'];

  function command(name, value) {
    if (native) w.external.FsCommand(name, value || '');
  }

  function validKey(key) {
    return typeof key === 'string' && key.length <= 64 && /^[a-zA-Z0-9_]+$/.test(key);
  }

  function composition() {
    return {
      active: hasComp || candidateVisible,
      hasComp: hasComp,
      candidateVisible: candidateVisible,
      compKnown: compKnown
    };
  }

  function emitComposition() {
    var value = composition();
    host.onComposition(value.active, value);
  }

  function deliver(event, data) {
    if (!validKey(event) || !data || typeof data !== 'object' || Array.isArray(data)) return;
    (listeners[event] || []).forEach(function (cb) {
      cb(data);
    });
  }

  var host = (w.SkinHost = {
    mode: native ? 'native' : 'preview',
    onKey: function () {},
    onStatus: function () {},
    onPause: function () {},
    onComposition: function () {},
    compositionState: composition,

    start: function (role) {
      if (started) return;
      started = true;
      if (!native) return;

      var events =
        role === 'candidate'
          ? ['Status', 'CompVisible']
          : ['Status', 'Input', 'Output', 'Key,,', 'StatusVisible', 'CompVisible'];
      events.forEach(function (event) {
        command('fi_add_ime_observer', event);
      });
      command('fi_flash_init', '');
      command('fi_register_func', 'ImeTriggerGlobalEvent');
    },

    onGlobal: function (event, callback) {
      if (!validKey(event) || typeof callback !== 'function') return;
      (listeners[event] || (listeners[event] = [])).push(callback);
    },

    broadcast: function (event, data) {
      if (!validKey(event) || !data || typeof data !== 'object') return;
      if (native) {
        var packet = {};
        Object.keys(data).forEach(function (key) {
          packet[key] = data[key];
        });
        packet._ime_event_ = event;
        var encoded = w.btoa(w.encodeURIComponent(JSON.stringify(packet)));
        command('fi_call_func', 'ImeTriggerGlobalEvent,' + encoded);
      } else if (w.parent !== w) {
        w.parent.postMessage({ source: 'anan-sync', event: event, data: data }, w.location.origin);
      }
    },

    button: function (name) {
      if (ALLOWED_BUTTONS.indexOf(name) < 0) return;
      if (native) command('fi_btn_click', name);
      else host.onStatus(name);
    },

    getConfig: function (key, callback) {
      if (!validKey(key)) {
        callback('');
        return;
      }
      if (native) {
        var fullKey = 'this.' + key;
        (pending[fullKey] || (pending[fullKey] = [])).push(callback);
        command('fi_get_var', fullKey);
      } else {
        var value = '';
        try {
          value = w.localStorage.getItem('sogou-starter.' + key) || '';
        } catch (e) {}
        callback(value);
      }
    },

    setConfig: function (key, value) {
      if (!validKey(key)) return;
      if (native) {
        command('fi_set_var', 'this.' + key + '=' + encodeURIComponent(String(value)));
      } else {
        try {
          w.localStorage.setItem('sogou-starter.' + key, String(value));
        } catch (e) {}
      }
    }
  });

  w.ImeKey = function (param) {
    if (typeof param !== 'string') return;
    var parts = param.split(',');
    if (parts.length >= 2 && parts[1] && ['Up', 'Down', 'Continue'].indexOf(parts[0]) >= 0) {
      host.onKey(parts[0], parts[1]);
    }
  };

  w.ImeStatusInit = w.ImeStatusChange = function (value) {
    if (typeof value !== 'string' || !value) return;
    value = value.toLowerCase();
    if (value === 'compshow' || value === 'comphide') {
      candidateVisible = value === 'compshow';
      emitComposition();
    }
    host.onStatus(value);
  };

  w.ImeStringChange = function (type, value) {
    if (type === 'comp' && typeof value === 'string') {
      hasComp = value.length > 0;
      compKnown = true;
      emitComposition();
    }
    // output may follow a nonempty comp update for a partial commit; do not clear hasComp.
  };

  w.ImeSetKeyValue = function (key, value) {
    var queue = pending[key];
    if (!queue || !queue.length) return;
    var decoded = '';
    try {
      decoded = decodeURIComponent(value);
    } catch (e) {}
    queue.shift()(decoded);
  };

  w.ImeTriggerGlobalEvent = function (param) {
    if (typeof param !== 'string' || param.length > 16384) return;
    var data;
    try {
      data = JSON.parse(w.decodeURIComponent(w.atob(param)));
    } catch (e) {
      return;
    }
    if (data && typeof data === 'object') {
      deliver(data._ime_event_, data);
    }
  };

  w.ImeControlStopAnimate = function () {
    host.onPause(true);
  };

  w.ImeControlResumeAnimate = function () {
    host.onPause(false);
  };

  if (!native && w.addEventListener) {
    w.addEventListener('message', function (event) {
      if (
        event.origin === w.location.origin &&
        event.source === w.parent &&
        event.data &&
        event.data.source === 'anan-sync'
      ) {
        deliver(event.data.event, event.data.data);
      }
    });
  }
})(window);
