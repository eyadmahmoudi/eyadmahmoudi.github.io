# eyadmahmoudi.github.io

Personal portfolio of Mahmoudi Mohamed Eyad. Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

```
index.html                    single page (sticky left column + scrolling content)
styles.css                    theme, layout, animations
main.js                       nav, reveals, typewriter, counters, filters, tilt, background
demos/fl-demo.js              federated-learning toy simulation (illustrative only)
demos/maze-rl.js              tabular Q-learning maze demo
notes/missing-modalities.html research note (draft)
404.html                      custom not-found page
assets/                       cv.pdf, og-image.png, favicons, quran-reels.png/.webp
```

Run locally: `python3 -m http.server` then open http://localhost:8000.
When you change CSS/JS, bump the `?v=` number in index.html so browsers fetch the new files.

## TODO (search the code for `TODO`; each also shows on the page as an amber tag)
- Research: one or two of your own method decisions
- Hackathon: your role + team size, placement if any
- ENSIA projects: your part + 1–2 decisions for Maze, RecruitMe, Thyroid, RateIt; Thyroid result
- GitHub links on project cards
- News: Quran Reels launch date
- Notes: "What surprised me", "The gap", "Five papers"; then remove `noindex`
- Confirm Quran Reels "Designed and built it end to end"
