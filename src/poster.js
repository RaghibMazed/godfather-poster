/* ==========================================================================
   Draws the Godfather poster in the browser. The room (window blinds) and the
   title lockups are baked images (scripts/bake.cjs), because the title font
   cannot be published. The photo grade, fade, tagline and billing block are
   the same code as the KothayJabo app (client/src/rewards/cards.js).
   ========================================================================== */
export const W = 1080, H = 1920;
const GF = { bg: '#060403', bill: '#8A7C62', billHi: '#B3A27E', billLo: '#9C8D6E', tag: '#E4D2A6', star: '#F2E4C2' };
const OSWALD = (w, s) => `${w} ${s}px "Oswald", "Anek Bangla", sans-serif`;
const SERIF_BN = (s) => `600 ${s}px "Noto Serif Bengali", serif`;
const SANS_BN = (s) => `500 ${s}px "Anek Bangla", sans-serif`;
const bnNum = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

function offscreen(env, w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function fit(ctx, text, font, size, maxW, min) {
    let s = size;
    ctx.font = font(s);
    while (s > min && ctx.measureText(text).width > maxW) { s -= 2; ctx.font = font(s); }
}

/* Warm sepia grade with crushed blacks, lit from the window side, falling to
   black lower down. Works on the drawn size so the loop stays small. */
function gfGrade(env, img, dw, dh, cut) {
    const c = offscreen(env, Math.round(dw), Math.round(dh));
    if (!c) return img;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const id = g.getImageData(0, 0, c.width, c.height);
    const p = id.data, w = c.width, h = c.height;
    // auto levels on the upper part (face and shoulders), so a dim phone photo still reads
    const hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < w * Math.round(h * 0.5) * 4; i += 16) {
        if (cut && p[i + 3] < 200) continue;
        hist[Math.round(0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2])]++; total++;
    }
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.01) { hi = v; break; } }
    const span = Math.max(60, hi - lo);
    for (let y = 0; y < h; y++) {
        const fy = y / h;
        // light falls off down the body; the head and shoulders stay lit
        const down = fy < 0.42 ? 1 : Math.max(0, 1 - (fy - 0.42) / 0.5) ** 1.4;
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (cut && p[i + 3] === 0) continue;
            const r = p[i], gg = p[i + 1], b = p[i + 2];
            let l = Math.min(1, Math.max(0, (0.299 * r + 0.587 * gg + 0.114 * b - lo) / span));
            l = l * l * (3 - 2 * l);                 // contrast
            l = Math.pow(l, 1.12);                   // deeper shadows
            const side = 0.82 + 0.18 * (1 - x / w);  // a little brighter on the window side
            const k = l * down * side;
            // sepia ramp, mixed with a little of the real colour for skin
            const sr = 255 * Math.min(1, k * 1.08), sg = 255 * Math.min(1, k * 0.9), sb = 255 * Math.min(1, k * 0.66);
            const lift = 255 / Math.max(1, hi); // the real colour, brightened by the same levels
            p[i] = sr * 0.78 + Math.min(255, r * lift) * k * 0.22;
            p[i + 1] = sg * 0.78 + Math.min(255, gg * lift) * k * 0.22;
            p[i + 2] = sb * 0.78 + Math.min(255, b * lift) * k * 0.22;
        }
    }
    g.putImageData(id, 0, 0);
    return c;
}

function gfPerson(ctx, env, data) {
    const W = 1080;
    const img = data.photo;
    if (!img) return;
    if (data.photoKind === 'cut') {
        // Shoulders fill the width like Vito's; head top at 205, head centre a little left of middle.
        let s = (W * 0.98) / img.width;
        if (img.height * s > 1300) s = 1300 / img.height;
        const dw = img.width * s, dh = img.height * s;
        const dx = W * 0.5 - (data.headX ?? 0.5) * dw;
        const graded = gfGrade(env, img, dw, dh, true);
        // A photo that ends at the shoulders leaves straight edges inside the
        // frame: melt the outer sides into the dark, as the body fades below.
        if (graded !== img && dw < W - 4) {
            const g = graded.getContext('2d');
            const edge = graded.width * 0.2;
            const side = g.createLinearGradient(0, 0, graded.width, 0);
            side.addColorStop(0, 'rgba(0,0,0,0)');
            side.addColorStop(edge / graded.width, 'rgba(0,0,0,1)');
            side.addColorStop(1 - edge / graded.width, 'rgba(0,0,0,1)');
            side.addColorStop(1, 'rgba(0,0,0,0)');
            g.globalCompositeOperation = 'destination-in';
            g.fillStyle = side; g.fillRect(0, 0, graded.width, graded.height);
            g.globalCompositeOperation = 'source-over';
        }
        ctx.drawImage(graded, dx, 205, dw, dh);
    } else {
        const boxH = 1380;
        const s = Math.max(W / img.width, boxH / img.height);
        const dw = img.width * s, dh = img.height * s;
        const dx = (W - dw) / 2, dy = Math.min(0, (boxH - dh) * 0.3);
        const graded = gfGrade(env, img, dw, dh, false);
        // feather the plain photo into the room, keeping the window visible at the left
        const m = offscreen(env, W, boxH);
        if (m) {
            const g = m.getContext('2d');
            g.drawImage(graded, dx, dy, dw, dh);
            g.globalCompositeOperation = 'destination-in';
            const rg = g.createRadialGradient(W * 0.56, 520, 120, W * 0.56, 560, 760);
            rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.7, 'rgba(0,0,0,0.9)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = rg; g.fillRect(0, 0, W, boxH);
            ctx.drawImage(m, 0, 0);
        } else ctx.drawImage(graded, dx, dy, dw, dh);
    }
}

