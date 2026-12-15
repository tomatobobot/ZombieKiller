import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { applyHorizonMist,acquireHorizon,panoramaSettings } from '../rendering/atlas.js';
import { disposeBranch } from '../rendering/dispose.js';
import * as Textures from '../rendering/textures.js';
import { ScenerySystem } from './scenery.js';
import { RiverSystem } from './river.js';
import { LavaSystem } from './lava.js';
import { VesselLibrary } from '../rendering/vessel-library.js';
import { TerrainScenery } from './terrain-scenery.js';
import { tourGateway } from './tour-landmarks.js';
import { TERRAIN_PROFILES } from '../data/terrain-profiles.js';
import { WATERWAYS,shoreX } from '../data/waterways.js';
import { batchStaticMeshes } from '../rendering/static-batches.js';
import { WorldSurfaceLibrary } from '../rendering/world-surface-library.js';
import { addBuilding } from './architecture.js';
import { SceneBudget } from '../rendering/scene-budget.js';
import {frontierMap} from '../data/frontier-regions.js';
import {environmentLook,rainyEnvironment,sceneLighting} from '../data/environment-look.js';
import {BRIDGE_START,FIRST_LAMP,LAMP_SPACING} from '../data/bridge-layout.js';
import {sceneWeather} from '../data/scene-weather.js';
import {characterLight} from '../rendering/character-light.js';
import {createRoadMaterial} from '../rendering/road-material.js';
import {surfaceMode} from '../data/surface-modes.js';
import {bakeEnvironment,bindMaterialEnvironment} from '../rendering/material-environment.js';
import {rubbleGeometry} from '../rendering/landmark-geometry.js';
import {addWaterfront} from './waterfront.js';
import {createTreatmentSilo} from './treatment-silo.js';
import {createCyberFloorMaterial} from '../rendering/cyber-floor-material.js';
import {bankHeight} from './shoreline.js';

const _sharedWorldGeos = new Map();
function sharedWorldGeo(key, create) {
  let geo = _sharedWorldGeos.get(key);
  if (!geo) { geo = create(); geo.userData.shared = true; _sharedWorldGeos.set(key, geo); }
  return geo;
}
const _cableStart = new THREE.Vector3(), _cableEnd = new THREE.Vector3(), _cableDir = new THREE.Vector3(), _upY = new THREE.Vector3(0, 1, 0);

class WorldRenderer {
  constructor(game) {
    this.game = game;
    this.vessels = new VesselLibrary();
    this.surfaces = new WorldSurfaceLibrary();
    this.lookTarget=new THREE.Vector3();
    this.sunDirection=new THREE.Vector3(0,1,0);
    this.sunRight=new THREE.Vector3();
    this.sunUp=new THREE.Vector3();
  }

  setupEnvironment(skyTop,fogColor) {
    if (!THREE.PMREMGenerator) return;
    const {renderer,sunLight,scene,environmentTarget}=this.game;
    const key=[skyTop,fogColor,this.look.sky,this.look.ground,this.look.sun,this.look.overcast,
      sunLight.color.getHex(),...this.sunDirection.toArray()].join(':');
    if(key===this.environmentKey) return;
    const target=bakeEnvironment(renderer,skyTop,fogColor,this.look,sunLight,this.sunDirection);
    this.environmentKey=key;
    this.game.environmentTarget=target;
    scene.environment=target.texture;
    environmentTarget?.dispose();
  }

  setupLights() {
    const hemi = this.hemi=new THREE.HemisphereLight('#E4F3FF', '#2C3F5E', 0.95*Math.PI);
    this.game.scene.add(hemi);

    this.game.sunLight = new THREE.DirectionalLight('#FFF5E0', 1.3*Math.PI);
    this.game.sunLight.position.set(14, 28, -10);
    this.game.sunLight.castShadow = true;
    this.game.sunLight.shadow.mapSize.set(2048, 2048);
    this.game.sunLight.shadow.bias = -0.0005;
    this.game.sunLight.shadow.normalBias = .025;
    this.game.sunLight.shadow.camera.near = 2;
    this.game.sunLight.shadow.camera.far = 85;
    const d = 16;
    this.game.sunLight.shadow.camera.left = -d;
    this.game.sunLight.shadow.camera.right = d;
    this.game.sunLight.shadow.camera.top = d;
    this.game.sunLight.shadow.camera.bottom = -d;
    this.game.scene.add(this.game.sunLight);
    this.game.scene.add(this.game.sunLight.target);

    const rim = this.rim=new THREE.DirectionalLight('#6CC8FF', 0.65*Math.PI);
    rim.position.set(-14, 14, 24);
    this.game.scene.add(rim);
  }

