/* ==========================================================================
   Runs MODNet (portrait matting) off the main thread, so the page stays
   smooth while a photo is cut out. The main thread sends the photo already
   resized and normalised; this worker returns a cleaned matte (0..1 per
   pixel) plus a quality verdict and where the head is.
   Model: /models/modnet-fp16-v1.onnx (Apache 2.0, see public/models/NOTICE.txt).
   ========================================================================== */
import * as ort from 'onnxruntime-web/wasm';

const MODEL_URL = `${import.meta.env.BASE_URL}models/modnet-fp16-v1.onnx`;

// The runtime's .mjs and .wasm are plain files in public/ort (copied from onnxruntime-web/dist):
// a bundled build cannot find the .mjs it needs to start extra threads.
ort.env.wasm.wasmPaths = `${self.location.origin}${import.meta.env.BASE_URL}ort/`;
// Threads need cross-origin isolation (coi-serviceworker provides it on GitHub Pages).
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

let sessionPromise = null;
function session() {
    if (!sessionPromise) {
        sessionPromise = fetch(MODEL_URL)
            .then((res) => {
                if (!res.ok) throw new Error(`model ${res.status}`);
                return res.arrayBuffer();
            })
            .then((buf) => ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }));
        sessionPromise.catch(() => { sessionPromise = null; });
    }
    return sessionPromise;
}

/* Keep the biggest connected blob (drops stray islands from the background),
   grow it a few pixels so soft hair beside it survives, firm up the alpha.
   Returns quality numbers used to decide between a cutout and a plain photo. */
function clean(m, w, h) {
    const n = w * h;
    const label = new Int32Array(n);
    const sizes = [0];
    const stack = [];
    let fg = 0;
    for (let i = 0; i < n; i++) {
        if (m[i] >= 0.5) fg++;
        if (label[i] || m[i] < 0.2) continue;
        const id = sizes.length;
        let count = 0;
        label[i] = id; stack.push(i);
        while (stack.length) {
            const p = stack.pop(); count++;
            const x = p % w;
            if (x > 0 && !label[p - 1] && m[p - 1] >= 0.2) { label[p - 1] = id; stack.push(p - 1); }
            if (x < w - 1 && !label[p + 1] && m[p + 1] >= 0.2) { label[p + 1] = id; stack.push(p + 1); }
            if (p >= w && !label[p - w] && m[p - w] >= 0.2) { label[p - w] = id; stack.push(p - w); }
            if (p < n - w && !label[p + w] && m[p + w] >= 0.2) { label[p + w] = id; stack.push(p + w); }
        }
        sizes.push(count);
    }
    let best = 1;
    let blobTotal = 0;
    for (let k = 1; k < sizes.length; k++) { blobTotal += sizes[k]; if (sizes[k] > sizes[best]) best = k; }
    const keep = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (label[i] === best) keep[i] = 1;
    for (let pass = 0; pass < 6; pass++) {
        const prev = keep.slice();
        for (let i = 0; i < n; i++) {
            if (prev[i]) continue;
            const x = i % w;
            if ((x > 0 && prev[i - 1]) || (x < w - 1 && prev[i + 1]) || (i >= w && prev[i - w]) || (i < n - w && prev[i + w])) keep[i] = 1;
        }
    }
    // Fill holes: background the model found *inside* the person (skin close to the backdrop
    // colour can punch a hole in a face). Real background always reaches the frame edge, so
    // flood from the edges; any low pixel the flood cannot reach is a hole. Only small holes
    // (under 6% of the person) are filled, so the gap between an arm and the body stays open.
    const outside = new Uint8Array(n);
    const isBg = (i) => !keep[i] || m[i] < 0.5;
    for (let x = 0; x < w; x++) { if (isBg(x)) { outside[x] = 1; stack.push(x); } const b = n - w + x; if (isBg(b) && !outside[b]) { outside[b] = 1; stack.push(b); } }
    for (let y = 0; y < h; y++) { const l = y * w, r = l + w - 1; if (isBg(l) && !outside[l]) { outside[l] = 1; stack.push(l); } if (isBg(r) && !outside[r]) { outside[r] = 1; stack.push(r); } }
    while (stack.length) {
        const p = stack.pop();
        const x = p % w;
        if (x > 0 && !outside[p - 1] && isBg(p - 1)) { outside[p - 1] = 1; stack.push(p - 1); }
        if (x < w - 1 && !outside[p + 1] && isBg(p + 1)) { outside[p + 1] = 1; stack.push(p + 1); }
        if (p >= w && !outside[p - w] && isBg(p - w)) { outside[p - w] = 1; stack.push(p - w); }
        if (p < n - w && !outside[p + w] && isBg(p + w)) { outside[p + w] = 1; stack.push(p + w); }
    }
    const holeLabel = new Int32Array(n);
    let personPx = 0;
    for (let i = 0; i < n; i++) if (!isBg(i)) personPx++;
    for (let i = 0; i < n; i++) {
        if (outside[i] || !isBg(i) || holeLabel[i]) continue;
        const pixels = [];
        holeLabel[i] = 1; stack.push(i);
        while (stack.length) {
            const p = stack.pop(); pixels.push(p);
            const x = p % w;
            for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < n - w ? p + w : -1]) {
                if (q >= 0 && !holeLabel[q] && !outside[q] && isBg(q)) { holeLabel[q] = 1; stack.push(q); }
            }
        }
        if (pixels.length < personPx * 0.06) for (const p of pixels) { keep[p] = 1; m[p] = 1; }
    }

    // A friend touching the shoulder joins the same blob. Find the heads along the top
    // outline; keep the main one (central, tall in frame) and cut at the dip between heads.
    const people = splitHeads(keep, m, w, h);

    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < n; i++) {
        const a = keep[i] ? Math.min(1, Math.max(0, (m[i] - 0.06) / 0.88)) : 0;
        m[i] = a;
        if (a >= 0.5) {
            const x = i % w, y = (i / w) | 0;
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
    }
    if (x1 < 0) return { ok: false, reason: 'empty' };

    // Head: the top 12% of the person's height; its centre of mass across.
    const bh = y1 - y0 + 1, bw = x1 - x0 + 1;
    const headBottom = y0 + Math.max(4, Math.round(bh * 0.12));
    let sx = 0, sw = 0;
    for (let y = y0; y < headBottom; y++) for (let x = x0; x <= x1; x++) { const a = m[y * w + x]; sx += a * x; sw += a; }
    const headX = sw > 0 ? (sx / sw - x0) / bw : 0.5;

    const coverage = fg / n;
    const mainShare = blobTotal ? sizes[best] / blobTotal : 0;
    const checks = {
        coverage: coverage >= 0.04 && coverage <= 0.85, // a person, not empty and not the whole frame
        single: mainShare >= 0.75,                       // one main figure, not a crowd or noise
        size: bw / w >= 0.15 && bh / h >= 0.3,           // big enough to fill a poster
        headTop: y0 / h <= 0.5,                          // the head is in the upper half
    };
    const ok = Object.values(checks).every(Boolean);
    return { ok, reason: ok ? null : Object.keys(checks).find((k) => !checks[k]), box: [x0 / w, y0 / h, bw / w, bh / h], headX, coverage, mainShare, people };
}