/* Billing block: mixed sizes like real poster credits, small words smaller,
   the star's name heavier and brightest. runs: [text, small, star]. */
function billingLine(ctx, runs, y, big, maxW) {
    const W = 1080;
    const font = (s, sm, star) => OSWALD(star ? 600 : 400, sm ? Math.round(s * 0.6) : s);
    const measure = (s) => runs.reduce((sum, [t, sm, st]) => { ctx.font = font(s, sm, st); return sum + ctx.measureText(t).width; }, 0)
        + (runs.length - 1) * s * 0.36;
    let s = big;
    while (s > 12 && measure(s) > maxW) s -= 1;
    let x = (W - measure(s)) / 2;
    ctx.textAlign = 'left';
    for (const [t, sm, st] of runs) {
        ctx.font = font(s, sm, st);
        ctx.fillStyle = st ? GF.star : sm ? GF.billLo : GF.billHi;
        ctx.fillText(t, x, y);
        x += ctx.measureText(t).width + s * 0.36;
    }
    return s;
}

/** assets: { bg, title, titleMeta } ; data: { photo, photoKind, headX, role, lang, name, count } */
export function drawPoster(ctx, assets, data) {
    const env = null;
    const { role, lang } = data;
    const bn = lang === 'bn';
    ctx.drawImage(assets.bg, 0, 0, W, H);
    gfPerson(ctx, env, data);

    // the body sinks into the dark before the title
    const fade = ctx.createLinearGradient(0, 1000, 0, 1330);
    fade.addColorStop(0, 'rgba(6,4,3,0)'); fade.addColorStop(1, 'rgba(6,4,3,1)');
    ctx.fillStyle = fade; ctx.fillRect(0, 1000, W, 330);
    ctx.fillStyle = GF.bg; ctx.fillRect(0, 1330, W, H - 1330);

    // title 25px higher than the baked position, to make room for the credits
    const lift = 25;
    ctx.drawImage(assets.title, 0, assets.titleMeta.y - lift);
    const base = assets.titleMeta.base - lift;

    ctx.textAlign = 'center';
    ctx.fillStyle = GF.tag;
    if (bn) {
        const line = role.line_bn;
        fit(ctx, line, SERIF_BN, 42, W - 130, 28);
        ctx.fillText(line, W / 2, base + 78);
    } else {
        const line = role.line_en.toUpperCase();
        fit(ctx, line, (s) => OSWALD(500, s), 38, W - 130, 22);
        ctx.fillText(line, W / 2, base + 74);
    }

    // billing block: presents / title starring name / facts / ©
    const name = (data.name || 'KothayJabo').toUpperCase();
    const yCopy = H - 46, yFacts = yCopy - 58, yBill = yFacts - 66, yPresents = yBill - 58;
    billingLine(ctx, [['KOTHAYJABO', false], ['presents', true]], yPresents, 35, W - 96);
    billingLine(ctx, [[`“${role.en.toUpperCase()}”`, false], ['starring', true], [name, false, true]], yBill, 45, W - 96);
    ctx.textAlign = 'center'; ctx.fillStyle = GF.billHi;
    if (bn) {
        ctx.font = SANS_BN(35);
        ctx.fillText(`${bnNum(data.count)}টা জায়গার খবর ফাঁস`, W / 2, yFacts);
    } else {
        billingLine(ctx, [[`${data.count} ${data.count === 1 ? 'PLACE' : 'PLACES'}`, false], ['leaked', true]], yFacts, 35, W - 160);
    }
    ctx.textAlign = 'center'; ctx.fillStyle = GF.billLo;
    ctx.font = OSWALD(400, 35);
    ctx.fillText('© kothayjabo.com', W / 2, yCopy);
    ctx.textAlign = 'left';
}
