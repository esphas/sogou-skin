import { mountCandidateBackground } from './candidate-background.js';

(function () {
  const frame = document.getElementById('skin-frame');
  const candidate = document.getElementById('candidate-frame');
  const splitPinyinFrame = document.getElementById('split-pinyin-frame');
  const candidateBox = document.getElementById('candidate-preview');
  const splitPreview = document.getElementById('split-preview');
  const splitPinyinBox = document.getElementById('split-pinyin-box');
  const splitCandBox = document.getElementById('split-cand-box');
  const layoutSelect = document.getElementById('candidate-layout');
  const typing = document.getElementById('typing');
  const composing = document.getElementById('composition');
  const visible = document.getElementById('candidate-visible');
  const pause = document.getElementById('pause');

  let candidateShown = false;

  const send = (action, data = {}) =>
    frame.contentWindow.postMessage(
      { source: 'sogou-starter-preview', action, ...data },
      location.origin
    );

  document.querySelectorAll('[data-key]').forEach((button) => {
    button.addEventListener('click', () => send('key', { key: button.dataset.key }));
  });

  typing.addEventListener('keydown', (e) => {
    send('key', { key: e.key === ' ' ? 'Space' : e.key, repeat: e.repeat });
  });
  typing.addEventListener('keyup', (e) => {
    send('key', { key: e.key, type: 'Up' });
  });

  composing.onchange = () => {
    send('composition', { active: composing.checked });
    visible.checked = composing.checked;
    send('candidate', { visible: visible.checked });
  };
  visible.onchange = () => send('candidate', { visible: visible.checked });

  const drawMerged = mountCandidateBackground(candidateBox, 'merged-h1');
  const drawPinyin = mountCandidateBackground(splitPinyinBox, 'pinyin');
  const drawSplitCand = mountCandidateBackground(splitCandBox, 'candidate-h2');

  let pagerPage = 0;

  function syncPagerButtons() {
    document.querySelectorAll('[data-pager="up"]').forEach((button) => {
      button.disabled = pagerPage <= 0;
    });
    document.querySelectorAll('[data-pager="down"]').forEach((button) => {
      button.disabled = pagerPage >= 1;
    });
  }

  document.querySelectorAll('[data-pager]').forEach((button) => {
    button.addEventListener('click', () => {
      pagerPage = button.dataset.pager === 'down' ? Math.min(1, pagerPage + 1) : Math.max(0, pagerPage - 1);
      syncPagerButtons();
    });
  });
  syncPagerButtons();

  function fillWords(container, vertical) {
    const words = vertical
      ? ['你好', '你号', '拟好', '拟合', '你好呀', '您好', '泥好', '倪好', '你嚎']
      : ['你好', '你号', '拟好'];
    container.replaceChildren();
    words.forEach((word, index) => {
      const span = document.createElement('span');
      span.textContent = `${index + 1}. ${word}${vertical ? '' : '　'}`;
      container.append(span);
    });
  }

  function applyCandidateLayout() {
    const mode = layoutSelect.value;
    const isSplit = mode.startsWith('split-');
    const vertical = mode.endsWith('vertical');

    candidateBox.hidden = !candidateShown || isSplit;
    splitPreview.hidden = !candidateShown || !isSplit;
    document.getElementById('candidate-empty').hidden = candidateShown;

    candidateBox.dataset.layout = vertical ? 'vertical' : 'horizontal';
    splitCandBox.dataset.layout = vertical ? 'vertical' : 'horizontal';
    fillWords(candidateBox.querySelector('.candidate-text > div'), vertical);
    fillWords(splitCandBox.querySelector('.candidate-text > div'), vertical);

    if (isSplit) {
      drawPinyin('pinyin');
      drawSplitCand(vertical ? 'candidate-v2' : 'candidate-h2');
    } else {
      drawMerged(vertical ? 'merged-v1' : 'merged-h1');
    }
  }

  layoutSelect.onchange = applyCandidateLayout;

  // Relay peer-to-peer sync messages between status and candidate iframes in preview mode.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.source !== 'anan-sync') return;
    const peers = [frame, candidate, splitPinyinFrame];
    if (!peers.some((peer) => e.source === peer.contentWindow)) return;
    peers
      .filter((peer) => peer.contentWindow !== e.source)
      .forEach((peer) => peer.contentWindow.postMessage(e.data, location.origin));
  });

  candidate.addEventListener('load', () => send('sync'));
  splitPinyinFrame.addEventListener('load', () => send('sync'));

  document.querySelectorAll('[data-advance]').forEach((button) => {
    button.addEventListener('click', () => send('advance', { ms: Number(button.dataset.advance) }));
  });

  pause.onclick = () => send('pause', { value: pause.dataset.paused !== 'true' });
  document.getElementById('reset').onclick = () => send('reset');
  document.getElementById('background').onchange = (e) => {
    document.getElementById('surface').dataset.bg = e.target.value;
  };
  document.getElementById('scale').onchange = (e) => {
    const k = Number(e.target.value);
    const surface = document.getElementById('surface');
    frame.style.transform = `scale(${k})`;
    surface.style.minHeight = `${168 * k + 32}px`;
    surface.style.minWidth = `${184 * k + 32}px`;
  };

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    if (e.data?.source !== 'sogou-starter') return;

    const d = e.data;
    composing.checked = !!d.hasComp;
    visible.checked = !!d.candidateVisible;
    candidateShown = !!d.candidateVisible;
    applyCandidateLayout();

    document.getElementById('composition-state').textContent =
      d.group === 'free' ? '自由态' : d.group === 'transition' ? '切换中' : '输入态';
    document.getElementById('state').textContent = d.paused ? '已暂停' : d.state;
    document.getElementById('frame-name').textContent = d.frame;
    document.getElementById('assets').textContent =
      d.error || d.failed.length ? '加载失败' : `${d.loaded} / 23${d.ready ? ' · 就绪' : ''}`;
    pause.dataset.paused = String(d.paused);
    pause.textContent = d.paused ? '恢复' : '暂停';
  });

  // Module loading may finish after iframes' initial load events.
  send('sync');

  const gallery = document.getElementById('gallery');
  SkinState.frames.forEach((file) => {
    const card = document.createElement('figure');
    const img = document.createElement('img');
    const caption = document.createElement('figcaption');
    img.src = '/skin/status_html/frames/' + file;
    img.width = 256;
    img.height = 192;
    caption.textContent = file;
    card.append(img, caption);
    gallery.append(card);
  });
})();
