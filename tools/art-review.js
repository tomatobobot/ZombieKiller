import { roles } from '../src/data/survivors.js';
import { SUPPORT_ITEMS } from '../src/data/support-items.js';
import { ENEMIES } from '../src/data/enemies.js';
import { VESSELS } from '../src/data/vessels.js';
import { BUILD_PAIRS, BUILD_CARDS } from '../src/data/builds.js';
import { UPGRADES } from '../src/data/expeditions.js';
import { ROUTE_EVENTS } from '../src/data/route-events.js';
import {attackKind,ENEMY_ATTACKS,isRangedAttack} from '../src/data/enemy-tactics.js';
import { grantSupport } from '../src/systems/support-rewards.js';

const frame = document.getElementById('game');
// Apply the phone viewport before the game creates its WebGL context.
if(new URLSearchParams(location.search).has('mobile')) document.body.classList.add('mobile');
const selector = document.getElementById('chapter');
const status = document.getElementById('status');
let app;
let previewPickup;
let previewBoat = null;
let previewEncounterMode = false;
let previewShore = false;
let previewSquadMode = false;
let previewAimMode = false;
let previewMaterial = null;
let previewMonster=null;
let previewDrone=null;
let demoFrame = null;
const shaderErrors=[];

function stopDemo() {
  if (demoFrame !== null) cancelAnimationFrame(demoFrame);
  demoFrame = null;
  document.getElementById('river-demo').textContent = '播放河流动态';
}

function animateDemo(update) {
  stopDemo();
  let previous = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (update(dt) === false) { stopDemo(); return; }
    app.requestRender();
    // The iframe's own render loop draws these updated scene objects.
    demoFrame = requestAnimationFrame(loop);
  };
  demoFrame = requestAnimationFrame(loop);
}

function prepare() {
  stopDemo();
  previewPickup = null;
  previewBoat = null;
  previewEncounterMode = false;
  previewShore = false;
  previewSquadMode = false;
  previewAimMode = false;
  previewMaterial=null;
  previewMonster=null;
  previewDrone=null;
  app.ui.interface.canvas.style.visibility='';
  if(app.hud.canvas) app.hud.canvas.style.visibility='';
  app.startChapter(Number(selector.value));
  app.fsm.changeState('PAUSED');
  app.ui.setPreviewHidden('pause');
}

function render() {
  if(app.fsm.currentStateId==='PAUSED' && !previewAimMode) app.player.update(.3,app.runTime,app.currentChapter.roadWidth/2,0);
  if(previewDrone) {
    const {figure,front,cargo}=previewDrone;
    const p=figure.getWorldPosition(figure.position.clone());
    app.camera.position.set(p.x+(front?-2.25:-2.85),p.y+(cargo?1:1.34),p.z+(front?3.75:-4.05));
    app.camera.lookAt(p.x,p.y-(cargo?.48:.07),p.z);
  } else if(previewMonster) {
    const e=previewMonster;
    app.camera.position.set(e.x,3.4,e.z-6.3);app.camera.lookAt(e.x,e.spriteH*.52,e.z);
  } else if(previewMaterial) {
    const {kind,object}=previewMaterial;
    if(kind==='water') {app.camera.position.set(-12,-1.4,-9);app.camera.lookAt(-5,-6.3,14);}
    else if(kind==='airdrop') {
      const p=object.cargo.getWorldPosition(object.cargo.position.clone());
      app.camera.position.set(p.x+4.6,p.y+2.5,p.z-6.6);
      app.camera.lookAt(p.x,p.y+.85,p.z);
    }
    else if(kind==='landmark') {
      const p=object.position,biome=app.currentChapter.biome;
      const y=biome==='storm_coast'?7:biome==='overgrown_city'?3:-.5;
      app.camera.position.set(p.x+(biome==='crystal_cavern'?13:18),y,p.z-24);
      app.camera.lookAt(p.x,biome==='storm_coast'?8:biome==='overgrown_city'?1:-.5,p.z+1);
    }
    else if(kind==='containers' || kind==='bankProps') {
      const p=object.position;
      app.camera.position.set(p.x+6,p.y+4.2,p.z-7);
      app.camera.lookAt(p.x,p.y+1.4,p.z);
    }
    else {const p=object.position,h=object.geometry.parameters.height,d=Math.max(24,h*1.55);app.camera.position.set(p.x+d*.42,p.y+h*.08,p.z-d);app.camera.lookAt(p.x,p.y,p.z);}
  } else if (previewAimMode) {
    app.camera.position.set(0,3.7,-6.5);app.camera.lookAt(0,.8,.6);
  } else if (previewSquadMode) {
    app.camera.position.set(-2.4,3.7,-6.5);app.camera.lookAt(0,.8,.6);
  } else if (previewShore) {
    const profile = (app.world.river || app.world.lava).profile;
    app.camera.position.set(profile.halfWidth - 13, -1.9, 12);
    app.camera.lookAt(profile.halfWidth + 1, -5.9, 40);
  } else if (previewBoat) {
    app.camera.position.set(-app.currentChapter.roadWidth / 2 - 4.25, 7, -1);
    app.camera.lookAt(-22, -4, 32);
  } else if (previewEncounterMode) {
    app.camera.position.copy(app.cameraPos);
    app.camera.lookAt(app.cameraLook);
  } else {
    app.camera.position.set(0, 7.6, -9.2);
    app.camera.lookAt(0, 1.15, 12);
  }
  app.skyGroup.position.z = app.camera.position.z;
  app.world.river?.update(0);
  app.scenery.update(0, 0, previewEncounterMode ? app.player.z : 0);
  app.world.terrain?.update(previewEncounterMode ? app.player.z : 0);
  app.player.updateSupportVisibility(app.camera,.3);
  app.world.updateVisibility(app.camera.position.z+10);
  app.world.river?.reflections.invalidate();
  if(app.expedition.events.active) app.expedition.events.view?.sync(app.expedition.events.active);
  app.renderScene();app.ui.interface.render();
  const image = app.survivors[0]?.texture.image;
  document.getElementById('asset-state').textContent = `资源 ${app.assets.status} · ${Object.keys(app.assets.loadedKeys).length}/${Object.keys(app.assets.manifest).length} · NPC ${image?.width || 0}×${image?.height || 0}${Object.keys(app.assets.errors).length ? ' · 失败：' + Object.keys(app.assets.errors).join(', ') : ''}`;
}

function preview() {
  prepare();
  render();
  status.textContent = `已暂停：${app.currentChapter.name} · ${app.survivors.length} 位幸存者`;
}

async function auditSceneShaders() {
  const themes=Object.keys(app.config.BIOMES),results=[];
  for(const biome of themes) {
    const chapter=app.config.CHAPTERS.find(ch=>ch.biome===biome);
    selector.value=String(chapter.id);prepare();const before=shaderErrors.length;
    app.bullets.spawn({x:0,y:1,z:5,shotStyle:'frost'});
    app.vfx.burst(0,1,7,'#AADDFF',4,2,.5);render();
    if(app.world.river || app.world.lava) {previewShore=true;render();previewShore=false;}
    results.push(`${biome}:${shaderErrors.length===before?'通过':'失败'}`);
    status.textContent=`Three.js r187 GPU 验收 ${results.length}/${themes.length} · ${results.join('，')}`;
    await new Promise(requestAnimationFrame);
  }
  const errors=shaderErrors.length;
  selector.value='7';prepare();render();
  status.textContent=`Three.js r187 GPU 验收完成：${results.length}/${themes.length} 地图 · 编译错误 ${errors} · ${results.join('，')}${errors?` · ${shaderErrors[0].slice(0,1800)}`:''}`;
}

