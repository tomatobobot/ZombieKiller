import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {bindMaterialEnvironment} from '../src/rendering/material-environment.js';
import {orientFootprint} from '../src/rendering/character-light.js';
import {panoramaSettings} from '../src/rendering/atlas.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('environment bakes follow weather and light, reuse an identical chapter, and release superseded targets',()=>{
  const captures=[];
  THREE.PMREMGenerator=class {
    fromScene(scene) {
      const target={texture:new THREE.Texture(),released:0,dispose(){this.released++;this.texture.dispose();}};
      captures.push({target,disc:scene.children[1]?.position.clone().normalize(),
        colors:scene.children[0].geometry.attributes.color.array});
      return target;
    }
    dispose() {}
  };
  let instance;
  try {
    instance=new GameApp({persist:false,autoStartLoop:false});
    instance.startChapter(1);
    const shared=instance.world.surfaces.structure(0,'#aeb5ae');
    assert.ok(captures[0].disc.distanceTo(instance.world.sunDirection)<1e-6);
    assert.equal(shared.envMap,captures[0].target.texture);
    instance.startChapter(1);
    assert.equal(captures.length,1);
    instance.startChapter(2);
    assert.notDeepEqual(captures[1].colors,captures[0].colors);
    assert.equal(shared.envMap,captures[1].target.texture);
    assert.equal(captures[0].target.released,1);
    instance.startChapter(501);
    assert.equal(captures[2].disc,undefined);
    assert.equal(captures[2].target.released,0);
  } finally {
    instance?.destroy();
    THREE.PMREMGenerator=null;
  }
  assert.ok(captures.every(c=>c.target.released===1));
});

test('a custom reflection assigned after scene binding remains owned by the material',()=>{
  const material=new THREE.MeshStandardMaterial(),root=new THREE.Mesh(new THREE.BoxGeometry(),material);
  const [first,custom,next]=[new THREE.Texture(),new THREE.Texture(),new THREE.Texture()];
  bindMaterialEnvironment(root,first);
  material.envMap=custom;
  bindMaterialEnvironment(root,next);
  assert.equal(material.envMap,custom);
  for(const item of [first,custom,next,material,root.geometry]) item.dispose();
});

test('port skyline clears the water and cargo terminals share one mesh outside shipping lanes',()=>{
  app.startChapter(1);
  const {height,y,fade}=panoramaSettings.harbor;
  const waterline=666/724;
  assert.ok(fade[0]>.88 && fade[1]>waterline);
  assert.ok(Math.abs(y+height*(.5-waterline))<3);
  const cranes=app.worldGroup.children.filter(child=>child.name==='港口装卸桥');
  assert.ok(cranes.length>=2);
  for(const crane of cranes) {
    assert.equal(crane.geometry,cranes[0].geometry);
    assert.ok(Math.abs(crane.position.x)-7.9>Math.max(...app.world.river.boats.map(b=>Math.abs(b.x)+b.beam/2)));
  }
});

test('hull shading and stern foam follow the same clock and through-water speed',()=>{
  app.startChapter(1);
  const river=app.world.river,boat=river.boats[0];
  const hull=boat.materials.find(m=>m.name==='hull-'+boat.type);
  const shader={...THREE.ShaderLib.standard,uniforms:{}};
  hull.onBeforeCompile(shader);
  assert.equal(shader.uniforms.hullTime,river.water.material.uniforms.time);
  assert.equal(shader.uniforms.hullSpeed,boat.wakeFlow);
  boat.velocity.z=river.profile.current;
  river.update(.1);
  assert.equal(shader.uniforms.hullSpeed.value,0);
  assert.equal(boat.wake.material.opacity,0);
  assert.equal(shader.uniforms.hullTime.value,.1);
});

test('ambient tints yield to hit feedback and contact shadows stay opposite the sun during turns',()=>{
  for(const id of [1,2,3,501]) {
    app.startChapter(id);
    const light=app.scene.userData.characterLight,player=app.player;
    const {art}=player.visualUnits[0].userData;
    player.update(.3,0,6);
    assert.ok(art.material.color.equals(light.tint));
    player.hurtFlashTimer=.1;player.update(0,0,6);
    assert.equal(art.material.color.getHex(),0xffaaaa);
    const enemy=app.enemies[0];
    const sun=app.world.sunDirection.clone();sun.y=0;sun.normalize();
    for(const yaw of [-.28,0,.28]) {
      orientFootprint(enemy.shadow,light,enemy.shadowSize,yaw);
      const cast=enemy.shadow.position.clone();
      cast.y=0;cast.applyAxisAngle(new THREE.Vector3(0,1,0),yaw).normalize();
      assert.ok(cast.dot(sun)<-.999);
    }
  }
});
