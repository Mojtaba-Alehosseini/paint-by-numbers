<div align="center">

# Paint by Numbers

**Turn your own photo into a paint‑by‑numbers template, with mixing recipes for the paints you actually own.**

[**Open the app →**](https://mojtaba-alehosseini.github.io/paint-by-numbers/)

Free · Private (nothing is uploaded) · Works on phone and desktop

![Photo, numbered outline and the finished hand-painted canvas of a window in Bologna](docs/bologna-triptych.jpg)

<sub>A real example: a photo of a window in Bologna → the numbered outline from this app → my finished acrylic painting.</sub>

</div>

---

## Why

Ready‑made paint‑by‑numbers kits come with someone else's picture and their own pots of paint. This tool lets you paint **your own photo** with **the paints you already have**. It works out the colours, draws the outline, and tells you how to mix each colour from your tubes.

I built it as a complete beginner who wanted to paint my own photos. The painting above is my first one made with it.

## Features

| | |
|---|---|
| **Three levels of detail** | Easy (about 12 colours), Medium (about 18) or Detailed (about 26). Or set the exact number of colours. |
| **Find every area** | Tap a colour to highlight all its areas, then step through them one by one (› / `N`). The app zooms in so small spots are easy to find. |
| **Recipes from your paints** | Load a ready‑made set (such as Amsterdam Standard 12) or add your own tubes. Every colour is made only from those paints, for example `3 Titanium White + 2 Primary Cyan`. |
| **Paints you will use** | A short list of the tubes the picture needs, and how many colours use each one. |
| **Track your progress** | Tick colours as you finish them. Progress is saved on your device and comes back when you open the same photo again. |
| **Four views** | Numbers, Colours (the finished look), Photo, and Compare (a slider between photo and outline). |
| **Print and export** | Print or save as PDF in A4 or A3 (outline page + colour key with a preview), or download the outline and the colour key as PNG. |
| **Made for touch and keyboard** | Pinch to zoom and drag to move on a phone. On a computer: `←` `→` change colour, `N` next area, `D` done, `Esc` clear, `+` `−` `0` zoom. |
| **Light and dark mode** | Follows your system, with a switch in the top bar. |
| **Private** | All processing runs in your browser. Your photo never leaves your device. No account, no tracking. |

## Screenshots

<p align="center">
  <img src="docs/screenshot-workspace.jpg" alt="The workspace on a computer: numbered picture with one colour highlighted, and the colour list with mixing recipes" width="78%">
  &nbsp;
  <img src="docs/screenshot-phone.jpg" alt="The workspace on a phone: picture stays at the top while you scroll the colour list" width="19%">
</p>

<p align="center">
  <img src="docs/screenshot-landing.jpg" alt="The home page" width="78%">
</p>

## How to use it

1. Open **[mojtaba-alehosseini.github.io/paint-by-numbers](https://mojtaba-alehosseini.github.io/paint-by-numbers/)**.
2. Choose a photo (or try the example). Photos with big shapes and strong colours give the best results.
3. Pick the detail level. Open **My paints** to choose your paint set or add your own tubes, then press **Update the picture**.
4. Open **Detail & print** and print the outline and the colour key. At a print shop, ask for 250–300 g card at 100% size.
5. Paint! Use the app next to you to find each colour's areas and to tick off what you finish.

## How it works

1. **Smoothing:** an edge‑preserving Kuwahara filter turns photo texture into paintable shapes.
2. **Colour grouping:** k‑means clustering in CIELAB colour space, with extra weight for strong colours so small bright details are not lost.
3. **Snapping to your paints:** each colour is matched to the closest mix of one to three of your paints (CIEDE2000 colour difference, with a small preference for simpler mixes). Mixes are predicted with Mixbox.
4. **Cleanup:** areas too small or too thin to paint are merged into their neighbours.
5. **Numbering:** each number is placed at the point farthest from its area's edges, so it stays readable.

Everything runs in a Web Worker in plain JavaScript. There is no build step, no framework and no server.

## Paint mixing: Mixbox

Mixing recipes are predicted with **[Mixbox](https://github.com/scrtwpns/mixbox)** by Secret Weapons (Šárka Sochorová and Ondřej Jamriška). Mixbox models real pigment mixing (Kubelka–Munk theory), so blue + yellow makes green, as on a real palette, instead of the grey you get from simple RGB averaging.

- Mixbox 2.0 is included in [`vendor/mixbox/`](vendor/mixbox/) with its original licence.
- Mixbox is licensed under **CC BY‑NC 4.0**: non‑commercial use only. For commercial use, contact the Mixbox authors at mixbox@scrtwpns.com.

Recipes are approximations. A colour picked on screen is not exactly the paint in your tube, so mix a little first, compare it with the swatch and adjust.

## Run it locally

Any static web server works. The Web Worker needs `http://`, so opening the file directly (`file://`) will not work.

```bash
git clone https://github.com/Mojtaba-Alehosseini/paint-by-numbers.git
cd paint-by-numbers
python3 -m http.server 8000
# open http://localhost:8000
```

## Project structure

```
index.html              page markup
css/style.css           styles (light and dark)
js/app.js               interface: views, zoom, selection, paints, print
js/engine.worker.js     image processing (runs in a Web Worker)
js/paints.js            ready-made paint sets
vendor/mixbox/          Mixbox pigment-mixing library (CC BY-NC 4.0)
examples/               example photo
docs/                   images used in this README
```

## Licence

© 2026 **Mojtaba Alehosseini**. Licensed under **[Creative Commons Attribution‑NonCommercial 4.0 (CC BY‑NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/)**. See [`LICENSE`](LICENSE).

- **Non‑commercial only.** You may not use this project, or a changed version of it, for commercial purposes.
- **Credit is required.** Name *Mojtaba Alehosseini*, link to this repository, and say if you made changes.
- For commercial use, ask the author first.

The painting shown in `docs/` is © Mojtaba Alehosseini and is covered by the same licence. `vendor/mixbox/` is Mixbox by Secret Weapons, also CC BY‑NC 4.0 (see its own licence file).
