import * as THREE from './vendor/three-0.187.0/three.module.min.js';
import {shapeCenter} from './shape-center.js';

// One WebGL context serves the visible panels. Idle panels retain their last frame.
// Surface textures bake the original XYZ colors and Cycles shading together.
// Point clouds retain their original colored, disconnected glyphs.
const controllers = new Map();
const payloads = new Map();
const geometries = new Map();
let renderer;
let config;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
// Keep tiny point-cloud glyphs readable where their vertex samples are occluded.
const minimumIllumination = .35;
function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({antialias: true, alpha: false, preserveDrawingBuffer: true});
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0xffffff, 1);
  }
  return renderer;
}
function cached(cache, key, limit, create) {
  if (cache.has(key)) {
    const value = cache.get(key); cache.delete(key); cache.set(key, value); return value;
  }
  const value = create().catch(error => {if (cache.get(key) === value) cache.delete(key); throw error;});
  cache.set(key, value);
  while (cache.size > limit) cache.delete(cache.keys().next().value);
  return value;
}
async function loadBinary(model) {
    const response = await fetch(model.binary);
    if (!response.ok) throw Error('Geometry download failed');
    const downloaded = await response.arrayBuffer();
    const signature = new Uint8Array(downloaded, 0, Math.min(2, downloaded.byteLength));
    const buffer = signature[0] === 31 && signature[1] === 139
      ? await new Response(new Blob([downloaded]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : downloaded;
    if (buffer.byteLength !== model.bytes) throw Error('Incomplete geometry');
    const arrays = {};
    for (const [name, spec] of Object.entries(model.arrays)) {
      arrays[name] = new (spec.type === 'u32' ? Uint32Array : spec.type === 'u16' ? Uint16Array : spec.type === 'u8' ? Uint8Array : Float32Array)(buffer, spec.offset, spec.length);
    }
    return arrays;
}
async function loadModel(id) {
  return cached(payloads, id, 2, async () => {
    const model = config.models[id];
    const arrays = model.binary ? await loadBinary(model) : {}, shadows = {}, centers = {};
    await Promise.all(Object.entries(model.geometry).map(async ([role, geometry]) => {
      const data = await cached(geometries, geometry.id, 6, async () => {
        const arrays = await loadBinary(geometry);
        const image = new Image(); image.src = geometry.shadow; await image.decode();
        const center = shapeCenter(arrays.positions, arrays.indices, model.modality === 'pointcloud');
        return {arrays, image, center};
      });
      for (const [name, array] of Object.entries(data.arrays)) arrays[role + '_' + name] = array;
      shadows[role] = data.image;
      centers[role] = data.center;
    }));
    const appearances = {}, coverage = {};
    if (model.fallback) {
      const colors = await loadBinary(model.fallback);
      for (const [role, values] of Object.entries(colors)) {
        if (model.fallback.encoding === 'rgb-planar-delta-u8') {
          const count = values.length / 3, decoded = new Uint8Array(values.length);
          for (let channel = 0; channel < 3; channel++) {
            let previous = 0;
            for (let i = 0; i < count; i++) {
              previous = (previous + values[channel * count + i]) & 255;
              decoded[i * 3 + channel] = previous;
            }
          }
          arrays['fallback_' + role] = decoded;
        } else arrays['fallback_' + role] = values;
      }
    }
    await Promise.all(Object.entries(model.geometry).map(async ([role, geometry]) => {
      if (!geometry.coverage) return;
      const image = new Image(); image.src = geometry.coverage; await image.decode(); coverage[role] = image;
    }));
    await Promise.all(Object.entries(model.appearance || {}).map(async ([role, spec]) => {
      const image = new Image(); image.src = spec.texture; await image.decode(); appearances[role] = image;
    }));
    return {model, arrays, shadows, appearances, coverage, centers};
  });
}

class ShapeRow {
  constructor(root, route, kind) {
    this.root = root; this.route = route; this.id = route.model; this.kind = kind; this.views = [];
    this.state = {yaw: 0, pitch: 0, zoom: 1};
    this.abort = new AbortController(); this.disposed = false; this.visible = false;
    root.dataset.interactive3d = 'waiting';
    this.observer = new IntersectionObserver(entries => {
      this.visible = entries[0].isIntersecting;
      clearTimeout(this.releaseTimer);
      if (this.visible) { this.load(); this.schedule(); }
      else this.releaseTimer = setTimeout(() => this.release(), 1500);
    }, {threshold: .01});
    this.observer.observe(root);
    this.resize = new ResizeObserver(() => this.schedule()); this.resize.observe(root);
  }
  async load() {
    if (this.loading || this.loaded || this.disposed) return;
    this.loading = true;
    try {
      const {model, arrays, shadows, appearances, coverage, centers} = await loadModel(this.id);
      if (this.disposed || !this.visible || !this.root.isConnected) return;
      getRenderer(); this.model = model; this.textures = {};
      for (const [role, image] of Object.entries(shadows)) {
        const texture = new THREE.Texture(image); texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
        this.textures[role] = texture;
      }
      for (const [role, image] of Object.entries(appearances)) {
        const texture = new THREE.Texture(image); texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
        this.textures[role + '_appearance'] = texture;
      }
      for (const [role, image] of Object.entries(coverage)) {
        const texture = new THREE.Texture(image);
        texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
        this.textures[role + '_coverage'] = texture;
      }
      const panels = this.kind === 'video'
        ? [['ours', this.root.querySelector('.example-source .example-media')], ['target', this.root.querySelector('.example-target .example-media')]]
        : [...this.root.querySelectorAll('.comparison-enlarge')].map((el, i) => [this.route.roles[i], el]);
      const attributes = Object.fromEntries(['source', 'target'].map(role => [role, {
        position: new THREE.BufferAttribute(arrays[role + '_positions'], 3),
        index: new THREE.BufferAttribute(arrays[role + '_indices'], 1),
        uv: arrays[role + '_uv'] ? new THREE.BufferAttribute(arrays[role + '_uv'], 2, !!model.geometry[role].arrays.uv.normalized) : null
      }]));
      for (const [role, element] of panels) {
        const geometryRole = role === 'target' ? 'target' : 'source';
        const spec = model.geometry[geometryRole];
        const positions = arrays[geometryRole + '_positions'];
        const lighting = arrays[geometryRole + '_lighting'];
        const originalColors = arrays[role + '_colors'];
        const appearance = model.appearance?.[role];
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', attributes[geometryRole].position);
        if (!appearance) {
          const colors = new Float32Array(positions.length);
          for (let i = 0; i < positions.length / 3; i++) {
            const original = Math.floor(i / spec.repeat) * 3;
            for (let j = 0; j < 3; j++) colors[i * 3 + j] = linear(originalColors[original + j]) * Math.max(minimumIllumination, lighting[i * 3 + j]);
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }
        geometry.setIndex(attributes[geometryRole].index);
        const material = new THREE.MeshBasicMaterial({vertexColors: !appearance, side: THREE.DoubleSide});
        if (appearance) {
          geometry.setAttribute('uv', attributes[geometryRole].uv);
          material.map = this.textures[role + '_appearance'];
          const scale = appearance.scale;
          material.color.setRGB(scale, scale, scale);
          const fallback = arrays['fallback_' + role];
          const coverageTexture = this.textures[geometryRole + '_coverage'];
          if (fallback && coverageTexture) {
            const vertexMap = arrays[geometryRole + '_vertexMap'];
            const colors = new Float32Array(positions.length);
            for (let i = 0; i < vertexMap.length; i++) for (let j = 0; j < 3; j++) {
              colors[i * 3 + j] = linear(fallback[vertexMap[i] * 3 + j] / 255) * model.fallback.scale;
            }
            geometry.setAttribute('bakeFallback', new THREE.BufferAttribute(colors, 3));
          }
          material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vec2(vMapUv.x, (vMapUv.y + (gl_FrontFacing ? 1.0 : 0.0)) * 0.5) )'));
            if (fallback && coverageTexture) {
              shader.uniforms.bakeCoverage = {value: coverageTexture};
              shader.uniforms.bakeScale = {value: scale};
              shader.uniforms.bakeRecoverBlack = {value: spec.uvLayout === 'verified-nonoverlapping' ? 0 : 1};
              shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bakeFallback;\nvarying vec3 vBakeFallback;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakeFallback = bakeFallback;');
              shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D bakeCoverage;\nuniform float bakeScale;\nuniform float bakeRecoverBlack;\nvarying vec3 vBakeFallback;')
                .replace('diffuseColor *= sampledDiffuseColor;', `
                  float coverage = texture2D(bakeCoverage, vMapUv).r;
                  vec3 fallbackColor = vBakeFallback / bakeScale;
                  float bakedLight = max(sampledDiffuseColor.r, max(sampledDiffuseColor.g, sampledDiffuseColor.b)) * bakeScale;
                  float unresolved = bakeRecoverBlack * (1.0 - smoothstep(0.0005, 0.003, bakedLight));
                  sampledDiffuseColor.rgb += (1.0 - coverage) * fallbackColor;
                  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, fallbackColor, unresolved);
                  diffuseColor *= sampledDiffuseColor;
                `);
            }
          };
          material.customProgramCacheKey = () => fallback && coverageTexture ? 'cycles-two-sided-coverage-v4' : 'cycles-two-sided-atlas-v1';
        }
        const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
        scene.add(new THREE.Mesh(geometry, material));
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(spec.shadowSize, spec.shadowSize), new THREE.MeshBasicMaterial({map: this.textures[geometryRole]}));
        floor.position.z = spec.ground; scene.add(floor);
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 100); camera.up.set(0, 0, 1);
        const pivot = new THREE.Vector3(...centers[geometryRole]);
        const framing = this.route.views[role];
        camera.position.set(...model.eye); camera.lookAt(0, 0, 0);
        const framingOffset = new THREE.Vector3(...framing.focal).sub(pivot).applyQuaternion(camera.quaternion.clone().invert());
        const image = element.querySelector('img');
        const previous = this.views.find(v => v.role === role);
        const canvas = previous?.canvas || document.createElement('canvas'); canvas.className = 'interactive-shape-canvas'; canvas.setAttribute('aria-hidden', 'true');
        element.classList.add('interactive-3d-panel'); element.append(canvas);
        element.title = 'Drag to rotate. Scroll or pinch to zoom. Arrow keys rotate; Home resets.';
        element.setAttribute('aria-roledescription', 'interactive 3D view');
        element.setAttribute('aria-label', `${image.alt} Drag or use arrow keys to rotate. Scroll or pinch to zoom. Home resets. Enter opens the rendered image.`);
        const view = {role, element, image, canvas, scene, camera, framing, pivot, framingOffset};
        if (previous) Object.assign(previous, view, {signature: null});
        else {this.views.push(view); this.bind(view);}
      }
      if (!this.controls) {
      this.controls = document.createElement('div'); this.controls.className = 'interactive-3d-controls';
      const hint = document.createElement('span'); hint.textContent = '3D · Drag to rotate';
      const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Reset view';
      reset.addEventListener('click', () => {this.interact(); this.state = {yaw: 0, pitch: 0, zoom: 1}; this.schedule();}, {signal: this.abort.signal});
      this.controls.append(hint, reset); this.root.append(this.controls);
      }
      this.loaded = true; this.root.dataset.interactive3d = 'ready'; this.schedule();
    } catch (error) {
      if (!this.disposed) {this.root.dataset.interactive3d = 'unavailable'; console.warn('Interactive shape fallback:', error.message);}
      // Existing images and their enlargement links remain usable if WebGL/assets fail.
    } finally {this.loading = false;}
  }
  interact() {
    this.root.dispatchEvent(new CustomEvent('gtm-3d-interaction', {bubbles: true}));
  }
  bind(view) {
    const el = view.element, signal = this.abort.signal, pointers = new Map();
    let last, pinch, moved = false;
    const distance = () => {const p = [...pointers.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);};
    el.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      this.interact(); moved = false;
      pointers.set(event.pointerId, {x: event.clientX, y: event.clientY}); last = {x: event.clientX, y: event.clientY};
      if (pointers.size === 2) pinch = {distance: distance(), zoom: this.state.zoom};
      el.setPointerCapture(event.pointerId); el.classList.add('is-dragging');
    }, {signal});
    el.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      const x = event.clientX, y = event.clientY;
      pointers.set(event.pointerId, {x, y});
      if (pointers.size === 2 && pinch) {this.state.zoom = clamp(pinch.zoom * distance() / Math.max(1, pinch.distance), .5, 4); moved = true;}
      else {
        const dx = x - last.x, dy = y - last.y;
        if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
        this.state.yaw -= dx / Math.max(150, el.clientWidth) * Math.PI;
        this.state.pitch += dy / Math.max(150, el.clientHeight) * Math.PI;
        this.state.pitch = clamp(this.state.pitch, -1.3, 1.3);
      }
      last = {x, y}; this.schedule(); event.preventDefault();
    }, {signal});
    const end = event => {
      pointers.delete(event.pointerId); pinch = null;
      if (pointers.size) last = [...pointers.values()][0];
      if (!pointers.size) el.classList.remove('is-dragging');
    };
    el.addEventListener('pointerup', end, {signal}); el.addEventListener('pointercancel', end, {signal});
    el.addEventListener('click', event => {
      if (moved || (this.kind === 'video' && event.detail !== 0)) {event.preventDefault(); event.stopImmediatePropagation();}
      moved = false;
    }, {capture: true, signal});
    el.addEventListener('dragstart', event => event.preventDefault(), {signal});
    el.addEventListener('wheel', event => {
      event.preventDefault(); this.interact(); this.state.zoom = clamp(this.state.zoom * Math.exp(-event.deltaY * .0015), .5, 4); this.schedule();
    }, {passive: false, signal});
    el.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(event.key)) return;
      event.preventDefault(); this.interact();
      if (event.key === 'Home') this.state = {yaw: 0, pitch: 0, zoom: 1};
      if (event.key === 'ArrowLeft') this.state.yaw -= .12;
      if (event.key === 'ArrowRight') this.state.yaw += .12;
      if (event.key === 'ArrowUp') this.state.pitch = clamp(this.state.pitch + .12, -1.3, 1.3);
      if (event.key === 'ArrowDown') this.state.pitch = clamp(this.state.pitch - .12, -1.3, 1.3);
      if (event.key === '+' || event.key === '=') this.state.zoom = clamp(this.state.zoom * 1.15, .5, 4);
      if (event.key === '-') this.state.zoom = clamp(this.state.zoom / 1.15, .5, 4);
      this.schedule();
    }, {signal});
  }
  schedule() {
    if (this.frame || this.disposed || !this.loaded || !this.visible || document.hidden) return;
    this.frame = requestAnimationFrame(() => {this.frame = 0; this.draw();});
  }
  draw() {
    if (this.disposed || !this.loaded || !this.root.isConnected) return;
    const r = getRenderer(), baseEye = this.model.eye;
    const az = Math.atan2(baseEye[1], baseEye[0]) + this.state.yaw;
    const elevation = clamp(Math.asin(baseEye[2]) + this.state.pitch, -1.45, 1.45);
    const eye = new THREE.Vector3(Math.cos(az) * Math.cos(elevation), Math.sin(az) * Math.cos(elevation), Math.sin(elevation));
    for (const view of this.views) {
      const rect = view.image.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) continue;
      const size = Math.max(1, Math.min(1000, Math.round(rect.width * Math.max(1.5, Math.min(devicePixelRatio, 2)))));
      const signature = [size, this.state.yaw, this.state.pitch, this.state.zoom].join(':');
      if (view.signature === signature) continue;
      const {camera, framing} = view, half = framing.ortho / (2 * this.state.zoom);
      camera.left = -half; camera.right = half; camera.top = half; camera.bottom = -half;
      // Orbit each shape's own center while preserving its initial screen position.
      // Rotating the framing offset with the camera prevents off-center shapes
      // from travelling around the old image-framing point during a drag.
      const focal = new THREE.Vector3(...framing.focal);
      if (this.state.yaw !== 0 || this.state.pitch !== 0) {
        camera.position.copy(eye); camera.lookAt(0, 0, 0);
        focal.copy(view.framingOffset).applyQuaternion(camera.quaternion).add(view.pivot);
      }
      camera.position.copy(focal).addScaledVector(eye, 7); camera.lookAt(focal); camera.updateProjectionMatrix();
      r.setSize(size, size, false); r.render(view.scene, camera);
      if (view.canvas.width !== size) {view.canvas.width = size; view.canvas.height = size;}
      view.canvas.getContext('2d', {alpha: false}).drawImage(r.domElement, 0, 0);
      if (!view.shown) {
        // Fade the completed 3D frame over the still-visible original image.
        // Keeping the image opaque underneath avoids a flash of white mid-fade.
        view.canvas.getBoundingClientRect(); view.canvas.style.opacity = '1'; view.shown = true;
        const finishFade = () => {
          if (this.disposed || !view.canvas.isConnected) return;
          if (Number(getComputedStyle(view.canvas).opacity) >= .999) {
            view.image.style.opacity = '0'; cancelAnimationFrame(view.fadeFrame);
          } else view.fadeFrame = requestAnimationFrame(finishFade);
        };
        view.canvas.addEventListener('transitionend', finishFade, {once:true, signal:this.abort.signal});
        finishFade();
      }
      view.signature = signature;
    }
    this.root.dataset.viewYaw = this.state.yaw.toFixed(5); this.root.dataset.viewZoom = this.state.zoom.toFixed(5);
  }
  release() {
    cancelAnimationFrame(this.frame); this.frame = 0;
    this.loaded = false;
    for (const view of this.views) {
      view.scene?.traverse(object => {object.geometry?.dispose(); object.material?.dispose();});
      view.scene = null; view.camera = null; view.signature = null;
    }
    Object.values(this.textures || {}).forEach(texture => texture.dispose()); this.textures = {};
    renderer?.renderLists.dispose();
  }
  dispose() {
    this.disposed = true; clearTimeout(this.releaseTimer); this.abort.abort(); this.observer.disconnect(); this.resize.disconnect(); this.release();
    for (const view of this.views) {
      cancelAnimationFrame(view.fadeFrame);
      view.canvas.remove(); view.image.style.opacity = ''; view.element.classList.remove('interactive-3d-panel');
    }
    Object.values(this.textures || {}).forEach(texture => texture.dispose()); this.controls?.remove();
  }
}

