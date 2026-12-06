# Interactive surface appearance

`manifest.json` covers all 140 video pairs and 105 qualitative comparison rows.
Each surface panel uses its original correspondence colors baked together with
diffuse lighting in the original Blender Cycles studio setup. Separate front and
back appearance atlases support two-sided surfaces when the camera rotates.
The surface viewer does not apply the previous minimum-lighting workaround.

The bake includes direct and indirect illumination and the original linearized
XYZ-to-RGB vertex colors. A small filter suppresses Monte Carlo noise, consistent
with the denoised original beauty renders. Textures use high-quality sRGB WebP;
their manifest scale restores linear radiance above 1 before display conversion.
Ground shadows retain the existing geometric shadow-catcher textures.

Native vertex positions and triangle connectivity are preserved. Vertices are
duplicated only at UV seams; `vertexMap` records their original vertex indices.
Complex meshes use a temporary welded copy for UV layout only; the exported
geometry and the appearance bake retain the original vertices and faces.
UV coordinates use normalized Uint16 storage, with an error below 1/131070.
The manifest describes every binary array and records source-color hashes.
Point-cloud models continue to use the existing disconnected colored glyphs.

The original image remains opaque until a completed 3D frame has faded over it.
Users requesting reduced motion receive the completed frame without a fade.
One WebGL context serves visible panels; offscreen GPU resources are released.
