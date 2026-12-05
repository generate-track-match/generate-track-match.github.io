# Interactive scientific shape assets

`manifest.json` maps the existing video pairs and qualitative comparison rows to
their original geometry and per-method correspondence colors. Column order is
specified by each route's `roles` array.

Geometry is shared between examples when normalized positions, native topology,
and point radius match. Surface meshes retain their native vertices and faces.
Point clouds use separate icosphere glyphs with no connections between points.
No mesh simplification or correspondence interpolation is applied.

Each gzip binary contains little-endian Float32 and Uint32 arrays described by
the manifest's byte offsets and lengths. Model binaries contain the original
sRGB vertex colors. Geometry binaries contain positions, indices, diffuse
illumination, and original point positions. The viewer converts colors to linear
space before multiplying by the baked illumination.
The viewer applies a minimum illumination of 0.35 to retain readable colors at
mesh intersections where vertex lighting samples can be completely occluded.
This affects shape shading only; the ground shadow textures are unchanged.

Illumination and ground shadows use the original Blender Cycles studio setup:
white world at strength 0.65, a 500 W disk light of size 2.5 at (-1.5, -2, 8),
and 48 samples. Lossless WebP shadow textures lie on the actual ground plane.
Route cameras preserve the original render framing and gallery image scale.

Assets are loaded on demand. The viewer uses one WebGL context, bounded payload
caches, and releases offscreen graphics resources while retaining a canvas image.
The original rendered images remain available as a fallback and in the image
enlargement dialog.