function scan() {
  for (const [root, controller] of controllers) if (!root.isConnected) {controller.dispose(); controllers.delete(root);}
  for (const root of document.querySelectorAll('.example-slide:not(.example-slide-outgoing), .comparison-slide:not(.comparison-outgoing)')) {
    if (controllers.has(root)) continue;
    const kind = root.classList.contains('example-slide') ? 'video' : 'comparison';
    const pair = root.parentElement.dataset.pair, route = config[kind][pair];
    if (route) controllers.set(root, new ShapeRow(root, route, kind));
  }
}
try {
  const response = await fetch('assets/interactive/uv/manifest.json?v=20261206-verified-uv'); if (!response.ok) throw Error('Model manifest unavailable'); config = await response.json();
  const observer = new MutationObserver(scan); observer.observe(document.querySelector('main'), {childList: true, subtree: true}); scan();
  document.addEventListener('visibilitychange', () => controllers.forEach(controller => controller.schedule()));
  window.addEventListener('scroll', () => controllers.forEach(controller => controller.schedule()), {passive:true, capture:true});
  window.GTM_3D = {
    cache: () => ({models:payloads.size, shapes:geometries.size}),
    graphics: () => ({...renderer?.info.memory}),
    orbits: () => [...controllers.values()].filter(c => c.loaded).map(c => ({pair:c.root.parentElement?.dataset.pair, kind:c.kind, views:c.views.map(v => ({role:v.role, center:v.pivot.toArray(), projectedCenter:v.pivot.clone().project(v.camera).toArray()}))})),
    status: () => [...controllers.values()].map(c => ({id:c.id, pair:c.root.parentElement?.dataset.pair, kind:c.kind, ready:c.root.dataset.interactive3d, loaded:!!c.loaded, views:c.views.length, ...c.state}))
  };
} catch (error) {console.warn('Interactive shape fallback:', error.message);}
