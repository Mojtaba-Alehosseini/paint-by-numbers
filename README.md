# Paint by Numbers — from your own photo

Turn any photo into a paint‑by‑numbers template, right in your browser.

**Live site:** https://mojtaba-alehosseini.github.io/paint-by-numbers/

## What it does

- **Upload a photo.** It is processed on your own device. Nothing is uploaded to a server.
- **Choose the detail:** Easy (about 12 colours), Medium (about 18) or Detailed (about 26), or set the number of colours yourself.
- **Tap a colour** to highlight every area of that colour, and zoom in to find small areas.
- **Views:** Numbers, Colours (the finished look), Photo, and Compare (a slider between photo and numbers).
- **My paints:** pick a ready‑made set (for example Amsterdam Standard 12) or add your own tubes. Every colour in the picture is then made only from your paints, and you get a mixing recipe such as `3 Titanium White + 1 Primary Cyan`.
- **Print or save as PDF** in A4 or A3: page 1 is the numbered outline, page 2 is the colour key with recipes and a preview. You can also download the outline as PNG.
- Tick **done** for each colour you finish to see your progress.

## How it works

1. The photo is smoothed with an edge‑preserving (Kuwahara) filter.
2. Colours are grouped with k‑means in CIELAB colour space, with extra weight for strong colours so small bright details are not lost.
3. If you set your paints, each colour is snapped to the closest mix of 1–3 of your paints (CIEDE2000 colour difference, with a small preference for simpler mixes).
4. Areas that are too small to paint are merged into their neighbours, and each number is placed at the point farthest from its area's edges.

Everything runs in a Web Worker in plain JavaScript. There is no build step and no server.

## Paint mixing: Mixbox

Mixing recipes are predicted with **[Mixbox](https://github.com/scrtwpns/mixbox)** by Secret Weapons (Šárka Sochorová and Ondřej Jamriška). Mixbox models real pigment mixing (Kubelka–Munk), so blue + yellow gives green, as on a real palette, instead of the grey that simple RGB averaging gives.

- Mixbox is included in `vendor/mixbox/` (version 2.0.0) with its original licence file.
- Mixbox is licensed under **Creative Commons Attribution‑NonCommercial 4.0 (CC BY‑NC 4.0)**. You may use it for **non‑commercial** purposes only. For commercial use, contact the authors: mixbox@scrtwpns.com.
- Because of this, the site as a whole must stay non‑commercial while it uses Mixbox.

Recipes are approximations. A colour picked on screen is not exactly the paint in your tube, so always compare your mix with the swatch and adjust.

## Run it locally

Any static web server works (the Web Worker needs `http://`, not `file://`):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Licence

© 2026 Mojtaba Alehosseini. Licensed under **[CC BY‑NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)** (see `LICENSE`).

- **Non‑commercial only.** You may not use this project, or a changed version of it, for commercial purposes.
- **Credit is required.** Name *Mojtaba Alehosseini*, link to this repository, and say if you made changes.
- For commercial use, ask the author first.

`vendor/mixbox/` is Mixbox by Secret Weapons, also CC BY‑NC 4.0 (see `vendor/mixbox/LICENSE`).