async function auditBossBattles(all=false) {
  const chapters=all?Object.keys(app.config.BIOMES).map(b=>app.config.CHAPTERS.find(ch=>ch.biome===b)):[app.config.CHAPTERS[6]];
  const results=[];
  for(const chapter of chapters) {
    selector.value=String(chapter.id);prepare();previewEncounterMode=true;
    for(const enemy of app.enemies) if(enemy!==app.boss) enemy.kill();
    app.expedition.clear();app.expedition.route.restTimer=1000;
    const start=all?60:40,beforeErrors=shaderErrors.length;
    app.player.z=app.boss.z-12;app.player.addUnits(start-app.player.count);app.player.shield=0;
    app.player.fireTimer=100;app.player.invulnTimer=0;
    const kinds=new Set(),frames=new Set(),poses=new Set(),hands=new Set();let minX=0,maxX=0;
    app.fsm.changeState('PLAYING');
    for(let i=0;i<60*(all?30:24) && app.fsm.currentStateId==='PLAYING';i++) {
      app.fsm.update(1/60);app.world.updateEnvironment(1/60);
      if(app.bosses.phase) {kinds.add(app.bosses.phase.kind);if(['left','right'].includes(app.bosses.phase.hand))hands.add(app.bosses.phase.hand);}
      frames.add(app.boss.lastFrameIdx);minX=Math.min(minX,app.boss.x);maxX=Math.max(maxX,app.boss.x);
      if(app.boss.art.clip!=='walk') poses.add(app.boss.art.pose);
      if(i%30===0) {
        app.skyGroup.position.z=app.camera.position.z;app.scenery.update(0,app.runTime,app.player.z);
        app.world.updateVisibility(app.camera.position.z+10);app.renderScene();
      }
    }
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
    const passed=maxX-minX>1 && poses.size>=20 && hands.size===2 && app.boss.art.mesh.visible && kinds.size===3 && app.player.count<start && shaderErrors.length===beforeErrors;
    results.push({passed,label:`第${chapter.id}关 ${chapter.biome}:${passed?'通过':'失败'}（左右手${hands.size}/2 / 技能${kinds.size} / 连续动作帧${poses.size} / ${start}→${app.player.count}）`});
    status.textContent=all?`Boss 实战验收 ${results.length}/${chapters.length} · ${results.map(r=>r.label).join('，')}`
      :`第 7 关 Boss 自动验收 · 横向走位 ${minX.toFixed(1)}～${maxX.toFixed(1)}m · 行走 ${frames.size}/12 · 攻击连续帧 ${poses.size} · 攻击 ${[...kinds].join('/')} · 站立小队 ${start} → ${app.player.count} · GPU 错误 ${shaderErrors.length}（实战循环，无手动触发技能）`;
    await new Promise(requestAnimationFrame);
  }
  if(all) status.textContent=`Boss 实战验收完成 ${results.filter(r=>r.passed).length}/${chapters.length} · GPU 错误 ${shaderErrors.length} · ${results.map(r=>r.label).join('，')}`;
}

function auditPanelRedraws() {
  prepare();previewEncounterMode=true;
  const gate=app.gates.find(g=>g.hasScrew),door=app.doors[0];
  if(!gate || !door) {status.textContent='本关没有可验收的螺丝门与破坏门，请使用第 1 关。';return;}
  for(const key of ['gates','doors','props','enemies','survivors']) for(const entity of app[key]) entity.group.visible=false;
  gate.group.visible=door.group.visible=true;
  gate.x=gate.baseX=-2.1;gate.z=13;gate.moveAmp=0;gate.group.position.set(gate.x,gate.y,gate.z);
  door.x=2.1;door.z=13;door.hp=door.maxHp=1000;door.group.position.set(door.x,door.y,door.z);
  let paints=0;const originals=[gate.refreshVisual,door.refreshVisual];
  gate.refreshVisual=function(){paints++;originals[0].call(this);};door.refreshVisual=function(){paints++;originals[1].call(this);};
  try {
    for(let i=0;i<24;i++) {gate.onBulletHit(20);door.takeDamage(1);}
    const pending=paints;render();const first=paints;render();
    status.textContent=`门牌重绘验收 · 每张 24 次命中 · 绘制前 ${pending} 次 · 首帧 ${first} 次（两张各一次） · 重复绘制新增 ${paints-first} 次 · 破坏门生命 ${door.hp} · GPU 错误 ${shaderErrors.length}`;
  } finally {[gate.refreshVisual,door.refreshVisual]=originals;}
}

// Controlled CPU submission comparison, not a GPU/phone frame-rate benchmark.
// Both paths use identical art, cameras, shader quality and reflection frames.
async function auditRenderWork() {
  prepare();app.fsm.changeState('PLAYING');app.interactions.update(0,app.currentChapter.roadWidth/2);
  app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  const results=[],objectPrototype=Object.getPrototypeOf(Object.getPrototypeOf(app.scene));
  const nativeUpdate=objectPrototype.updateMatrix;
  for(const legacy of [true,false]) {
    let compositions=0;const durations=[],calls=[];
    objectPrototype.updateMatrix=function(){compositions++;return nativeUpdate.call(this);};
    try {
      for(let i=0;i<72;i++) {
        app.scene.matrixWorldAutoUpdate=legacy;
        app.world.river?.reflections.invalidate();
        const start=performance.now();
        if(legacy) {
          app.bullets.syncVisual(app.camera);app.renderer.info.reset();app.renderer.render(app.scene,app.camera);
        } else app.renderScene();
        if(i>=12) {durations.push(performance.now()-start);calls.push(app.renderer.info.render.calls);}
        if(i===11) compositions=0;
        status.textContent=`渲染工作对照 ${legacy?'原更新路径':'可见分支复用'} ${i+1}/72`;
        await new Promise(requestAnimationFrame);
      }
      durations.sort((a,b)=>a-b);
      results.push({matrices:Math.round(compositions/60),cpu:durations[30].toFixed(2),calls:Math.round(calls.reduce((a,b)=>a+b,0)/calls.length)});
    } finally {objectPrototype.updateMatrix=nativeUpdate;app.scene.matrixWorldAutoUpdate=false;}
  }
  const [before,after]=results;render();
  status.textContent=`渲染对照完成 · 同画质/同反射 · 变换 ${before.matrices} → ${after.matrices}/帧 · CPU 提交中位 ${before.cpu} → ${after.cpu}ms · 绘制 ${before.calls} → ${after.calls} 次 · GPU 错误 ${shaderErrors.length}（桌面 CPU 数据，不代表手机帧率）`;
}

async function auditRenderPasses() {
  prepare();previewEncounterMode=true;
  app.player.addUnits(10);app.player.addShield(5);
  app.fsm.changeState('PLAYING');
  for(let i=0;i<120 && app.fsm.currentStateId==='PLAYING';i++) app.fsm.update(1/60);
  app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  const {renderer}=app,reflection=app.world.river?.reflections,shadow=renderer.shadowMap;
  const hook=reflection?.water.onBeforeRender;
  const modes=[{label:'全部重绘',reflection:true,shadow:true,times:[],calls:0}];
  if(reflection) modes.push({label:'复用水面反射',reflection:false,shadow:true,times:[],calls:0});
  if(shadow.enabled) modes.push({label:'复用阴影贴图',reflection:true,shadow:false,times:[],calls:0});
  for(let i=0;i<42;i++) {
    // Rotate measurement order and restore all renderer switches before yielding.
    for(let offset=0;offset<modes.length;offset++) {
      const sample=modes[(offset+i)%modes.length];
      const autoUpdate=shadow.autoUpdate,needsUpdate=shadow.needsUpdate;
      try {
        if(reflection) reflection.water.onBeforeRender=sample.reflection?hook:()=>{};
        if(sample.reflection) reflection?.invalidate();
        shadow.autoUpdate=sample.shadow;shadow.needsUpdate=sample.shadow;
        const start=performance.now();app.renderScene();
        if(i>=12) {sample.times.push(performance.now()-start);sample.calls+=renderer.info.render.calls;}
      } finally {
        if(reflection) reflection.water.onBeforeRender=hook;
        shadow.autoUpdate=autoUpdate;shadow.needsUpdate=needsUpdate;
      }
    }
    if(i%6===0) status.textContent=`同画质渲染通道对照 ${i+1}/42`;
    await new Promise(requestAnimationFrame);
  }
  render();
  status.textContent=`第 ${app.currentChapter.id} 关 · 同镜头、同分辨率 · ${modes.map(({label,times,calls})=>{
    times.sort((a,b)=>a-b);
    return `${label} ${Math.round(calls/times.length)} 次绘制 / CPU P95 ${times[Math.ceil(times.length*.95)-1].toFixed(1)}ms`;
  }).join(' · ')} · GPU 错误 ${shaderErrors.length}`;
}

