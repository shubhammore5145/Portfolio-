import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JOURNEY_ROOMS, JOURNEY_INTRO } from './journeyData';

const ROOM_SPAN = 16;
const TOTAL_DISTANCE = ROOM_SPAN * (JOURNEY_ROOMS.length - 1);

function shadeHex(hex, delta) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, delta);
  return `#${c.getHexString()}`;
}

function createFloorTileTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural stone/terrazzo grain
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const r = (i % 3) + 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
    ctx.fillRect(x, y, r, r);
  }

  // Clean architectural tile grout lines (2x2 large slabs)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.09)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2, 2, 508, 508);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWallPlasterTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical gallery paneling & plaster variance
  for (let i = 0; i < 1100; i += 1) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.025)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.045)';
  ctx.lineWidth = 2;
  for (let gx = 128; gx < 512; gx += 128) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

function paintPlaqueTexture({ step, year, title, accentColor, textColor, plaqueBg }) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = plaqueBg || 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 936, 216, 24);
  ctx.fill();

  ctx.fillStyle = accentColor || '#FF923E';
  ctx.beginPath();
  ctx.roundRect(38, 44, 10, 152, 5);
  ctx.fill();

  ctx.font = '700 32px Poppins, Arial, sans-serif';
  ctx.fillStyle = accentColor || '#FF923E';
  ctx.fillText(`CHAPTER ${step}  •  ${year}  •  CLICK FOR MORE`, 72, 76);

  ctx.font = '600 40px Poppins, Arial, sans-serif';
  ctx.fillStyle = textColor || '#091434';
  const words = (title || '').split(/\s+/);
  const lines = [];
  for (const w of words) {
    if (!lines.length || `${lines[lines.length - 1]} ${w}`.length > 34) {
      lines.push(w);
    } else {
      lines[lines.length - 1] += ` ${w}`;
    }
  }
  lines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, 72, 134 + i * 52);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function paintArchBannerTexture(room) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = room.plaqueBg || 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath();
  ctx.roundRect(40, 20, 944, 140, 70);
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = room.accentColor || '#FF923E';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 42px Poppins, Arial, sans-serif';
  ctx.fillStyle = room.textColor || '#091434';
  ctx.fillText(`${room.step}  •  ${room.badge.toUpperCase()}  (${room.year})`, 512, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export default function Journey3D() {
  const trackRef = useRef(null);
  const stickyRef = useRef(null);
  const canvasRef = useRef(null);
  const bottomHudRef = useRef(null);
  const activeRoomIdxRef = useRef(0);
  const selectedMetaRef = useRef(null);
  const openedAtRef = useRef(0);
  const allFramesRef = useRef([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedFrame, setSelectedFrame] = useState(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const openWallInspection = (meta) => {
    openedAtRef.current = performance.now();
    selectedMetaRef.current = meta;
    setSelectedFrame(meta);
  };

  const closeWallInspection = () => {
    selectedMetaRef.current = null;
    setSelectedFrame(null);
  };

  const stepWallInspection = (delta) => {
    const list = allFramesRef.current;
    if (!list.length || !selectedMetaRef.current) return;
    const curIdx = list.findIndex((m) => m.key === selectedMetaRef.current.key);
    const nextIdx = (curIdx + delta + list.length) % list.length;
    openWallInspection(list[nextIdx]);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && selectedMetaRef.current) {
        closeWallInspection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const trackEl = trackRef.current;
    const stickyEl = stickyRef.current;
    const canvasEl = canvasRef.current;
    if (!trackEl || !stickyEl || !canvasEl) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(stickyEl.clientWidth || 1000, stickyEl.clientHeight || 560, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(JOURNEY_ROOMS[0].wallColor);
    scene.fog = new THREE.Fog(JOURNEY_ROOMS[0].wallColor, 20, 48);

    const camera = new THREE.PerspectiveCamera(
      48,
      (stickyEl.clientWidth || 1000) / (stickyEl.clientHeight || 560),
      0.1,
      95
    );

    // Warm museum daylight + ceiling skylight bounce + directional shadows
    const hemiLight = new THREE.HemisphereLight('#fffdf9', '#94a3b8', 1.28);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#fff5e6', 1.45);
    dirLight.position.set(5, 11, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 45;
    dirLight.shadow.camera.left = -10;
    dirLight.shadow.camera.right = 10;
    dirLight.shadow.camera.top = 10;
    dirLight.shadow.camera.bottom = -10;
    scene.add(dirLight);

    const roomLight = new THREE.PointLight('#ffe8cc', 1.75, 24, 1.35);
    scene.add(roomLight);

    const boyFillLight = new THREE.PointLight('#fff7eb', 0.95, 11, 1.4);
    scene.add(boyFillLight);

    const textureLoader = new THREE.TextureLoader();
    const disposables = [];
    const clickableMeshes = [];
    const frameEntries = [];
    allFramesRef.current = [];

    // Shared gallery architectural geometries
    const floorGeo = new THREE.PlaneGeometry(9.0, ROOM_SPAN);
    const ceilingGeo = new THREE.PlaneGeometry(9.0, ROOM_SPAN);
    const skylightFrameGeo = new THREE.BoxGeometry(3.8, 0.14, 5.8);
    const skylightGlowGeo = new THREE.PlaneGeometry(3.4, 5.4);
    const runnerGeo = new THREE.PlaneGeometry(2.7, ROOM_SPAN);
    const runnerTrimGeo = new THREE.PlaneGeometry(0.09, ROOM_SPAN);
    const sideWallGeo = new THREE.PlaneGeometry(ROOM_SPAN, 6.8);
    const wainscotGeo = new THREE.BoxGeometry(0.08, 0.56, ROOM_SPAN);
    const dadoRailGeo = new THREE.BoxGeometry(0.14, 0.08, ROOM_SPAN);
    const crownMoldingGeo = new THREE.BoxGeometry(0.16, 0.18, ROOM_SPAN);
    const baseboardGeo = new THREE.BoxGeometry(0.15, 0.24, ROOM_SPAN);
    const pillarGeo = new THREE.BoxGeometry(0.95, 6.8, 0.95);
    const lintelGeo = new THREE.BoxGeometry(8.8, 1.4, 0.95);
    const archStripGeo = new THREE.BoxGeometry(0.1, 5.4, 1.02);
    const bannerGeo = new THREE.PlaneGeometry(5.4, 0.94);

    // Gallery frame + picture lamp geometries
    const frameOuterGeo = new THREE.BoxGeometry(3.08, 2.04, 0.14);
    const frameInnerTrimGeo = new THREE.BoxGeometry(2.86, 1.82, 0.148);
    const frameMatGeo = new THREE.PlaneGeometry(2.78, 1.74);
    const photoPlaneGeo = new THREE.PlaneGeometry(2.68, 1.64);
    const plaqueGeo = new THREE.PlaneGeometry(2.98, 0.74);
    const lampArmGeo = new THREE.BoxGeometry(0.1, 0.08, 0.42);
    const lampHoodGeo = new THREE.BoxGeometry(1.18, 0.11, 0.2);
    const lampGlowGeo = new THREE.PlaneGeometry(1.08, 0.12);

    // Gallery planter props
    const potGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.56, 16);
    const soilGeo = new THREE.CircleGeometry(0.29, 16);
    const leafGeo = new THREE.SphereGeometry(0.24, 10, 10);

    disposables.push(
      floorGeo,
      ceilingGeo,
      skylightFrameGeo,
      skylightGlowGeo,
      runnerGeo,
      runnerTrimGeo,
      sideWallGeo,
      wainscotGeo,
      dadoRailGeo,
      crownMoldingGeo,
      baseboardGeo,
      pillarGeo,
      lintelGeo,
      archStripGeo,
      bannerGeo,
      frameOuterGeo,
      frameInnerTrimGeo,
      frameMatGeo,
      photoPlaneGeo,
      plaqueGeo,
      lampArmGeo,
      lampHoodGeo,
      lampGlowGeo,
      potGeo,
      soilGeo,
      leafGeo
    );

    const frameOuterMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.32,
      metalness: 0.35,
    });
    const frameGoldMat = new THREE.MeshStandardMaterial({
      color: '#d4a359',
      roughness: 0.35,
      metalness: 0.65,
    });
    const frameInnerMat = new THREE.MeshBasicMaterial({
      color: '#faf8f4',
    });
    const brassLampMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.3,
      metalness: 0.72,
    });
    const lampGlowMat = new THREE.MeshBasicMaterial({
      color: '#fff4d4',
    });
    const skylightGlowMat = new THREE.MeshBasicMaterial({
      color: '#fffdf7',
    });
    const potMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });
    const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2f2f', roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#2f6f4e', roughness: 0.72 });

    disposables.push(
      frameOuterMat,
      frameGoldMat,
      frameInnerMat,
      brassLampMat,
      lampGlowMat,
      skylightGlowMat,
      potMat,
      soilMat,
      foliageMat
    );

    const addPlanter = (parent, x, z) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.y = 0.28;
      pot.castShadow = true;
      pot.receiveShadow = true;
      g.add(pot);

      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.y = 0.565;
      g.add(soil);

      const leafOffsets = [
        [0, 0.85, 0, 1.15],
        [-0.18, 0.72, 0.14, 0.85],
        [0.19, 0.74, -0.12, 0.85],
        [0.02, 0.7, -0.2, 0.78],
      ];
      leafOffsets.forEach(([lx, ly, lz, sc]) => {
        const l = new THREE.Mesh(leafGeo, foliageMat);
        l.position.set(lx, ly, lz);
        l.scale.set(sc, sc * 1.2, sc);
        l.castShadow = true;
        g.add(l);
      });
      parent.add(g);
    };

    const buildFramedWallDisplay = (room, roomIdx, roomZ, frameData, sideSign, zOffset) => {
      const displayGroup = new THREE.Group();
      const wallX = sideSign * 3.72;
      displayGroup.position.set(wallX, 2.68, zOffset);
      const rotY = sideSign === -1 ? Math.PI / 2 - 0.30 : -Math.PI / 2 + 0.30;
      displayGroup.rotation.y = rotY;

      const frameMeta = {
        key: `${room.id}-${sideSign === -1 ? 'left' : 'right'}`,
        roomIdx,
        sideSign,
        wallX,
        worldZ: roomZ + zOffset,
        rotY,
        room,
        frame: frameData,
      };
      allFramesRef.current.push(frameMeta);

      const outerFrame = new THREE.Mesh(frameOuterGeo, frameOuterMat);
      outerFrame.castShadow = true;
      outerFrame.userData.frameMeta = frameMeta;
      displayGroup.add(outerFrame);
      clickableMeshes.push(outerFrame);

      const goldBevel = new THREE.Mesh(frameInnerTrimGeo, frameGoldMat);
      goldBevel.userData.frameMeta = frameMeta;
      displayGroup.add(goldBevel);
      clickableMeshes.push(goldBevel);

      const whiteMat = new THREE.Mesh(frameMatGeo, frameInnerMat);
      whiteMat.position.z = 0.077;
      whiteMat.userData.frameMeta = frameMeta;
      displayGroup.add(whiteMat);
      clickableMeshes.push(whiteMat);

      const photoMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      disposables.push(photoMat);
      const photoMesh = new THREE.Mesh(photoPlaneGeo, photoMat);
      photoMesh.position.z = 0.084;
      photoMesh.userData.frameMeta = frameMeta;
      displayGroup.add(photoMesh);
      clickableMeshes.push(photoMesh);

      textureLoader.load(
        frameData.image,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          const imgW = tex.image?.width || 1;
          const imgH = tex.image?.height || 1;
          const imgAspect = imgW / imgH;
          const maxW = 2.68;
          const maxH = 1.64;
          const frameAspect = maxW / maxH;
          if (imgAspect < frameAspect) {
            const fitPhotoW = Math.max(1.25, maxH * imgAspect);
            const frameScaleX = (fitPhotoW + 0.24) / 3.08;
            outerFrame.scale.x = frameScaleX;
            goldBevel.scale.x = (fitPhotoW + 0.12) / 2.86;
            whiteMat.scale.x = (fitPhotoW + 0.08) / 2.78;
            photoMesh.scale.set(fitPhotoW / maxW, 1, 1);
            hood.scale.x = Math.max(0.55, frameScaleX);
            glowStrip.scale.x = Math.max(0.55, frameScaleX);
          } else {
            const fitH = maxW / imgAspect;
            photoMesh.scale.set(1, fitH / maxH, 1);
          }
          photoMat.map = tex;
          photoMat.needsUpdate = true;
          disposables.push(tex);
        },
        undefined,
        () => {}
      );

      // Gallery overhead picture spotlight fixture
      const arm = new THREE.Mesh(lampArmGeo, brassLampMat);
      arm.position.set(0, 1.24, 0.14);
      displayGroup.add(arm);

      const hood = new THREE.Mesh(lampHoodGeo, brassLampMat);
      hood.position.set(0, 1.22, 0.36);
      hood.rotation.x = 0.25;
      displayGroup.add(hood);

      const glowStrip = new THREE.Mesh(lampGlowGeo, lampGlowMat);
      glowStrip.position.set(0, 1.16, 0.35);
      glowStrip.rotation.x = Math.PI / 2 + 0.25;
      displayGroup.add(glowStrip);

      const plaqueTex = paintPlaqueTexture({
        step: room.step,
        year: room.year,
        title: frameData.caption,
        accentColor: room.accentColor,
        textColor: room.textColor,
        plaqueBg: room.plaqueBg,
      });
      if (plaqueTex) {
        const plaqueMat = new THREE.MeshBasicMaterial({
          map: plaqueTex,
          transparent: true,
        });
        disposables.push(plaqueTex, plaqueMat);
        const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
        plaqueMesh.position.set(0, -1.40, 0.08);
        plaqueMesh.userData.frameMeta = frameMeta;
        displayGroup.add(plaqueMesh);
        clickableMeshes.push(plaqueMesh);
      }

      frameEntries.push({ group: displayGroup, meta: frameMeta, scale: 1 });
      return displayGroup;
    };

    // Build all 6 realistic architectural gallery rooms
    JOURNEY_ROOMS.forEach((room, idx) => {
      const roomZ = -idx * ROOM_SPAN;
      const roomGroup = new THREE.Group();
      roomGroup.position.set(0, 0, roomZ);
      scene.add(roomGroup);

      const floorTex = createFloorTileTexture(room.floorColor);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex || null,
        color: floorTex ? '#ffffff' : room.floorColor,
        roughness: 0.36,
        metalness: 0.08,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0, -2);
      floorMesh.receiveShadow = true;
      roomGroup.add(floorMesh);

      // Gallery ceiling & luminous skylight coffer
      const ceilingMat = new THREE.MeshStandardMaterial({
        color: shadeHex(room.wallColor, 0.03),
        roughness: 0.9,
      });
      const ceilingMesh = new THREE.Mesh(ceilingGeo, ceilingMat);
      ceilingMesh.rotation.x = Math.PI / 2;
      ceilingMesh.position.set(0, 6.75, -2);
      roomGroup.add(ceilingMesh);

      const skyFrame = new THREE.Mesh(skylightFrameGeo, brassLampMat);
      skyFrame.position.set(0, 6.68, -2);
      roomGroup.add(skyFrame);

      const skyGlow = new THREE.Mesh(skylightGlowGeo, skylightGlowMat);
      skyGlow.rotation.x = Math.PI / 2;
      skyGlow.position.set(0, 6.6, -2);
      roomGroup.add(skyGlow);

      // Woven runner + accent trim
      const runnerMat = new THREE.MeshStandardMaterial({
        color: room.wallColor,
        roughness: 0.94,
      });
      const runner = new THREE.Mesh(runnerGeo, runnerMat);
      runner.rotation.x = -Math.PI / 2;
      runner.position.set(0, 0.012, -2);
      runner.receiveShadow = true;
      roomGroup.add(runner);

      const trimMat = new THREE.MeshBasicMaterial({ color: room.accentColor });
      for (const sx of [-1.36, 1.36]) {
        const trim = new THREE.Mesh(runnerTrimGeo, trimMat);
        trim.rotation.x = -Math.PI / 2;
        trim.position.set(sx, 0.016, -2);
        roomGroup.add(trim);
      }

      const wallTex = createWallPlasterTexture(room.wallColor);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex || null,
        color: wallTex ? '#ffffff' : room.wallColor,
        roughness: 0.86,
        metalness: 0.04,
      });
      const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
      leftWall.position.set(-4.05, 3.4, -2);
      leftWall.rotation.y = Math.PI / 2;
      leftWall.receiveShadow = true;
      roomGroup.add(leftWall);

      const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
      rightWall.position.set(4.05, 3.4, -2);
      rightWall.rotation.y = -Math.PI / 2;
      rightWall.receiveShadow = true;
      roomGroup.add(rightWall);

      // Lower wainscoting dado paneling + dado rail + crown molding
      const wainscotMat = new THREE.MeshStandardMaterial({
        color: shadeHex(room.wallColor, -0.05),
        roughness: 0.72,
      });
      const baseMat = new THREE.MeshStandardMaterial({
        color: room.runnerColor,
        roughness: 0.55,
      });
      for (const sx of [-3.99, 3.99]) {
        const wain = new THREE.Mesh(wainscotGeo, wainscotMat);
        wain.position.set(sx, 0.28, -2);
        wain.receiveShadow = true;
        roomGroup.add(wain);

        const rail = new THREE.Mesh(dadoRailGeo, baseMat);
        rail.position.set(sx, 0.58, -2);
        roomGroup.add(rail);

        const crown = new THREE.Mesh(crownMoldingGeo, wainscotMat);
        crown.position.set(sx, 6.62, -2);
        roomGroup.add(crown);

        const base = new THREE.Mesh(baseboardGeo, baseMat);
        base.position.set(sx, 0.12, -2);
        roomGroup.add(base);
      }

      // Alternating gallery planters along side walls for depth & realism
      if (idx % 2 === 0) {
        addPlanter(roomGroup, -3.28, -0.5);
        addPlanter(roomGroup, 3.28, -1.5);
      } else {
        addPlanter(roomGroup, 3.28, -0.5);
      }

      const portalZ = -ROOM_SPAN / 2 - 2;
      for (const px of [-3.55, 3.55]) {
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(px, 3.4, portalZ);
        pillar.castShadow = true;
        roomGroup.add(pillar);

        const glow = new THREE.Mesh(archStripGeo, trimMat);
        glow.position.set(px > 0 ? px - 0.24 : px + 0.24, 2.7, portalZ + 0.05);
        roomGroup.add(glow);
      }

      const lintel = new THREE.Mesh(lintelGeo, wallMat);
      lintel.position.set(0, 6.1, portalZ);
      roomGroup.add(lintel);

      const bannerTex = paintArchBannerTexture(room);
      if (bannerTex) {
        const bannerMat = new THREE.MeshBasicMaterial({
          map: bannerTex,
          transparent: true,
        });
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.set(0, 4.85, portalZ + 0.35);
        roomGroup.add(banner);
        disposables.push(bannerTex, bannerMat);
      }

      roomGroup.add(buildFramedWallDisplay(room, idx, roomZ, room.leftFrame, -1, -4.2));
      roomGroup.add(buildFramedWallDisplay(room, idx, roomZ, room.rightFrame, 1, -5.6));

      disposables.push(
        floorTex,
        wallTex,
        floorMat,
        ceilingMat,
        runnerMat,
        trimMat,
        wallMat,
        wainscotMat,
        baseMat
      );
    });

    // End wall closing off the final room gracefully
    const endWallMat = new THREE.MeshStandardMaterial({
      color: JOURNEY_ROOMS[JOURNEY_ROOMS.length - 1].wallColor,
      roughness: 0.85,
    });
    const endWall = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 6.8), endWallMat);
    endWall.position.set(0, 3.4, -TOTAL_DISTANCE - 9.8);
    scene.add(endWall);
    disposables.push(endWall.geometry, endWallMat);

    // Subtle floor landing pad at corridor entry
    const entryPadGeo = new THREE.RingGeometry(0.58, 0.86, 36);
    const entryPadMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const entryPad = new THREE.Mesh(entryPadGeo, entryPadMat);
    entryPad.rotation.x = -Math.PI / 2;
    entryPad.position.set(0, 0.024, 0);
    scene.add(entryPad);
    disposables.push(entryPadGeo, entryPadMat);

    // 3D Boy Character (/models/character/model.glb)
    const boyRoot = new THREE.Group();
    boyRoot.position.set(0, 0, 0);
    scene.add(boyRoot);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 24),
      new THREE.MeshBasicMaterial({
        color: '#091434',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.022, 0);
    boyRoot.add(shadowDisc);
    disposables.push(shadowDisc.geometry, shadowDisc.material);

    let disposed = false;
    const bones = {
      hips: null,
      spine: null,
      head: null,
      leftUpLeg: null,
      leftLeg: null,
      leftFoot: null,
      rightUpLeg: null,
      rightLeg: null,
      rightFoot: null,
      leftArm: null,
      leftForeArm: null,
      leftHand: null,
      rightArm: null,
      rightForeArm: null,
      rightHand: null,
    };
    const baseQuat = {};
    const boneAxes = {};
    const tmpParentWorldQuat = new THREE.Quaternion();
    const tmpDeltaQuat = new THREE.Quaternion();

    const loadTex = (url, flipY = true) => {
      const tex = textureLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = flipY;
      disposables.push(tex);
      return tex;
    };

    const shirtMat = new THREE.MeshMatcapMaterial({ matcap: loadTex('/textures/matcaps/shirt.jpg') });
    const skinMat = new THREE.MeshMatcapMaterial({ matcap: loadTex('/textures/matcaps/skin.jpg') });
    const pantsMat = new THREE.MeshMatcapMaterial({ matcap: loadTex('/textures/matcaps/pants.jpg') });
    const whiteMat = new THREE.MeshMatcapMaterial({ matcap: loadTex('/textures/matcaps/white.jpg') });
    const headMat = new THREE.MeshBasicMaterial({
      map: loadTex('/models/character/head-baked.jpg', false),
    });

    const faceTexDefault = loadTex('/models/character/faces/smile/0.png', true);
    const faceTexBlink = loadTex('/models/character/faces/blink-1.png', true);
    const faceTexHappy = loadTex('/models/character/faces/smile/2.png', true);
    const faceMat = new THREE.MeshBasicMaterial({
      map: faceTexDefault,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    disposables.push(shirtMat, skinMat, pantsMat, whiteMat, headMat, faceMat);

    const meshMaterialMap = {
      'arm-right': skinMat,
      'arm-left': skinMat,
      'leg-right': skinMat,
      'leg-left': skinMat,
      throat: skinMat,
      'shoe-right': shirtMat,
      'shoe-left': shirtMat,
      'pants-bottom-right': shirtMat,
      'pants-bottom-left': shirtMat,
      chest: shirtMat,
      'shoulder-right': shirtMat,
      'shoulder-left': shirtMat,
      'shoe-white-right': whiteMat,
      'shoe-white-left': whiteMat,
      'sock-right': whiteMat,
      'sock-left': whiteMat,
      'pants-right': pantsMat,
      'pants-left': pantsMat,
      head: headMat,
      face: faceMat,
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      '/models/character/model.glb',
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        model.rotation.y = 0;

        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = false;
            child.frustumCulled = false;
            if (child.name === 'face') {
              child.renderOrder = 5;
            }
            if (meshMaterialMap[child.name]) {
              child.material = meshMaterialMap[child.name];
            }
          }

          if (child.name === 'hipsBone') bones.hips = child;
          else if (child.name === 'spineBone') bones.spine = child;
          else if (child.name === 'headBone') bones.head = child;
          else if (child.name === 'leftUpLegBone') bones.leftUpLeg = child;
          else if (child.name === 'leftLegBone') bones.leftLeg = child;
          else if (child.name === 'leftFootBone') bones.leftFoot = child;
          else if (child.name === 'rightUpLegBone') bones.rightUpLeg = child;
          else if (child.name === 'rightLegBone') bones.rightLeg = child;
          else if (child.name === 'rightFootBone') bones.rightFoot = child;
          else if (child.name === 'leftArmBone') bones.leftArm = child;
          else if (child.name === 'leftForeArmBone') bones.leftForeArm = child;
          else if (child.name === 'leftHandBone') bones.leftHand = child;
          else if (child.name === 'rightarmBone') bones.rightArm = child;
          else if (child.name === 'rightForearmBone') bones.rightForeArm = child;
          else if (child.name === 'rightHandBone') bones.rightHand = child;
        });

        boyRoot.add(model);
        boyRoot.updateMatrixWorld(true);

        const alignLimb = (bone, childBone, targetWorld) => {
          if (!bone || !childBone || !bone.parent) return;
          const p0 = new THREE.Vector3();
          const p1 = new THREE.Vector3();
          bone.getWorldPosition(p0);
          childBone.getWorldPosition(p1);
          const dirWorld = p1.sub(p0).normalize();
          bone.parent.getWorldQuaternion(tmpParentWorldQuat);
          const invParent = tmpParentWorldQuat.clone().invert();
          const dirLocal = dirWorld.applyQuaternion(invParent).normalize();
          const targetLocal = targetWorld.clone().applyQuaternion(invParent).normalize();
          const alignQuat = new THREE.Quaternion().setFromUnitVectors(dirLocal, targetLocal);
          bone.quaternion.premultiply(alignQuat);
          bone.updateMatrixWorld(true);
        };

        alignLimb(bones.leftUpLeg, bones.leftLeg, new THREE.Vector3(-0.065, -1, 0).normalize());
        alignLimb(bones.rightUpLeg, bones.rightLeg, new THREE.Vector3(0.065, -1, 0).normalize());
        alignLimb(bones.leftLeg, bones.leftFoot, new THREE.Vector3(0, -1, 0));
        alignLimb(bones.rightLeg, bones.rightFoot, new THREE.Vector3(0, -1, 0));

        const relaxArm = (armBone, foreArmBone, handBone) => {
          if (!armBone || !foreArmBone) return;
          const pArm = new THREE.Vector3();
          armBone.getWorldPosition(pArm);
          const sideSign = pArm.x >= 0 ? 1 : -1;
          alignLimb(
            armBone,
            foreArmBone,
            new THREE.Vector3(sideSign * 0.08, -0.995, 0.02).normalize()
          );
          if (handBone) {
            alignLimb(
              foreArmBone,
              handBone,
              new THREE.Vector3(sideSign * 0.03, -0.985, -0.15).normalize()
            );
          }
        };
        relaxArm(bones.leftArm, bones.leftForeArm, bones.leftHand);
        relaxArm(bones.rightArm, bones.rightForeArm, bones.rightHand);

        if (bones.head && bones.head.parent) {
          bones.head.parent.getWorldQuaternion(tmpParentWorldQuat);
          const invParent = tmpParentWorldQuat.clone().invert();
          const headPitchAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(invParent).normalize();
          bones.head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(headPitchAxis, 0.52));
          bones.head.updateMatrixWorld(true);
        }

        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawHeight = Math.max(0.01, rawBox.max.y - rawBox.min.y);
        const fitScale = 2.1 / rawHeight;
        model.scale.setScalar(fitScale);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        model.position.y -= scaledBox.min.y;
        model.updateMatrixWorld(true);

        Object.entries(bones).forEach(([key, bone]) => {
          if (!bone || !bone.parent) return;
          baseQuat[key] = bone.quaternion.clone();
          bone.parent.getWorldQuaternion(tmpParentWorldQuat);
          tmpParentWorldQuat.invert();
          const pitchAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(tmpParentWorldQuat).normalize();
          const yawAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(tmpParentWorldQuat).normalize();
          boneAxes[key] = { pitch: pitchAxis, yaw: yawAxis };
        });
      },
      undefined,
      () => {
        if (!disposed) setWebglFailed(true);
      }
    );

    // Raycaster for hovering & clicking any wall photo to look at it & open detailed story
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let hoveredKey = null;
    let pointerDownPos = null;
    let lastInspectTrackTop = null;

    const getHitMeta = (clientX, clientY) => {
      const rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      return hits.length > 0 ? hits[0].object.userData.frameMeta || null : null;
    };

    const handlePointerMove = (e) => {
      const meta = getHitMeta(e.clientX, e.clientY);
      hoveredKey = meta ? meta.key : null;
      canvasEl.style.cursor = meta ? 'pointer' : 'default';
    };

    const handlePointerDown = (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e) => {
      if (!pointerDownPos) return;
      const distSq =
        (e.clientX - pointerDownPos.x) ** 2 + (e.clientY - pointerDownPos.y) ** 2;
      pointerDownPos = null;
      if (distSq > 64) return;
      const meta = getHitMeta(e.clientX, e.clientY);
      if (meta) {
        lastInspectTrackTop = trackEl.getBoundingClientRect().top;
        openWallInspection(meta);
      } else if (selectedMetaRef.current) {
        closeWallInspection();
      }
    };

    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!stickyEl || disposed) return;
      const w = stickyEl.clientWidth || 1000;
      const h = stickyEl.clientHeight || 560;
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      camera.fov = aspect < 0.85 ? 64 : aspect < 1.38 ? 55 : 48;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', handleResize);
    const syncScrollTimer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 180);

    let rafId = 0;
    const clock = new THREE.Clock();
    let smoothProgress = 0;
    let prevProgress = 0;
    let walkPhase = 0;
    let walkIntensity = 0;
    let currentFaceMode = 'default';

    const cA = new THREE.Color();
    const cB = new THREE.Color();
    const roomColors = JOURNEY_ROOMS.map((r) => new THREE.Color(r.wallColor));
    const accentColors = JOURNEY_ROOMS.map((r) => new THREE.Color(r.accentColor));

    const camPosCurrent = new THREE.Vector3(0.24, 2.15, 6.9);
    const camLookCurrent = new THREE.Vector3(0, 1.1, -5.2);
    const targetCamPos = new THREE.Vector3();
    const targetCamLook = new THREE.Vector3();
    let cameraInitialized = false;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;

      const trackRect = trackEl.getBoundingClientRect();
      const stageH = stickyEl.clientHeight || vh;
      const maxShift = Math.max(1, trackRect.height - stageH);
      const shift = Math.min(maxShift, Math.max(0, -trackRect.top));

      stickyEl.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;

      if (bottomHudRef.current) {
        const extraBottom = trackRect.top > 0 ? Math.min(220, trackRect.top + 10) : 0;
        bottomHudRef.current.style.bottom = `${14 + extraBottom}px`;
      }

      // Close wall photo inspection only after 800ms grace period & deliberate user scroll
      if (
        selectedMetaRef.current &&
        performance.now() - openedAtRef.current > 800 &&
        lastInspectTrackTop !== null &&
        Math.abs(trackRect.top - lastInspectTrackTop) > 130
      ) {
        closeWallInspection();
      }

      const rawProgress = shift / maxShift;
      const smooth = 1 - Math.exp(-8.5 * dt);
      prevProgress = smoothProgress;
      smoothProgress += (rawProgress - smoothProgress) * smooth;

      const roomFloat = smoothProgress * (JOURNEY_ROOMS.length - 1);
      const nextRoomIdx = Math.min(
        JOURNEY_ROOMS.length - 1,
        Math.max(0, Math.round(roomFloat))
      );
      if (nextRoomIdx !== activeRoomIdxRef.current) {
        activeRoomIdxRef.current = nextRoomIdx;
        setActiveIdx(nextRoomIdx);
      }

      if (trackRect.bottom < -120 || trackRect.top > vh + 120) {
        return;
      }

      // Smooth frame hover feedback
      frameEntries.forEach((entry) => {
        const isHot =
          hoveredKey === entry.meta.key || selectedMetaRef.current?.key === entry.meta.key;
        const targetSc = isHot ? 1.032 : 1.0;
        entry.scale += (targetSc - entry.scale) * (1 - Math.exp(-10 * dt));
        entry.group.scale.setScalar(entry.scale);
      });

      const i0 = Math.min(JOURNEY_ROOMS.length - 1, Math.floor(roomFloat));
      const i1 = Math.min(JOURNEY_ROOMS.length - 1, i0 + 1);
      const alpha = roomFloat - i0;

      cA.copy(roomColors[i0]).lerp(roomColors[i1], alpha);
      scene.background.copy(cA);
      scene.fog.color.copy(cA);

      cB.copy(accentColors[i0]).lerp(accentColors[i1], alpha);
      roomLight.color.copy(cB);

      const isNarrow = vw < 680;
      const labDropX = isNarrow ? 0 : 0.95;
      entryPad.position.x = labDropX;
      const emergeT = Math.min(1, smoothProgress / 0.05);
      const easeEmerge = emergeT * emergeT * (3 - 2 * emergeT);
      const emergeDropY = (1 - easeEmerge) * 0.24;
      const boyX = labDropX * (1 - easeEmerge);

      entryPadMat.opacity = Math.max(0, (1 - smoothProgress * 14) * 0.38);
      entryPad.visible = smoothProgress < 0.08;

      const blinkCycle = t % 3.6;
      const desiredFace =
        blinkCycle > 3.45
          ? 'blink'
          : activeRoomIdxRef.current === JOURNEY_ROOMS.length - 1
            ? 'happy'
            : 'default';
      if (desiredFace !== currentFaceMode) {
        currentFaceMode = desiredFace;
        faceMat.map =
          desiredFace === 'blink'
            ? faceTexBlink
            : desiredFace === 'happy'
              ? faceTexHappy
              : faceTexDefault;
        faceMat.needsUpdate = true;
      }

      // Realistic biomechanical walk cycle with grounded feet, hip sway, spine lean, & ankle roll
      const boyZ = -smoothProgress * TOTAL_DISTANCE;
      const velocity = (smoothProgress - prevProgress) / Math.max(0.001, dt);
      const targetWalk = Math.min(1, Math.abs(velocity) * 8.5);
      const walkLerp = targetWalk > walkIntensity ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-5.0 * dt);
      walkIntensity += (targetWalk - walkIntensity) * walkLerp;

      if (walkIntensity > 0.015) {
        walkPhase += dt * (6.2 + walkIntensity * 7.8) * (velocity >= -0.0005 ? 1 : -1);
      }

      const stride = Math.sin(walkPhase) * walkIntensity;
      const kneeBend = Math.max(0, -Math.cos(walkPhase)) * walkIntensity;
      const oppKneeBend = Math.max(0, Math.cos(walkPhase)) * walkIntensity;
      // Subtle grounded double-step bob (~2.8cm max) + slight idle breathing
      const strideBob = Math.max(0, -Math.cos(walkPhase * 2)) * 0.028 * walkIntensity;

      boyRoot.position.set(boyX, emergeDropY + strideBob, boyZ);
      shadowDisc.position.y = 0.022 - emergeDropY - strideBob;
      shadowDisc.scale.setScalar((1 - Math.abs(stride) * 0.08) * (0.78 + 0.22 * easeEmerge));
      boyRoot.rotation.y = (1 - easeEmerge) * -0.18 + Math.sin(smoothProgress * Math.PI * 4) * 0.08;

      const applyBoneOffset = (key, axisType, angle) => {
        const bone = bones[key];
        const axes = boneAxes[key];
        const rest = baseQuat[key];
        if (!bone || !axes || !rest) return;
        bone.quaternion.copy(rest);
        if (Math.abs(angle) > 0.0001) {
          tmpDeltaQuat.setFromAxisAngle(axes[axisType], angle);
          bone.quaternion.premultiply(tmpDeltaQuat);
        }
      };

      const applyBoneTwoAxes = (key, aType, aAng, bType, bAng) => {
        const bone = bones[key];
        const axes = boneAxes[key];
        const rest = baseQuat[key];
        if (!bone || !axes || !rest) return;
        bone.quaternion.copy(rest);
        if (Math.abs(aAng) > 0.0001) {
          tmpDeltaQuat.setFromAxisAngle(axes[aType], aAng);
          bone.quaternion.premultiply(tmpDeltaQuat);
        }
        if (Math.abs(bAng) > 0.0001) {
          tmpDeltaQuat.setFromAxisAngle(axes[bType], bAng);
          bone.quaternion.premultiply(tmpDeltaQuat);
        }
      };

      applyBoneOffset('hips', 'yaw', Math.sin(walkPhase) * 0.055 * walkIntensity);
      applyBoneTwoAxes(
        'spine',
        'pitch',
        -0.055 * walkIntensity + Math.sin(t * 2.1) * 0.014,
        'yaw',
        -Math.sin(walkPhase) * 0.042 * walkIntensity
      );
      applyBoneOffset('leftUpLeg', 'pitch', stride * 0.42);
      applyBoneOffset('rightUpLeg', 'pitch', -stride * 0.42);
      applyBoneOffset('leftLeg', 'pitch', -kneeBend * 0.46);
      applyBoneOffset('rightLeg', 'pitch', -oppKneeBend * 0.46);
      applyBoneOffset('leftFoot', 'pitch', stride * 0.18);
      applyBoneOffset('rightFoot', 'pitch', -stride * 0.18);
      applyBoneOffset('leftArm', 'pitch', -stride * 0.30);
      applyBoneOffset('rightArm', 'pitch', stride * 0.30);
      applyBoneOffset('leftForeArm', 'pitch', Math.max(0, -stride) * 0.24);
      applyBoneOffset('rightForeArm', 'pitch', Math.max(0, stride) * 0.24);

      const inspected = selectedMetaRef.current;
      const headTurn = inspected
        ? -inspected.sideSign * 0.48
        : Math.sin(smoothProgress * Math.PI * 6) * 0.15;
      applyBoneOffset('head', 'yaw', headTurn);

      const aspect = (stickyEl.clientWidth || vw) / Math.max(1, stickyEl.clientHeight || vh);
      if (inspected) {
        // Pan camera directly toward the clicked wall frame so it feels like turning & looking right at it
        const normalX = Math.sin(inspected.rotY);
        const normalZ = Math.cos(inspected.rotY);
        const standDist = aspect < 0.85 ? 4.35 : aspect < 1.38 ? 3.8 : 3.35;
        targetCamPos.set(
          inspected.wallX + normalX * standDist,
          aspect < 0.85 ? 2.15 : 2.38,
          inspected.worldZ + normalZ * standDist
        );
        // Slightly nudge lookAt downward on portrait mobile so inspection card below leaves whole frame clear
        targetCamLook.set(
          inspected.wallX,
          aspect < 0.85 ? 1.95 : 2.28,
          inspected.worldZ
        );
      } else {
        const camX = aspect < 1.25 ? 0.08 : 0.24 + Math.sin(smoothProgress * Math.PI * 2) * 0.16;
        const camY = aspect < 1.0 ? 2.35 : 2.15;
        const camZ = boyZ + (aspect < 0.85 ? 8.6 : aspect < 1.38 ? 7.5 : 6.9);
        targetCamPos.set(camX, camY, camZ);
        targetCamLook.set(0, 1.1, boyZ - 5.2);
      }

      if (!cameraInitialized) {
        camPosCurrent.copy(targetCamPos);
        camLookCurrent.copy(targetCamLook);
        cameraInitialized = true;
      } else {
        const camSmooth = 1 - Math.exp(-7.5 * dt);
        camPosCurrent.lerp(targetCamPos, camSmooth);
        camLookCurrent.lerp(targetCamLook, camSmooth);
      }

      camera.position.copy(camPosCurrent);
      camera.lookAt(camLookCurrent);

      const focusZ = inspected ? inspected.worldZ : boyZ;
      dirLight.position.set(camPosCurrent.x + 3, 9, focusZ + 6);
      dirLight.target.position.set(0, 1.5, focusZ - 2);
      roomLight.position.set(0, 4.5, focusZ - 1.5);
      boyFillLight.position.set(boyX + 0.45, 2.95, boyZ + 2.5);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      clearTimeout(syncScrollTimer);
      cancelAnimationFrame(rafId);
      canvasEl.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('resize', handleResize);
      disposables.forEach((d) => d?.dispose?.());
      renderer.dispose();
    };
  }, []);

  const currentRoom = JOURNEY_ROOMS[activeIdx] || JOURNEY_ROOMS[0];

  return (
    <div className="nk-journey-section" id="nk-journey">
      {webglFailed ? (
        <div className="nk-journey-fallback-grid">
          {JOURNEY_ROOMS.map((room) => (
            <article key={room.id} className="nk-journey-fallback-card">
              <div className="nk-journey-fallback-imgs">
                <img src={room.leftFrame.image} alt={room.leftFrame.caption} loading="lazy" />
                <img src={room.rightFrame.image} alt={room.rightFrame.caption} loading="lazy" />
              </div>
              <span className="nk-journey-pill">
                {room.step} • {room.year}
              </span>
              <h3>{room.title}</h3>
              <p className="nk-journey-sub">{room.subtitle}</p>
              <p className="nk-journey-desc">{room.description}</p>
            </article>
          ))}
        </div>
      ) : (
        <div ref={trackRef} className="nk-journey-track">
          <div ref={stickyRef} className="nk-journey-sticky-stage">
            <canvas ref={canvasRef} className="nk-journey-canvas" />

            {/* Subtle Click-to-Inspect Hint */}
            {!selectedFrame && (
              <div className="nk-journey-hint-pill">
                Click any wall photo to look closer
              </div>
            )}

            {/* Wall Photo Inspection Drawer (Zoomed onto clicked wall photo) */}
            {selectedFrame && (
              <div className="nk-journey-inspect-backdrop">
                <div className="nk-journey-inspect-card" role="dialog" aria-label={selectedFrame.frame.caption}>
                  <div className="nk-inspect-header">
                    <span className="nk-journey-badge">
                      {selectedFrame.room.step} • {selectedFrame.room.year}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => stepWallInspection(-1)}
                        className="nk-inspect-close"
                        title="Previous Photo"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => stepWallInspection(1)}
                        className="nk-inspect-close"
                        title="Next Photo"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        onClick={closeWallInspection}
                        className="nk-inspect-close"
                      >
                        Back to Walk ✕
                      </button>
                    </div>
                  </div>
                  <h4 className="nk-inspect-title">
                    {selectedFrame.frame.detailTitle || selectedFrame.frame.caption}
                  </h4>
                  <p className="nk-inspect-caption">{selectedFrame.frame.caption}</p>
                  <p className="nk-inspect-story">
                    {selectedFrame.frame.detailStory || selectedFrame.room.description}
                  </p>
                  {selectedFrame.frame.highlights?.length > 0 && (
                    <div className="nk-inspect-tags">
                      {selectedFrame.frame.highlights.map((tag) => (
                        <span key={tag} className="nk-inspect-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Compact Bottom Chapter Card (hidden while inspecting a wall frame) */}
            {!selectedFrame && (
              <div ref={bottomHudRef} className="nk-journey-hud-bottom">
                <div className="nk-journey-card-meta">
                  <span className="nk-journey-badge">
                    {currentRoom.step} / 0{JOURNEY_ROOMS.length} • {currentRoom.badge} • {currentRoom.year}
                  </span>
                  <span className="nk-journey-scroll-cue">
                    {activeIdx < JOURNEY_ROOMS.length - 1
                      ? 'Scroll to walk forward →'
                      : 'Keep scrolling for Skills ↓'}
                  </span>
                </div>
                <p className="nk-journey-tagline-inline">{JOURNEY_INTRO.tagline}</p>
                <h3 className="nk-journey-card-title">{currentRoom.title}</h3>
                <p className="nk-journey-card-subtitle">{currentRoom.subtitle}</p>
                <p className="nk-journey-card-desc">{currentRoom.description}</p>
                {currentRoom.philosophy && (
                  <blockquote className="nk-journey-philosophy">
                    <strong>{JOURNEY_INTRO.philosophyTitle}:</strong> {currentRoom.philosophy}
                  </blockquote>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
