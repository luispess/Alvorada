import {useEffect, useRef} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {HouseId} from '../lib/validation';
import {soundEngine} from '../game/audio';
import {
  AnimatedRef,
  buildCharacterRig,
  buildFurnitureMesh,
  CharacterRig,
} from '../game/builders';
import {CATALOG_ITEMS, ROOMS} from '../game/data';
import {
  createBannerTexture,
  createFloorTexture,
  createWallTexture,
  createWindowTexture,
} from '../game/textures';
import {
  AvatarLook,
  NpcConfig,
  PlacedItem,
  ProjectedLabel,
  RoomId,
  RoomPortal,
  RoomProp,
} from '../game/types';

export interface Hogwarts3DCanvasProps {
  roomId: RoomId;
  house: HouseId;
  playerName: string;
  avatarLook: AvatarLook;
  placedItems: PlacedItem[];
  editMode: boolean;
  selectedInstanceId: string | null;
  onSelectInstance: (instanceId: string | null) => void;
  onMovePlacedItem: (instanceId: string, x: number, z: number) => void;
  onPortalClick: (portal: RoomPortal) => void;
  onNpcClick: (npc: NpcConfig) => void;
  onPropClick: (prop: RoomProp) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
}

// Reusable module-scope math helpers (zero GC in render loop)
const _projVec = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        });
      } else if (mat) {
        if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}

