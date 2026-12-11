# Business vs Patient launcher treatments (decision for the founder)

Icon geometry is identical in every tile (the founder SVG, same size and position). Only the background, container or base band differs. Core/Patient accent and Business accent are both Ocean in the registry, so the launcher is the only place they need separating.

- **A. Dark background** (#101322, uses the existing dark icon variant). Strongest at a glance; reads as "pro/ops". Cost: dark tile among light icons.
- **B. Ringed plate**: inset rounded plate with an Indigo ring. Keeps light feel; ring can look busy at 60 px.
- **C. Indigo base band**: solid Indigo strip under the glyph with three white dots (no text, no font dependency). Clearest at small sizes; adds a shape that is not in the logo.

Nothing is applied to any app until the founder picks one. After the choice, add it to the registry as `launcher.business` and gen-raster will emit the Business iOS 1024 / Android adaptive layers from it.
