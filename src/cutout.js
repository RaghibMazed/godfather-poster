/* Copied from the KothayJabo app (client/src/rewards/cutout/index.js), upload removed. */
/* ==========================================================================
   Poster photo, start to finish, with nothing for the person to do but pick
   a photo:
     preloadCutout()        warm the model in the background (skipped on Data Saver / 2G)
     makePosterPhoto(file)  photo → { blob, kind: 'cut' | 'photo', headX }
   If the cutout looks wrong (no person, a crowd, a tiny face) the plain photo
   is used instead, quietly. The person never sees a matte or an error about it.
   ========================================================================== */

const MODEL_SIDE = 512;   // shortest side fed to the model (multiple of 32)
const WORK_MAX = 1600;    // longest side we work at
const OUT_MAX = 1200;     // longest side of the uploaded picture

let worker = null;
let nextId = 1;
const pending = new Map();

function getWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('./cutout.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
        const p = pending.get(data.id);
        if (!p) return;
        pending.delete(data.id);
        if (data.ok) p.resolve(data); else p.reject(new Error(data.error));
    };
    worker.onerror = (e) => {
        for (const p of pending.values()) p.reject(new Error(e.message || 'worker failed'));
        pending.clear();
        worker = null;
    };
    return worker;
}
function call(msg, transfer) {
    return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        getWorker().postMessage({ ...msg, id }, transfer || []);
    });
}

const supported = () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';

let warm = null;
/** Download and prepare the model without blocking anything. Safe to call many times. */
export function preloadCutout({ force = false } = {}) {
    if (!supported()) return Promise.resolve(false);
    const net = navigator.connection;
    if (!force && net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ''))) return Promise.resolve(false);
    if (!warm) {
        warm = call({ type: 'load' }).then(() => true, () => { warm = null; return false; });
    }
    return warm;
}

function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
}
const fit = (w, h, max) => { const s = Math.min(1, max / Math.max(w, h)); return [Math.round(w * s), Math.round(h * s)]; };
const toBlob = (c, type, q) => new Promise((resolve) => c.toBlob(resolve, type, q));

async function decode(file) {
    // createImageBitmap applies the photo's EXIF rotation in current browsers.
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    return img;
}

function modelInput(src) {
    const w0 = src.width, h0 = src.height;
    const s = MODEL_SIDE / Math.min(w0, h0);
    const w = Math.max(32, Math.round((w0 * s) / 32) * 32);
    const h = Math.max(32, Math.round((h0 * s) / 32) * 32);
    const c = canvasOf(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const n = w * h, data = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
        data[i] = px[i * 4] / 127.5 - 1;
        data[n + i] = px[i * 4 + 1] / 127.5 - 1;
        data[2 * n + i] = px[i * 4 + 2] / 127.5 - 1;
    }
    return { data, w, h };
}

function matteCanvas(matte, w, h, threshold) {
    const c = canvasOf(w, h), ctx = c.getContext('2d'), d = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
        d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255;
        d.data[i * 4 + 3] = threshold == null ? Math.round(matte[i] * 255) : (matte[i] >= threshold ? 255 : 0);
    }
    ctx.putImageData(d, 0, 0);
    return c;
}

/* Cut the person out at working size. Edge pixels still carry the old
   background's colour (a pale halo), so colour comes only from the solid core,
   bled outward with blurs, and the soft matte then sets the edge. */
function composeCutout(photo, matte, w, h) {
    const W = photo.width, H = photo.height;
    const soft = matteCanvas(matte, w, h);
    const core = canvasOf(W, H), cx = core.getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(matteCanvas(matte, w, h, 0.92), 0, 0, W, H);
    cx.globalCompositeOperation = 'source-in';
    cx.drawImage(photo, 0, 0);
    const out = canvasOf(W, H), ox = out.getContext('2d');
    ox.imageSmoothingQuality = 'high';
    const r = Math.max(2, Math.round(W / 250));
    for (const b of [r * 4, r * 2, r]) { ox.filter = `blur(${b}px)`; ox.drawImage(core, 0, 0); }
    ox.filter = 'none';
    ox.drawImage(core, 0, 0);
    ox.globalCompositeOperation = 'destination-in';
    ox.drawImage(soft, 0, 0, W, H);
    return out;
}

async function plainPhoto(photo) {
    const [w, h] = fit(photo.width, photo.height, OUT_MAX);
    const c = canvasOf(w, h);
    c.getContext('2d').drawImage(photo, 0, 0, w, h);
    return { blob: await toBlob(c, 'image/jpeg', 0.88), kind: 'photo', headX: 0.5 };
}

/** Turn the picked photo into the poster picture. Never throws for a bad cutout; falls back to the photo. */
export async function makePosterPhoto(file) {
    const src = await decode(file);
    const [W, H] = fit(src.width, src.height, WORK_MAX);
    const photo = canvasOf(W, H);
    photo.getContext('2d').drawImage(src, 0, 0, W, H);
    src.close?.();

    if (!supported()) return plainPhoto(photo);
    let result;
    try {
        await preloadCutout({ force: true });
        const input = modelInput(photo);
        result = await call({ type: 'run', data: input.data, w: input.w, h: input.h }, [input.data.buffer]);
        result.w = input.w; result.h = input.h;
    } catch {
        return plainPhoto(photo);
    }
    if (!result.quality.ok) return { ...(await plainPhoto(photo)), reason: result.quality.reason };

    const cut = composeCutout(photo, result.matte, result.w, result.h);
    // Trim to the person (small margin; none at the bottom, where the poster fades out).
    const [bx, by, bw, bh] = result.quality.box;
    const m = 0.02;
    const sx = Math.max(0, Math.floor((bx - m) * W)), sy = Math.max(0, Math.floor((by - m) * H));
    const ex = Math.min(W, Math.ceil((bx + bw + m) * W)), ey = Math.min(H, Math.ceil((by + bh) * H));
    const [ow, oh] = fit(ex - sx, ey - sy, OUT_MAX);
    const out = canvasOf(ow, oh);
    const octx = out.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(cut, sx, sy, ex - sx, ey - sy, 0, 0, ow, oh);
    // WebP keeps transparency at a fraction of PNG's size; browsers without WebP encoding give PNG.
    const blob = await toBlob(out, 'image/webp', 0.9) || await toBlob(out, 'image/png');
    const headX = ((bx + result.quality.headX * bw) * W - sx) / (ex - sx);
    return { blob, kind: 'cut', headX, ms: result.ms, people: result.quality.people };
}
