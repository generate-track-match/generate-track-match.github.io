# Interactive surface appearance

`manifest.json` covers all 140 video pairs and the qualitative comparison models (95 displayed rows).
Each surface panel uses its original correspondence colors baked together with
diffuse lighting in the original Blender Cycles studio setup. Separate front and
back appearance atlases support two-sided surfaces when the camera rotates.
The original appearance texture supplies the normal surface shading.

The bake includes direct and indirect illumination and the original linearized
XYZ-to-RGB vertex colors. A small filter suppresses Monte Carlo noise, consistent
with the denoised original beauty renders. Textures use high-quality sRGB WebP;
their manifest scale restores linear radiance above 1 before display conversion.
Ground shadows retain the existing geometric shadow-catcher textures.

Native vertex positions and triangle connectivity are preserved. Vertices are
duplicated only at UV seams; `vertexMap` records their original vertex indices.
The exported geometry and appearance bake retain the original vertices and faces.
Repaired layouts use float32 UV coordinates to retain their validated separation.
Unchanged legacy layouts use normalized Uint16 storage.
The manifest describes every binary array and records source-color hashes.
Point-cloud models continue to use the existing disconnected colored glyphs.

The original image remains opaque until a completed 3D frame has faded over it.
Users requesting reduced motion receive the completed frame without a fade.
One WebGL context serves visible panels; offscreen GPU resources are released.

Every active surface geometry also has a white-emission coverage bake using
the same UVs and bake margin. The viewer fills empty texture samples from the
saved correspondence colors and cached vertex illumination. Legacy layouts also
recover near-zero radiance. Verified nonoverlapping layouts preserve genuine
dark shading instead, including eye cavities. The fallback alone uses a 0.35 illumination floor;
it can soften very deep shading while keeping the vertex correspondence colors.
The ground-shadow textures and all native positions and triangles stay intact.
Fallback RGB fields use lossless planar delta encoding after 8-bit sRGB storage.

## Nonoverlapping texture layouts

The UV audit found projected charts overlapping on some native meshes, including
the DT4D zlorp target. Different surface regions could overwrite one another
during texture baking, producing stains that are absent from direct beauty renders.
Affected layouts are rebuilt with xatlas or repaired by isolating conflicting
faces in separate padded UV cells. Every replacement is checked for positive-area triangle
overlap before baking. These changes preserve the original vertex positions,
triangle connectivity, correspondence color hashes, camera framing, and ground shadows.
The original Cycles scene rebakes both sides of each affected appearance atlas.
