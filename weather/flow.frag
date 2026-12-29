// Two short, overlapping streams on the inside of one glass edge.
// No sampling of the scene, the text or another window.
float timeAt(float t){return t+.192+.033*wave(2.*t+.26)+.007*wave(4.*t+.18);}
float merge(float a,float b,float width){
  float u=clamp(.5+.5*(b-a)/width,0.,1.);
  return mix(b,a,u)-width*u*(1.-u);
}
float stream(vec2 q, float radius){
  float tail=clamp(1.-q.y/(radius*33.),0.,1.);
  vec2 p=vec2(q.x,q.y*.68);
  float d=length(p)-radius;
  float track=max(abs(q.x)-.35-radius*.24*tail,-q.y);
  return merge(d,max(track,q.y-radius*33.),.64);
}
float streak(float y,float head){return fract(head+(13.-y)/h)*h-13.;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,scale.y-gl_FragCoord.y)/scale.x;
  float k=p.y/h;
  float t=phase;
  float x=8.2+2.1*wave(4.*k+.17)+1.2*wave(7.*k+.13)+.44*wave(19.*k+.6);
  float arm=17.4+1.55*wave(3.*k+.82)+.93*wave(k*9.+.2);
  float f=fract(k-timeAt(.28)+.5)-.5;
  float fork=mix(arm,x,exp(-f*f/.0016));
  float d=6.,mass=0.;
  for(int i=0;i<6;i++){
    float j=float(i);
    float pos=i==0?timeAt(t):i==1?timeAt(t)+.077*wave(t-.28):
      t+.17+j*.222+.043*wave(2.*t+.37*j);
    float r=i==0?2.9:i==1?2.35:1.4+.5*wave(.16*j);
    vec2 q=vec2(p.x-(i==1?fork:i%2==0?x:arm),streak(p.y,pos));
    d=merge(d,stream(q,r),.78);
    mass=max(mass,1.-smoothstep(r*2.,r*32.,q.y));
  }
  float aa=clamp(fwidth(d)*.56,.4,1.05);
  // Derivatives provide a local optical normal; the rim and underside
  // are lit separately to avoid a single flat white vertical stroke.
  vec2 slope=vec2(dFdx(d),dFdy(d))*scale.x;
  vec3 normal=normalize(vec3(slope,1.16));
  float key=pow(clamp(dot(normal,normalize(vec3(-.56,.47,.81))),0.,1.),25.);
  float lower=max(0.,-normal.y+normal.x*.24)*1.05;
  float rim=1.-smoothstep(.0,.6,abs(d));
  float opacity=(1.-smoothstep(-aa,aa,d))*(.12+.79*mass);
  vec3 col=vec3(.042,.128,.18)+vec3(.84,.945,1.)*(key+lower+.28*rim);
  outputColor=vec4(col,opacity);
}
