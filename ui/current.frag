#version 300 es
precision highp float;
in vec2 uv;
uniform float time;
uniform vec3 tint;
out vec4 outColor;

// Thin caustic folds, brightest at the turn. The envelope stays below text.
void main(){
  float x = uv.x, y = uv.y;
  float t = time * .64;
  float a = x * 4.25 + sin(t * .42) * .52;
  float w = .24 + .22*sin(a - t * .52) + .085*cos(2.4*a + t*.65);
  float ridge = y - (.52 + .20*cos(a + t*.76) - .28*x);
  float gleam = .5 + .5*cos(6.*x + t);
  float silk = .0;
  for(int i=0;i<7;i++){
    float f = float(i)/6.;
    float d = ridge + w*(f-.4) + .03*sin(9.*x + f*3.5 - t);
    float line = exp(-abs(d)*(64.+f*95.));
    silk += (line*.42 + exp(-abs(d)*13.)*.10)*(1.-.57*f);
  }
  float flare = exp(-abs(ridge - w*.35)*6.) * (.22+.5*gleam);
  float depth = .12+.45*exp(-abs(y-.38+.24*sin(a-t)) * 4.);
  vec3 col = mix(tint*.44,tint,smoothstep(.0,1.,silk+flare));
  col += vec3(.26,.32,.38)*silk;
  float strength = (.28*depth + .59*silk + .42*flare)*(1.-smoothstep(.49,1.,y));
  outColor = vec4(col,min(.69,strength)*(.3+.7*smoothstep(.08,.65,x)));
}