  build(chapter) {
    disposeBranch(this.game.worldGroup);
    this.river = null;
    this.lava = null;
    this.gridTexture = null;
    this.game.portalRings = [];

    const biome = (CONFIG.BIOMES && CONFIG.BIOMES[chapter.biome]) || (CONFIG.BIOMES && CONFIG.BIOMES.harbor) || {
      id: 'harbor',
      surface: 'water',
      railColor: '#AEBBD1',
      guideColor: '#0BF8FE',
      lampColor: '#8BF7FF',
      postColor: '#4E6284',
      sunColor: '#FFF5E0',
      skyTop: chapter.skyTop,
      skyBottom: chapter.skyBottom,
      fogColor: chapter.fogColor,
      scrollSpeed: 0.14
    };

    const weather=sceneWeather(chapter),rain=weather==='rain',baseLook=environmentLook(biome.id);
    const look=rain?rainyEnvironment(baseLook):baseLook;this.look=look;
    const lighting=sceneLighting(biome.id,look);
    const atmosphere=(color,mist)=>rain?'#'+new THREE.Color(color).lerp(new THREE.Color(mist),.46).getHexString():color;
    const skyTop=atmosphere(chapter.skyTop || biome.skyTop,'#506776');
    const skyBottom=atmosphere(chapter.skyBottom || biome.skyBottom,'#9BAEB6');
    const fogColor=atmosphere(chapter.fogColor || biome.fogColor,'#728A96');
    this.game.scene.background=new THREE.Color(skyTop);
    if(this.hemi) {this.hemi.color.set(look.sky);this.hemi.groundColor.set(look.ground);this.hemi.intensity=look.ambient*Math.PI;}
    if(this.rim) {this.rim.color.set(biome.lampColor);this.rim.intensity=look.rim*Math.PI;}
    this.game.renderer.toneMappingExposure=look.exposure;
    const hasTerrain=Object.hasOwn(TERRAIN_PROFILES,biome.id);
    this.fogRange=rain?(biome.id==='storm_coast'?[28,116]:[35,133])
      :weather==='snow'?[43,138]:hasTerrain?[58,175]:[46,155];
    this.game.scene.fog=new THREE.Fog(fogColor,...this.fogRange);
    const sun=this.game.sunLight;
    sun.color.set(look.overcast?'#D5E3EA':biome.sunColor || '#FFF5E0');
    sun.intensity=look.sun*Math.PI;
    sun.shadow.intensity=lighting.shadowStrength;
    sun.shadow.radius=lighting.shadowRadius;
    this.sunDirection.fromArray(lighting.direction).normalize();
    this.sunRight.crossVectors(_upY,this.sunDirection).normalize();
    this.sunUp.crossVectors(this.sunDirection,this.sunRight);
    this.updateSun(0);
    this.setupEnvironment(skyTop,fogColor);
    this.game.scene.userData.characterLight=characterLight(look,sun,this.sunDirection);
    const mode=surfaceMode(biome);
    this.gridScrollSpeed=biome.scrollSpeed ?? .14;

    const totalLen = chapter.length + 45;
    const bridgeEnd = BRIDGE_START + totalLen;
    const roadW = chapter.roadWidth;

    // 天空盒随相机 Z 轴同步移动，避免长关卡裁剪与边缘接缝
    this.game.skyGroup = new THREE.Group();
    this.game.worldGroup.add(this.game.skyGroup);

    const skyTex = Textures.createSkyTexture(skyTop,fogColor,skyBottom);
    const skyDome = new THREE.Mesh(
      sharedWorldGeo('skyDome', () => new THREE.SphereGeometry(225, 28, 18)),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    skyDome.position.set(0, 10, 0);
    this.game.skyGroup.add(skyDome);

    const glowTex = Textures.createGlowSpriteTexture();

    if (biome.id === 'orbital_deck') {
      // 太空轨道地图：生成环绕 3D 星尘粒子与深空星云光团
      for (let i = 0; i < 65; i++) {
        const ang = (i / 65) * Math.PI * 2;
        const dist = 120 + (i % 5) * 14;
        const star = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: i % 3 === 0 ? '#0BF8FE' : i % 5 === 0 ? '#FFD23F' : '#C8E8FF',
            transparent: true,
            opacity: 0.55 + (i % 4) * 0.1,
            depthWrite: false,
            fog: false
          })
        );
        const sc = 2.4 + (i % 4) * 1.4;
        star.scale.set(sc, sc, 1);
        star.position.set(Math.cos(ang) * dist, 18 + (i % 7) * 9, Math.sin(ang) * dist);
        this.game.skyGroup.add(star);
      }
    }

    const frontier=frontierMap(biome.id);
    const horizon=acquireHorizon(biome.id);
    const backdrop=panoramaSettings[biome.id];
    const horizonArc=(backdrop?.arc ?? 1.2)*Math.PI;
    const horizonHeight=backdrop?.height ?? (hasTerrain?210:236);
    const horizonRadius=hasTerrain?207:190;
    const skyHorizon = new THREE.Mesh(
      sharedWorldGeo(`horizon:${horizonRadius}:${horizonHeight}:${horizonArc}`,()=>
        new THREE.CylinderGeometry(horizonRadius,horizonRadius,horizonHeight,56,1,true,-horizonArc/2,horizonArc)),
      new THREE.MeshBasicMaterial({
        map:horizon.texture,color:rain?'#CFDCE3':'#FFFFFF',side:THREE.BackSide,
        transparent: true, opacity:backdrop?.opacity ?? frontier?.horizonOpacity ?? 1,
        forceSinglePass:true, fog: false, depthWrite: false, toneMapped: false
      })
    );
    skyHorizon.userData.dispose=horizon.release;
    skyHorizon.position.set(0,backdrop?.y ?? frontier?.horizonY ?? (hasTerrain?0:5),0);
    if(mode!=='space' && biome.id!=='crystal_cavern') applyHorizonMist(skyHorizon,fogColor,look.overcast);
    this.game.skyGroup.add(skyHorizon);

    const sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color:sun.color,
        transparent: true,
        opacity:0.59,
        depthWrite: false,
        fog: false
      })
    );
    sunDisc.scale.set(30,30,1);
    if(look.overcast) sunDisc.visible=false;
    sunDisc.position.copy(this.sunDirection).multiplyScalar(156);
    this.game.skyGroup.add(sunDisc);

    // Explicit modes prevent liquids from falling through to the old flat texture.
    // Orbital scenes look into the existing star field, with no horizontal star carpet.
    if (mode === 'lava') {
      this.lava = new LavaSystem(this.game.worldGroup, chapter);
    } else if (mode === 'river') {
      this.river = new RiverSystem(this.game.worldGroup, chapter, { camera: this.game.camera, library: this.vessels, surfaces:this.surfaces, quality: this.game.quality.profile,rain });
      const water=this.river.water.material.uniforms;
      water.sunDirection.value.copy(this.sunDirection);
      water.sunColor.value.copy(sun.color);
      water.sunGlint.value.fromArray(lighting.waterGlint);
    } else if (mode === 'ground' || mode === 'grid') {
      const grid=mode==='grid';
      const ground=frontier?.ground;
      const floor=grid?Textures.createCyberGridTexture():this.surfaces.tile(ground?.tile ?? 'basalt_bank_v1',0,false,'ground');
      this.gridTexture=grid?floor:null;
      floor.wrapS=floor.wrapT=THREE.RepeatWrapping;floor.repeat.set(20, (totalLen + 260) / 14);
      const material=grid?createCyberFloorMaterial(this.surfaces,floor):new THREE.MeshStandardMaterial({
        map:floor,color:ground?.color ?? '#5E8491',roughness:.72,metalness:.18
      });
      const groundMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(360, totalLen + 260),
        material
      );
      groundMesh.name=grid?'赛博虚拟网格':'固定陆地表面';
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.set(0, -6.5, totalLen / 2);
      this.game.worldGroup.add(groundMesh);
    }

    // 主题化桥面道路
    const roadTex = Textures.createRoadTexture(chapter.lanes, biome.id);
    roadTex.repeat.set(1, totalLen / 9);
    const roadGeometry=new THREE.BoxGeometry(roadW,.72,totalLen),roadUv=roadGeometry.attributes.uv;
    for(let i=0;i<roadUv.count;i++) {
      const face=Math.floor(i/4);if(face===2) continue;
      const u=face<2?totalLen:roadW,v=face===3?totalLen:.72;
      roadUv.setXY(i,roadUv.getX(i)*u/4,roadUv.getY(i)*v/4);
    }
    // Five concrete faces share one draw. Keep the asphalt triangles together
    // without changing the existing vertices, normals or UV layout.
    const {start:topStart,count:topCount}=roadGeometry.groups[2];
    const indices=roadGeometry.index.array,concreteCount=indices.length-topCount;
    const topFace=indices.slice(topStart,topStart+topCount);
    indices.copyWithin(topStart,topStart+topCount);
    indices.set(topFace,concreteCount);
    roadGeometry.clearGroups();
    roadGeometry.addGroup(0,concreteCount,0);
    roadGeometry.addGroup(concreteCount,topCount,1);
    const roadEdge=this.surfaces.structure(0,'#aeb5ae');
    const asphalt=createRoadMaterial(this.surfaces,roadTex,biome.id,roadW,look.wet,{color:biome.lampColor,strength:lighting.lampStrength},chapter.lanes);
    this.roadOpening=asphalt.userData.opening;
    const road = new THREE.Mesh(
      roadGeometry,[roadEdge,asphalt]
    );
    road.name='桥面与混凝土桥底';
    road.position.set(0,-0.36,totalLen/2+BRIDGE_START);
    road.receiveShadow = true;
    this.game.worldGroup.add(road);

    // 两侧护栏与主题发光导引条
    const railMat = this.surfaces.structure(1,biome.railColor);
    const guideMat = new THREE.MeshBasicMaterial({ color: biome.guideColor });
    const curbGeo = new THREE.BoxGeometry(0.42, 0.46, totalLen);
    const railCylGeo = new THREE.CylinderGeometry(0.08, 0.08, totalLen, 10);
    // Keep the brushed metal at a constant physical scale on long bridges.
    const curbUv=curbGeo.attributes.uv;
    for(let i=0;i<curbUv.count;i++) {
      const face=Math.floor(i/4);
      curbUv.setXY(i,curbUv.getX(i)*(face<2?totalLen:.42)/2,curbUv.getY(i)*(face===2 || face===3?totalLen:.46)/2);
    }
    const tubeUv=railCylGeo.attributes.uv;
    const tubeWallVertices=(railCylGeo.parameters.radialSegments+1)*2;
    for(let i=0;i<tubeWallVertices;i++) tubeUv.setY(i,tubeUv.getY(i)*totalLen/2);
    railCylGeo.rotateX(Math.PI / 2);
    const bracketGeo=sharedWorldGeo('railBracket',()=>new THREE.BoxGeometry(.12,.35,.14));

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, railMat);
      curb.position.set(side * (roadW / 2 + 0.21), 0.22, totalLen/2+BRIDGE_START);
      const topRail = new THREE.Mesh(railCylGeo, railMat);
      topRail.position.set(side * (roadW / 2 + 0.22), 0.78, totalLen/2+BRIDGE_START);
      const guide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, totalLen), guideMat);
      guide.position.set(side * (roadW / 2 + 0.02), 0.44, totalLen/2+BRIDGE_START);
      this.game.worldGroup.add(curb, topRail, guide);
      for(let z=FIRST_LAMP-LAMP_SPACING/2;z<bridgeEnd;z+=LAMP_SPACING/4) {
        if((z-FIRST_LAMP)%LAMP_SPACING===0) continue;
        const bracket=new THREE.Mesh(bracketGeo,railMat);
        bracket.position.set(topRail.position.x,.595,z);
        this.game.worldGroup.add(bracket);
      }
    }

    // 主题化路灯、桥墩、跨桥门架与沿线地标
    const postMat = this.surfaces.structure(1,biome.postColor);
    const cableMat = new THREE.MeshStandardMaterial({ color: '#C2D4EC', metalness: 0.72, roughness: 0.25 });
    const lampMat = new THREE.MeshBasicMaterial({ color: biome.lampColor });
    const pierMat = this.surfaces.structure(0,'#a6aba7');
    let bioSilo=null;

    const postGeo = sharedWorldGeo('post', () => new THREE.CylinderGeometry(0.08, 0.12, 2.8, 10));
    const lampGeo = sharedWorldGeo('lampLens',()=>new THREE.BoxGeometry(.35,.055,.22));
    const lampHousingGeo=sharedWorldGeo('lampHousing',()=>new THREE.BoxGeometry(.47,.15,.31));
    const pierGeo = sharedWorldGeo('pier', () => new THREE.CylinderGeometry(0.62, 0.78, 7.2, 12));
    const towerH = 14.8;
    const towerColGeo = sharedWorldGeo('towerCol', () => new THREE.CylinderGeometry(0.32, 0.45, towerH, 12));
    const beaconGeo = sharedWorldGeo('beacon', () => new THREE.SphereGeometry(0.28, 10, 8));
    const cableUnitGeo = sharedWorldGeo('cableUnit', () => new THREE.CylinderGeometry(0.038, 0.038, 1, 6));
    const archGeo = biome.id === 'orbital_deck' ? sharedWorldGeo(`arch:${roadW}`, () => new THREE.TorusGeometry(roadW * 0.58 + 0.6, 0.22, 10, 28, Math.PI)) : null;
    const blockade=biome.id==='orbital_blockade';
    const bastion=biome.id==='glacier_bastion';
    const stationArch=blockade?sharedWorldGeo(`blockadeArch:${roadW}`,()=>new THREE.TorusGeometry(roadW*.58+.65,.53,4,16,Math.PI)):null;
    const stationLight=blockade?sharedWorldGeo(`blockadeLight:${roadW}`,()=>new THREE.TorusGeometry(roadW*.58+.65,.11,4,16,Math.PI)):null;
    const icePillar=bastion?sharedWorldGeo('bastionPillar',()=>new THREE.BoxGeometry(1.2,8.8,1.6)):null;
    const iceBrace=bastion?sharedWorldGeo(`bastionBrace:${roadW}`,()=>new THREE.BoxGeometry(roadW+2.9,1.1,1.7)):null;
    const iceTrim=bastion?sharedWorldGeo(`bastionTrim:${roadW}`,()=>new THREE.BoxGeometry(roadW+2.9,.16,.15)):null;
    const snowMetal=bastion?this.surfaces.structure(1,'#B4C9D0'):null;
    const placeGateway=frontier?.gateway && tourGateway(this.game.worldGroup,this.surfaces,roadW,frontier.gateway,lampMat);
    const beamGeo = biome.id !== 'orbital_deck' ? sharedWorldGeo(`beam:${roadW}`, () => new THREE.CapsuleGeometry(0.24, roadW + 1.88, 4, 10)) : null;

    for(let z=FIRST_LAMP;z<=bridgeEnd;z+=LAMP_SPACING) {
      for (const side of [-1, 1]) {
        const px = side * (roadW / 2 + 0.32);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, 1.4, z);
        post.castShadow=true;
        const housing=new THREE.Mesh(lampHousingGeo,postMat);
        housing.position.set(px-side*.18,2.85,z);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(px-side*.18,2.755,z);
        this.game.worldGroup.add(post,housing,lamp);

        const pier = new THREE.Mesh(pierGeo, pierMat);
        pier.position.set(side * (roadW / 2 - 0.55), -3.8, z);
        this.game.worldGroup.add(pier);
      }

      // 每隔 56m 树立主题化桥梁门架（横梁保持 >= 13.4m 高以防滑翔机位遮挡）
      if((z-FIRST_LAMP)%56===0) {
        if(placeGateway) {
          placeGateway(z);
        } else if(blockade) {
          const frame=new THREE.Mesh(stationArch,postMat);
          frame.position.set(0,6.7,z);
          const trim=new THREE.Mesh(stationLight,lampMat);
          trim.position.set(0,6.7,z-.56);
          this.game.worldGroup.add(frame,trim);
        } else if(bastion) {
          for(const side of [-1,1]) {
            const pillar=new THREE.Mesh(icePillar,snowMetal);
            pillar.position.set(side*(roadW/2+1),4.3,z);this.game.worldGroup.add(pillar);
          }
          const brace=new THREE.Mesh(iceBrace,snowMetal);
          brace.position.set(0,8.7,z);this.game.worldGroup.add(brace);
          const trim=new THREE.Mesh(iceTrim,lampMat);
          trim.position.set(0,8.85,z-.89);this.game.worldGroup.add(trim);
        } else if (biome.id === 'orbital_deck') {
          const arch = new THREE.Mesh(archGeo, guideMat);
          arch.position.set(0, 7.2, z);
          this.game.worldGroup.add(arch);
        } else {
          for (const side of [-1, 1]) {
            const tx = side * (roadW / 2 + 0.75);
            const col = new THREE.Mesh(towerColGeo, postMat);
            col.position.set(tx, towerH / 2 - 0.5, z);
            col.castShadow=true;
            const beacon = new THREE.Mesh(beaconGeo, lampMat);
            beacon.position.set(tx, towerH - 0.2, z);
            this.game.worldGroup.add(col, beacon);

            if (biome.id === 'harbor' || biome.id === 'arctic_glacier') {
              for (const dir of [-1, 1]) {
                for (const k of [1, 2]) {
                  const anchorZ = z + dir * (7 * k);
                  if (anchorZ < BRIDGE_START || anchorZ > bridgeEnd) continue;
                  _cableStart.set(tx, towerH - 1.4 - k * 1.5, z);
                  _cableEnd.set(side * (roadW / 2 + 0.25), 0.42, anchorZ);
                  const len = _cableStart.distanceTo(_cableEnd);
                  const cable = new THREE.Mesh(cableUnitGeo, cableMat);
                  cable.name = '桥梁斜拉索';
                  cable.position.copy(_cableStart).add(_cableEnd).multiplyScalar(0.5);
                  cable.scale.set(1, len, 1);
                  _cableDir.subVectors(_cableEnd, _cableStart).normalize();
                  cable.quaternion.setFromUnitVectors(_upY, _cableDir);
                  this.game.worldGroup.add(cable);
                }
              }
            }
          }
          const beam = new THREE.Mesh(
            beamGeo,
            biome.id === 'neon_cyber' || biome.id === 'lava_foundry' ? guideMat : postMat
          );
          beam.rotation.z = Math.PI / 2;
          beam.position.set(0, towerH - 1.2, z);
          this.game.worldGroup.add(beam);
        }
      }

      // 城市与工业地标；山地主题由独立的高清素材池负责。
      if (!frontier && !hasTerrain && Math.random() > 0.28) {
        const side = Math.random() > 0.5 ? 1 : -1;
        const distX = biome.id==='toxic_swamp'?shoreX(side,z,WATERWAYS.toxic_swamp)+side*(7+Math.random()*15)
          :side * (biome.id === 'harbor' ? 86 + Math.random() * 23 : roadW / 2 + 14 + Math.random() * 18);
        if (biome.id === 'toxic_swamp') {
          const sh = 12 + Math.random() * 14;
          bioSilo ||= createTreatmentSilo(this.surfaces);
          const profile=WATERWAYS.toxic_swamp;
          const silo=bioSilo.clone();
          silo.position.set(distX,bankHeight(side*(distX-shoreX(side,z,profile)),z,side,profile),z);
          silo.scale.set(1+(sh-18)*.025,(sh+4)/18,1+(sh-18)*.025);
          silo.rotation.y=Math.sin(z*.12)*.43;
          this.game.worldGroup.add(silo);
        } else if (biome.id === 'orbital_deck') {
          const rock=sharedWorldGeo('orbitalAsteroid',rubbleGeometry);
          const material=this.surfaces.material('轨道陨石',{
            map:this.surfaces.tile('basalt_bank_v1'),color:'#827A82',roughness:.94,envMapIntensity:.18
          });
          const asteroid = new THREE.Mesh(rock,material);
          const size=2.2+Math.random()*3;
          asteroid.scale.set(size*(.8+.25*Math.sin(z)),size*(1.05+.5*Math.cos(z)),size*(.76+.26*Math.cos(z*.56)));
          asteroid.position.set(distX, (Math.random() - 0.3) * 14, z);
          asteroid.rotation.set(Math.random() * 2, Math.random() * 2, 0);
          this.game.worldGroup.add(asteroid);
        } else {
          const bh = 14 + Math.random() * 26;
          const bw = 3.8 + Math.random() * 4.5;
          addBuilding(this.game.worldGroup,this.surfaces,{biome:biome.id,x:distX,z,width:bw,height:bh});
        }
      }

      // 柔和飘浮云团
      if (biome.id !== 'orbital_deck' && !look.overcast && Math.random() > 0.55) {
        const cloud = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: '#FFFFFF', transparent: true, opacity: 0.16, depthWrite: false })
        );
        cloud.scale.set(22 + Math.random() * 14, 7 + Math.random() * 4, 1);
        cloud.position.set((Math.random() - 0.5) * 65, 22 + Math.random() * 10, z);
        this.game.worldGroup.add(cloud);
      }
    }

    // 终点 BOSS 决战台（黄黑警戒纹理）& 旋转双环传送门 (PortalEntity)
    const bossZ = chapter.length;
    const arenaTex = Textures.createBossArenaTexture();
    const arena = new THREE.Mesh(
      sharedWorldGeo(`arena:${roadW}`, () => new THREE.CylinderGeometry(roadW * 0.78, roadW * 0.85, 0.82, 32)),
      new THREE.MeshStandardMaterial({ map: arenaTex, roughness: 0.45, metalness: 0.22 })
    );
    arena.scale.set(1, 1, 1.35);
    arena.position.set(0, -0.34, bossZ + 3);
    arena.receiveShadow = true;
    this.game.worldGroup.add(arena);

    const outerPortal = new THREE.Mesh(
      sharedWorldGeo('portalOuter', () => new THREE.TorusGeometry(2.8, 0.2, 12, 36)),
      new THREE.MeshBasicMaterial({ color: biome.guideColor || '#0BF8FE' })
    );
    outerPortal.position.set(0, 2.9, bossZ + 11.5);
    const innerPortal = new THREE.Mesh(
      sharedWorldGeo('portalInner', () => new THREE.TorusGeometry(2.15, 0.12, 10, 32)),
      new THREE.MeshBasicMaterial({ color: biome.lampColor || '#6CFD0F' })
    );
    innerPortal.position.set(0, 2.9, bossZ + 11.5);
    const vortex = new THREE.Mesh(
      sharedWorldGeo('portalVortex', () => new THREE.CircleGeometry(2.05, 32)),
      new THREE.MeshBasicMaterial({ color: '#2D91FF', transparent: true, opacity: 0.38, side: THREE.DoubleSide,forceSinglePass:true })
    );
    vortex.position.set(0, 2.9, bossZ + 11.5);
    this.game.worldGroup.add(outerPortal, innerPortal, vortex);
    this.game.portalRings.push(outerPortal, innerPortal);
    addWaterfront(this.game.worldGroup,chapter,this.surfaces);
    this.game.scenery = new ScenerySystem(this.game.worldGroup, chapter,this.surfaces,weather);
    this.terrain = new TerrainScenery(this.game.worldGroup,chapter,this.surfaces);
    bindMaterialEnvironment(this.game.worldGroup,this.game.scene.environment);
    batchStaticMeshes(this.game.worldGroup,this.game.portalRings);
    this.budget=new SceneBudget(this.game.worldGroup,[this.game.skyGroup,this.river?.root,this.lava?.root,this.game.scenery.root,this.terrain.root,...this.game.portalRings]);
    this.game.quality.apply();
  }

  updateEnvironment(dt) {
    if (!['PLAYING', 'LOBBY'].includes(this.game.fsm.currentStateId)) return;
    if (this.river) this.river.update(dt);
    this.lava?.update(dt);
    this.terrain?.update(this.game.player?.z || 0);
    if (this.gridTexture) {
      this.gridTexture.offset.y -= dt * this.gridScrollSpeed;
      this.gridTexture.offset.x += dt * 0.03;
    }
  }

  updateVisibility(z) {this.budget?.update(z,this.game.quality.profile.distance);}

  setFogDistance(distance) {
    if(!this.fogRange) return;
    const fog=this.game.scene.fog;
    fog.far=Math.min(this.fogRange[1],distance-8);
    fog.near=Math.min(this.fogRange[0],fog.far*.63);
  }

  updateSun(playerZ) {
    const sun=this.game.sunLight,z=playerZ+10;
    // Keep the shadow camera's world-space texel grid stable as the squad moves.
    const size=(sun.shadow.camera.right-sun.shadow.camera.left)/sun.shadow.mapSize.x;
    const target=sun.target.position.set(0,0,z);
    const right=z*this.sunRight.z,up=z*this.sunUp.z;
    target.addScaledVector(this.sunRight,Math.round(right/size)*size-right);
    target.addScaledVector(this.sunUp,Math.round(up/size)*size-up);
    sun.position.copy(target).addScaledVector(this.sunDirection,43);
  }

  dispose() { this.vessels.dispose();this.surfaces.dispose(); }

  updateCamera(dt) {
    if (!this.game.player) return;
    const isFlying = this.game.subFsm.currentStateId === 'FLYING';
    const isBoss = this.game.inBossArena;

    const targetCamX = this.game.player.x * 0.48;
    const targetCamY = isFlying ? 12.2 : isBoss ? 10.6 : 9.4;
    const targetCamZ = this.game.player.z - (isFlying ? 12.5 : isBoss ? 11.8 : 10.2);

    const alpha = Math.min(1, dt * 6.5);
    this.game.cameraPos.x += (targetCamX - this.game.cameraPos.x) * alpha;
    this.game.cameraPos.y += (targetCamY - this.game.cameraPos.y) * alpha;
    this.game.cameraPos.z += (targetCamZ - this.game.cameraPos.z) * alpha;

    let sx = 0;
    let sy = 0;
    if (this.game.shakeTime > 0) {
      this.game.shakeTime -= dt;
      sx = (Math.random() - 0.5) * this.game.shakeMag;
      sy = (Math.random() - 0.5) * this.game.shakeMag;
      if (this.game.shakeTime <= 0) this.game.shakeMag = 0;
    }

    this.game.camera.position.set(this.game.cameraPos.x + sx, this.game.cameraPos.y + sy, this.game.cameraPos.z);

    const lookX = this.game.player.x * 0.35;
    const lookY = this.game.player.y * 0.5 + 1.0;
    const lookZ = this.game.player.z + (isBoss ? 11.5 : 10.0);
    this.game.cameraLook.lerp(this.lookTarget.set(lookX, lookY, lookZ), Math.min(1, dt * 8));
    this.game.camera.lookAt(this.game.cameraLook);

    const targetFov = this.game.player.boostTimer > 0 ? 58 : 50;
    if (Math.abs(this.game.camera.fov - targetFov) > 0.05) {
      this.game.camera.fov += (targetFov - this.game.camera.fov) * Math.min(1, dt * 8);
      this.game.camera.updateProjectionMatrix();
    }

  }

  shake(mag, duration) {
    this.game.shakeMag = Math.max(this.game.shakeMag, mag);
    this.game.shakeTime = Math.max(this.game.shakeTime, duration);
  }
}

export { WorldRenderer };
