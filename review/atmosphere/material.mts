import {readFileSync} from 'node:fs'

// Both threads use the same fragment source, time, seed,
// surfaces and pixel ceiling. Neither shader samples the game or DOM.
const prefix=`#version 300 es
precision highp float;
uniform vec2 scale;
uniform float phase;
out vec4 outputColor;
const float tau=6.283185307;
const float h=384.;
float wave(float k){return sin(tau*k);}
`

export const liquid=prefix+readFileSync(new URL('../../weather/flow.frag',import.meta.url),'utf8')

export const interpolate=prefix+`
uniform sampler2D film;
uniform sampler2D motion;
uniform int method;
const float frames=40.;
vec2 uv(vec2 p,float cell){
  return vec2((clamp(p.x,.5,55.5)/56.+mod(cell,frames))/frames,fract(p.y/h));
}
vec4 sampleFilm(vec2 p,float cell){
  vec4 s=texture(film,uv(p,cell));
  return vec4(s.rgb*s.a,s.a);
}
vec2 transport(vec2 p,float cell){
  return (texture(motion,uv(p,cell)).rg*255.-128.)/vec2(8.,4.);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,scale.y-gl_FragCoord.y)/scale.x;
  float now=fract(phase)*frames;
  float base=floor(now);
  float b=fract(now);
  vec2 v=method==2?transport(p,base):vec2(0.);
  vec4 a=sampleFilm(p-v*b,base);
  vec4 z=sampleFilm(p+v*(1.-b),base+1.);
  vec4 color=method==0?sampleFilm(p,base):mix(a,z,b);
  outputColor=vec4(color.rgb/max(.001,color.a),color.a);
}
`
