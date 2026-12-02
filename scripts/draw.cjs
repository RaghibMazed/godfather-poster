// Draws the parts of the Godfather poster that need the Corleone font or a
// canvas blur, so they can be baked into images (scripts/bake.cjs). Copied from
// the KothayJabo app (client/src/rewards/cards.js).
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
const GF = { bg: '#060403', gold0: '#F0DCA0', gold1: '#C7A257', bill: '#8A7C62', billHi: '#B3A27E', slat: '#FBF3E2', bloom: 'rgba(242, 208, 150, 0.55)' };
// Puppet hand, in the asset's pixels: string anchors under the bars, and the
// lockup measured on the poster (cap height of the big line = 1).
const HAND = { srcCap: 205 * 4, strings: [[28, 600], [332, 928], [584, 828], [848, 912], [1136, 288], [1296, 740]], top: 1.224, gap: 0.31 };
const CORLEONE = (s) => `${s}px "Corleone"`;
const OSWALD = (w, s) => `${w} ${s}px "Oswald", "Anek Bangla", sans-serif`;

function offscreen(env, w, h) {
    if (env?.createCanvas) return env.createCanvas(w, h);
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    return null;
}

/* Window blinds: rows of rounded light slats in three columns, a dark cross
   bar, a soft bloom. Card pixels (the poster scaled by 0.9, moved down 100). */
function gfWindow(ctx, env) {
    const cols = [[171, 236], [241, 335], [339, 405]];
    const pitch = 42.3, sh = 37, top = [-27, 311], bottom = [350, 676];
    const slats = (c) => {
        c.fillStyle = GF.slat;
        for (const [y0, y1] of [top, bottom]) {
            for (let y = y0; y + sh <= y1 + 4; y += pitch) {
                const fade = y0 === bottom[0] ? Math.max(0.25, 1 - Math.max(0, y - 560) / 140) : 1;
                c.globalAlpha = fade;
                cols.forEach(([x0, x1], i) => {
                    if (i === 2 && y0 === bottom[0]) return; // the far column is hidden lower down
                    roundRect(c, x0, y, x1 - x0, sh, sh / 2); c.fill();
                });
            }
        }
        c.globalAlpha = 1;
    };
    const glow = offscreen(env, 520, 720);
    if (!glow) { slats(ctx); return; }
    const g = glow.getContext('2d');
    slats(g);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(38px)'; ctx.globalAlpha = 0.5; ctx.drawImage(glow, 0, 0);
    ctx.filter = 'blur(9px)'; ctx.globalAlpha = 0.55; ctx.drawImage(glow, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.filter = 'blur(2.2px)'; ctx.globalAlpha = 0.95; ctx.drawImage(glow, 0, 0);
    ctx.restore();
}

function goldFill(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, GF.gold0); g.addColorStop(1, GF.gold1);
    return g;
}

/* Poster title: data.lockup = [small first line, big second line], e.g.
   ['Vito', 'Corleone']. Without it, the rank name as "The" + rank. */
function gfLockup(data) {
    if (Array.isArray(data.lockup) && data.lockup[1]) return data.lockup;
    return ['The', String(data.rankEn || 'Informant').trim().replace(/^the\s+/i, '')];
}

/* First line + hand, the big line underneath, strings dropping from the
   hand onto the letters. Returns the baseline of the big line. */
function gfTitle(ctx, env, data, top) {
    const W = 1080;
    const [first, rest] = gfLockup(data);
    const hand = data.hand;
    // Corleone at a 200px cap height, shrunk until both lines fit
    ctx.font = CORLEONE(300);
    const capRatio = (ctx.measureText('H').actualBoundingBoxAscent || 210) / 300;
    let size = Math.round(200 / capRatio);
    let cap, restW, firstW, hs, hw, hh;
    const theSize = () => Math.round(size * 0.83);
    for (;;) {
        cap = size * capRatio;
        ctx.font = CORLEONE(size); restW = ctx.measureText(rest).width;
        ctx.font = CORLEONE(theSize()); firstW = ctx.measureText(first).width;
        hs = cap / HAND.srcCap;          // asset px -> card px (the asset is the poster at 4x)
        hw = hand ? hand.width * hs : 0; hh = hand ? hand.height * hs : 0;
        if (size <= 90 || Math.max(restW, firstW + HAND.gap * cap + hw) <= W - 150) break;
        size -= 4;
    }
    const theW = firstW;

    const line1W = theW + HAND.gap * cap + hw;
    const lockW = Math.max(restW, line1W);
    const x0 = Math.round((W - lockW) / 2);
    const line2Top = top + HAND.top * cap;
    const base2 = line2Top + cap;
    const base1 = line2Top - 0.317 * cap;

    // strings first, so the hand sits on top of them
    const hx = x0 + lockW - hw - (restW >= line1W ? cap * 0.15 : 0);
    const hy = line2Top - HAND.top * cap;
    if (hand) {
        // each string runs down to the top of the letter under it
        const probe = offscreen(env, W, Math.ceil(cap * 1.3));
        let alpha = null;
        if (probe) {
            const g = probe.getContext('2d');
            g.font = CORLEONE(size); g.fillStyle = '#fff'; g.fillText(rest, x0, cap * 1.1);
            alpha = g.getImageData(0, 0, probe.width, probe.height);
        }
        const letterTop = (x) => {
            if (!alpha) return line2Top + cap * 0.06;
            const xi = Math.round(x), w = alpha.width;
            for (let y = 0; y < alpha.height; y++) {
                for (let d = -1; d <= 1; d++) if (alpha.data[(y * w + xi + d) * 4 + 3] > 128) return line2Top - cap * 0.1 + y + cap * 0.04;
            }
            return line2Top + cap * 0.31; // over a gap: stop at the small letters' height
        };
        ctx.strokeStyle = GF.gold1; ctx.lineWidth = Math.max(2, cap * 0.012);
        for (const [sx, sy] of HAND.strings) {
            const x = hx + sx * hs, y = hy + sy * hs - 4;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, letterTop(x)); ctx.stroke();
        }
        const t = offscreen(env, Math.ceil(hw), Math.ceil(hh));
        if (t) {
            const g = t.getContext('2d');
            g.drawImage(hand, 0, 0, hw, hh);
            g.globalCompositeOperation = 'source-in';
            g.fillStyle = goldFill(g, 0, hh); g.fillRect(0, 0, hw, hh);
            ctx.drawImage(t, hx, hy);
        }
    }

    ctx.textAlign = 'left';
    ctx.font = CORLEONE(theSize());
    ctx.fillStyle = goldFill(ctx, base1 - cap * 0.83, base1);
    ctx.fillText(first, x0, base1);
    ctx.font = CORLEONE(size);
    ctx.fillStyle = goldFill(ctx, line2Top, base2);
    ctx.fillText(rest, x0, base2);
    return base2;
}


module.exports = { GF, gfWindow, gfTitle, gfLockup };
