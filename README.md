# eyadmahmoudi.github.io

Personal portfolio of Mahmoudi Mohamed Eyad. Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

```
index.html                    single page (sticky left column + scrolling content)
styles.css                    theme, layout, animations
main.js                       nav, reveals, typewriter, counters, filters, tilt, background
demos/fl-demo.js              federated-learning toy simulation (illustrative only)
demos/maze-rl.js              tabular Q-learning maze demo
demos/touches.js              name made of particles, Shadda slider, Hwayejna size picker, Flamiste order
notes/missing-modalities.html research note (draft)
404.html                      custom not-found page
assets/                       cv.pdf, og-image.png, favicons, quran-reels.png/.webp, flamiste.png/.webp, hams.png/.webp, shadda-app.png/.webp, marketplace.png/.webp
```

Run locally: `python3 -m http.server` then open http://localhost:8000.
When you change CSS/JS, bump the `?v=` number in index.html so browsers fetch the new files.

## TODO (search the code for `TODO`; nothing is shown on the page until filled)
- Research: one or two of your own method decisions
- ENSIA projects: your part + 1–2 decisions for Maze, RecruitMe, RateIt; Thyroid case study
- GitHub links on project cards
- News: months for the two "2026" entries
- Notes: finish notes/missing-modalities.html, then restore the Notes card (see commit b13296c) and remove `noindex`
- When a custom domain is live: update canonical/OG URLs, sitemap, robots and og-image, and add a CNAME file
