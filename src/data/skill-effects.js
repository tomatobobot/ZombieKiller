// Visuals describe the actual projectile/status, independently of the equipped gun.
const SHOT_STYLES = {
  shrapnel:{cell:7,color:'#FFD18A',width:.35,height:.75,impact:10},
  rail:{cell:8,color:'#D3AEFF',width:.5,height:2.1,impact:11},
  shard:{cell:0,color:'#80FFE1',width:.5,height:1.25,impact:9},
  frost:{cell:0,color:'#8DE7FF',width:.58,height:1.35,impact:9},
  fire:{cell:1,color:'#FF963D',width:.66,height:1.45,impact:10},
  frostArc:{cell:2,color:'#A4EFFF',width:.64,height:1.5,impact:11},
  storm:{cell:3,color:'#C6A1FF',width:.9,height:1.7,impact:11},
  embers:{cell:4,color:'#FF6845',width:.8,height:1.5,impact:10},
  drone:{cell:5,color:'#69DFFF',width:.48,height:1.1,impact:11},
  supply:{cell:6,color:'#80F1AC',width:.55,height:1.1,impact:11},
  assault:{cell:7,color:'#FFB047',width:.75,height:1.25,impact:10},
  hybrid:{cell:8,color:'#DBEDFF',width:.85,height:1.55,impact:9},
  blizzard:{cell:0,color:'#B5F6FF',width:.9,height:1.7,impact:9},
  wildfire:{cell:1,color:'#FFAD43',width:.9,height:1.65,impact:10}
};

function shotStyle(modules,{cold,fire,electric},drone=false) {
  if(drone) return modules.has('assaultWing')?'assault':modules.has('supplyWing')?'supply':'drone';
  if(cold && fire) return 'hybrid';
  if(cold) return modules.has('absoluteZero')?'blizzard':modules.has('thunderhead')?'storm':electric?'frostArc':'frost';
  if(fire) return modules.has('deepEmbers')?'embers':modules.has('wildfire')?'wildfire':'fire';
  return electric?'storm':null;
}

export { SHOT_STYLES, shotStyle };
