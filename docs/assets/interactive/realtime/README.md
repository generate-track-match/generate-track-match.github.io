# Interactive geometry and original vertex colors

Both galleries use native indexed geometry and original, unlit correspondence
colors. The manifest contains 199 model variants and 239 distinct geometries.
Gallery routes retain their existing camera framing and per-shape orbit centers.

Each model binary stores the original float32 sRGB colors for every method and
target. Each geometry binary stores float32 positions and uint32 indices.
The gzip payloads are lossless, content-addressed, and described by typed-array
offsets in the manifest. SHA-256 hashes record native geometry and color arrays.
Point clouds retain their disconnected glyph geometry, repeating each original
point color over its glyph vertices.

`interactive-shapes.js` converts the colors from sRGB to linear once, computes
native vertex normals, and renders them with a vertex-colored Lambert material.
A neutral ambient light and directional key light provide real-time shading;
variance shadow maps provide soft shadows on a white ground plane. Point-cloud
glyphs cast ground shadows without self-shadowing. There are no UV atlases,
baked surface colors, baked lighting, coverage masks, or shadow-image assets.
Real-time shading can differ from the offline Blender images, while source
colors remain exact.

One WebGL context serves the visible panels. Shadow maps are created from the
actual geometry when a panel loads. Orbiting changes the camera, so it does not
need to regenerate those maps. Offscreen panels dispose their geometry,
materials, and shadow render targets; one shared shadow-blur quad remains.

The pre-switch version is preserved in Git history at commit
`99979bc6d89d08954bae2bdc78e288bd34e837be`.
