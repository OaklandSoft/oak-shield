// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Renders the store images into docs/store/images/ (npm run store-images), from the screenshots
// (English: docs/images/ from `npm run screenshots`; Spanish: docs/store/shots/es/, rendered with
// OakShield in Spanish by `screenshots.mjs --lang=es`, which npm run store-images runs first) and the logo:
//   {en,es}/screenshot-1..5.png  1280×800  store screenshots with a headline
//   {en,es}/promo-small.png       440×280  Chrome small promo tile / Edge small tile
//   {en,es}/promo-marquee.png    1400×560  Chrome marquee / Edge large tile
//   logo-300.png                  300×300  Edge extension logo
import { chromium } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { findChromium } from './find-chromium.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'store', 'images');
const logoSvg = await readFile(join(root, 'assets/logo/oak-a-verde-hoja.svg'), 'utf8');

const logo = (size) => logoSvg.replace('<svg ', `<svg width="${size}" height="${size}" `);
const SHOTS = { en: join(root, 'docs', 'images'), es: join(root, 'docs', 'store', 'shots', 'es') };
const shot = async (lang, name) => `data:image/png;base64,${(await readFile(join(SHOTS[lang], name))).toString('base64')}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const TEXT = {
  en: {
    tagline: 'Popup & malware blocker',
    by: 'by OaklandSoft',
    chips: ['Pop-ups', 'Malware', 'Phishing', 'ClickFix'],
    private: 'Local · no tracking · open source',
    slides: [
      { img: 'notice.png', title: 'Blocks pop-ups and redirects you didn’t ask for', sub: 'What you click opens. What a page opens behind your back doesn’t.' },
      { img: 'clickfix.png', title: 'Stops fake “I’m not a robot” checks (ClickFix)', sub: 'The dangerous command is swapped for a warning before you can paste it.' },
      { img: 'blocked.png', title: 'Warns you before a dangerous site loads', sub: 'Over 500,000 malware and phishing domains, updated every 6 hours.' },
      {
        img: 'popup.png', side: true, title: 'You decide how each site is handled',
        bullets: ['Smart, Strict, Ask or Off, per site', 'See what was blocked on this page', 'Allow a destination with one click', 'Block any site you don’t trust'],
      },
      { img: 'options.png', title: 'Private by design', sub: 'No account, no tracking. Nothing about you leaves your browser.' },
    ],
  },
  es: {
    tagline: 'Bloqueador de pop-ups y malware',
    by: 'de OaklandSoft',
    chips: ['Pop-ups', 'Malware', 'Phishing', 'ClickFix'],
    private: 'Local · sin rastreo · código abierto',
    slides: [
      { img: 'notice.png', title: 'Bloquea las ventanas y redirecciones que no pediste', sub: 'Lo que tú abres, se abre. Lo que una página abre a tus espaldas, no.' },
      { img: 'clickfix.png', title: 'Frena las falsas casillas de “no soy un robot”', sub: 'El comando peligroso (ClickFix) se cambia por un aviso antes de que puedas pegarlo.' },
      { img: 'blocked.png', title: 'Te avisa antes de que cargue un sitio peligroso', sub: 'Más de 500 000 dominios de malware y phishing, actualizados cada 6 horas.' },
      {
        img: 'popup.png', side: true, title: 'Tú decides cómo se trata cada sitio',
        bullets: ['Inteligente, Estricto, Preguntar o Apagado, por sitio', 'Mira lo bloqueado en esta página', 'Permite un destino con un clic', 'Bloquea cualquier sitio en el que no confíes'],
      },
      { img: 'options.png', title: 'Privada desde el diseño', sub: 'Sin cuentas ni rastreo. Nada sobre ti sale de tu navegador.' },
    ],
  },
};

const BASE_CSS = `*{box-sizing:border-box}html,body{margin:0}
body{font-family:'Segoe UI',system-ui,sans-serif;color:#fff;overflow:hidden;
background:radial-gradient(1200px 600px at 85% -10%,rgba(34,197,94,.28),transparent 60%),linear-gradient(160deg,#052e16 0%,#0b3d20 55%,#14532d 100%)}`;

function slideHtml(slide, image) {
  if (slide.side) {
    return `<style>${BASE_CSS}
.wrap{display:flex;align-items:center;gap:64px;height:800px;padding:0 90px}
.text{flex:1}.brand{display:flex;align-items:center;gap:14px;font:600 22px 'Segoe UI',sans-serif;color:#bbf7d0;margin-bottom:26px}
h1{font-size:46px;line-height:1.15;margin:0 0 30px;font-weight:700}
ul{list-style:none;margin:0;padding:0}li{font-size:25px;line-height:1.35;margin:0 0 18px;padding-left:40px;position:relative;color:#ecfdf5}
li::before{content:'';position:absolute;left:0;top:9px;width:18px;height:18px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 4px rgba(34,197,94,.25)}
img{height:700px;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.18)}
</style><div class="wrap"><div class="text"><div class="brand">${logo(40)}OakShield</div><h1>${esc(slide.title)}</h1>
<ul>${slide.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div><img src="${image}"></div>`;
  }
  return `<style>${BASE_CSS}
.top{display:flex;align-items:center;gap:22px;padding:38px 64px 0}
h1{font-size:40px;line-height:1.15;margin:0 0 6px;font-weight:700}p{font-size:22px;margin:0;color:#bbf7d0}
.frame{position:absolute;left:0;right:0;top:178px;bottom:30px;display:flex;justify-content:center;align-items:flex-start}
img{max-width:1152px;max-height:592px;border-radius:12px;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.18)}
</style><div class="top">${logo(78)}<div><h1>${esc(slide.title)}</h1><p>${esc(slide.sub)}</p></div></div>
<div class="frame"><img src="${image}"></div>`;
}

function smallHtml(t) {
  return `<style>${BASE_CSS}
.wrap{display:flex;align-items:center;gap:22px;height:280px;padding:0 34px}
.name{font-size:46px;font-weight:700;line-height:1}.tag{font-size:19px;color:#bbf7d0;margin-top:10px;line-height:1.25}
.by{font-size:14px;color:#86efac;margin-top:12px;letter-spacing:.3px}
</style><div class="wrap">${logo(118)}<div><div class="name">OakShield</div><div class="tag">${esc(t.tagline)}</div><div class="by">${esc(t.by)}</div></div></div>`;
}

function marqueeHtml(t) {
  return `<style>${BASE_CSS}
.wrap{display:flex;align-items:center;gap:64px;height:560px;padding:0 110px}
.name{font-size:92px;font-weight:700;line-height:1}.tag{font-size:36px;color:#bbf7d0;margin-top:14px}
.chips{display:flex;gap:14px;margin-top:34px}.chip{font-size:22px;font-weight:600;padding:9px 20px;border-radius:999px;background:rgba(34,197,94,.18);border:1px solid rgba(134,239,172,.45);color:#dcfce7}
.private{font-size:20px;color:#86efac;margin-top:26px}
</style><div class="wrap">${logo(260)}<div><div class="name">OakShield</div><div class="tag">${esc(t.tagline)}</div>
<div class="chips">${t.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
<div class="private">${esc(t.private)} · ${esc(t.by)}</div></div></div>`;
}

const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function render(html, width, height, file, transparent = false) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`);
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width, height }, omitBackground: transparent });
  }

  for (const [lang, t] of Object.entries(TEXT)) {
    const dir = join(out, lang);
    await mkdir(dir, { recursive: true });
    for (const [i, slide] of t.slides.entries()) {
      await render(slideHtml(slide, await shot(lang, slide.img)), 1280, 800, join(dir, `screenshot-${i + 1}.png`));
    }
    await render(smallHtml(t), 440, 280, join(dir, 'promo-small.png'));
    await render(marqueeHtml(t), 1400, 560, join(dir, 'promo-marquee.png'));
  }
  await render(`<div style="display:grid;place-items:center;width:300px;height:300px">${logo(276)}</div>`,
    300, 300, join(out, 'logo-300.png'), true);
  console.log('Store images written to docs/store/images');
} finally {
  await browser.close();
}
