import {THREE} from '../engine/three.js';
import {channelCenter,shoreDistance} from '../data/waterways.js';

const SWELLS=[[.48,.17,1.3,.075],[-.24,.39,-.85,.045]];
const BREAKER_HEIGHT=.18,SECOND_BREAKER=.65,BANK_DROP=.025;
const smooth=THREE.MathUtils.smoothstep;
const components=index=>`vec2(${SWELLS.map(wave=>wave[index]).join(',')})`;

function waveHeight(x,z,time,windSwell=false) {
  const [a,b]=SWELLS;
  return Math.sin(x*a[0]+z*a[1]+time*a[2]*(windSwell?-1:1))*a[3]+Math.sin(x*b[0]+z*b[1]+time*b[2])*b[3];
}

function breakerHeight(d,z,time,offset) {
  const phase=time*.21+z*.0035+offset,cycle=phase-Math.floor(phase);
  const delta=(d-(7-8.2*cycle))/(.34+.51*cycle);
  return Math.exp(-delta*delta)*smooth(cycle,0,.12)*(1-smooth(cycle,.9,1));
}

function waterHeight(x,z,time,profile) {
  const [swell,breakers]=profile.motion;
  const open=waveHeight(x,z,time,profile.windSwell)*swell,d=shoreDistance(x,z,profile);
  if(d>=10) return open;
  const side=x<channelCenter(z,profile)?-1:1;
  const crest=breakerHeight(d,z,time,side*.21)+SECOND_BREAKER*breakerHeight(d,z+13,time,.51+side*.21);
  return open+breakers*(BREAKER_HEIGHT*crest-BANK_DROP*(1-smooth(d,0,8)));
}

function waterDisplacement(profile) {
  return (SWELLS[0][3]+SWELLS[1][3])*profile.motion[0]
    +(BREAKER_HEIGHT*(1+SECOND_BREAKER)+BANK_DROP)*profile.motion[1];
}

const waterWavesGLSL=`
  uniform vec3 waterMotion;
  vec3 openSwell(vec2 p,float time) {
    vec2 phase=p.x*${components(0)}+p.y*${components(1)}+time*${components(2)}*vec2(waterMotion.z,1.0);
    vec2 height=${components(3)},slope=cos(phase)*height;
    return waterMotion.x*vec3(dot(sin(phase),height),dot(slope,${components(0)}),dot(slope,${components(1)}));
  }
  vec2 breakerSample(float d,float z,float time,float offset) {
    float cycle=fract(time*.21+z*.0035+offset);
    float width=.34+.51*cycle;
    float delta=(d-(7.0-8.2*cycle))/width;
    float life=smoothstep(0.0,.12,cycle)*(1.0-smoothstep(.90,1.0,cycle));
    float ridge=exp(-delta*delta)*life;
    return vec2(ridge,ridge*-2.0*delta/width);
  }
  vec2 shoreBreakers(float d,float z,float time,float side) {
    return waterMotion.y*(breakerSample(d,z,time,side*.21)
      +${SECOND_BREAKER}*breakerSample(d,z+13.0,time,.51+side*.21));
  }
  float waterWave(vec2 p,float time) {
    float center=channelCenter(p.y);
    float side=p.x<center?-1.0:1.0;
    float d=shoreRadius(side,p.y)-abs(p.x-center);
    float open=openSwell(p,time).x;
    if(d>=10.0) return open;
    return open+shoreBreakers(d,p.y,time,side).x*${BREAKER_HEIGHT}
      -(1.0-smoothstep(0.0,8.0,d))*${BANK_DROP}*waterMotion.y;
  }
`;

export {waterHeight,waterDisplacement,waterWavesGLSL};
