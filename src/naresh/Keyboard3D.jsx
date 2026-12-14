import { useEffect, useRef, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const PITCH = 1.04468;
const KEY_Y = 1.21117;
const KEY_HEIGHT = 0.7629;
const LOGO_Y = 0.13985;
const PRESS_DEPTH = KEY_HEIGHT * 0.6;
const COLS = 6;
const CORNER_SEGMENTS = 16;

function roundedContour({ halfWidth, halfDepth, radius, y }) {
  const positions = [];
  for (let corner = 0; corner < 4; corner++) {
    const angle = (corner * Math.PI) / 2;
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (halfWidth - radius);
    const cz = (corner < 2 ? 1 : -1) * (halfDepth - radius);
    for (let step = 0; step <= CORNER_SEGMENTS; step++) {
      const theta = angle + (step / CORNER_SEGMENTS) * (Math.PI / 2);
      positions.push(cx + Math.cos(theta) * radius, y, cz + Math.sin(theta) * radius);
    }
  }
  return positions;
}

/** Build Naresh Khatri's beveled rounded key-well chassis + recessed switch plate. */
function createKeyWellGeometries(outerX, outerZ, keysWidth, keysDepth) {
  const opening = {
    halfWidth: keysWidth / 2 + 0.07,
    halfDepth: keysDepth / 2 + 0.07,
    radius: 0.12,
  };
  const profiles = [
    { halfWidth: outerX - 0.08, halfDepth: outerZ - 0.08, radius: 0.26, y: 0 },
    { halfWidth: outerX, halfDepth: outerZ, radius: 0.34, y: 0.08 },
    { halfWidth: outerX, halfDepth: outerZ, radius: 0.34, y: 0.65 },
    { halfWidth: outerX - 0.018, halfDepth: outerZ - 0.018, radius: 0.322, y: 0.73 },
    { halfWidth: outerX - 0.055, halfDepth: outerZ - 0.055, radius: 0.285, y: 0.77 },
    {
      halfWidth: opening.halfWidth + 0.025,
      halfDepth: opening.halfDepth + 0.025,
      radius: opening.radius + 0.025,
      y: 0.77,
    },
    { ...opening, y: 0.745 },
    { ...opening, y: 0.6 },
  ];

  const count = (CORNER_SEGMENTS + 1) * 4;
  const positions = [];
  for (const prof of profiles) {
    positions.push(...roundedContour(prof));
  }
  // Bottom center vertex for closing base cap during 3D spin
  const bottomCenterIdx = profiles.length * count;
  positions.push(0, 0, 0);

  const indices = [];
  for (let level = 0; level < profiles.length - 1; level++) {
    for (let v = 0; v < count; v++) {
      const next = (v + 1) % count;
      const a = level * count + v;
      const b = (level + 1) * count + v;
      const c = (level + 1) * count + next;
      const d = level * count + next;
      indices.push(a, b, c, a, c, d);
    }
  }
  // Base bottom cap
  for (let v = 0; v < count; v++) {
    const next = (v + 1) % count;
    indices.push(bottomCenterIdx, next, v);
  }

  const caseGeo = new THREE.BufferGeometry();
  caseGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  caseGeo.setIndex(indices);
  caseGeo.computeVertexNormals();

  // Recessed inner switch plate
  const platePositions = [0, 0.6, 0, ...roundedContour({ ...opening, y: 0.6 })];
  const plateIndices = [];
  for (let v = 0; v < count; v++) {
    const next = ((v + 1) % count) + 1;
    plateIndices.push(0, next, v + 1);
  }
  const plateGeo = new THREE.BufferGeometry();
  plateGeo.setAttribute('position', new THREE.Float32BufferAttribute(platePositions, 3));
  plateGeo.setIndex(plateIndices);
  plateGeo.computeVertexNormals();

  return { caseGeo, plateGeo };
}

/** Paint Naresh Khatri style floating 3D skill heading + description texture. */
function buildSkillLabelTexture(title, description, accentColor = '#FF923E') {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle accent bar at left edge
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.roundRect(14, 48, 14, 96, 7);
  ctx.fill();

  // Crisp extruded 3D title effect
  ctx.font = '800 108px Poppins, Arial, sans-serif';
  ctx.textBaseline = 'top';

  // Extrusion depth layer
  ctx.fillStyle = 'rgba(9, 20, 52, 0.22)';
  for (let d = 8; d >= 2; d -= 2) {
    ctx.fillText(title, 48 + d * 0.45, 36 + d);
  }

  // Soft white highlight + deep navy front face
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.strokeText(title, 48, 36);
  ctx.fillStyle = '#091434';
  ctx.fillText(title, 48, 36);

  // Wrapped 2-line description underneath
  const words = (description || '').trim().split(/\s+/);
  const lines = [];
  for (const word of words) {
    if (!lines.length || `${lines[lines.length - 1]} ${word}`.length > 38) {
      lines.push(word);
    } else {
      lines[lines.length - 1] += ` ${word}`;
    }
  }

  ctx.font = '500 44px Poppins, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
  ctx.shadowBlur = 8;
  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, 48, 174 + idx * 58);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export default function Keyboard3D({
  skills,
  activeSkill,
  onActiveChange,
  onFallback,
  hidden = false,
}) {
  const canvasRef = useRef(null);
  const layerRef = useRef(null);
  const activeCallbackRef = useRef(onActiveChange);
  activeCallbackRef.current = onActiveChange;
  const externalActiveRef = useRef(activeSkill);
  externalActiveRef.current = activeSkill;
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  const [portalTarget, setPortalTarget] = useState(null);
  const audioRef = useRef({ ctx: null, press: null, release: null });

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  const playSound = useCallback((isPress) => {
    const state = audioRef.current;
    if (!state.ctx || state.ctx.state !== 'running') return;
    const buffer = isPress ? state.press : state.release;
    if (!buffer) return;
    try {
      const source = state.ctx.createBufferSource();
      const gain = state.ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = 0.35;
      source.connect(gain).connect(state.ctx.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    } catch {
      // Ignore audio errors
    }
  }, []);

  // Load mechanical keycap sounds
  useEffect(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    audioRef.current.ctx = ctx;
    const controller = new AbortController();

    const unlock = () => {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);

    Promise.all(
      ['press', 'release'].map(async (kind) => {
        const res = await fetch(`/assets/keycap-sounds/${kind}.mp3`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        if (!controller.signal.aborted) {
          audioRef.current[kind] = buf;
        }
      })
    ).catch(() => {});

    return () => {
      controller.abort();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      audioRef.current = { ctx: null, press: null, release: null };
      ctx.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!portalTarget) return;
    const canvas = canvasRef.current;
    const layer = layerRef.current;
    if (!canvas || !layer) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onFallback?.();
      return;
    }

    const scene = new THREE.Scene();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;
    renderer.setSize(width, height, false);

    const FOV = 36;
    const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 120);
    const baseCamPos = new THREE.Vector3(-8.6, 9.2, 8.8);
    const lookTarget = new THREE.Vector3(0, 0.45, 0);
    camera.position.copy(baseCamPos);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    // Extract camera basis vectors for exact screen-space positioning
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);
    const camDist = baseCamPos.distanceTo(lookTarget);
    const fovRad = (FOV * Math.PI) / 180;

    // Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(-6, 10, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 35;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffb36b, 1.05);
    rimLight.position.set(7, 6, -6);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe0e7ff, 0.75);
    fillLight.position.set(6, 5, 7);
    scene.add(fillLight);

    // Choreographed outer group (handles screen placement + scale)
    const choreoGroup = new THREE.Group();
    scene.add(choreoGroup);

    // Inner rotation group (handles 3D spin / tilt around geometry center)
    const boardGroup = new THREE.Group();
    boardGroup.rotation.y = 0.06;
    choreoGroup.add(boardGroup);

    const rows = Math.ceil(skills.length / COLS);
    const outerX = 3.67448 + ((COLS - 6) * PITCH) / 2;
    const outerZ = 2.57744 + ((rows - 4) * PITCH) / 2;
    const span = outerX + outerZ;
    const fit = Math.min(1.18, (3.67448 + 2.57744) / Math.max(0.01, span));
    const keyboardCenterY = (KEY_Y + 0.13103) / 2;

    // Centered layout container matching Naresh Khatri's keyboard proportions
    const layoutGroup = new THREE.Group();
    layoutGroup.position.set(0, -keyboardCenterY * fit, 0);
    layoutGroup.scale.setScalar(fit);
    boardGroup.add(layoutGroup);

    // Beveled rounded key-well chassis + recessed switch plate
    const keysW = (COLS - 1) * PITCH + 1;
    const keysD = (rows - 1) * PITCH + 1;
    const { caseGeo, plateGeo } = createKeyWellGeometries(outerX, outerZ, keysW, keysD);
    const caseMat = new THREE.MeshStandardMaterial({
      color: '#171819',
      roughness: 0.64,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const caseMesh = new THREE.Mesh(caseGeo, caseMat);
    caseMesh.castShadow = true;
    caseMesh.receiveShadow = true;
    layoutGroup.add(caseMesh);

    const plateMat = new THREE.MeshStandardMaterial({
      color: '#101213',
      roughness: 0.82,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.receiveShadow = true;
    layoutGroup.add(plateMesh);

    // Floating 3D Skill Title + Description attached above-left edge of keyboard (Skills mode)
    const labelCache = new Map();
    const defaultLabelTex = buildSkillLabelTexture(
      'Explore my skills',
      'Hover, tap, or press a key',
      '#FF923E'
    );
    labelCache.set('__default__', defaultLabelTex);
    skills.forEach((s) => {
      labelCache.set(
        s.name,
        buildSkillLabelTexture(s.label, s.shortDescription, s.keyboardColor || s.color)
      );
    });

    const labelMat = new THREE.MeshBasicMaterial({
      map: defaultLabelTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.77), labelMat);
    labelMesh.position.set(-outerX + PITCH * 0.45 + 2.85, 1.24, -outerZ - 0.92);
    labelMesh.rotation.x = -Math.PI / 2;
    labelMesh.visible = false;
    labelMesh.renderOrder = 3;
    layoutGroup.add(labelMesh);
    let shownLabelKey = '__default__';

    // Key tracking state
    const keyEntries = [];
    const hitMeshes = [];
    const textureLoader = new THREE.TextureLoader();

    const loader = new GLTFLoader();
    let disposed = false;

    loader.load(
      '/assets/keyboard/keycaps.glb',
      (gltf) => {
        if (disposed) return;

        let templateGeo = null;
        gltf.scene.traverse((child) => {
          if (child.isMesh && !templateGeo) {
            templateGeo = child.geometry;
          }
        });

        if (!templateGeo) {
          onFallback?.();
          return;
        }

        const logoGeo = new THREE.PlaneGeometry(0.52, 0.52);

        skills.forEach((skill, index) => {
          const col = index % COLS;
          const row = Math.floor(index / COLS);
          const x = (col - (COLS - 1) / 2) * PITCH;
          const z = (row - (rows - 1) / 2) * PITCH;

          const slot = new THREE.Group();
          slot.position.set(x, KEY_Y, z);
          layoutGroup.add(slot);

          const keyColor = new THREE.Color(skill.keyboardColor || skill.color || '#3b82f6');
          const keyMat = new THREE.MeshPhysicalMaterial({
            color: keyColor,
            roughness: 0.34,
            metalness: 0.04,
            clearcoat: 0.12,
            clearcoatRoughness: 0.38,
            emissive: keyColor,
            emissiveIntensity: 0,
          });

          const keyMesh = new THREE.Mesh(templateGeo, keyMat);
          keyMesh.castShadow = true;
          keyMesh.receiveShadow = true;
          keyMesh.userData.skillIndex = index;
          slot.add(keyMesh);
          hitMeshes.push(keyMesh);

          const logoMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            depthWrite: false,
            opacity: 0.96,
          });
          const logoMesh = new THREE.Mesh(logoGeo, logoMat);
          logoMesh.position.set(0, LOGO_Y, 0);
          logoMesh.rotation.x = -Math.PI / 2;
          logoMesh.renderOrder = 2;
          keyMesh.add(logoMesh);

          if (skill.icon) {
            textureLoader.load(
              skill.icon,
              (tex) => {
                if (disposed) return;
                tex.colorSpace = THREE.SRGBColorSpace;
                logoMat.map = tex;
                logoMat.needsUpdate = true;
              },
              undefined,
              () => {}
            );
          }

          keyEntries.push({
            skill,
            keyMesh,
            keyMat,
            pressedByHover: false,
            pressedByClick: false,
            pressedByKey: false,
            currentY: 0,
            currentGlow: 0,
          });
        });
      },
      undefined,
      () => {
        if (!disposed) onFallback?.();
      }
    );

    // Pointer & Keyboard interaction (active in Skills mode)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    const targetParallax = { x: 0, y: 0 };
    let currentHoverIdx = -1;
    let currentSectionMode = 'hidden';

    const getEntryState = (entry) =>
      entry.pressedByHover || entry.pressedByClick || entry.pressedByKey;

    const syncActiveSkill = () => {
      const active = keyEntries.find((e) => getEntryState(e));
      activeCallbackRef.current?.(active ? active.skill : null);
    };

    const setHoverIndex = (nextIdx) => {
      if (nextIdx === currentHoverIdx) return;
      if (currentHoverIdx !== -1 && keyEntries[currentHoverIdx]) {
        keyEntries[currentHoverIdx].pressedByHover = false;
        playSound(false);
      }
      currentHoverIdx = nextIdx;
      if (currentHoverIdx !== -1 && keyEntries[currentHoverIdx]) {
        keyEntries[currentHoverIdx].pressedByHover = true;
        playSound(true);
      }
      const anchorEl = document.getElementById('nk-keyboard-anchor');
      if (anchorEl) {
        anchorEl.style.cursor = currentHoverIdx !== -1 ? 'pointer' : 'default';
      }
      syncActiveSkill();
    };

    const onWindowPointerMove = (e) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const nx = (e.clientX / vw) * 2 - 1;
      const ny = -(e.clientY / vh) * 2 + 1;
      pointer.set(nx, ny);
      targetParallax.x = nx * 0.35;
      targetParallax.y = ny * 0.25;

      if (currentSectionMode !== 'skills' || hitMeshes.length === 0) {
        if (currentHoverIdx !== -1) setHoverIndex(-1);
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const hitIdx = hits.length > 0 ? hits[0].object.userData.skillIndex : -1;
      setHoverIndex(hitIdx);
    };

    const onWindowPointerDown = (e) => {
      if (currentSectionMode !== 'skills' || hitMeshes.length === 0) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, [role="button"]')) {
        return;
      }
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      pointer.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.skillIndex;
        const entry = keyEntries[idx];
        if (entry) {
          entry.pressedByClick = true;
          playSound(true);
          syncActiveSkill();
          setTimeout(() => {
            entry.pressedByClick = false;
            playSound(false);
            syncActiveSkill();
          }, 220);
        }
      }
    };

    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey) return;
      const entry = keyEntries.find((k) => k.skill.shortcut === e.code);
      if (entry && !entry.pressedByKey) {
        entry.pressedByKey = true;
        playSound(true);
        syncActiveSkill();
      }
    };

    const onKeyUp = (e) => {
      const entry = keyEntries.find((k) => k.skill.shortcut === e.code);
      if (entry && entry.pressedByKey) {
        entry.pressedByKey = false;
        playSound(false);
        syncActiveSkill();
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerdown', onWindowPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const handleResize = () => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', handleResize);

    // Smooth choreographed state
    let rafId = 0;
    const clock = new THREE.Clock();
    const smoothPos = new THREE.Vector3(0, 0, 0);
    let smoothScale = 0.01;
    let smoothOpacity = 0;
    let smoothRotX = 0;
    let smoothRotY = 0.06;
    let smoothRotZ = 0;
    let contactSpinYaw = 0;

    // Reusable vector
    const tmpOffset = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const smooth = 1 - Math.exp(-9 * dt);
      const keySmooth = 1 - Math.exp(-16 * dt);

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const isMobile = vw < 820;

      const visH = 2 * camDist * Math.tan(fovRad / 2);
      const worldPerPx = visH / vh;

      const journeyEl = document.getElementById('nk-journey');
      const anchorEl = document.getElementById('nk-keyboard-anchor');
      const headerEl = document.getElementById('work-header-container');
      const projectsEl = document.getElementById('nk-projects');
      const contactEl = document.getElementById('contact-section');

      const journeyRect = journeyEl?.getBoundingClientRect();
      const anchorRect = anchorEl?.getBoundingClientRect();
      const headerRect = headerEl?.getBoundingClientRect();
      const projectsRect = projectsEl?.getBoundingClientRect();
      const contactRect = contactEl?.getBoundingClientRect();

      const isModalOpen = document.body?.dataset?.nkModalOpen === 'true';
      const inJourney = Boolean(journeyRect && journeyRect.bottom > vh * 0.20);

      let mode = 'hidden';
      if (!hiddenRef.current && !isModalOpen && !inJourney && anchorRect && anchorRect.height > 20) {
        if (contactRect && contactRect.top <= vh * 0.62) {
          mode = 'contact';
        } else if (anchorRect.bottom <= vh * 0.25 && projectsRect && projectsRect.bottom > 40) {
          mode = headerRect && headerRect.bottom > vh * 0.30 ? 'portfolio-header' : 'projects';
        } else if (anchorRect.top <= vh * 0.92 && anchorRect.bottom > vh * 0.25) {
          mode = 'skills';
        }
      }

      if (mode !== currentSectionMode) {
        currentSectionMode = mode;
        if (mode !== 'skills' && currentHoverIdx !== -1) {
          setHoverIndex(-1);
        }
        // Reset contact spin smoothly from current yaw when entering contact
        if (mode === 'contact') {
          contactSpinYaw = smoothRotY;
        }
      }

      // Compute target screen center (pxX, pxY), scale, rotation & opacity
      let targetPxX = vw / 2;
      let targetPxY = vh / 2;
      let targetScale = 0.7;
      let targetOpacity = 0;
      let targetRotX = 0;
      let targetRotY = 0.06;
      let targetRotZ = 0;

      if (mode === 'skills' && anchorRect) {
        targetPxX = anchorRect.left + anchorRect.width * 0.52;
        targetPxY = anchorRect.top + anchorRect.height * 0.56;
        const stageScale = Math.min(anchorRect.width / 760, anchorRect.height / 440);
        targetScale = Math.max(0.46, Math.min(0.92, stageScale * 0.84));
        targetOpacity = 1;
        targetRotX = 0;
        targetRotY = 0.06;
        targetRotZ = 0;
      } else if (mode === 'portfolio-header' && headerRect) {
        // Fill the clean open space on the right beside "Some things I've worked on"
        targetPxX = isMobile ? vw * 0.80 : vw * 0.75;
        targetPxY = isMobile
          ? Math.max(vh * 0.14, Math.min(vh * 0.34, headerRect.top + headerRect.height * 0.5))
          : Math.max(vh * 0.22, Math.min(vh * 0.64, headerRect.top + headerRect.height * 0.56));
        targetScale = isMobile ? 0.28 : 0.58;
        targetOpacity = 0.98;
        targetRotX = 0.16 + Math.sin(t * 1.1) * 0.06;
        targetRotY = 0.32 + Math.sin(t * 0.7) * 0.18;
        targetRotZ = -0.08 + Math.cos(t * 0.9) * 0.04;
      } else if (mode === 'projects' && projectsRect) {
        // Travel smoothly down along the outer right margin (or compact corner on mobile) so cards stay unobstructed
        const total = Math.max(1, projectsRect.height);
        const progress = Math.min(1, Math.max(0, -projectsRect.top / total));

        targetPxX = isMobile ? vw * 0.87 : vw - Math.min(108, vw * 0.082);
        targetPxY = isMobile ? vh * 0.12 : vh * (0.28 + progress * 0.46);
        targetScale = isMobile ? 0.16 : 0.34;
        targetOpacity = isMobile ? 0.72 : 0.90;
        // Graceful 3D flip/rotation while traveling down with scroll
        targetRotX = 0.22 + Math.sin(t * 1.1) * 0.08;
        targetRotY = 0.45 + progress * Math.PI * 1.35 + Math.sin(t * 0.7) * 0.15;
        targetRotZ = -0.12 + Math.cos(t * 0.9) * 0.05;
      } else if (mode === 'contact' && contactRect) {
        // Frame in the open header area above the Contact form on mobile, or beside form on desktop
        contactSpinYaw += dt * 0.56;
        if (isMobile) {
          targetPxX = vw * 0.82;
          targetPxY = Math.max(vh * 0.12, contactRect.top + 38);
          targetScale = 0.24;
          targetOpacity = 0.94;
        } else {
          targetPxX = vw * 0.82;
          targetPxY = vh * 0.36;
          targetScale = Math.min(0.62, Math.max(0.48, vw / 2280));
          targetOpacity = 1;
        }
        targetRotX = 0.20 + Math.sin(t * 0.85) * 0.11;
        targetRotY = contactSpinYaw;
        targetRotZ = Math.cos(t * 0.7) * 0.06;
      }

      // Convert screen coordinates to world position along camera plane
      const dxPx = targetPxX - vw / 2;
      const dyPx = -(targetPxY - vh / 2);
      tmpOffset
        .set(0, 0, 0)
        .addScaledVector(camRight, dxPx * worldPerPx)
        .addScaledVector(camUp, dyPx * worldPerPx);

      // Snap position immediately on first reveal from hidden
      if (smoothOpacity < 0.02 && targetOpacity > 0.5 && mode === 'skills') {
        smoothPos.copy(tmpOffset);
      } else {
        smoothPos.lerp(tmpOffset, smooth);
      }

      smoothScale += (targetScale - smoothScale) * smooth;
      smoothOpacity += (targetOpacity - smoothOpacity) * smooth;

      if (mode === 'contact') {
        smoothRotY = targetRotY;
      } else {
        smoothRotY += (targetRotY - smoothRotY) * smooth;
      }
      smoothRotX += (targetRotX - smoothRotX) * smooth;
      smoothRotZ += (targetRotZ - smoothRotZ) * smooth;

      layer.style.opacity = String(smoothOpacity);
      layer.style.visibility = smoothOpacity > 0.01 ? 'visible' : 'hidden';

      choreoGroup.position.copy(smoothPos);
      choreoGroup.position.y += Math.sin(t * 1.4) * 0.04;
      choreoGroup.scale.setScalar(smoothScale);

      boardGroup.rotation.set(smoothRotX, smoothRotY, smoothRotZ);

      // Subtle camera parallax
      camera.position.x +=
        (baseCamPos.x + targetParallax.x - camera.position.x) * (1 - Math.exp(-5 * dt));
      camera.position.y +=
        (baseCamPos.y + targetParallax.y - camera.position.y) * (1 - Math.exp(-5 * dt));
      camera.lookAt(lookTarget);

      // Update 3D floating skill label visibility & active texture (Skills mode only)
      labelMesh.visible = mode === 'skills';
      const activeEntry =
        keyEntries.find(
          (e) =>
            e.pressedByHover ||
            e.pressedByClick ||
            e.pressedByKey ||
            externalActiveRef.current?.name === e.skill.name
        ) || null;
      const nextLabelKey = activeEntry ? activeEntry.skill.name : '__default__';
      if (nextLabelKey !== shownLabelKey) {
        shownLabelKey = nextLabelKey;
        const tex = labelCache.get(nextLabelKey) || defaultLabelTex;
        if (tex) {
          labelMat.map = tex;
          labelMat.needsUpdate = true;
        }
      }

      // Animate keycap presses + ambient wave in Portfolio/Projects/Contact
      const ambientIdx =
        mode === 'portfolio-header' || mode === 'projects' || mode === 'contact'
          ? Math.floor((t * 3.5) % Math.max(1, keyEntries.length))
          : -1;

      for (let i = 0; i < keyEntries.length; i++) {
        const entry = keyEntries[i];
        const isAmbientWave =
          ambientIdx !== -1 && (i === ambientIdx || i === (ambientIdx + 7) % keyEntries.length);

        const isPressed =
          entry.pressedByHover ||
          entry.pressedByClick ||
          entry.pressedByKey ||
          externalActiveRef.current?.name === entry.skill.name ||
          isAmbientWave;

        const targetY = isPressed ? -PRESS_DEPTH : 0;
        const targetGlow = isPressed ? 0.65 : 0;

        entry.currentY += (targetY - entry.currentY) * keySmooth;
        entry.currentGlow += (targetGlow - entry.currentGlow) * keySmooth;

        entry.keyMesh.position.y = entry.currentY;
        entry.keyMat.emissiveIntensity = entry.currentGlow;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerdown', onWindowPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', handleResize);
      caseGeo.dispose();
      plateGeo.dispose();
      caseMat.dispose();
      plateMat.dispose();
      labelMat.dispose();
      labelCache.forEach((tex) => tex?.dispose());
      renderer.dispose();
    };
  }, [portalTarget, skills, onFallback, playSound]);

  if (!portalTarget) return null;

  return createPortal(
    <div ref={layerRef} className="nk-floating-keyboard-layer" aria-hidden="true">
      <canvas ref={canvasRef} className="nk-floating-keyboard-canvas" />
    </div>,
    portalTarget
  );
}