function auditStripSubmission() {
  prepare();
  if(!app.world.river && !app.world.lava) {
    status.textContent='请选择有河流或熔岩的关卡';return;
  }
  render();
  const {renderer}=app,gl=renderer.getContext(),draw=renderer.renderBufferDirect;
  const results=[];
  try {
    for(const drawFull of [true,false]) {
      let stripTriangles=0;
      renderer.renderBufferDirect=function(camera,scene,geometry,...args) {
        if(!geometry.userData.longitudinalRows) return draw.call(this,camera,scene,geometry,...args);
        const {start,count}=geometry.drawRange;
        if(drawFull) geometry.setDrawRange(0,geometry.index.count);
        stripTriangles+=geometry.drawRange.count/3;
        try {return draw.call(this,camera,scene,geometry,...args);}
        finally {geometry.setDrawRange(start,count);}
      };
      app.world.river?.reflections.invalidate();
      app.renderScene();
      const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      results.push({stripTriangles,triangles:renderer.info.render.triangles,pixels});
    }
  } finally {renderer.renderBufferDirect=draw;}
  const [before,after]=results;
  let changed=0;
  for(let i=0;i<before.pixels.length;i+=4) {
    if(before.pixels[i]!==after.pixels[i] || before.pixels[i+1]!==after.pixels[i+1] || before.pixels[i+2]!==after.pixels[i+2]) changed++;
  }
  status.textContent=`第 ${app.currentChapter.id} 关裁剪对照 · 岸坡与液面三角形 ${before.stripTriangles} → ${after.stripTriangles} · 全部通道 ${before.triangles} → ${after.triangles} · 差异像素 ${changed}/${before.pixels.length/4} · GPU 错误 ${shaderErrors.length} · WebGL 状态 ${gl.getError()}`;
}

async function initialize(game) {
  if (app === game) return;
  app = game;
  app.renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
    const message=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n');
    shaderErrors.push(message);status.textContent=`GPU 着色器编译失败：${message.slice(0,1800)}`;
  };
  const params=new URLSearchParams(location.search);
  app.reviewBossBlendOnly=params.has('bossFadeOnly');
  if(params.has('assetAudit')) await app.assets.whenReady();
  else await app.assets.preload();
  if(params.has('mobile')) document.body.classList.add('mobile');
  const requestedQuality=params.get('quality');
  if(app.quality.valid(requestedQuality)) app.quality.setMode(requestedQuality);
  document.getElementById('quality-review').value=app.quality.mode;
  const requestedBuild=params.get('build');
  if(Object.hasOwn(BUILD_PAIRS,requestedBuild)) document.getElementById('build').value=requestedBuild;
  app.audio.muted = true;
  selector.replaceChildren();
  for (const chapter of app.config.CHAPTERS) {
    selector.add(new Option(chapter.name, chapter.id));
  }
  const requestedChapter = Number(new URLSearchParams(location.search).get('chapter'));
  if (app.config.CHAPTERS.some(chapter => chapter.id === requestedChapter)) selector.value = String(requestedChapter);
  for (const [id, spec] of Object.entries(roles)) document.getElementById('npc').add(new Option(`${spec.name} · 第 ${spec.unlock} 关解锁`, id));
  for (const [id, spec] of Object.entries(SUPPORT_ITEMS)) document.getElementById('pickup').add(new Option(spec.name, id));
  for (const [id, spec] of Object.entries(ENEMIES)) document.getElementById('enemy').add(new Option(spec.name, id));
  for (const [id, spec] of Object.entries(VESSELS)) document.getElementById('vessel').add(new Option(spec.name, id));
  for (const [id,spec] of Object.entries(app.config.WEAPONS)) document.getElementById('weapon').add(new Option(spec.name,id));
  for(const [id,spec] of Object.entries(BUILD_CARDS)) document.getElementById('skill-effect').add(new Option(spec.name,id));
  document.getElementById('skill-effect').add(new Option('冰火叠加','hybrid'));
  if(Object.hasOwn(app.config.WEAPONS,params.get('weapon'))) document.getElementById('weapon').value=params.get('weapon');
  if(Object.hasOwn(roles,params.get('npc'))) document.getElementById('npc').value=params.get('npc');
  document.getElementById('enemy').value = 'BomberEnemy';
  preview();
  if(params.has('assetAudit')) {
    await app.assets.whenReady();render();
    const keys=Object.keys(app.assets.loadedKeys);
    const bytes=keys.reduce((sum,key)=>{const image=app.assets.textures[key].image;return sum+(image?.width || 0)*(image?.height || 0)*4;},0);
    status.textContent=`按需加载 · ${keys.length}/${Object.keys(app.assets.manifest).length} 张 · 原图 RGBA 估算 ${(bytes/1048576).toFixed(1)} MiB（非实际显存） · 待加载 ${app.assets.pending.size} · 资源错误 ${Object.keys(app.assets.errors).length} · GPU 错误 ${shaderErrors.length} · 已加载：${keys.join(', ')}`;
    return;
  }
  for (const key of ['harbor_horizon_v2','neon_city_horizon_v2','toxic_lowlands_horizon_v2','orbital_station_horizon_v2','survivors_sheet_v1','specialists_sheet_v1','zombie_variants_v1','marine_painted_metal_v1','marine_teak_deck_v1','marine_cabin_windows_v1','vessel_wake_v1']) {
    app.assets.onTextureReady(key, render);
  }
  app.assets.preload().then(render);
  if(params.has('shaderAudit')) {await auditSceneShaders();return;}
  if(params.get('renderAudit')==='strips') {auditStripSubmission();return;}
  if(params.get('renderAudit')==='passes') {await auditRenderPasses();return;}
  if(params.has('renderAudit')) {await auditRenderWork();return;}
  if(params.has('bossAudit')) {await auditBossBattles(params.get('bossAudit')==='all');return;}
  if(params.has('bossShoulder')) {previewBossShoulder();return;}
  if(params.has('monsterAudit')) {await app.assets.whenReady();await auditMonsterAttacks();return;}
  if(params.has('monsterMotion')) {await app.assets.whenReady();previewMonsterAttack(params.get('monsterMotion'),params.get('monsterFrame'));return;}
  if(params.has('bossMotion')) {previewBossMotion(params.get('pose'));return;}
  if(params.has('panelAudit')) {auditPanelRedraws();return;}
  for (const key of ['canyon_horizon_v2','glacier_horizon_v2','desert_horizon_v2','volcanic_horizon_v2','terrain_rock_surfaces_v1','riverbank_gravel_v1','shore_foam_mask_v1','lava_flow_v1','basalt_bank_v1','player_loadouts_a_v2','player_loadouts_b_v2','player_supports_v1']) app.assets.onTextureReady(key, render);
  if (new URLSearchParams(location.search).has('shore')) previewShoreline();
  if(params.has('lavaTime') && app.world.lava) {
    app.world.lava.update(Math.max(0,Number(params.get('lavaTime')) || 0));
    render();
  }
  if (new URLSearchParams(location.search).has('motion') && (app.world.river || app.world.lava)) playRiverDemo();
  if(['water','buildings','containers','bankProps'].includes(params.get('materials'))) previewMaterials(params.get('materials'));
  const requestedEncounter = new URLSearchParams(location.search).get('encounter');
  if (['holdout','hunt','airraid'].includes(requestedEncounter)) {
    document.getElementById('encounter').value = requestedEncounter;
    previewEncounter();
  }
  if (new URLSearchParams(location.search).has('upgrade')) previewUpgrade();
  if(params.has('boss')) previewBoss(params.get('boss')==='play',null,params.get('boss')==='weapon');
  const requestedVessel = new URLSearchParams(location.search).get('vessel');
  if (Object.hasOwn(VESSELS, requestedVessel)) {
    document.getElementById('vessel').value = requestedVessel;
    previewVessel();
  }
  const requestedEnemy = new URLSearchParams(location.search).get('monster');
  if (Object.hasOwn(ENEMIES, requestedEnemy)) {
    document.getElementById('enemy').value = requestedEnemy;
    previewEnemy();
    if(params.has('monsterPlay')) document.getElementById('enemy-demo').click();
  }
  if(params.has('squad')) previewSquad(params.has('supports'));
  if(Object.hasOwn(roles,params.get('npc'))) document.getElementById('preview-npc').click();
  if(params.has('aim')) previewAim();
  if(params.has('route')) previewRoute(params.get('route')==='still');
  if(Object.hasOwn(ROUTE_EVENTS,params.get('event'))) previewRouteEvent(params.get('event'),params.has('eventSnapshot'));
  if(params.has('evolution')) previewEvolution();
  if(Object.hasOwn(BUILD_CARDS,params.get('skill')) || params.get('skill')==='hybrid') {
    document.getElementById('skill-effect').value=params.get('skill');previewSkill(params.has('skillSnapshot'));
  }
  if(params.has('branch')) {
    document.getElementById('branch-kind').value=params.get('branch')==='elite'?'elite':'supply';previewBranch(params.get('branchSnapshot'));
  }
  if(params.has('threats')) previewThreats(params.has('threatSnapshot'));
  if(params.has('range')) previewRange(params.has('rangeSnapshot'));
  if(params.has('contact')) previewContact(params.get('contact'));
  if(params.has('tactics')) previewTactics(params.get('tactics'));
  if(params.has('effects')) previewEffectBatch(params.get('batch')!=='0');
  if(['scout','supply','assault','cargo'].includes(params.get('drone'))) {
    previewDroneModel(params.get('drone'),params.get('view')==='front');
  }
  if(params.has('sceneClose') && app.scenery.depth) {
    prepare();previewMaterial={kind:'landmark',object:app.scenery.items[0].plane};
    for(const key of ['enemies','props','gates','doors','survivors']) for(const entity of app[key]) entity.group.visible=false;
    app.player.group.visible=false;app.ui.interface.canvas.style.visibility='hidden';
    if(app.hud.canvas)app.hud.canvas.style.visibility='hidden';
    render();status.textContent='场景近看：实体地标、材质与地面衔接；点击场景预览恢复正常视角。';
  }
  const uiScreen=params.get('ui');
  if(uiScreen==='lobby') app.fsm.changeState('LOBBY');
  else if(uiScreen==='campaign') {
    app.saveData.cleared=[2,7,11,111,112];
    app.saveData.bestRatings={'2:normal':83,'7:normal':92,'11:normal':88};
    app.fsm.changeState('LOBBY');app.ui.openCampaign();render();
  }
  else if(uiScreen==='pause') {app.ui.showScreen('paused');}
  else if(uiScreen==='victory' || uiScreen==='defeat') {
    app.kills=38;app.runGold=260;app.runTime=138.4;app.fsm.changeState(uiScreen==='victory'?'VICTORY':'DEFEAT');
  }
}

