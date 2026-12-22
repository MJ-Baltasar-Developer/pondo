import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

type FocusView = 'overview' | 'vault' | 'phone' | 'scanner';

const CAMERA_VIEWS: Record<FocusView, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [3.2, 2.55, 4.4], target: [0.05, 0.85, 0] },
  vault: { pos: [-1.4, 1.9, 3.3], target: [-0.35, 0.9, -0.05] },
  phone: { pos: [2.4, 1.85, 2.5], target: [1.18, 1.05, 0.25] },
  scanner: { pos: [1.5, 1.5, 2.4], target: [0.85, 0.25, -0.55] }
};

/** Draws a live crisp procedural Pondo mobile dashboard onto the floating 3D phone screen. */
function createPhoneScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Soft Google I/O light card background
  ctx.fillStyle = '#f6f8fc';
  ctx.fillRect(0, 0, 256, 512);

  // Top bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 62);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Pondo', 20, 40);
  ctx.fillStyle = '#e6f4ea';
  ctx.beginPath();
  ctx.roundRect(156, 20, 82, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#137333';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('Offline', 178, 37);

  // Hero balance card
  ctx.fillStyle = '#e8f0fe';
  ctx.beginPath();
  ctx.roundRect(16, 78, 224, 96, 22);
  ctx.fill();
  ctx.fillStyle = '#174ea6';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('WHAT YOU HAVE', 32, 108);
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('₱41,519.75', 32, 148);

  // Donut Chart card
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(16, 190, 224, 150, 22);
  ctx.fill();
  const cx = 86;
  const cy = 266;
  const slices = [
    { a: 0, b: 2.2, col: '#4285f4' },
    { a: 2.2, b: 4.1, col: '#34a853' },
    { a: 4.1, b: 5.3, col: '#fbbc04' },
    { a: 5.3, b: Math.PI * 2, col: '#ea4335' }
  ];
  ctx.lineWidth = 18;
  for (const s of slices) {
    ctx.strokeStyle = s.col;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, s.a, s.b);
    ctx.stroke();
  }
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Money Mix', 142, 245);
  ctx.fillStyle = '#5f6368';
  ctx.font = '12px sans-serif';
  ctx.fillText('79% Saved', 142, 268);
  ctx.fillText('4.2 mo safe', 142, 288);

  // Runway battery capsules
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(16, 356, 224, 72, 22);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < 6 ? '#34a853' : '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(30 + i * 24, 380, 16, 28, 8);
    ctx.fill();
  }

  // iOS floating glass dock at bottom
  ctx.fillStyle = '#e8eef7';
  ctx.beginPath();
  ctx.roundRect(22, 448, 212, 44, 22);
  ctx.fill();
  const dots = ['#4285f4', '#64748b', '#64748b', '#64748b'];
  dots.forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(58 + idx * 46, 470, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface Props {
  theme: 'light' | 'dark';
}

export function Pondo3DShowcase({ theme }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [focusView, setFocusView] = useState<FocusView>('overview');
  const viewTargetRef = useRef(CAMERA_VIEWS.overview);
  const themeRef = useRef(theme);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const pedestalMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    viewTargetRef.current = CAMERA_VIEWS[focusView];
  }, [focusView]);

  useEffect(() => {
    themeRef.current = theme;
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(theme === 'dark' ? '#111824' : '#eef3fb');
    }
    if (pedestalMatRef.current) {
      pedestalMatRef.current.color.set(theme === 'dark' ? '#1b2434' : '#ffffff');
    }
  }, [theme]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(themeRef.current === 'dark' ? '#111824' : '#eef3fb');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(
      38,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      40
    );
    camera.position.set(...CAMERA_VIEWS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 7.2;
    controls.minPolarAngle = THREE.MathUtils.degToRad(24);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
    controls.target.set(...CAMERA_VIEWS.overview.target);

    let userInteracting = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
    });

    // Studio Lights
    const hemi = new THREE.HemisphereLight('#ffffff', '#8fa3bf', 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fffaf0', 1.6);
    key.position.set(4.5, 7, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.camera.left = key.shadow.camera.bottom = -4;
    key.shadow.camera.right = key.shadow.camera.top = 4;
    scene.add(key);

    const rim = new THREE.DirectionalLight('#60a5fa', 0.75);
    rim.position.set(-4, 3.5, -3.5);
    scene.add(rim);

    // Sculpted Studio Plinth
    const plinthMat = new THREE.MeshStandardMaterial({
      color: themeRef.current === 'dark' ? '#1b2434' : '#ffffff',
      roughness: 0.45,
      metalness: 0.08
    });
    pedestalMatRef.current = plinthMat;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.24, 64), plinthMat);
    plinth.position.y = -0.12;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b25d', roughness: 0.24, metalness: 0.88 });
    const emeraldMat = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.28, metalness: 0.68 });
    const titaniumMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.85 });
    const frostedGlass = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.14,
      transmission: 0.75,
      thickness: 0.35,
      transparent: true,
      opacity: 0.92
    });

    const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.032, 16, 80), brassMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.0;
    scene.add(plinthRing);

    // 1. Center Hero: Brushed-Emerald Pondo Personal Vault
    const vaultGroup = new THREE.Group();
    vaultGroup.position.set(-0.35, 0, -0.05);
    scene.add(vaultGroup);

    const vaultBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.06, 1.04), emeraldMat);
    vaultBody.position.y = 0.53;
    vaultBody.castShadow = true;
    vaultBody.receiveShadow = true;
    vaultGroup.add(vaultBody);

    const doorRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.048, 16, 40), brassMat);
    doorRim.position.set(0, 0.53, 0.53);
    vaultGroup.add(doorRim);

    const dial = new THREE.Group();
    dial.position.set(0, 0.53, 0.56);
    const dialHub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 24), brassMat);
    dialHub.rotation.x = Math.PI / 2;
    dial.add(dialHub);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.045), titaniumMat);
      spoke.rotation.z = (i * Math.PI) / 3;
      dial.add(spoke);
    }
    vaultGroup.add(dial);

    // 3 Frosted-Glass Runway Columns atop the Vault
    const colSpecs = [
      { x: -0.38, h: 0.72, col: '#4285f4' },
      { x: 0, h: 0.5, col: '#fbbc04' },
      { x: 0.38, h: 0.92, col: '#34a853' }
    ];
    const liquids: { mesh: THREE.Mesh; baseH: number; phase: number }[] = [];

    colSpecs.forEach((c, idx) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.04, 24), frostedGlass);
      tube.position.set(c.x, 1.58, 0);
      vaultGroup.add(tube);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 24), brassMat);
      cap.position.set(c.x, 2.11, 0);
      vaultGroup.add(cap);

      const liquid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, c.h, 20),
        new THREE.MeshStandardMaterial({
          color: c.col,
          emissive: c.col,
          emissiveIntensity: 0.55,
          roughness: 0.2
        })
      );
      liquid.position.set(c.x, 1.08 + c.h / 2, 0);
      vaultGroup.add(liquid);
      liquids.push({ mesh: liquid, baseH: c.h, phase: idx * 1.5 });
    });

    // 2. Floating Sleek Smartphone showing live Pondo /app screen
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(1.18, 1.08, 0.25);
    phoneGroup.rotation.y = -0.38;
    scene.add(phoneGroup);

    const phoneChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 1.46, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.8 })
    );
    phoneChassis.castShadow = true;
    phoneGroup.add(phoneChassis);

    const phoneTex = createPhoneScreenTexture();
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 1.34),
      new THREE.MeshBasicMaterial({ map: phoneTex })
    );
    phoneScreen.position.z = 0.045;
    phoneGroup.add(phoneScreen);

    // 3. Stacked Brass Peso Coins + Sweeping Receipt Scanner
    for (let i = 0; i < 6; i++) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.055, 28), brassMat);
      coin.position.set(0.65, 0.03 + i * 0.06, 0.92);
      coin.castShadow = true;
      scene.add(coin);
    }

    const receipt = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.02, 0.72),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })
    );
    receipt.position.set(0.85, 0.02, -0.55);
    receipt.rotation.y = -0.22;
    scene.add(receipt);

    const scanBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.028, 0.035),
      new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 2.2 })
    );
    scanBeam.position.set(0.85, 0.08, -0.55);
    scanBeam.rotation.y = -0.22;
    scene.add(scanBeam);

    // Resize observer
    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clock = new THREE.Clock();
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      if (!reducedMotion) {
        dial.rotation.z = Math.sin(t * 0.9) * 1.1;
        phoneGroup.position.y = 1.08 + Math.sin(t * 1.6) * 0.07;
        phoneGroup.rotation.y = -0.38 + Math.sin(t * 0.7) * 0.09;
        scanBeam.position.z = -0.55 + Math.sin(t * 2.4) * 0.28;
        liquids.forEach(({ mesh, baseH, phase }) => {
          const s = 1 + Math.sin(t * 1.7 + phase) * 0.06;
          mesh.scale.y = s;
          mesh.position.y = 1.08 + (baseH * s) / 2;
        });
      }

      if (!userInteracting) {
        targetPos.set(...viewTargetRef.current.pos);
        targetLook.set(...viewTargetRef.current.target);
        camera.position.lerp(targetPos, Math.min(1, dt * 4));
        controls.target.lerp(targetLook, Math.min(1, dt * 4));
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      phoneTex.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="showcase-3d-card">
      <div className="showcase-canvas-host" ref={hostRef} aria-label="Interactive 3D Pondo Vault and Phone Showcase" />
      <div className="showcase-3d-bar">
        <span className="showcase-hint">Drag to rotate 3D model</span>
        <div className="showcase-pills">
          {(
            [
              ['overview', 'Full Studio'],
              ['vault', 'Offline Vault'],
              ['phone', 'Phone App'],
              ['scanner', 'Receipt Scan']
            ] as [FocusView, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`pill-btn sm-pill ${focusView === id ? 'theme-btn' : ''}`}
              onClick={() => setFocusView(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
