# Generate, Track, Match (GTM)

**Zero-Shot 3D Shape Correspondence via Video Generation**

Roy Velich, Gal Yona, Noam Rotstein, Daniel Cremers, Thomas Dagès, Hila Chefer, Ron Kimmel.

[Project page](https://royvelich.github.io/gtm/) · [Paper](https://royvelich.github.io/gtm/assets/paper.pdf) · [Supplement](https://royvelich.github.io/gtm/assets/supplementary.pdf)

This repository currently contains the public project website and supplementary visualizations.

## Website

The buildless site is in `docs/`. GitHub Pages publishes `main` → `/docs`.
All media paths are relative, so it also works under the `/gtm/` project path.
Videos load as they enter the viewport. No analytics, accounts, or external video services are used.

To preview locally, run `python -m http.server 8768 --directory docs`.

The site preserves the selected single-view and multi-view videos, qualitative comparisons, and four failure cases from the supplementary website. Paper PDFs include the named author list and public supplementary introduction.
