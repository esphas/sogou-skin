(function (root) {
  'use strict';

  var defaults = {
    size: 'large',
    hide_language: false,
    hide_width: false,
    hide_script: false,
    hide_more: false
  };
  var modes = {
    cn: 'language',
    en: 'language',
    a: 'language',
    full: 'width',
    half: 'width',
    jian: 'script',
    fan: 'script'
  };
  var labels = { cn: '中', en: '英', a: 'A', full: '全', half: '半', jian: '简', fan: '繁' };
  var names = {
    cn: '中文',
    en: '英文',
    a: '英文大写',
    full: '全角',
    half: '半角',
    jian: '简体',
    fan: '繁体'
  };

  function target(kind, value) {
    if (kind === 'language') return value === 'cn' ? 'en' : 'cn';
    if (kind === 'width') return value === 'full' ? 'half' : 'full';
    if (kind === 'script') return value === 'jian' ? 'fan' : 'jian';
    return '';
  }

  root.SkinControls = {
    create: function (host, changed) {
      var settings = {};
      var touched = {};
      Object.keys(defaults).forEach(function (key) {
        settings[key] = defaults[key];
      });

      var model = {
        settings: settings,
        modes: { language: 'cn', width: 'half', script: 'jian' },

        status: function (value) {
          var kind = modes[value];
          if (kind && model.modes[kind] !== value) {
            model.modes[kind] = value;
            changed();
          }
        },

        toggleMode: function (kind) {
          var next = target(kind, model.modes[kind]);
          if (next) host.button(next);
        },

        set: function (key, value) {
          if (!Object.prototype.hasOwnProperty.call(defaults, key)) return;
          if (key === 'size' ? value !== 'small' && value !== 'large' : typeof value !== 'boolean') {
            return;
          }
          touched[key] = true;
          settings[key] = value;
          host.setConfig('ui_' + key, key === 'size' ? value : value ? '1' : '0');
          changed();
        },

        load: function () {
          Object.keys(defaults).forEach(function (key) {
            host.getConfig('ui_' + key, function (value) {
              if (touched[key]) return;
              if (key === 'size') {
                if (value === 'large' || value === 'small') settings[key] = value;
              } else if (value === '0' || value === '1') {
                settings[key] = value === '1';
              }
              changed();
            });
          });
        }
      };

      return model;
    },

    mount: function (skin, model, activity) {
      var panel = document.getElementById('settings-panel');
      var more = document.getElementById('more');
      var buttons = skin.querySelectorAll('[data-mode]');
      var settingButtons = panel.querySelectorAll('[data-setting]');
      var open = false;
      var hovered = false;

      function syncVisibility() {
        skin.dataset.controlsVisible = String(hovered || open);
      }

      function setOpen(value) {
        open = value;
        panel.hidden = !open;
        syncVisibility();
      }

      function render() {
        skin.dataset.size = model.settings.size;

        Array.prototype.forEach.call(buttons, function (button) {
          var kind = button.dataset.mode;
          var value = model.modes[kind];
          var next = target(kind, value);
          button.querySelector('span').textContent = labels[value];
          button.title = names[value] + ' → ' + names[next];
          button.dataset.autoHide = String(model.settings['hide_' + kind]);
        });

        more.dataset.autoHide = String(model.settings.hide_more);

        Array.prototype.forEach.call(settingButtons, function (button) {
          var key = button.dataset.setting;
          var value = model.settings[key];
          if (key === 'size') {
            button.textContent = value === 'large' ? '大' : '小';
          } else {
            button.textContent = value ? '开' : '关';
            button.dataset.checked = String(value);
          }
        });

        syncVisibility();
      }

      Array.prototype.forEach.call(buttons, function (button) {
        button.addEventListener('click', function () {
          activity();
          model.toggleMode(button.dataset.mode);
        });
      });

      more.addEventListener('click', function () {
        activity();
        setOpen(!open);
      });

      document.getElementById('close-settings').addEventListener('click', function () {
        setOpen(false);
      });

      Array.prototype.forEach.call(settingButtons, function (button) {
        button.addEventListener('click', function () {
          var key = button.dataset.setting;
          var value = model.settings[key];
          activity();
          model.set(key, key === 'size' ? (value === 'large' ? 'small' : 'large') : !value);
        });
      });

      document.addEventListener('mousedown', function (event) {
        if (event.target.closest('button')) event.preventDefault();
        if (open && !panel.contains(event.target) && !more.contains(event.target)) {
          setOpen(false);
        }
        syncVisibility();
      });

      root.addEventListener('blur', function () {
        hovered = false;
        setOpen(false);
      });

      render();
      return {
        render: render,
        hover: function (value) {
          hovered = !!value;
          syncVisibility();
        },
        isOpen: function () {
          return open;
        },
        containsPanel: function (node) {
          return panel.contains(node);
        }
      };
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
