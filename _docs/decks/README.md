# Kiorex and Kiorly presentations (`_docs/decks`)

Four 16:9 `.pptx` decks built from the handbook with native charts and tables and Mermaid diagrams rendered to PNG in brand colours: Executive overview, Architecture and engines, Product tour, Launch readiness and Phase 0.

```bash
cd _docs/decks
npm install
node build-decks.mjs                     # writes ./out/*.pptx (git-ignored)
KX_QA=/tmp/qa node build-decks.mjs       # also writes one file per slide for visual checks
qlmanage -t -s 900 -o /tmp/qaimg /tmp/qa/<file>.pptx   # macOS Quick Look renders slide 1 of each file
```

Diagrams are pulled from the handbook by distinctive text (`mermaidBlock` in `build-decks.mjs`), so editing a handbook diagram updates the decks on the next build. Quick Look does not draw native charts and substitutes fonts; open the decks in PowerPoint or Google Slides for a final check.

The KX volume PDFs (including KX-35 to KX-41, composed from the engine documents) are built with `cd _docs/pdf && node build.mjs --all --out <dir>`; the five handbook PDFs with `node handbook.mjs`.
