# eyadmahmoudi.github.io

Personal portfolio of Mahmoudi Mohamed Eyad. Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

```
index.html                    single page (sticky left column + scrolling content)
styles.css                    theme, layout, animations
main.js                       nav, reveals, typewriter, counters, filters, tilt, background
figure/android.js             the 3D android in the hero (built file: three.js r188 + figure/android.src.js)
figure/android.src.js         its source
figure/android.bin            its body: plates cut from the MakeHuman base mesh (CC0)
figure/shapes.mjs             makes the 14 objects the android's plates rebuild into while scrolling
figure/shapes.bin             those objects (generated)
figure/android.webp           still picture, shown when WebGL is missing or data saver is on
demos/fl-demo.js              federated-learning toy simulation (illustrative only)
demos/maze-rl.js              tabular Q-learning maze demo
demos/touches.js              name in dots, alternating English / Arabic, Shadda slider, Hwayejna size picker, Flamiste order
notes/missing-modalities.html research note (draft)
404.html                      custom not-found page
assets/                       cv.pdf, og-image.png, favicons, quran-reels.png/.webp, flamiste.png/.webp, hams.png/.webp, shadda-app.png/.webp, marketplace.png/.webp
```

Run locally: `python3 -m http.server` then open http://localhost:8000.
When you change CSS/JS, bump the `?v=` number in index.html so browsers fetch the new files.

Rebuild the android after editing `figure/android.src.js`:
`npm i three@0.188 esbuild && npx esbuild figure/android.src.js --bundle --minify --format=esm --target=es2020 --outfile=figure/android.js`, then bump `?v=` for it in main.js.

Which object shows in a section: its `data-figure="..."` in index.html (network, federated, camera, chat, code, reel, burger, whisper, mic, shirt, calendar, gear, cap, plane).
To change or add one, edit `figure/shapes.mjs`, run `cd figure && node shapes.mjs`, and keep the order the same as `SHAPES` in android.src.js.

## TODO (search the code for `TODO`; nothing is shown on the page until filled)
- Research: one or two of your own method decisions
- ENSIA projects: your part + 1–2 decisions for Maze, RecruitMe, RateIt; Thyroid case study
- GitHub links on project cards
- News: months for the two "2026" entries
- Notes: finish notes/missing-modalities.html, then restore the Notes card (see commit b13296c) and remove `noindex`
- When a custom domain is live: update canonical/OG URLs, sitemap, robots and og-image, and add a CNAME file
