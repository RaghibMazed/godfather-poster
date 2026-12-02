# Godfather poster · কোথায় যাবো

Pick a photo and get a Godfather-style poster with yourself in it. A test build of the
poster share card from [kothayjabo.com](https://kothayjabo.com), made for trying on phones.

**Live:** https://raghibmazed.github.io/godfather-poster/

## How it works

Everything runs on the visitor's phone. The photo is never uploaded.

1. **Cutout:** MODNet portrait matting (13 MB, fp16 ONNX) runs in a Web Worker with
   onnxruntime-web. `coi-serviceworker` turns on cross-origin isolation on GitHub Pages,
   so the model can use several threads.
2. **Grade:** the cutout is graded warm sepia with crushed blacks and fades into the dark.
3. **Poster:** drawn on a 1080×1920 canvas over a baked room (the lit window blinds),
   with the role's title lockup, a tagline and a billing block.

The role ladder (Soldier → Luca Brasi → Clemenza → Tom Hagen → Sonny → Michael → Vito →
Don of Dons) follows the KothayJabo casting sheet; it is in `src/roles.js`.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173/godfather-poster/ (also on your LAN)
npm run build
```

### Re-baking the room and titles

The title lockups use the Corleone typeface, whose licence does not allow publishing the
font file, so it is not in this repo. The titles are baked into images instead:

```sh
CORLEONE=/path/to/Corleone.ttf npm run bake
```

This writes `public/poster/bg.jpg`, `public/poster/titles/*.png` and `titles.json`.

## Credits and licences

- **MODNet** by Zhanghan Ke et al., Apache 2.0 (`public/models/NOTICE.txt`).
- **onnxruntime-web**, MIT. **coi-serviceworker** by Guido Zuidhof, MIT.
- **Fonts:** Oswald, Noto Serif Bengali and Anek Bangla, SIL Open Font License 1.1
  (licence in each font's metadata). Corleone by Michael Hagemann is used only to bake
  the title images and is not distributed.
- The poster is a fan homage to *The Godfather* (1972). It is not affiliated with or
  endorsed by Paramount Pictures.
