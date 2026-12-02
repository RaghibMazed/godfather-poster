// Bakes the poster parts that need the Corleone font or a canvas blur:
//   public/poster/bg.jpg            the dark room with the lit window blinds
//   public/poster/titles/<id>.png   each role's title lockup with the puppet hand
//   public/poster/titles.json       where each title sits and where its baseline is
// Corleone's licence does not allow publishing the font, so it is never in this
// repo: point CORLEONE at your own copy.  CORLEONE=path/to/Corleone.ttf npm run bake
const path = require('path');
const fs = require('fs');
const lib = require('@napi-rs/canvas');
const { GF, gfWindow, gfTitle } = require('./draw.cjs');
const { ROLES } = require('../src/roles.js');

const font = process.env.CORLEONE;
if (!font || !fs.existsSync(font)) { console.error('Set CORLEONE to the path of Corleone.ttf'); process.exit(1); }
lib.GlobalFonts.registerFromPath(font, 'Corleone');
const out = path.join(__dirname, '..', 'public', 'poster');
const env = { createCanvas: lib.createCanvas };
const W = 1080, H = 1920, TOP = 1110, CROP_Y = 1060, CROP_H = 560;

(async () => {
    // the room
    const bg = lib.createCanvas(W, H), b = bg.getContext('2d');
    b.fillStyle = GF.bg; b.fillRect(0, 0, W, H);
    const air = b.createRadialGradient(W * 0.48, 560, 60, W * 0.48, 640, 900);
    air.addColorStop(0, 'rgba(70, 46, 22, 0.42)'); air.addColorStop(1, 'rgba(70, 46, 22, 0)');
    b.fillStyle = air; b.fillRect(0, 0, W, H);
    gfWindow(b, env);
    fs.writeFileSync(path.join(out, 'bg.jpg'), await bg.encode('jpeg', 92));

    // the titles
    const hand = await lib.loadImage(path.join(__dirname, 'puppet-hand.png'));
    const meta = {};
    for (const r of ROLES) {
        const c = lib.createCanvas(W, H), ctx = c.getContext('2d');
        const base = gfTitle(ctx, env, { lockup: r.lockup, hand }, TOP);
        const crop = lib.createCanvas(W, CROP_H);
        crop.getContext('2d').drawImage(c, 0, CROP_Y, W, CROP_H, 0, 0, W, CROP_H);
        fs.writeFileSync(path.join(out, 'titles', `${r.id}.png`), await crop.encode('png'));
        meta[r.id] = { y: CROP_Y, base: Math.round(base) };
        console.log(r.id, Math.round(base));
    }
    fs.writeFileSync(path.join(out, 'titles.json'), JSON.stringify(meta, null, 2) + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
