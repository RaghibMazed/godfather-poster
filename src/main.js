import { makePosterPhoto, preloadCutout } from './cutout.js';
import { drawPoster, W, H } from './poster.js';
import { ROLES } from './roles.js';

const BASE = import.meta.env.BASE_URL;
const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const bnNum = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// role picker: the ladder from the casting sheet
$('role').innerHTML = ROLES.map((r) => `<option value="${r.id}">${r.bn} · ${bnNum(r.min)}${r.min === 100 ? '+' : ''}টা জায়গা</option>`).join('');
$('role').value = 'vito';
try { $('name').value = localStorage.getItem('gf-name') || ''; } catch { /* private mode */ }

const browser = () => {
    const ua = navigator.userAgent;
    return (ua.match(/(SamsungBrowser|Brave|Firefox|EdgA|OPR|Chrome|Version)\/[\d.]+/) || ['?'])[0];
};
const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
$('diag').textContent = `${bnNum(threads)} থ্রেড`;

const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img); img.onerror = reject; img.src = src;
});
const fonts = [
    ['Oswald', 'Oswald-Variable.ttf'], ['Noto Serif Bengali', 'NotoSerifBengali-SemiBold.ttf', '600'], ['Anek Bangla', 'AnekBangla-Medium.ttf', '500'],
].map(([family, file, weight]) => new FontFace(family, `url(${BASE}fonts/${file})`, weight ? { weight } : {}).load()
    .then((f) => document.fonts.add(f))
    .catch((e) => console.warn('font', family, e))); // a missing font only changes the look, never stops the poster
const bgP = loadImage(`${BASE}poster/bg.jpg`);
const metaP = fetch(`${BASE}poster/titles.json`).then((r) => r.json());
const titles = new Map();
const titleOf = (id) => {
    if (!titles.has(id)) titles.set(id, loadImage(`${BASE}poster/titles/${id}.png`));
    return titles.get(id);
};
preloadCutout({ force: true });

let photo = null;   // { bitmap, kind, headX, ms, reason }
let step = '';      // which step is running, shown if something fails

// createImageBitmap(blob) fails on some browsers for WebP; an <img> always works
async function toImage(blob) {
    if (!blob) throw new Error('empty image');
    try { return await createImageBitmap(blob); } catch { /* fall back */ }
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    return img;
}
let url = null;
let jpeg = null;

async function draw() {
    if (!photo) return;
    const role = ROLES.find((r) => r.id === $('role').value) || ROLES[6];
    step = 'assets';
    const [bg, meta, title] = await Promise.all([bgP, metaP, titleOf(role.id), ...fonts]);
    step = 'draw';
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    drawPoster(canvas.getContext('2d'), { bg, title, titleMeta: meta[role.id] }, {
        photo: photo.bitmap, photoKind: photo.kind, headX: photo.headX, role,
        lang: $('lang').value, name: $('name').value.trim() || 'কোথায় যাবো', count: role.min,
    });
    step = 'encode';
    jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!jpeg) throw new Error('toBlob returned nothing');
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(jpeg);
    $('out').src = url;
    $('download').href = url;
    $('result').hidden = false;
}

$('file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    $('pickLabel').setAttribute('aria-disabled', 'true');
    status('ছবি থেকে আপনাকে কেটে বের করা হচ্ছে… (কয়েক সেকেন্ড লাগতে পারে)');
    const t = performance.now();
    try {
        step = 'photo';
        const made = await makePosterPhoto(file);
        step = 'image';
        const bitmap = await toImage(made.blob);
        photo = { bitmap, kind: made.kind, headX: made.headX, ms: made.ms, reason: made.reason };
        status('পোস্টার ছাপা হচ্ছে…');
        await draw();
        const secs = ((performance.now() - t) / 1000).toFixed(1);
        status(made.kind === 'cut'
            ? `হয়ে গেছে, ${bnNum(secs)} সেকেন্ডে। নাম, চরিত্র বা ভাষা বদলালে পোস্টার আবার আঁকা হবে।`
            : 'ছবি থেকে আপনাকে ঠিকমতো কাটা গেল না, তাই পুরো ছবিটাই বসানো হলো। সামনে থেকে তোলা একার ছবি দিয়ে আবার চেষ্টা করুন।');
        $('diag').textContent = `${bnNum(threads)} থ্রেড · কাট ${made.ms ? bnNum((made.ms / 1000).toFixed(1)) + 'সে' : '—'}`;
    } catch (err) {
        console.error(err);
        const heic = /hei[cf]/i.test(file.type || file.name);
        status(heic || step === 'photo'
            ? 'এই ছবিটা পড়া গেল না। ক্যামেরা বা গ্যালারি থেকে একটা JPG ছবি দিয়ে আবার চেষ্টা করুন।'
            : 'কিছু একটা গোলমাল হলো। আরেকবার চেষ্টা করুন।');
        // for testers: a screenshot of this line tells us what broke
        $('diag').textContent = `ধাপ: ${step} · ${err?.name || ''}: ${err?.message || err} · ${file.type || '?'} ${(file.size / 1048576).toFixed(1)}MB · ${browser()}`;
    } finally {
        $('pickLabel').removeAttribute('aria-disabled');
    }
});

for (const id of ['role', 'lang']) $(id).addEventListener('change', draw);
let typing = 0;
$('name').addEventListener('input', () => {
    try { localStorage.setItem('gf-name', $('name').value); } catch { /* private mode */ }
    clearTimeout(typing); typing = setTimeout(draw, 400);
});

$('share').addEventListener('click', async () => {
    if (!jpeg) return;
    const file = new File([jpeg], 'godfather-poster.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: 'আমার গডফাদার পোস্টার · kothayjabo.com' }); } catch { /* cancelled */ }
    } else {
        $('download').click();
    }
});