function connect() {
  if (frame.contentWindow.gameApp) initialize(frame.contentWindow.gameApp);
  else frame.contentWindow.addEventListener('game:ready', event => initialize(event.detail.app), { once: true });
}

function previewContact(mode) {
  prepare();
  for(const enemy of app.enemies) enemy.dispose();app.enemies=[];app.boss=null;app.bosses.clear();app.expedition.clear();
  app.player.addUnits(10-app.player.count);app.player.shield=mode==='shield'?1:0;app.player.invulnTimer=0;app.player.fireTimer=100;
  const enemy=app.levels.spawnEnemy('PanHuEnemy',0,1);enemy.movementLocked=true;enemy.abilityCooldown=100;
  if(mode==='bulldozer') app.player.enableBulldozer();
  app.fsm.changeState('PLAYING');
  if(mode==='dodge') app.dodge.trigger(1);
  const before=app.player.count,shield=app.player.shield;
  app.fsm.update(1/60);app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  status.textContent=`撞击验收（${mode || 'normal'}）：队员 ${before} → ${app.player.count}，护盾 ${shield} → ${app.player.shield}，怪物${enemy.dead?'已被碾压':'仍存活'}；真实战斗循环结算，已关闭测试小队开火`;
}

function previewTactics(mode) {
  prepare();previewAimMode=true;app.player.addUnits(10);app.player.update(.3,0,app.currentChapter.roadWidth/2,0);
  app.fsm.changeState('PLAYING');
  if(mode==='triangle') app.player.toggleFormation();
  if(mode==='counter') {app.player.shield=0;app.dodge.trigger(1);app.interactions.damagePlayer(1);}
  app.player.update(.3,0,app.currentChapter.roadWidth/2,0);app.player.fireTimer=0;
  app.combat.updateShooting(0);app.combat.updateBullets(.025);
  app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  status.textContent=`战术实弹定格：${mode==='counter'?'精准闪避反击，下一轮齐射强化／穿透／击退':mode==='triangle'?'三角阵集中破甲':'圆阵扩大两侧火力覆盖'}；枪口、弹体与实际战斗共用`;
}

function previewEffectBatch(batched=true) {
  prepare();
  app.effectBatches.setEnabled(true);
  for(let i=0;i<64;i++) app.bullets.spawn({x:(i%8-3.5)*.65,y:1,z:3+Math.floor(i/8)*2.2,color:i%2?'#FFD23F':'#4DE8FF'});
  for(let i=0;i<260;i++) {
    const p=app.vfx.particles.acquire();p.life=p.maxLife=.5;
    p.mesh.visible=true;p.mesh.position.set((i%20-9.5)*.3,.4+i%7*.18,3+Math.floor(i/20)*1.2);
    p.mesh.scale.setScalar(.7+i%4*.2);p.mat.color.set(i%2?'#FF8A2B':'#B8F7FF');p.mat.opacity=.35+i%4*.15;
  }
  for(let i=0;i<16;i++) {
    const g=app.vfx.glows.acquire();g.life=g.maxLife=.5;g.sprite.visible=true;
    g.sprite.position.set((i%4-1.5)*1.1,1,4+Math.floor(i/4)*4);g.sprite.scale.setScalar(.6);g.mat.opacity=.45;
  }
  render();app.effectBatches.setEnabled(batched);render();
  status.textContent=`同画质特效对照：64 发普通子弹、260 颗碎片、16 个光晕，${batched?'实例批量绘制':'原逐物体绘制'}；仅切换提交方式，位置／形状／颜色／透明度一致`;
}

frame.addEventListener('load', connect);
frame.src=frame.dataset.src;