/* Top outline of the figure → head peaks. Clears every column beyond the dip that
   separates the main head from a neighbour's. Returns how many heads it saw. */
function splitHeads(keep, m, w, h) {
    const top = new Float32Array(w);
    for (let x = 0; x < w; x++) {
        let y = 0;
        while (y < h && !(keep[y * w + x] && m[y * w + x] >= 0.5)) y++;
        top[x] = y;
    }
    const s = Math.max(2, Math.round(w / 100));
    const prof = new Float32Array(w);
    for (let x = 0; x < w; x++) {
        let sum = 0, c = 0;
        for (let k = Math.max(0, x - s); k <= Math.min(w - 1, x + s); k++) { sum += top[k]; c++; }
        prof[x] = sum / c;
    }
    const r = Math.max(3, Math.round(w * 0.06));
    const peaks = [];
    for (let x = 0; x < w; x++) {
        if (prof[x] >= h * 0.95) continue;
        let isMin = true;
        for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r) && isMin; k++) if (prof[k] < prof[x]) isMin = false;
        if (isMin && (!peaks.length || x - peaks[peaks.length - 1] > r)) peaks.push(x);
    }
    if (peaks.length < 2) return peaks.length;
    let main = peaks[0], bestScore = Infinity;
    for (const p of peaks) {
        const score = Math.abs(p - w / 2) / w + (prof[p] / h) * 0.5;
        if (score < bestScore) { bestScore = score; main = p; }
    }
    const minDip = h * 0.06;
    const cutCols = (from, to) => { for (let x = from; x <= to; x++) for (let y = 0; y < h; y++) { keep[y * w + x] = 0; m[y * w + x] = 0; } };
    // Shoulders also make flat "peaks", so test every peak on each side: the first one that
    // rises well above the dip between it and the main head is another person.
    let heads = 1;
    for (const dir of [1, -1]) {
        let v = main;
        for (let x = main + dir; x >= 0 && x < w; x += dir) {
            if (prof[x] > prof[v]) v = x;
            if (peaks.includes(x) && prof[v] - prof[x] > minDip && prof[v] - prof[main] > minDip) {
                if (dir > 0) cutCols(v, w - 1); else cutCols(0, v);
                heads++;
                break;
            }
        }
    }
    return heads;
}

self.onmessage = async ({ data: msg }) => {
    try {
        if (msg.type === 'load') {
            await session();
            self.postMessage({ id: msg.id, ok: true });
            return;
        }
        if (msg.type === 'run') {
            const sess = await session();
            const t = performance.now();
            const input = new ort.Tensor('float32', msg.data, [1, 3, msg.h, msg.w]);
            const out = await sess.run({ [sess.inputNames[0]]: input });
            const ms = Math.round(performance.now() - t);
            const matte = Float32Array.from(out[sess.outputNames[0]].data);
            const quality = clean(matte, msg.w, msg.h);
            self.postMessage({ id: msg.id, ok: true, matte, quality, ms }, [matte.buffer]);
        }
    } catch (e) {
        self.postMessage({ id: msg.id, ok: false, error: String(e?.message || e) });
    }
};
