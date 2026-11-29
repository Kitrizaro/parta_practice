'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sheet = fs.readFileSync(path.join(__dirname, '../ui/appearance.css'), 'utf8');

function paletteBlock(selector) {
  const start = sheet.indexOf(selector);
  assert.notEqual(start, -1, selector);
  const end = sheet.indexOf('}', start);
  return Object.fromEntries([...sheet.slice(start, end).matchAll(/--ui-([\w-]+):\s*([^;]+);/g)]
    .map(([, name, color]) => [name, color.trim()]));
}
function rgb(value) {
  if (value.startsWith('#')) return [1,3,5].map(offset => parseInt(value.slice(offset,offset+2),16)).concat(1);
  const match = /^rgba\(([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)$/.exec(value);
  assert.ok(match, value);
  return match.slice(1).map(Number);
}
function composite(foreground, background) {
  return foreground.slice(0,3).map((channel,i) => channel * foreground[3] + background[i] * (1-foreground[3]));
}
function luminance(color) {
  const channels = color.slice(0,3).map(channel => {
    const s = channel / 255;
    return s <= .04045 ? s/12.92 : ((s+.055)/1.055)**2.4;
  });
  return channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
}
function contrast(a,b) {
  const values = [luminance(a),luminance(b)].sort((x,y) => y-x);
  return (values[0]+.05)/(values[1]+.05);
}
test('Текст, статусы и кнопки сохраняют контраст на стекле для трёх миров в обеих темах', t => {
  let minimum = Infinity, total = 0;
  for (const dark of [false,true]) {
    const base = paletteBlock(':root {');
    if (dark) Object.assign(base, paletteBlock(':root[data-theme="dark"] {'));
    for (const world of ['12','34','56']) {
      const colors = {...base};
      if (world !== '12') {
        const selector = ':root' + (dark?'[data-theme="dark"]':'') + ':is([data-parta-world="' + world + '"]';
        Object.assign(colors, paletteBlock(selector));
      }
      for (const scenery of [[0,0,0],[255,255,255]]) {
        const check = (text, surface) => {
          const background = composite(rgb(colors[surface]),scenery);
          const ratio = contrast(rgb(colors[text]),background);
          assert.ok(ratio>=4.5, [dark?'dark':'light',world,text,surface,ratio.toFixed(2)].join(' / '));
          minimum = Math.min(minimum,ratio);
          total++;
        };
        for (const surface of ['panel','card','inset','control','selected','hover']) {
          for (const fg of ['ink','secondary','accent']) check(fg,surface);
        }
        for (const surface of ['primary','primary-hover']) check('on-primary',surface);
        check('warning','warn-bg');
        check('error','error-bg');
        for (const surface of ['panel','card','inset','control']) {
          const color = rgb(colors[surface]);
          assert.ok(color[3] > 0 && color[3] < 1);
          const lum = luminance(composite(color,scenery));
          assert.ok(dark ? lum<.2 : lum>.65, surface + ' / ' + lum);
        }
      }
    }
  }
  t.diagnostic('Сочетаний: ' + total + '. Минимальный контраст: ' + minimum.toFixed(2) + ':1.');
});

test('Фиолетовая главная киностудии и цветные метки реквизита читаются в обеих темах', t => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const template = JSON.parse(html.match(/const STUDIO_TEMPLATE=(.*);\n/)[1]);
  const chipColors = Array.from(template.matchAll(/\.prop-chip--([\w-]+) \{ --chip-color: (#[\da-f]{6}); \}/g));
  assert.equal(chipColors.length, 6);
  assert.doesNotMatch(sheet, /\.take-track,\.card,\.slot,\.prop-chip,/);
  assert.match(sheet, /\.home\[data-world="34"\] \.home-tools \.theme-button \{[^}]+--theme-toggle-ink:var\(--ui-accent\)/);
  let minimum = Infinity;
  function check(ink, background) {
    const ratio = contrast(ink, background);
    assert.ok(ratio >= 4.5, ratio.toFixed(2));
    minimum = Math.min(minimum,ratio);
  }
  for (const theme of ['light','dark']) {
    const dark = theme === 'dark';
    const world = paletteBlock(':root' + (dark?'[data-theme="dark"]':'') + ':is([data-parta-world="34"]');
    const lobby = {...world, ...paletteBlock(':root[data-theme="' + theme + '"] .home[data-world="34"]')};
    for (const surface of ['panel','card','inset','control','selected','hover']) {
      for (const scenery of [[0,0,0],[255,255,255]]) {
        const background = composite(rgb(lobby[surface]),scenery);
        for (const text of ['ink','secondary','accent']) check(rgb(lobby[text]), background);
      }
    }
    if (dark) {
      const gradient = sheet.match(/\.home\[data-world="34"\] \.studio-home-hero::after \{([^}]+)\}/)[1];
      const shades = Array.from(gradient.matchAll(/rgba\([\d.,]+\)/g), match => rgb(match[0]));
      assert.ok(shades.length >= 2);
      for (const shade of shades.slice(0,2)) {
        assert.ok(Math.max(...shade.slice(0,3)) - Math.min(...shade.slice(0,3)) <= 10);
        check(rgb(lobby.secondary),composite(shade,[255,255,255]));
      }
    }
    const props = Array.from(template.matchAll(/--prop-chip-(base|ink|tint):\s*([^;]+);/g)).slice(dark ? 3 : 0, dark ? 6 : 3);
    const {base, ink, tint} = Object.fromEntries(props.map(([,key,value]) => [key,value]));
    const fillColors = new Set();
    for (const [,, color] of chipColors) {
      const fill = composite([...rgb(color).slice(0,3),parseFloat(tint)/100],rgb(base));
      check(rgb(ink),fill);
      fillColors.add(fill.map(Math.round).join(','));
    }
    assert.equal(fillColors.size,chipColors.length);
  }
  t.diagnostic('Минимальный контраст: ' + minimum.toFixed(2) + ':1.');
});