document.getElementById('scene').onclick = () => app && preview();
selector.onchange = () => app && preview();
document.getElementById('mobile').onclick = () => document.body.classList.toggle('mobile');
document.getElementById('rescue').onclick = () => {
  if (!app) return;
  prepare();
  const before = app.player.count;
  for (const npc of app.survivors) {
    app.rescues.rescue(npc);
    npc.update(0.8, app.runTime, app.player);
  }
  const rewardState = () => JSON.stringify([app.player.count, app.player.shield, app.player.droneCount, app.player.damageMult, app.player.fireRateMult, app.skillEnergy, app.runGold, app.pendingAirstrikes.length]);
  const once = rewardState();
  for (const npc of app.survivors) app.rescues.rescue(npc);
  const ok = app.rescuedRoles.length === app.survivors.length && once === rewardState();
  status.textContent = ok ? `通过：${app.survivors.length} 类救援各发放一次；+${app.player.count - before} 人 / ${app.player.shield} 盾 / ${app.player.droneCount} 无人机 / ${app.skillEnergy} 充能` : '救援测试失败';
  render();
};
document.getElementById('preview-npc').onclick = () => {
  if (!app) return;
  prepare();
  const old = app.survivors.shift();
  old?.dispose();
  const role = document.getElementById('npc').value;
  const npc = app.rescues.spawn(role, 0, 7);
  app.ui.showRadio(npc, false);
  status.textContent = `${npc.spec.name}：${npc.spec.reward}`;
  render();
};
document.getElementById('preview-pickup').onclick = () => {
  if (!app) return;
  prepare();
  const kind = document.getElementById('pickup').value;
  previewPickup = app.levels.spawnProp(kind, 0, 7);
  status.textContent = `${SUPPORT_ITEMS[kind].name}：${SUPPORT_ITEMS[kind].reward}`;
  render();
};
document.getElementById('collect-pickup').onclick = () => {
  if (!previewPickup) return;
  const collected = app.interactions.collectSupportItem(previewPickup);
  status.textContent = collected ? `已拾取 ${SUPPORT_ITEMS[previewPickup.kind].name}，效果已生效` : '该道具已拾取，不会重复发奖';
  render();
};
function previewEnemy() {
  if (!app) return;
  prepare();
  for (const npc of app.survivors) npc.group.visible = false;
  app.ui.setPreviewHidden('roster');
  const id = document.getElementById('enemy').value;
  const enemy = app.levels.spawnEnemy(id, 0, 10);
  enemy.update(0.01, 0.1, 0, 0, 5, app.vfx);
  render();
  status.textContent = `${enemy.spec.name}：${enemy.spec.description || '四帧行走动作与近战攻击'}`;
  return enemy;
}
document.getElementById('bomber').onclick = previewEnemy;
document.getElementById('monster-motion').onclick=async()=>{await app.assets.whenReady();previewMonsterAttack(document.getElementById('enemy').value);};
document.getElementById('monster-audit').onclick=async()=>{await app.assets.whenReady();await auditMonsterAttacks();};
function monsterArena(id) {
  prepare();previewEncounterMode=true;
  for(const key of ['enemies','props','gates','doors','survivors']) {for(const entity of app[key])entity.dispose();app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.expedition.route.restTimer=1000;
  app.currentChapter={...app.currentChapter,moveSpeed:0};
  Object.assign(app.player,{x:0,targetX:0,z:0,forwardSpeed:0,fireTimer:1000,invulnTimer:1000});
  const enemy=app.levels.spawnEnemy(id,0,ENEMY_ATTACKS[ENEMIES[id]?.ability]?.dash?12:8);
  enemy.abilityCooldown=100;enemy.hp=enemy.maxHp=1e6;
  const ally=app.levels.spawnEnemy('LittleEnemy',3,enemy.z+1);ally.hp*=.3;ally.movementLocked=true;ally.abilityCooldown=100;
  previewMonster=enemy;app.ui.interface.canvas.style.visibility='hidden';app.hud.canvas.style.visibility='hidden';
  return enemy;
}
function previewMonsterAttack(id,frame=null) {
  if(!ENEMIES[id] || id==='BOSSEnemy')id='SpitterEnemy';
  document.getElementById('enemy').value=id;
  const enemy=monsterArena(id);enemy.movementLocked=true;
  app.fsm.changeState('PLAYING');app.enemyAbilities.cast(enemy,attackKind(enemy));
  if(frame!==null && Number.isFinite(Number(frame))) {
    const art=enemy.attackArt;art.age=1;art.frameFloat=Math.max(0,Math.min(11,Number(frame)));art.draw();
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
    status.textContent=`怪物攻击定格 · ${enemy.spec.name} · 姿态 ${art.frameFloat.toFixed(2)} · GPU 错误 ${shaderErrors.length}`;
    return;
  }
  animateDemo(()=>{
    if(app.fsm.currentStateId!=='PLAYING')return false;
    const art=enemy.attackArt;
    if(enemy.dead) {
      status.textContent=`${enemy.spec.name} · 自爆完成 · GPU 错误 ${shaderErrors.length}`;return false;
    }
    if(!enemy.casting && !art?.active && enemy.abilityCooldown>1) {
      enemy.x=0;enemy.z=8;enemy.abilityCooldown=.9;enemy.recoveryTimer=0;
    }
    // Close-up uses the actual battle timers; only actor translation and the
    // inspection camera are held still between attacks.
    app.cameraPos.set(enemy.x,3.4,enemy.z-6.3);app.cameraLook.set(enemy.x,enemy.spriteH*.52,enemy.z);
    app.camera.position.copy(app.cameraPos);app.camera.lookAt(app.cameraLook);
    app.requestRender();
    status.textContent=`怪物连续攻击 · ${enemy.spec.name} · ${art?.mode || '准备'} / ${(art?.frameFloat || 0).toFixed(2)} · 出手 ${app.enemyAbilities.pending.some(c=>c.source===enemy && c.launched)?'已发射':'准备中'} · GPU 错误 ${shaderErrors.length}`;
  });
  render();
}
async function auditMonsterAttacks() {
  const results=[];
  for(const id of Object.keys(ENEMIES).filter(id=>id!=='BOSSEnemy')) {
    const enemy=monsterArena(id),before=shaderErrors.length;
    app.player.invulnTimer=1000;app.fsm.changeState('PLAYING');
    const began=app.enemyAbilities.cast(enemy,attackKind(enemy)),cast=app.enemyAbilities.pending.find(c=>c.source===enemy);
    const poses=new Set([0]);let visible=false,launched=false,anchored=true;
    for(let i=0;i<200 && began && (enemy.casting || enemy.attackArt.active);i++) {
      app.runTime+=1/60;app.enemyAbilities.update(1/60);
      enemy.update(1/60,app.runTime,0,0,app.currentChapter.roadWidth/2,null);
      const art=enemy.attackArt;poses.add(Math.floor(art.frameFloat));launched ||= !!cast.launched;
      visible ||= art.view.mesh.visible;
      anchored &&= Math.abs(art.view.mesh.position.y-art.view.span/2)<1e-6 && enemy.group.scale.x===enemy.baseScale && enemy.group.scale.y===enemy.baseScale;
      if(i%5===0)render();
    }
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
    const passed=began && visible && anchored && poses.size>=(id==='BomberEnemy'?6:12) && (!isRangedAttack(cast.kind) || launched) && shaderErrors.length===before;
    results.push({id,passed,poses:poses.size});
    status.textContent=`怪物动作验收 ${results.length}/29 · ${enemy.spec.name} ${passed?'通过':'失败'} · ${poses.size} 个姿态 · GPU 错误 ${shaderErrors.length}`;
    await new Promise(requestAnimationFrame);
  }
  status.textContent=`怪物动作验收完成 ${results.filter(r=>r.passed).length}/29 · GPU 错误 ${shaderErrors.length} · ${results.filter(r=>!r.passed).map(r=>`${r.id}:${r.poses}帧`).join('，') || '近战、冲锋、远程和辅助动作全部通过'}`;
}
document.getElementById('enemy-demo').onclick = () => {
  const enemy = previewEnemy();
  if (!enemy) return;
  for(const other of app.enemies) if(other!==enemy) other.dispose();
  app.enemies=[enemy];app.boss=null;app.bosses.clear();app.expedition.clear();
  for(const key of ['props','gates','doors','survivors']) {app[key].forEach(entity=>entity.dispose());app[key]=[];}
  enemy.z = 21;
  enemy.maxHp*=4;enemy.hp=enemy.maxHp;
  enemy.abilityCooldown = 0.2;
  app.player.addUnits(10);
  app.player.addShield(4);previewEncounterMode=true;
  if (['heal','ward','rally','purify'].includes(enemy.spec.ability)) {
    const ally = app.levels.spawnEnemy('LittleEnemy', 1.8, 24);
    ally.hp *= 0.3;
  }
  if(enemy.spec.ability==='leech') enemy.hp*=.5;
  app.fsm.changeState('PLAYING');
  animateDemo(() => {
    if(enemy.dead || app.player.count<=0 || app.runTime>=20) {
      if(app.fsm.currentStateId==='PLAYING') {app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');}
      return false;
    }
  });
};
function playRiverDemo() {
  if (!app) return;
  if (demoFrame !== null) { stopDemo(); return; }
  if (!app.world.river && !app.world.lava) {
    status.textContent = '海港、峡谷、冰川、沙海和熔岩主题可查看河道动态';
    return;
  }
  animateDemo(dt => {
    // Normal gameplay/lobby already advances the water once in the iframe loop.
    if(app.fsm.currentStateId==='PAUSED') {
      (app.world.river || app.world.lava)?.update(dt);
      app.scenery.weatherSystem.update(dt,app.player.z);
    }
  });
  document.getElementById('river-demo').textContent = '暂停河流动态';
  status.textContent = app.world.lava?'熔岩动态：气泡鼓起破裂，熔滴回落，岸边结壳保持稳定'
    :`水岸动态：波浪推进、拍岸泡沫和湿润岸坡${app.scenery.weatherSystem.rain?'；雨丝与水面雨纹':''}${app.world.river.boats.length?`；${app.world.river.boats.length} 艘船沿双向航道行驶`:''}`;
}
document.getElementById('river-demo').onclick = playRiverDemo;
function previewShoreline() {
  if (!app) return;
  if (!app.world.river && !app.world.lava) selector.value = '2';
  prepare();previewShore = true;
  render();
  status.textContent = app.world.lava?'熔岩岸线近景：结壳与玄武岩坡相接，热光沿裂缝变化；可播放河流动态':'水岸近景：浅水砾石、湿石滩和贴岸泡沫；播放河流动态可检查冲岸与回落';
}
document.getElementById('preview-shore').onclick = previewShoreline;
function previewMaterials(kind) {
  if(!app) return;
  if(kind==='bankProps'?!app.scenery.items.some(item=>item.plate):app.currentChapter.biome!=='harbor') selector.value='1';
  prepare();
  let object=null;
  if(kind==='buildings') object=app.worldGroup.children.find(node=>node.name==='滨水建筑');
  else if(kind==='containers') object=app.scenery.items.find(item=>item.plane.name==='实体集装箱')?.plane;
  else if(kind==='bankProps') object=app.scenery.items.find(item=>item.plate && item.plane.name!=='实体集装箱')?.plane;
  if(kind!=='water' && !object) {render();return;}
  previewMaterial={kind,object};document.getElementById('material-view').value=kind;
  app.world.river?.update(.01);render();
  const material=Array.isArray(object?.material)?object.material.find(m=>m.map):object?.material;
  const texture=material?.map;
  status.textContent=`环境材质近景：生成纹理、真实体积与水面反光；水波动态可点“播放河流动态”${texture?` · 贴图 ${texture.userData.ready?'就绪':'等待'} ${texture.image.width}×${texture.image.height}`:''}`;
  if(new URLSearchParams(location.search).has('motion')) playRiverDemo();
}
document.getElementById('preview-material').onclick=()=>previewMaterials(document.getElementById('material-view').value);
function previewVessel() {
  if (!app) return;
  if (!app.world.river?.boats.length) selector.value = '1';
  prepare();
  const river = app.world.river;
  if (!river) return;
  const type = document.getElementById('vessel').value;
  const boat = river.boats.find(vessel => vessel.type === type);
  for (const other of river.boats) other.z = river.maxZ - 20;
  boat.x = -22; boat.z = 28;
  previewBoat = boat;
  // Fixed oblique camera shows real hull depth while the vessel follows its lane.
  render();
  status.textContent = `${boat.spec.name} · 船首与航向一致，可播放河流动态检查连续运动`;
}
document.getElementById('preview-vessel').onclick = previewVessel;
function previewEncounter() {
  if (!app) return;
  prepare();
  previewEncounterMode = true;
  const kind = document.getElementById('encounter').value;
  const stage = app.expedition.stages.find(s => s.kind === kind);
  for (const previous of app.expedition.stages) if (previous.index < stage.index) {
    previous.state = 'done';previous.marker.visible = false;
  }
  app.expedition.completed = stage.index;
  for(const branch of app.expedition.branches.choices) if(branch.z<stage.z) {branch.state='skipped';branch.marker.visible=false;}
  app.player.z = stage.z;
  app.player.addUnits(10);app.player.addShield(4);
  app.cameraPos.z = app.player.z - 10.5;
  app.cameraLook.z = app.player.z + 10;
  app.camera.position.copy(app.cameraPos);app.camera.lookAt(app.cameraLook);
  app.fsm.changeState('PLAYING');app.expedition.update(0);
  status.textContent = `${stage.name}试玩：边走边战，A / D 或拖动换道；清场立即结算，错过继续前进`;
}
function previewUpgrade() {
  previewEncounter();
  if (!app) return;
  const mission = app.expedition;
  if(new URLSearchParams(location.search).get('upgrade')==='evolution') {
    const core=document.getElementById('build').value;
    for(const id of [core,BUILD_PAIRS[core]]) grantSupport(app,UPGRADES[id].effects);
    mission.offerBonus('精英路线胜利');
  } else {mission.enemies.forEach(e=>e.kill());mission.complete();}
  app.player.update(.3,app.runTime,app.currentChapter.roadWidth/2,0);
  mission.syncHud();render();
  status.textContent = '战术强化预览：点击卡片或按 1 / 2 / 3，效果立即应用并恢复战斗';
}
document.getElementById('preview-encounter').onclick = previewEncounter;
function previewThreats(snapshot=false) {
  if(!app) return;
  document.getElementById('encounter').value='holdout';previewEncounter();
  for(const enemy of app.enemies) if(!enemy.expedition && !enemy.isBoss) enemy.kill();
  const edge=app.currentChapter.roadWidth/2-1,p=app.player;
  for(const [type,x,distance] of [['RunnerEnemy',-edge,20],['RunnerEnemy',edge,20],['ChargerEnemy',edge*.6,25],['SpitterEnemy',-edge,35],['FrostEnemy',edge,37]]) {
    const enemy=app.levels.spawnEnemy(type,x,p.z+distance,(app.currentChapter.hpScale || 1)*.8*app.activeDiff.hpMult,app.activeDiff.speedMult);
    enemy.expedition=true;app.expedition.enemies.push(enemy);
    if(type==='RunnerEnemy') app.enemyAbilities.armEntry(enemy);
  }
  status.textContent='主动进攻训练：观察蓄力动作、飞行弹道和冲锋扬尘，拖动／A D 横移，Shift 闪避；击杀蓄力怪可打断';
  if(snapshot) {
    for(let i=0;i<103;i++) app.fsm.update(1/60);
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');app.ui.setPreviewHidden('expedition');render();
    status.textContent+=' · 实战定格';
  }
}
document.getElementById('threat-demo').onclick=()=>previewThreats();
function previewRange(snapshot=false) {
  if(!app) return;
  prepare();previewEncounterMode=true;
  for(const key of ['enemies','props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.enemyAbilities.clear();app.expedition.clear();
  app.player.addUnits(8-app.player.count);app.player.addShield(4);app.player.setWeapon('Gatlin');
  app.player.z=0;app.player.x=app.player.targetX=0;
  for(const [id,x,z] of [['SpitterEnemy',-2,62],['MortarEnemy',2,78]]) app.levels.spawnEnemy(id,x,z,2,1);
  app.cameraPos.set(0,9.5,-10.5);app.cameraLook.set(0,1,10);
  app.fsm.changeState('PLAYING');
  if(snapshot) {
    for(let i=0;i<50;i++)app.fsm.update(1/60);
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');
  }
  render();
  status.textContent=`远距离对射 · 加特林射程 ${app.config.WEAPONS.Gatlin.range} 米 · 喷吐者和炮尸会先预警开火`;
}
document.getElementById('preview-upgrade').onclick = previewUpgrade;
function previewEvolution() {
  if(!app) return;
  prepare();const core=document.getElementById('build').value;
  for(const id of [core,BUILD_PAIRS[core]]) grantSupport(app,UPGRADES[id].effects);
  app.fsm.changeState('PLAYING');app.expedition.offerBonus('流派进阶');
  status.textContent='进阶二选一各有收益和代价；也可选择第三张生存卡，按 1 / 2 / 3 装配';
}
function previewBranch(snapshot=null) {
  if(!app) return;
  prepare();previewEncounterMode=true;
  const choice=app.expedition.branches.choices[0],side=document.getElementById('branch-kind').value==='elite'?-1:1;
  for(const stage of app.expedition.stages) if(stage.z<choice.z) {stage.state='done';stage.marker.visible=false;app.expedition.completed++;}
  for(const enemy of app.enemies) if(!enemy.isBoss) enemy.kill();
  app.player.addUnits(18);app.player.addShield(4);app.player.setWeapon('Gatlin');
  grantSupport(app,UPGRADES[document.getElementById('build').value].effects);
  const distance=snapshot==='reward'?0:snapshot?18:35;
  app.player.z=choice.z-distance;app.player.x=app.player.targetX=side*app.currentChapter.roadWidth/4;
  app.cameraPos.set(app.player.x*.48,9.5,app.player.z-10.5);app.cameraLook.set(app.player.x*.35,1,app.player.z+10);
  app.fsm.changeState('PLAYING');
  if(distance===0) app.expedition.branches.update();
  app.expedition.syncHud();
  if(snapshot) {
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  }
  status.textContent=snapshot==='reward'?'补给奖励图标预览':'路线图标预览：左侧补给箱，右侧精英标记';
}
document.getElementById('preview-evolution').onclick=previewEvolution;
document.getElementById('preview-branch').onclick=()=>previewBranch();
function previewSquad(supports=false) {
  if(!app) return;
  prepare();previewSquadMode=true;
  for(const npc of app.survivors) npc.group.visible=false;
  app.ui.setPreviewHidden('roster');app.ui.setPreviewHidden('expedition');
  app.player.addUnits(4);app.player.setWeapon(document.getElementById('weapon').value);
  if(supports) {app.player.enableTank();app.player.enableDrone();app.player.enableBulldozer();app.player.setSkateboardVisible(true);}
  render();
  animateDemo(dt=>{
    app.runTime+=dt;app.player.update(dt,app.runTime,app.currentChapter.roadWidth/2,10.2,supports?'SLIDING':'GROUND');
  });
  status.textContent=`玩家动作预览：四帧跑步、${Object.keys(app.config.WEAPONS).length} 种武器独立持枪姿势；切换武器可检查换装过渡`;
}
function previewDroneModel(kind,front) {
  const cargo=kind==='cargo';
  if(cargo) previewRouteEvent('supply',true);
  else prepare();
  const player=app.player;
  const view=app.expedition.events.view,event=app.expedition.events.active;
  if(cargo && !view?.drone) return;
  if(!cargo) {
    player.enableDrone();
    if(kind!=='scout') {
      for(const id of ['droneCore','droneRelay',kind==='supply'?'supplyWing':'assaultWing']) app.builds.acquire(id);
    }
    player.unitsRoot.visible=false;
    player.auraRing.visible=false;
    player.levelUpRing.visible=false;
  }
  const figure=cargo?view.drone:player.drones[0].userData.art.figure;
  previewDrone={figure,front,cargo};
  app.ui.interface.canvas.style.visibility='hidden';
  if(app.hud.canvas) app.hud.canvas.style.visibility='hidden';
  render();
  let time=event?.elapsed ?? 0;
  animateDemo(dt=>{
    time+=dt;
    if(cargo) view.sync({kind:'supply',target:event.target,elapsed:time});
    else {
      player.targetX=Math.sin(time*1.8)*.70;
      player.update(dt,time,app.currentChapter.roadWidth/2,8);
    }
  });
  status.textContent=`${figure.name} · 相邻旋翼反向转动 · ${front?'机首视角':'机尾视角'}`;
}
function previewAim() {
  if(!app) return;
  previewSquad(false);stopDemo();previewAimMode=true;
  app.player.update(.3,0,app.currentChapter.roadWidth/2,10);
  app.player.fireTimer=0;app.combat.updateShooting(0);
  // Freeze real shots just beyond each muzzle so page inspection is repeatable.
  app.combat.updateBullets(.025);render();
  status.textContent=`正后方射击快照：枪身朝前，枪口光与实弹同源；可检查 ${Object.keys(app.config.WEAPONS).length} 种持枪姿势`;
}
function previewRoute(still=false) {
  if(!app) return;
  prepare();previewEncounterMode=true;
  for(const enemy of app.enemies) if(!enemy.isBoss) enemy.kill();
  app.player.addUnits(12);app.player.addShield(6);app.player.setWeapon(document.getElementById('weapon').value);
  app.player.z=app.currentChapter.baseLength-45;
  app.cameraPos.set(0,9.5,app.player.z-10.5);app.cameraLook.set(0,1,app.player.z+10);
  app.fsm.changeState('PLAYING');app.expedition.update(.01);
  status.textContent='沿途战斗试玩：已跳过原开局；混合敌群持续补充，途中任务持续前进；清场后可选强化';
  if(still) {
    for(let i=0;i<180 && app.fsm.currentStateId==='PLAYING';i++) {app.fsm.update(1/30);app.world.updateEnvironment(1/30);}
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
    status.textContent=`沿途战斗实战快照：${app.expedition.route.wave} 波 / ${app.expedition.route.spawned} 敌人 / 击杀 ${app.kills} · 按 P 继续`;
  }
}
function previewRouteEvent(kind,still=false) {
  if(!app) return;
  const regionChapter={convoy:501,nest:601,crystals:701,iceCrossing:801,relayBreach:901}[kind];
  if(regionChapter && app.currentChapter.frontierEvent!==kind) selector.value=String(regionChapter);
  if(kind==='airdrop' && Number(selector.value)<2) selector.value='2';
  prepare();previewEncounterMode=true;
  document.getElementById('route-event').value=kind;
  app.player.addUnits(6);app.player.addShield(5);
  const events=app.expedition.events,event=events.events.find(e=>e.kind===kind);
  if(!event) return;
  for(const stage of app.expedition.stages) if(stage.z<event.z) {stage.state='done';stage.marker.visible=false;app.expedition.completed++;}
  for(const choice of app.expedition.branches.choices) if(choice.z<event.z) {choice.state='previewSkipped';choice.marker.visible=false;}
  for(const prior of events.events) if(prior.index<event.index) prior.state='missed';
  app.player.z=event.z;app.player.x=app.player.targetX=0;
  app.cameraPos.set(0,9.5,app.player.z-10.5);app.cameraLook.set(0,1,app.player.z+10);
  app.fsm.changeState('PLAYING');events.begin(event);app.expedition.route.update(.01,null);
  app.expedition.syncHud();
  if(still) {
    const params=new URLSearchParams(location.search);
    const age=Math.max(0,Math.min(6,Number(params.get('eventAge')) || 0));
    for(let i=0;i<age*60 && app.fsm.currentStateId==='PLAYING';i++) app.fsm.update(1/60);
    if(kind==='airdrop' && params.has('airdropClose') && events.view) previewMaterial={kind,object:events.view.objective};
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
  }
  status.textContent=`途中事件 · 自动开火，拖动换道；P 暂停／继续。奖励直接生效，不弹出选卡。`;
}
document.getElementById('event-demo').onclick=()=>previewRouteEvent(document.getElementById('route-event').value);
document.getElementById('preview-squad').onclick=()=>previewSquad(false);
document.getElementById('preview-aim').onclick=previewAim;
document.getElementById('preview-supports').onclick=()=>previewSquad(true);
document.getElementById('route-demo').onclick=()=>previewRoute(false);
document.getElementById('weapon').onchange=()=>{
  if(previewAimMode) previewAim();
  else if(previewSquadMode) {app.player.setWeapon(document.getElementById('weapon').value);}
};
function previewBossShoulder(play=false) {
  selector.value='11';
  previewBoss(true);
  app.expedition.clear();
  app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;
  app.player.shield=0;
  app.bosses.weaponNext=false;
  app.bosses.cooldown=1;
  app.world.updateCamera(1);
  if(!play) {
    app.fsm.changeState('PAUSED');
    app.ui.setPreviewHidden('pause');
  }
  render();
  status.textContent=play
    ?'第 11 关肩甲演示 · 先离开冲锋预警，再移到亮起的肩甲一侧开火'
    :'第 11 关肩甲演示 · 点击「开始试玩」迎战';
}

function previewBossMotion(pose) {
  previewBoss(true);app.expedition.clear();app.expedition.route.restTimer=1000;
  app.boss.hp=app.boss.maxHp=1e6;app.player.invulnTimer=1000;app.player.fireTimer=1000;
  app.ui.interface.canvas.style.visibility='hidden';app.hud.canvas.style.visibility='hidden';
  const query=new URLSearchParams(location.search);
  if(query.get('hand')==='right') for(const action of ['weapon','throw','sweep','channel'])app.boss.art.handCounts[action]=1;
  if(pose==='slam' || query.has('bossSkill')) {app.bosses.attackIndex=pose==='slam'?1:Math.max(0,Math.min(1,Number(query.get('bossSkill')) || 0));app.bosses.begin(app.boss);}
  if(pose!==null && (/^(?:[0-9]|1[01])$/.test(pose) || pose==='slam')) {
    for(let i=0;i<3600;i++) {
      app.fsm.update(1/60);
      if(pose==='slam'?app.boss.art.clip==='slam' && app.boss.art.frameFloat>=app.boss.art.spec.slam.contact && app.boss.art.mode==='release':app.boss.art.clip!=='walk' && app.boss.art.frame===Number(pose)) break;
    }
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');
    app.cameraPos.set(app.boss.x,4.6,app.boss.z-10);app.cameraLook.set(app.boss.x,2.1,app.boss.z);
    const params=new URLSearchParams(location.search),sampled=Number(params.get('motionFrame'));
    if(params.has('motionFrame') && Number.isFinite(sampled)) {
      app.boss.art.frameFloat=Math.max(0,Math.min(app.boss.art.spec[app.boss.art.clip].frames.length-1,sampled));app.boss.art.draw();
    }
    render();
    status.textContent=`首领动作定格 · ${app.boss.displayName} · ${app.boss.art.pose} · ${{left:'左手',right:'右手',both:'双手',cannon:'肩炮'}[app.boss.art.hand]} · ${app.boss.art.mode} · GPU 错误 ${shaderErrors.length}`;
  } else status.textContent='首领自然动作演示 · 实际攻击流程；P 暂停 · 小队停止开火，便于观察蓄力、出手和收招';
}

function previewBoss(play=false,skill=null,weapon=false) {
  if(!app) return;
  prepare();previewEncounterMode=true;
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.kill();
  for(const key of ['props','gates','doors','survivors']) for(const entity of app[key]) entity.group.visible=false;
  for(const npc of app.survivors) npc.dispose();
  app.survivors=[];
  app.expedition.stages=[];
  app.player.z=0;app.player.addUnits(10);app.player.addShield(8);
  app.boss.z=16;app.boss.group.position.z=16;
  const core=document.getElementById('build').value;
  if(skill) equipSkill(skill);
  else for(const id of [core,BUILD_PAIRS[core]]) grantSupport(app,UPGRADES[id].effects);
  app.bossEngaged=true;app.inBossArena=true;
  app.cameraPos.set(0,8.4,-10.5);app.cameraLook.set(0,1.5,11);
  app.fsm.changeState('PLAYING');
  if(!play) {
    if(app.boss.theme) {
      if(weapon) {app.bosses.cooldown=0;app.bosses.update(.01);app.bosses.update(.83);}
      else {app.bosses.begin(app.boss);app.bosses.update(.65);}
      app.boss.update(0,app.runTime,app.player.x,app.player.z,app.currentChapter.roadWidth/2,app.vfx);
    }
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');app.ui.setPreviewHidden('expedition');render();
  }
  status.textContent=`${app.boss.displayName || '大桥巨擘'} · ${app.builds.summary()} · ${play?'拖动 / A D 移动；Shift 或按钮闪避，空格释放技能':app.boss.phaseLabel || '通用首领；可选择海港或冰川查看新首领'}`;
}
document.getElementById('preview-boss').onclick=()=>previewBoss(false);
document.getElementById('boss-demo').onclick=()=>previewBoss(true);
function equipSkill(id) {
  if(id==='hybrid') {equipSkill('frostCore');equipSkill('pyroCore');return;}
  const prerequisite=BUILD_CARDS[id].requires || Object.keys(BUILD_PAIRS).find(core=>BUILD_PAIRS[core]===id);
  if(prerequisite && !app.builds.has(prerequisite)) equipSkill(prerequisite);
  if(!app.builds.has(id)) grantSupport(app,UPGRADES[id].effects);
}
function previewSkill(snapshot=false) {
  if(!app) return;
  const skill=document.getElementById('skill-effect').value;
  previewBoss(true,skill);app.player.setWeapon(document.getElementById('weapon').value);
  app.player.invulnTimer=90;app.boss.hp=app.boss.maxHp=50000;
  let clock=0;
  animateDemo(dt=>{
    if(app.fsm.currentStateId!=='PLAYING') return false;
    clock-=dt;
    if(clock<=0 && app.enemies.filter(enemy=>!enemy.dead && !enemy.isBoss).length<4) {
      clock=1.5;const enemy=app.levels.spawnEnemy('LittleEnemy',(Math.random()-.5)*3,app.player.z+15);
      enemy.expedition=true;
    }
  });
  status.textContent=`技能实弹：${skill==='hybrid'?'冰火叠加':BUILD_CARDS[skill].name} · 同一把武器，检查弹体、命中与持续效果`;
  if(snapshot) {
    stopDemo();
    for(let i=0;i<54;i++) app.fsm.update(1/60);
    app.player.fireTimer=0;app.player.droneFireTimer=0;
    app.combat.updateShooting(0);app.combat.updateBullets(.04);app.skillFx.update(.01);
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');render();
    status.textContent+=' · 实战定格';
  }
}
document.getElementById('skill-demo').onclick=()=>previewSkill();
document.getElementById('quality-review').onchange=event=>app?.quality.setMode(event.target.value);
setInterval(()=>{
  if(!app) return;
  const q=app.quality,info=app.renderer.info;
  const route=app.expedition.route;
  document.getElementById('performance-state').textContent=`${q.profile.name}档 · ${q.mobile?'手机':'电脑'} · 渲染上限 ${q.profile.fps}帧 · 反射 ${q.profile.reflectionFPS}次/秒 · FPS ${q.stats.fps.toFixed(0)} · 帧耗时P95 ${q.stats.p95.toFixed(1)}ms · 全部通道调用 ${info?.render.calls || 0} · 三角形 ${info?.render.triangles || 0} · 特效 ${app.effectBatches.stats.items} 项 / ${app.effectBatches.enabled?app.effectBatches.stats.draws:app.effectBatches.stats.items} 次 · 纹理 ${info?.memory.textures || 0} · GPU 错误 ${shaderErrors.length}${route.wave ? ` · 沿途 ${route.wave} 波 / ${route.spawned} 敌人` : ''}`;
},1000);
document.getElementById('play').onclick = () => {
  if (!app) return;
  if(selector.value==='11' && new URLSearchParams(location.search).has('bossShoulder')) {
    previewBossShoulder(true);
    return;
  }
  stopDemo();
  app.startChapter(Number(selector.value));
  status.textContent = '试玩中，A / D 或拖动移动；P 暂停；不保存进度';
};
