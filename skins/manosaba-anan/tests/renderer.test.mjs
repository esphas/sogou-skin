import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';

const source = await fs.readFile(new URL('../skin/status_html/renderer.js', import.meta.url), 'utf8');

class Element {
  constructor() {
    this.children = [];
    this.style = {};
    this.attributes = {};
  }

  appendChild(node) {
    this.children.push(node);
    node.parent = this;
  }

  setAttribute(key, value) {
    this.attributes[key] = value;
  }

  getAttribute(key) {
    return this.attributes[key];
  }

  remove() {
    this.parent.children = this.parent.children.filter((node) => node !== this);
  }
}

test('separate ornament instances may share one asset and layer', () => {
  const window = {
    SkinScenes: { frames: ['write_00.png'], decorAssets: ['charm_star5.png'] },
    SkinGeometry: { width: 184, sceneHeight: 168, scale: 0.5 }
  };
  vm.runInNewContext(source, { window, document: { createElement: () => new Element() } });

  const container = new Element();
  const image = new Element();
  const renderer = window.SkinRenderer.create(container, image);
  const effect = {
    asset: 'charm_star5.png',
    layer: 'front',
    x: 0.2,
    y: 0.3,
    size: 10,
    opacity: 1,
    rotation: 0
  };

  renderer.render({
    frame: 'write_00.png',
    effects: [
      { ...effect, id: 'left' },
      { ...effect, id: 'right', x: 0.8 }
    ]
  });

  const front = container.children.find((node) => node.className === 'decor-layer decor-front');
  assert.equal(front.children.length, 2);
  assert.notEqual(front.children[0].style.left, front.children[1].style.left);

  renderer.render({ frame: 'write_00.png', effects: [{ ...effect, id: 'right', x: 0.8 }] });
  assert.equal(front.children.length, 1);
});
