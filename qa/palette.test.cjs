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
