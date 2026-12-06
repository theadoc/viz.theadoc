// The students in 3D: hours and cups on the floor, score as height, with a
// plane through them. Optionally the spread of their shadows and its
// eigenvectors as arrows on the floor. Renders only on change.
import {
  BufferGeometry, CircleGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, LineBasicMaterial,
  LineSegments, Mesh, MeshBasicMaterial, OrthographicCamera, Plane, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { COLORS, N, R } from './model.mjs';

/** Hours along X, cups along −Z (away from the viewer), score up. @param {number} a @param {number} b @param {number} c */
const at = (a, b, c) => [a, c, -b];

/**
 * @param {HTMLElement} stage fills with the canvas and the labels
 * @param {{ arrows?: boolean }} [options]
 */
export function createPlaneScene(stage, { arrows: withArrows = false } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Students as points: hours studied and cups of coffee on the floor, exam score as height, with a plane. Drag to turn.');
  stage.prepend(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  stage.append(labels.domElement);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  camera.position.set(0.55, 0.5, 1).normalize().multiplyScalar(60);
  camera.lookAt(0, 0, 0);
  controls.update();

  const clipping = [new Plane(new Vector3(0, -1, 0), R), new Plane(new Vector3(0, 1, 0), R)];
  /** @type {LineMaterial[]} */
  const fatMaterials = [];
  /** @param {string} color @param {number} width */
  const fatLine = (color, width) => {
    const material = new LineMaterial({ color: new Color(color).getHex(), linewidth: width });
    fatMaterials.push(material);
    const line = new Line2(new LineGeometry(), material);
    line.frustumCulled = false;
    return line;
  };
  /** @param {number[]} points @param {string} color @param {number} opacity */
  const segments = (points, color, opacity) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    return new LineSegments(geometry, new LineBasicMaterial({ color, transparent: opacity < 1, opacity, clippingPlanes: clipping }));
  };
  /** @param {LineSegments} lines @param {number[]} points */
  const setSegments = (lines, points) => lines.geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  /** @param {string} text @param {number[]} position */
  const label = (text, position) => {
    const element = document.createElement('div');
    element.className = 'axis-label';
    element.textContent = text;
    const object = new CSS2DObject(element);
    object.position.fromArray(position);
    scene.add(object);
  };

  const scene = new Scene();
  const floor = [];
  for (let t = -R; t <= R; t++) floor.push(...at(t, -R, -R), ...at(t, R, -R), ...at(-R, t, -R), ...at(R, t, -R));
  scene.add(segments(floor, '#c9cec4', 0.8));
  scene.add(segments([...at(-R, R, -R), ...at(-R, R, R)], '#5a6155', 1));
  label('hours', at(R + 0.6, 0, -R));
  label('cups', at(0, R + 0.6, -R));
  label('score', at(-R, R, R + 0.5));

  const planeGeometry = new BufferGeometry();
  scene.add(new Mesh(planeGeometry, new MeshBasicMaterial({
    color: '#2f6690', transparent: true, opacity: 0.18, side: DoubleSide, depthWrite: false, clippingPlanes: clipping,
  })));
  const planeGrid = segments([], '#2f6690', 0.55);
  const sphere = new SphereGeometry(0.15, 16, 12);
  const pointMaterial = new MeshBasicMaterial({ color: '#22271f' });
  const shadow = new CircleGeometry(0.1, 16).rotateX(-Math.PI / 2);
  const shadowMaterial = new MeshBasicMaterial({ color: '#8a9185' });
  const dots = Array.from({ length: N }, () => new Mesh(sphere, pointMaterial));
  const shadows = Array.from({ length: N }, () => new Mesh(shadow, shadowMaterial));
  const drops = segments([], '#9aa195', 0.45);
  const sticks = segments([], '#d9480f', 1);
  scene.add(planeGrid, ...dots, ...shadows, drops, sticks);

  const spread = fatLine('#5a6155', 1.6);
  const cone = new ConeGeometry(0.16, 0.45, 16).translate(0, -0.225, 0);
  const arrows = COLORS.map(color => {
    const shaft = fatLine(color, 5);
    const head = new Mesh(cone, new MeshBasicMaterial({ color }));
    if (withArrows) scene.add(shaft, head);
    return { shaft, head };
  });
  if (withArrows) scene.add(spread);

  /** @type {import('./model.mjs').Class | undefined} */
  let current;

  /** @param {import('./model.mjs').Class} c */
  function setClass(c) {
    current = c;
    const { data, x2, fit } = c;
    const lines = [];
    for (let i = 0; i < N; i++) {
      dots[i].position.fromArray(at(data.x1[i], x2[i], data.y[i]));
      shadows[i].position.fromArray(at(data.x1[i], x2[i], -R + 0.01));
      lines.push(...at(data.x1[i], x2[i], -R), ...at(data.x1[i], x2[i], data.y[i]));
    }
    setSegments(drops, lines);
    const [m1, m2] = fit.means;
    const lengths = fit.eigen.map(eigenvalue => 2 * Math.sqrt(eigenvalue / N));
    const ring = [];
    for (let k = 0; k <= 96; k++) {
      const angle = (k / 96) * 2 * Math.PI;
      const p = lengths[0] * Math.cos(angle), q = lengths[1] * Math.sin(angle);
      ring.push(...at(m1 + p * fit.axes[0][0] + q * fit.axes[1][0], m2 + p * fit.axes[0][1] + q * fit.axes[1][1], -R + 0.02));
    }
    spread.geometry.setPositions(ring);
    arrows.forEach(({ shaft, head }, i) => {
      const [u, v] = fit.axes[i];
      const tip = at(m1 + lengths[i] * u, m2 + lengths[i] * v, -R + 0.03);
      shaft.visible = head.visible = lengths[i] > 0.3;
      shaft.geometry.setPositions([...at(m1, m2, -R + 0.03), ...tip]);
      head.position.fromArray(tip);
      head.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...at(u, v, 0)).normalize());
    });
  }

  /** @param {number} b0 @param {number} b1 @param {number} b2 */
  function setPlane(b0, b1, b2) {
    if (!current) return;
    const { data, x2 } = current;
    const height = (/** @type {number} */ a, /** @type {number} */ b) => b0 + b1 * a + b2 * b;
    const corner = (/** @type {number} */ a, /** @type {number} */ b) => at(a, b, height(a, b));
    planeGeometry.setAttribute('position', new Float32BufferAttribute([
      ...corner(-R, -R), ...corner(R, -R), ...corner(R, R), ...corner(-R, -R), ...corner(R, R), ...corner(-R, R),
    ], 3));
    const grid = [];
    for (let t = -R; t <= R; t++) grid.push(...corner(t, -R), ...corner(t, R), ...corner(-R, t), ...corner(R, t));
    setSegments(planeGrid, grid);
    const residuals = [];
    for (let i = 0; i < N; i++) {
      residuals.push(...at(data.x1[i], x2[i], data.y[i]), ...at(data.x1[i], x2[i], Math.max(-R, Math.min(R, height(data.x1[i], x2[i])))));
    }
    setSegments(sticks, residuals);
    requestRender();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    labels.setSize(width, height);
    for (const material of fatMaterials) material.resolution.set(width, height);
    const fits = 1.75 * R;
    const half = Math.max(fits, (fits * height) / width);
    camera.top = half;
    camera.bottom = -half;
    camera.left = (-half * width) / height;
    camera.right = (half * width) / height;
    camera.updateProjectionMatrix();
    requestRender();
  }

  let pending = false;
  function requestRender() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      renderer.render(scene, camera);
      labels.render(scene, camera);
    });
  }
  controls.addEventListener('change', requestRender);
  new ResizeObserver(resize).observe(stage);

  return { setClass, setPlane };
}
