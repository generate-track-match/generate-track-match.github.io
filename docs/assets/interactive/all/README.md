# Shared shadows and point-cloud assets

The active configuration is `../uv/manifest.json`.
This directory contains the shared Cycles ground-shadow textures and the original
point-cloud geometry and correspondence-color binaries referenced by it.

Point clouds retain disconnected icosphere glyphs and their original per-point
XYZ-to-RGB colors. A minimum illumination of 0.35 keeps tiny glyphs readable where
their vertex lighting samples are occluded. Surface meshes instead use the full
appearance textures described in `../uv/README.md`.