export function Hogwarts3DCanvas({
  roomId,
  house,
  playerName,
  avatarLook,
  placedItems,
  editMode,
  selectedInstanceId,
  onSelectInstance,
  onMovePlacedItem,
  onPortalClick,
  onNpcClick,
  onPropClick,
  onLabelsUpdate,
}: Hogwarts3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Latest callbacks & reactive props mirrored in refs so WebGL context never tears down
  const callbacksRef = useRef({
    onSelectInstance,
    onMovePlacedItem,
    onPortalClick,
    onNpcClick,
    onPropClick,
    onLabelsUpdate,
    playerName,
    editMode,
    selectedInstanceId,
  });
  callbacksRef.current = {
    onSelectInstance,
    onMovePlacedItem,
    onPortalClick,
    onNpcClick,
    onPropClick,
    onLabelsUpdate,
    playerName,
    editMode,
    selectedInstanceId,
  };

  const sceneStateRef = useRef<{
    rebuildRoom?: (id: RoomId, houseId: HouseId, placed: PlacedItem[]) => void;
    rebuildPlayer?: (look: AvatarLook, houseId: HouseId) => void;
    updateSelectionRing?: (instanceId: string | null, show: boolean) => void;
  }>({});

  const currentPropsRef = useRef({roomId, house, avatarLook, placedItems});
  currentPropsRef.current = {roomId, house, avatarLook, placedItems};

  // Update room when roomId, house, or placedItems change
  useEffect(() => {
    sceneStateRef.current.rebuildRoom?.(roomId, house, placedItems);
  }, [roomId, house, placedItems]);

  // Update player 3D avatar when look or house changes
  useEffect(() => {
    sceneStateRef.current.rebuildPlayer?.(avatarLook, house);
  }, [avatarLook, house]);

  // Update selection ring in room editor
  useEffect(() => {
    sceneStateRef.current.updateSelectionRing?.(selectedInstanceId, editMode);
  }, [selectedInstanceId, editMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E1530');
    scene.fog = new THREE.Fog('#0E1530', 26, 56);

    // Panoramic Nano Banana starry night sky background
    const skyLoader = new THREE.TextureLoader();
    skyLoader.load('/src/assets/images/hogwarts_night_sky_1797737803101.jpg', (skyTex) => {
      skyTex.colorSpace = THREE.SRGBColorSpace;
      scene.background = skyTex;
    });

    // Studio reflection environment (critical for metallic brass, armor & potions)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Orthographic isometric diorama camera optimized for horizontal landscape
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    const frustumSize = 10.6;
    const camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.1,
      100,
    );
    camera.position.set(14.5, 12.2, 14.5);
    camera.lookAt(0, 0.75, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.target.set(0, 0.75, 0);
    controls.minZoom = 0.72;
    controls.maxZoom = 1.95;
    // Clamp orbit so the two Habbo cutaway walls always frame cleanly
    controls.minPolarAngle = Math.PI * 0.24;
    controls.maxPolarAngle = Math.PI * 0.42;
    controls.minAzimuthAngle = Math.PI * 0.08;
    controls.maxAzimuthAngle = Math.PI * 0.42;
    controls.update();

    // Balanced warm/cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight('#9AB2EE', '#312636', 0.96);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFE4B5', 1.55);
    keyLight.position.set(10, 18, 9);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#80A4F0', 0.68);
    rimLight.position.set(-10, 8, -10);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight('#FFB359', 2.0, 18, 1.35);
    warmFill.position.set(0, 3.8, 0);
    scene.add(warmFill);

    // Starfield backdrop points
    const starGeo = new THREE.BufferGeometry();
    const starCount = 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 18 + Math.random() * 14;
      starPositions[i * 3] = Math.cos(ang) * rad;
      starPositions[i * 3 + 1] = -4 + Math.random() * 18;
      starPositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xe6e9ff,
        size: 0.14,
        transparent: true,
        opacity: 0.58,
      }),
    );
    scene.add(starPoints);

    // Root groups
    const roomGroup = new THREE.Group();
    scene.add(roomGroup);

    const playerGroup = new THREE.Group();
    scene.add(playerGroup);

    // Target walk marker ring
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.39, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe5b95c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.y = 0.03;
    scene.add(targetRing);

    // Selection ring for room editor
    const selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0x4de68b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.position.y = 0.04;
    selectRing.visible = false;
    scene.add(selectRing);

    // Runtime mutable entities
    let animatedRefs: AnimatedRef[] = [];
    let npcEntries: {config: NpcConfig; rig: CharacterRig; hitBox: THREE.Mesh}[] = [];
    let portalEntries: {portal: RoomPortal; hitBox: THREE.Mesh; glowMesh: THREE.Mesh}[] = [];
    let actionPropEntries: {prop: RoomProp; mesh: THREE.Group; hitBox: THREE.Mesh}[] = [];
    let placedMeshMap = new Map<string, THREE.Group>();
    let placedHitBoxes: THREE.Mesh[] = [];
    let floorMesh: THREE.Mesh | null = null;
    let obstacles: {x: number; z: number; r: number}[] = [];
    let currentRoomDef = ROOMS[currentPropsRef.current.roomId];
    let lastRoomId: RoomId | null = null;

    let playerRig: CharacterRig = buildCharacterRig(
      currentPropsRef.current.avatarLook,
      currentPropsRef.current.house,
    );
    playerGroup.add(playerRig.group);

    const playerPos = new THREE.Vector3(currentRoomDef.spawn.x, 0, currentRoomDef.spawn.z);
    const playerTarget = new THREE.Vector3(playerPos.x, 0, playerPos.z);
    let playerFacing = 0;
    let walkTime = 0;
    let ringAlpha = 0;
    let lastStepAt = 0;

    const rebuildPlayer = (look: AvatarLook, houseId: HouseId) => {
      disposeObjectTree(playerRig.group);
      playerGroup.remove(playerRig.group);
      playerRig = buildCharacterRig(look, houseId);
      playerGroup.add(playerRig.group);
    };

    const updateSelectionRing = (instanceId: string | null, show: boolean) => {
      if (!show || !instanceId) {
        selectRing.visible = false;
        return;
      }
      const mesh = placedMeshMap.get(instanceId);
      if (mesh) {
        selectRing.position.set(mesh.position.x, 0.04, mesh.position.z);
        selectRing.visible = true;
      } else {
        selectRing.visible = false;
      }
    };

    const rebuildRoom = (id: RoomId, houseId: HouseId, placed: PlacedItem[]) => {
      const def = ROOMS[id];
      const changedRoom = lastRoomId !== id;
      currentRoomDef = def;
      lastRoomId = id;

      disposeObjectTree(roomGroup);
      roomGroup.clear();

      animatedRefs = [];
      npcEntries = [];
      portalEntries = [];
      actionPropEntries = [];
      placedMeshMap = new Map();
      placedHitBoxes = [];
      obstacles = [];
      floorMesh = null;

      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.set(def.bgHex);
      }

      const w = def.width;
      const d = def.depth;

      // Floor slab (beveled cutaway Habbo diorama base)
      const floorTex = createFloorTexture(
        def.floorStyle,
        Math.max(2, Math.round(w / 2.2)),
        Math.max(2, Math.round(d / 2.2)),
        maxAnisotropy,
      );
      const slabGeo = new THREE.BoxGeometry(w, 0.42, d);
      const floorTint =
        def.floorStyle === 'dark_wood'
          ? 0xba9478
          : def.floorStyle === 'stone'
            ? 0xbcb7c4
            : 0xffffff;
      const topMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        color: floorTint,
        roughness: def.floorStyle === 'grass' ? 0.92 : def.floorStyle === 'wood' ? 0.62 : 0.78,
        metalness: def.floorStyle === 'dungeon' ? 0.1 : 0.04,
      });
      const sideColor =
        def.floorStyle === 'wood' || def.floorStyle === 'dark_wood'
          ? '#3F2817'
          : def.floorStyle === 'dungeon'
            ? '#2E2D38'
            : def.floorStyle === 'grass'
              ? '#4D3824'
              : '#594C3C';
      const sideMat = new THREE.MeshStandardMaterial({color: sideColor, roughness: 0.92});
      const slab = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
      slab.position.y = -0.21;
      slab.receiveShadow = true;
      roomGroup.add(slab);

      // Dedicated invisible floor plane for smooth raycasting
      floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({visible: false}),
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = 0.01;
      roomGroup.add(floorMesh);

      // Extended natural perimeter for outdoor Quidditch pitch
      if (def.isOutdoor) {
        const meadow = new THREE.Mesh(
          new THREE.CircleGeometry(28, 36),
          new THREE.MeshStandardMaterial({color: '#203F29', roughness: 0.98}),
        );
        meadow.rotation.x = -Math.PI / 2;
        meadow.position.y = -0.45;
        roomGroup.add(meadow);

        // White pitch markings
        const lineMat = new THREE.MeshBasicMaterial({
          color: 0xe6efe6,
          transparent: true,
          opacity: 0.65,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const centerRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.66, 32), lineMat);
        centerRing.rotation.x = -Math.PI / 2;
        centerRing.position.y = 0.02;
        roomGroup.add(centerRing);

        // Stylized distant pine trees around outer meadow
        const trunkMat = new THREE.MeshStandardMaterial({color: '#4A3122', roughness: 0.95});
        const foliageMat = new THREE.MeshStandardMaterial({color: '#1E4C2F', roughness: 0.9});
        for (let i = 0; i < 16; i += 1) {
          const ang = (i / 16) * Math.PI * 2;
          const dist = 10.2 + (i % 3) * 1.4;
          const tx = Math.cos(ang) * dist;
          const tz = Math.sin(ang) * dist;
          if (tz > 4 && Math.abs(tx) < 5) continue;
          const tree = new THREE.Group();
          const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 6), trunkMat);
          tr.position.y = 0.5;
          tree.add(tr);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.3, 7), foliageMat);
          cone.position.y = 1.8;
          tree.add(cone);
          tree.position.set(tx, -0.42, tz);
          const sc = 0.85 + (i % 4) * 0.14;
          tree.scale.setScalar(sc);
          roomGroup.add(tree);
        }
      }

      // Interior back & left diorama walls
      if (!def.isOutdoor && def.wallStyle !== 'open') {
        const wallThick = 0.28;
        const backTex = createWallTexture(
          def.wallStyle,
          houseId,
          Math.max(2, Math.round(w / 2.6)),
          maxAnisotropy,
        );
        const leftTex = createWallTexture(
          def.wallStyle,
          houseId,
          Math.max(2, Math.round(d / 2.6)),
          maxAnisotropy,
        );
        const wallSideMat = new THREE.MeshStandardMaterial({color: '#322B35', roughness: 0.9});
        const backMat = new THREE.MeshStandardMaterial({map: backTex, roughness: 0.86});
        const leftMat = new THREE.MeshStandardMaterial({map: leftTex, roughness: 0.86});

        const backWall = new THREE.Mesh(
          new THREE.BoxGeometry(w + wallThick, def.wallHeight, wallThick),
          [wallSideMat, wallSideMat, wallSideMat, wallSideMat, backMat, wallSideMat],
        );
        backWall.position.set(-wallThick / 2, def.wallHeight / 2 - 0.1, -d / 2 - wallThick / 2);
        backWall.receiveShadow = true;
        roomGroup.add(backWall);

        const leftWall = new THREE.Mesh(
          new THREE.BoxGeometry(wallThick, def.wallHeight, d),
          [leftMat, wallSideMat, wallSideMat, wallSideMat, wallSideMat, wallSideMat],
        );
        leftWall.position.set(-w / 2 - wallThick / 2, def.wallHeight / 2 - 0.1, 0);
        leftWall.receiveShadow = true;
        roomGroup.add(leftWall);

        // Windows
        for (const win of def.windows) {
          const wTex = createWindowTexture(Boolean(win.stained), maxAnisotropy);
          const wMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1.15, 1.72),
            new THREE.MeshBasicMaterial({map: wTex, transparent: true}),
          );
          if (win.wall === 'back') {
            wMesh.position.set(win.offset, 1.95, -d / 2 + 0.025);
          } else {
            wMesh.position.set(-w / 2 + 0.025, 1.95, win.offset);
            wMesh.rotation.y = Math.PI / 2;
          }
          roomGroup.add(wMesh);
        }

        // Banners (dynamically colored for Sala Comunal)
        for (const banner of def.banners) {
          const bHouse = def.useHouseTheme ? houseId : banner.house;
          const bTex = createBannerTexture(bHouse, maxAnisotropy);
          const bMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.76, 1.24),
            new THREE.MeshBasicMaterial({map: bTex, transparent: true}),
          );
          if (banner.wall === 'back') {
            bMesh.position.set(banner.offset, 2.05, -d / 2 + 0.04);
          } else {
            bMesh.position.set(-w / 2 + 0.04, 2.05, banner.offset);
            bMesh.rotation.y = Math.PI / 2;
          }
          roomGroup.add(bMesh);
        }
      }

      // Built-in room props
      for (const prop of def.props) {
        const mesh = buildFurnitureMesh(prop.kind, maxAnisotropy, animatedRefs, prop.color);
        mesh.position.set(prop.x, 0, prop.z);
        mesh.rotation.y = ((prop.rot ?? 0) * Math.PI) / 2;
        roomGroup.add(mesh);

        if (prop.solid) {
          obstacles.push({x: prop.x, z: prop.z, r: prop.radius ?? 0.65});
        }

        if (prop.action) {
          const hitBox = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 2.1, 1.5),
            new THREE.MeshBasicMaterial({visible: false}),
          );
          hitBox.position.set(prop.x, 1.0, prop.z);
          hitBox.userData = {hitType: 'prop', prop};
          roomGroup.add(hitBox);
          actionPropEntries.push({prop, mesh, hitBox});
        }
      }

      // Custom player-placed furniture inside Sala Comunal
      if (id === 'sala_comunal') {
        for (const item of placed) {
          const cat = CATALOG_ITEMS.find((c) => c.id === item.itemId);
          if (!cat) continue;
          const mesh = buildFurnitureMesh(cat.kind, maxAnisotropy, animatedRefs, cat.color);
          mesh.position.set(item.x, 0, item.z);
          mesh.rotation.y = (item.rot * Math.PI) / 2;
          roomGroup.add(mesh);
          placedMeshMap.set(item.instanceId, mesh);

          if (cat.solid) {
            obstacles.push({x: item.x, z: item.z, r: cat.kind === 'bed' ? 0.95 : 0.58});
          }

          const hitBox = new THREE.Mesh(
            new THREE.BoxGeometry(cat.kind === 'rug' ? 2.4 : 1.15, cat.kind === 'rug' ? 0.25 : 1.4, cat.kind === 'rug' ? 1.8 : 1.15),
            new THREE.MeshBasicMaterial({visible: false}),
          );
          hitBox.position.set(item.x, cat.kind === 'rug' ? 0.14 : 0.7, item.z);
          hitBox.userData = {hitType: 'placed', instanceId: item.instanceId};
          roomGroup.add(hitBox);
          placedHitBoxes.push(hitBox);
        }
      }

      // Portals & Floo Pads
      for (const portal of def.portals) {
        const padMat = new THREE.MeshStandardMaterial({
          color: portal.color,
          emissive: portal.color,
          emissiveIntensity: portal.isFloo ? 0.72 : 0.36,
          roughness: 0.35,
          transparent: true,
          opacity: portal.isFloo ? 0.78 : 0.62,
        });
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 1.25), padMat);
        pad.position.set(portal.x, 0.03, portal.z);
        roomGroup.add(pad);

        const border = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.68, 4),
          new THREE.MeshBasicMaterial({
            color: portal.isFloo ? 0x7effaf : 0xffe099,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          }),
        );
        border.rotation.x = -Math.PI / 2;
        border.rotation.z = Math.PI / 4;
        border.position.set(portal.x, 0.068, portal.z);
        roomGroup.add(border);

        if (portal.isFloo) {
          animatedRefs.push({kind: 'floo', mesh: border, baseY: 0.068, phase: Math.random() * 5});
        }

        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.8, 1.35),
          new THREE.MeshBasicMaterial({visible: false}),
        );
        hitBox.position.set(portal.x, 0.4, portal.z);
        hitBox.userData = {hitType: 'portal', portal};
        roomGroup.add(hitBox);
        portalEntries.push({portal, hitBox, glowMesh: pad});
      }

      // NPCs
      for (const npc of def.npcs) {
        const npcHouse = npc.role === 'Sonserina' || id === 'sala_comunal' && def.useHouseTheme ? houseId : 'grifinoria';
        const rig = buildCharacterRig(npc.look, npcHouse, 0.96);
        rig.group.position.set(npc.x, 0, npc.z);
        rig.group.rotation.y = npc.facing;
        roomGroup.add(rig.group);

        obstacles.push({x: npc.x, z: npc.z, r: 0.45});

        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 1.85, 0.9),
          new THREE.MeshBasicMaterial({visible: false}),
        );
        hitBox.position.set(npc.x, 0.92, npc.z);
        hitBox.userData = {hitType: 'npc', npc};
        roomGroup.add(hitBox);
        npcEntries.push({config: npc, rig, hitBox});
      }

      // Reposition player cleanly when switching rooms
      if (changedRoom) {
        playerPos.set(def.spawn.x, 0, def.spawn.z);
        playerTarget.set(def.spawn.x, 0, def.spawn.z);
        playerGroup.position.copy(playerPos);
        ringAlpha = 0;
      }

      updateSelectionRing(
        callbacksRef.current.selectedInstanceId,
        callbacksRef.current.editMode,
      );

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    sceneStateRef.current.rebuildRoom = rebuildRoom;
    sceneStateRef.current.rebuildPlayer = rebuildPlayer;
    sceneStateRef.current.updateSelectionRing = updateSelectionRing;

    rebuildRoom(
      currentPropsRef.current.roomId,
      currentPropsRef.current.house,
      currentPropsRef.current.placedItems,
    );

    // Input handling (click raycast + keyboard WASD/arrows)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const keys: Record<string, boolean> = {};
    let pointerDownPos = {x: 0, y: 0};

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      keys[event.code] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      keys[event.code] = false;
    };

    const handlePointerDown = (event: PointerEvent) => {
      pointerDownPos = {x: event.clientX, y: event.clientY};
    };

    const handlePointerUp = (event: PointerEvent) => {
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 8) return; // Was a drag/orbit

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const cb = callbacksRef.current;

      // Room editor mode intercepts furniture selection & floor placement
      if (cb.editMode && currentRoomDef.id === 'sala_comunal') {
        const furnHits = raycaster.intersectObjects(placedHitBoxes, false);
        if (furnHits.length > 0) {
          const instanceId = furnHits[0].object.userData.instanceId as string;
          cb.onSelectInstance(instanceId);
          return;
        }
        if (floorMesh && cb.selectedInstanceId) {
          const floorHits = raycaster.intersectObject(floorMesh, false);
          if (floorHits.length > 0) {
            const p = floorHits[0].point;
            const halfW = currentRoomDef.width / 2 - 0.7;
            const halfD = currentRoomDef.depth / 2 - 0.7;
            const snappedX = Math.max(-halfW, Math.min(halfW, Math.round(p.x * 2) / 2));
            const snappedZ = Math.max(-halfD, Math.min(halfD, Math.round(p.z * 2) / 2));
            cb.onMovePlacedItem(cb.selectedInstanceId, snappedX, snappedZ);
            soundEngine.playStep();
            return;
          }
        }
        cb.onSelectInstance(null);
        return;
      }

      // Check portals first
      const portalHits = raycaster.intersectObjects(
        portalEntries.map((p) => p.hitBox),
        false,
      );
      if (portalHits.length > 0) {
        const portal = portalHits[0].object.userData.portal as RoomPortal;
        cb.onPortalClick(portal);
        return;
      }

      // Check NPCs
      const npcHits = raycaster.intersectObjects(
        npcEntries.map((n) => n.hitBox),
        false,
      );
      if (npcHits.length > 0) {
        const npc = npcHits[0].object.userData.npc as NpcConfig;
        cb.onNpcClick(npc);
        return;
      }

      // Check interactive props
      const propHits = raycaster.intersectObjects(
        actionPropEntries.map((p) => p.hitBox),
        false,
      );
      if (propHits.length > 0) {
        const prop = propHits[0].object.userData.prop as RoomProp;
        cb.onPropClick(prop);
        return;
      }

      // Floor click -> walk smoothly to destination
      if (floorMesh) {
        const floorHits = raycaster.intersectObject(floorMesh, false);
        if (floorHits.length > 0) {
          const p = floorHits[0].point;
          const halfW = currentRoomDef.width / 2 - 0.55;
          const halfD = currentRoomDef.depth / 2 - 0.55;
          playerTarget.set(
            Math.max(-halfW, Math.min(halfW, p.x)),
            0,
            Math.max(-halfD, Math.min(halfD, p.z)),
          );
          targetRing.position.set(playerTarget.x, 0.035, playerTarget.z);
          ringAlpha = 0.85;
          soundEngine.playStep();
        }
      }
    };

    const handleResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const a = w / h;
      camera.left = (-frustumSize * a) / 2;
      camera.right = (frustumSize * a) / 2;
      camera.top = frustumSize / 2;
      camera.bottom = -frustumSize / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('resize', handleResize);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    handleResize();

    // Animation loop (paced cleanly via afterDraw on software WebGL)
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const resolveCollisions = (nx: number, nz: number) => {
      const halfW = currentRoomDef.width / 2 - 0.5;
      const halfD = currentRoomDef.depth / 2 - 0.5;
      let rx = Math.max(-halfW, Math.min(halfW, nx));
      let rz = Math.max(-halfD, Math.min(halfD, nz));
      for (const obs of obstacles) {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const dist = Math.hypot(dx, dz);
        if (dist < obs.r && dist > 0.0001) {
          rx = obs.x + (dx / dist) * obs.r;
          rz = obs.z + (dz / dist) * obs.r;
        }
      }
      return {rx, rz};
    };

    const projectToScreen = (x: number, y: number, z: number, cw: number, ch: number) => {
      _projVec.set(x, y, z).project(camera);
      return {
        x: ((_projVec.x + 1) / 2) * cw,
        y: (-(_projVec.y - 1) / 2) * ch,
        visible: _projVec.z >= -1 && _projVec.z <= 1,
      };
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Keyboard movement relative to isometric camera direction
      let inputX = 0;
      let inputZ = 0;
      if (keys.KeyW || keys.ArrowUp) inputZ += 1;
      if (keys.KeyS || keys.ArrowDown) inputZ -= 1;
      if (keys.KeyA || keys.ArrowLeft) inputX -= 1;
      if (keys.KeyD || keys.ArrowRight) inputX += 1;

      let moving = false;
      const speed = 3.9;

      if (inputX !== 0 || inputZ !== 0) {
        camera.getWorldDirection(_camForward);
        _camForward.y = 0;
        _camForward.normalize();
        _camRight.crossVectors(_camForward, THREE.Object3D.DEFAULT_UP).normalize();
        _moveDir
          .set(0, 0, 0)
          .addScaledVector(_camForward, inputZ)
          .addScaledVector(_camRight, inputX)
          .normalize();
        const next = resolveCollisions(
          playerPos.x + _moveDir.x * speed * dt,
          playerPos.z + _moveDir.z * speed * dt,
        );
        playerPos.x = next.rx;
        playerPos.z = next.rz;
        playerTarget.copy(playerPos);
        playerFacing = Math.atan2(_moveDir.x, _moveDir.z);
        moving = true;
      } else {
        const dx = playerTarget.x - playerPos.x;
        const dz = playerTarget.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.08) {
          const step = Math.min(dist, speed * dt);
          const next = resolveCollisions(
            playerPos.x + (dx / dist) * step,
            playerPos.z + (dz / dist) * step,
          );
          if (Math.hypot(next.rx - playerPos.x, next.rz - playerPos.z) > 0.005) {
            playerPos.x = next.rx;
            playerPos.z = next.rz;
            playerFacing = Math.atan2(dx, dz);
            moving = true;
          } else {
            playerTarget.copy(playerPos);
          }
        }
      }

      playerGroup.position.set(playerPos.x, 0, playerPos.z);
      // Smooth facing rotation
      let diff = playerFacing - playerGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerGroup.rotation.y += diff * Math.min(1, dt * 12);

      // Walk cycle vs idle breathing
      if (moving) {
        walkTime += dt * 11;
        const swing = Math.sin(walkTime) * 0.42;
        playerRig.leftLeg.rotation.x = swing;
        playerRig.rightLeg.rotation.x = -swing;
        playerRig.leftArm.rotation.x = -swing * 0.7;
        playerRig.rightArm.rotation.x = swing * 0.7;
        playerRig.group.position.y = Math.abs(Math.sin(walkTime)) * 0.06;
        if (elapsed - lastStepAt > 0.34) {
          lastStepAt = elapsed;
        }
      } else {
        playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(playerRig.leftLeg.rotation.x, 0, 12, dt);
        playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(playerRig.rightLeg.rotation.x, 0, 12, dt);
        playerRig.leftArm.rotation.x = THREE.MathUtils.damp(playerRig.leftArm.rotation.x, 0, 12, dt);
        playerRig.rightArm.rotation.x = THREE.MathUtils.damp(playerRig.rightArm.rotation.x, 0, 12, dt);
        playerRig.group.position.y = Math.sin(elapsed * 2.1) * 0.015;
      }

      // Target click ring fade
      if (ringAlpha > 0) {
        ringAlpha = Math.max(0, ringAlpha - dt * 1.4);
        (targetRing.material as THREE.MeshBasicMaterial).opacity = ringAlpha;
      }

      // Animate NPC idle bob & flames/cauldrons/snitch
      for (let i = 0; i < npcEntries.length; i += 1) {
        npcEntries[i].rig.group.position.y = Math.sin(elapsed * 1.8 + i * 1.3) * 0.018;
      }

      for (const anim of animatedRefs) {
        if (anim.kind === 'flame') {
          const s = 0.88 + Math.sin(elapsed * 11 + anim.phase) * 0.16;
          anim.mesh.scale.set(1, s, 1);
          anim.mesh.position.y = anim.baseY + (s - 1) * 0.05;
        } else if (anim.kind === 'bubble') {
          const lift = (Math.sin(elapsed * 2.6 + anim.phase) + 1) * 0.08;
          anim.mesh.position.y = anim.baseY + lift;
        } else if (anim.kind === 'water') {
          anim.mesh.position.y = anim.baseY + Math.sin(elapsed * 2.2) * 0.012;
        } else if (anim.kind === 'floo') {
          anim.mesh.rotation.z += dt * 0.8;
        } else if (anim.kind === 'snitch') {
          anim.mesh.position.y = anim.baseY + Math.sin(elapsed * 3.1 + anim.phase) * 0.22;
          anim.mesh.rotation.y = elapsed * 1.8;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Project crisp HTML labels over the 3D scene
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const labels: ProjectedLabel[] = [];

      const playerScreen = projectToScreen(playerPos.x, 2.02, playerPos.z, cw, ch);
      labels.push({
        id: 'player',
        kind: 'player',
        text: callbacksRef.current.playerName,
        isPlayer: true,
        x: playerScreen.x,
        y: playerScreen.y,
        visible: playerScreen.visible,
      });

      for (const npc of npcEntries) {
        const s = projectToScreen(npc.config.x, 1.98, npc.config.z, cw, ch);
        labels.push({
          id: `npc_${npc.config.id}`,
          kind: 'npc',
          text: npc.config.name,
          subtext: npc.config.role,
          x: s.x,
          y: s.y,
          visible: s.visible,
        });
      }

      for (const p of portalEntries) {
        const s = projectToScreen(p.portal.x, 0.72, p.portal.z, cw, ch);
        labels.push({
          id: `portal_${p.portal.id}`,
          kind: 'portal',
          text: p.portal.label,
          isFloo: p.portal.isFloo,
          color: p.portal.color,
          x: s.x,
          y: s.y,
          visible: s.visible,
        });
      }

      for (const a of actionPropEntries) {
        if (!a.prop.label) continue;
        const heightY =
          a.prop.kind === 'cauldron_big'
            ? 2.25
            : a.prop.kind === 'snitch'
              ? 2.35
              : a.prop.kind === 'fountain'
                ? 1.95
                : 2.5;
        const s = projectToScreen(a.prop.x, heightY, a.prop.z, cw, ch);
        labels.push({
          id: `prop_${a.prop.id}`,
          kind: 'action',
          text: a.prop.label,
          x: s.x,
          y: s.y,
          visible: s.visible,
        });
      }

      callbacksRef.current.onLabelsUpdate(labels);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      disposeObjectTree(roomGroup);
      disposeObjectTree(playerGroup);
      starGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />;
}
