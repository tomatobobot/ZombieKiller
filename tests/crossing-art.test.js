import {test} from 'node:test';
import {setImmediate} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {Assets} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';

installBrowser();

test('crossings wait for their own artwork and use all 25 tiles across four encounters',async t=>{
  const game=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>game.destroy());
  const requested=()=>[...Assets.requested].filter(key=>key.startsWith('passage_'));
  assert.deepEqual(requested(),[]);
  const loader=Assets.plainLoader,load=loader.load;
  let deliver;
  loader.load=function(url,...args) {
    if(url===Assets.manifest.passage_rail_v1.url) deliver=()=>load.call(this,url,...args);
    else return load.call(this,url,...args);
  };
  t.after(()=>loader.load=load);
  await game.startChapter(1);
  assert.equal(game.fsm.currentStateId,'PLAYING');
  assert.deepEqual(requested().sort(),['passage_deck_v1','passage_fx_v1','passage_rail_v1']);
  game.player.z=game.expedition.crossing.plan.z-128;
  game._updatePlaying(1/60);
  assert.equal(game.fsm.currentStateId,'LOADING');
  assert.equal(game.runTime,0);
  assert.deepEqual(game.loading.keys,['passage_rail_v1']);
  deliver();await setImmediate();
  assert.equal(game.fsm.currentStateId,'PLAYING');
  const used=new Set();
  for(const id of [1,2,3,4]) {
    if(id!==1) await game.startChapter(id);
    const {view,plan}=game.expedition.crossing;
    view.root.traverse(node=>{
      for(const material of [node.material].flat()) {
        const data=material?.map?.userData;
        if(!data?.asset?.startsWith('passage_')) continue;
        assert.ok(data.ready);
        const {columns,rows}=Assets.manifest[data.asset].grid;
        assert.ok(data.cell>=0 && data.cell<columns*rows);
        used.add(data.asset+':'+data.cell);
      }
    });
    view.sync(plan.deckZ-7,3,false);
    assert.equal(view.art.dust.visible,true);
    view.sync(plan.deckZ-7,3,true);
    assert.equal(view.art.dust.visible,false);
    const dust=view.art.dust.material.map;
    let released=0;
    dust.addEventListener('dispose',()=>released++);
    game.player.z=plan.deckZ+23;
    game.expedition.crossing.update(0,plan.deckZ+22);
    assert.equal(released,1);
    assert.ok(Assets.loadedKeys.passage_fx_v1);
  }
  assert.equal(used.size,25);
  assert.equal(requested().length,7);
});
