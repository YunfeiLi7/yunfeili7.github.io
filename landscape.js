// Three views share a cloud of independent points. All coordinates are in a 1000 × 480 view.
(() => {
  const canvas = document.querySelector('#particles');
  const wrap = canvas.parentElement;
  const birds = wrap.querySelector('.birds');
  const ink = birds.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { alpha:true, antialias:false, powerPreference:'low-power' });
  const ctx = gl ? null : canvas.getContext('2d');
  const total = gl ? (innerWidth < 650 ? 57000 : 136000) : 40000;
  const sunCount = Math.floor(total/23);
  const narrow = matchMedia('(max-width:720px), (max-aspect-ratio:4/5)');
  const { abs, cos, sin, max, min, sqrt, PI, floor } = Math;
  const saturate = t => min(1, max(0, t));
  const smooth = t => (t = saturate(t), t*t*(3-2*t));
  const mix = (a,b,t) => a+(b-a)*t;
  let seed = 498763;
  function rand() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  }
  const gaussian = () => (rand()+rand()+rand()+rand()-2)*1.73;
  const lut = Float32Array.from({length:65536}, () => rand()*2-1);
  function noise(x,y) {
    const a = floor(x), b = floor(y);
    const u = smooth(x-a), v = smooth(y-b);
    const k = a+257*b;
    return mix(mix(lut[k&65535],lut[k+1&65535],u),mix(lut[k+257&65535],lut[k+258&65535],u),v);
  }

  // Project a series of craggy height fields. Front faces occlude earlier samples.
  // Shading is used as ink density so bright slopes are literally made of more white space.
  function mountains() {
    const W = 1000, H = 480;
    const ink = new Float32Array(W*H);
    const depth = new Float32Array(W*H);
    const prev = new Float32Array(W);
    function ridge(peaks, start, fog, contrast, offset, tint) {
      prev.fill(H);
      for(let z = -112; z<238; z+=2) {
        let left = H;
        for(let x = start; x<W; x++) {
          const u = x + offset, v = z + offset;
          const X = u + 14*noise(u*.025,v*.015) + 39*noise(u*.008,v*.01);
          let h = H+90;
          for(const peak of peaks) {
            const dx = x-peak[0]+z*peak[4], dz = z-peak[3];
            const d = sqrt(dx*dx+.65*dz*dz);
            h = min(h, peak[1]+peak[2]*d);
          }
          const slope = noise(X*.015, v*.009);
          let y = h + z*.16 + slope*30 + 14*noise(X*.038,v*.018);
          y += 11*abs(noise(X*.068,v*.023)) + 5*noise(X*.12,v*.06)
            + 3*noise(u*.21,v*.16)+1.3*noise(u*.44,v*.37);
          const before = prev[x];
          const dx = y-left, dz = (y-before)*.5;
          prev[x] = left = y;
          if (dz<=0 || before>=H) continue;
          const shadow = saturate(.48 + (dx*.91-dz*.17)/sqrt(.12+dx*dx+dz*dz));
          const shade = .018 + .94*shadow*shadow + .18*noise(u*.03,v*.03);
          const fade = smooth((fog-y+27*noise(u*.009,offset))/108);
          const pigment = (.072+max(0,shade)) * contrast*fade;
          for(let row=max(0,floor(before)); row<min(H,floor(y)); row++) {
            const i = row*W+x;
            ink[i] = ink[i]*.14 + pigment;
            depth[i] = tint + shade*.36 + (fade-1)*.34;
          }
        }
      }
    }
    ridge([[119,362,.47,3,.33],[245,312,.42,30,.35],[373,249,.5,20,-.1],[503,207,.7,-11,-.4],
      [801,176,.73,7,.5],[912,104,.91,15,.5],[981,145,.69,29,.1]],0,324,.24,763,-.18);
    ridge([[288,330,.56,36,.5],[398,261,.83,-12,.25],[505,187,1.14,0,-.35],[581,144,1.23,18,-.18],
      [659,45,1.29,-10,.48],[703,115,1.44,0,.05],[745,124,1.3,16,-.12],[795,204,1.16,12,-.45],[964,233,.71,7,.6]],110,347,1,47,.28);
    ridge([[315,382,.5,-24,-.4],[489,331,.58,12,.28],[549,305,.74,-7,-.6],[729,319,.6,0,-.1],
      [824,255,.78,0,.15],[889,266,.68,4,-.23],[998,207,.9,3,-.3]],20,438,1.14,289,.61);
    const points = [];
    // Weighted sampling, with a small amount of spindrift above and below the silhouettes.
    let weight = 0;
    for(let i=0;i<ink.length;i++){
      const x = i%W, y = floor(i/W);
      weight += ink[i] * smooth((x-16)/375) * smooth((y+0.6*x-445)/145);
      ink[i] = weight;
    }
    for(let i=0,j=0;i<total;i++) {
      const target = (i+rand())/total * weight;
      while(j<ink.length-1 && ink[j]<target) j++;
      const gust = Math.pow(rand(),14);
      const d = gust*(46+67*rand()) + rand()*.9;
      const x = j%W + gaussian()*d;
      const y = floor(j/W)+gaussian()*d*.69;
      points.push([x,y,(1-gust*.51)*smooth((H-y)/82)*smooth((y+.59*x-424)/90),
        saturate(depth[j]+.24*noise(x*.024,y*.014)+.36*rand()-.18)]);
    }
    return points;
  }

  function tide() {
    const points = [];
    const curve=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*(1-t)*t*t+d*t**3;
    for(let i=0;i<total;i++) {
      // Follow a breaking wave from the trough, up the face and over the curling lip.
      const layer=rand(), u=rand(), t=floor(rand()*102)/102, wind=rand()**7;
      let x,y,tint,alpha=1;
      if(layer<.67) {
        const v=t+.018*sin(48*t+5*u)+.006*noise(19*u,32*t);
        const foam=smooth((u-.70)/.3);
        const edge=18*sin(16*v)+9*cos(32*v)+15*noise(13*v,9*u);
        x=curve(156+516*v,612+501*v,753+390*v,502+128*v,u);
        y=curve(315+v*88,470-100*v,15+155*v,201-110*sqrt(t)+edge,u);
        x+=foam*(edge*.76-wind*83);
        y+=foam*(gaussian()*9-wind*(38+43*rand()));
        tint=.67+.19*cos(t*53)+.16*sin(18*t+7*u)-.66*foam-.33*t;
      }else{
        const far=layer>.94;
        x=u*1050;
        y=far?271+t*55-22*sin(x*.01+3*t):369+t*84-37*sin(x*.009+t*2-2.1)-16*sin(x*.015-3*t);
        y+=2*noise(x*.025,t*30)+4*sin(36*t+x*.012);
        alpha=far?.55:1;
        tint=far?.01:.25+.45*t+.32*cos(t*34+x*.006);
      }
      x+=gaussian()*(.62+wind*16);
      y+=gaussian()*(.65+wind*17);
      alpha*=smooth((x-112)/345)*smooth((470-y)/85)*smooth((y+.52*x-409)/75);
      points.push([x,y,alpha*(.7+.3*cos(t*83)**2),saturate(tint+.24*rand()-.08),
        layer,u,t,wind]);
    }
    return points;
  }

  // Each water sample follows an orbit on its own ribbon of the curling wave.
  // Store the sine/cosine coefficients once, after sorting, so WebGL and
  // Canvas move exactly the same surface without rebuilding the point cloud.
  let swell,breaker,ripple;
  function orbit(buffer,i,lag,rx,ry) {
    const s=sin(lag),c=cos(lag);
    buffer[i]=-rx*c;buffer[i+1]=-ry*s;
    buffer[i+2]=rx*s;buffer[i+3]=-ry*c;
  }
  function waterTrack(point,i) {
    const [x,y,,,layer,u,v,wind]=point;
    const foot=smooth((466-y)/90);
    if(layer<.67){
      const face=smooth((u-.06)/.68),lip=smooth((u-.64)/.35);
      const spray=wind*lip, lift=smooth((y+5)/92);
      // Energy reaches the shoulder before the lip. The faster second
      // harmonic steepens the crest and pulls the spray over the barrel.
      const lag=1.65*u+.65*lip+1.22*v+.38*spray;
      orbit(swell,i,lag,12+28*face+15*lip+14*spray,(10+24*face+4*lip)*lift);
      orbit(breaker,i,2*lag+.35,1+5*face+7*lip+7*spray,(2+6*face+4*lip)*lift);
      orbit(ripple,i,1.4*v-.012*x+u,5+4*face,(5+3*face+6*spray)*lift);
    }else{
      // Shorter, faster swells cross the foreground; the horizon stays quiet.
      const far=layer>.94;
      orbit(swell,i,-.008*x-1.7*v,far?4:17,foot*(far?4:12));
      orbit(ripple,i,-.015*x+1.2*v,far?3:10,foot*(far?2.5:8));
    }
    point.length=4;
  }
  const seaClock=new Float32Array(4),seaChop=new Float32Array(3);
  function advanceSea(time) {
    // All angular frequencies are integer multiples of one 25-second cycle.
    // The bounded phase also keeps shader precision stable in long-lived tabs.
    const phase=(time%25)*(2*PI/25);
    const roll=3*phase+.23*sin(phase)-.09*sin(2*phase);
    const chop=5*phase+.28*sin(2*phase);
    const strength=motion.matches?0:1;
    seaClock[0]=sin(roll)*strength;seaClock[1]=cos(roll)*strength;
    seaClock[2]=sin(2*roll)*strength;seaClock[3]=cos(2*roll)*strength;
    seaChop[0]=sin(chop)*strength;seaChop[1]=cos(chop)*strength;
    seaChop[2]=phase;
  }

  // Direction of sunlight in the lunar disc as seen from Wuhan.
  function wuhanLight(ms) {
    const days=(ms-Date.UTC(2000,0,1,12))/86400000;
    const t=days/36525,rad=PI/180;
    // Leading terms of Meeus ch. 47, distances in km.
    const d=(297.8501921+t*(445267.1114034-.0018819*t))*rad;
    const m=(357.5291092+t*(35999.0502909-.0001536*t))*rad;
    const p=(134.9633964+t*(477198.8675055+.0087414*t))*rad;
    const f=(93.272095+t*(483202.0175233-.0036539*t))*rad;
    const lon=rad*(218.3164477+t*(481267.88123421-.0015786*t)
      +6.288774*sin(p)+1.274027*sin(2*d-p)+.658314*sin(2*d)+.213618*sin(2*p)
      -.185116*sin(m)-.114332*sin(2*f)+.058793*sin(2*d-2*p)+.057066*sin(2*d-m-p)
      +.053322*sin(2*d+p)+.045758*sin(2*d-m)-.040923*sin(m-p)-.03472*sin(d)
      -.030383*sin(m+p)+.015327*sin(2*d-2*f)-.012528*sin(p+2*f)+.01098*sin(p-2*f)
      +.010675*sin(4*d-p)+.010034*sin(3*p));
    const lat=rad*(5.128122*sin(f)+.280602*sin(p+f)+.277693*sin(p-f)+.173237*sin(2*d-f)
      +.055413*sin(2*d-p+f)+.046271*sin(2*d-p-f)+.032573*sin(2*d+f)+.017198*sin(2*p+f)
      +.009266*sin(2*d+p-f)+.008822*sin(2*p-f)+.008216*sin(2*d-m-f));
    const distance=385000.56-20905.355*cos(p)-3699.111*cos(2*d-p)-2955.968*cos(2*d)
      -569.925*cos(2*p)+246.158*cos(2*d-2*p)-204.586*cos(2*d-m);
    const tilt=(23.4393-.013004*t)*rad;
    function equatorial(lon,lat,r){
      const x=r*cos(lat)*cos(lon),y=r*cos(lat)*sin(lon),z=r*sin(lat);
      return [x,y*cos(tilt)-z*sin(tilt),y*sin(tilt)+z*cos(tilt)];
    }
    const moon=equatorial(lon,lat,distance);
    const sun=equatorial((280.459+.98564736*days+1.915*sin(m)+.020*sin(2*m))*rad,0,
      149597870.7*(1.00014-.01671*cos(m)-.00014*cos(2*m)));

    // Project onto the local horizon frame. Screen y points down, z toward the viewer.
    const phi=30.58*rad, sidereal=(280.46061837+360.98564736629*days+114.30)*rad;
    const zenith=[cos(phi)*cos(sidereal),cos(phi)*sin(sidereal),sin(phi)];
    const unit=v=>{const n=Math.hypot(...v);return v.map(a=>a/n)};
    const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
    const dot=([x,y,z],[a,b,c])=>x*a+y*b+z*c;
    const view=unit(moon.map((a,i)=>a-6371*zenith[i]));
    const right=unit(cross(view,zenith)),down=cross(view,right);
    const light=unit(sun.map((a,i)=>a-moon[i]));
    return [dot(light,right),dot(light,down),-dot(light,view)];
  }
  const phaseInterval=60*1000;
  let surfaceNormals,phaseSlot;
  function lightMoon() {
    const now=Date.now(),slot=floor(now/phaseInterval);
    if(!surfaceNormals||phaseSlot===slot)return false;
    const [sx,sy,sz]=wuhanLight(now);
    // Shade each particle at its original position on a unit hemisphere.
    // Its brightness travels with it when the pointer scatters the moon.
    const s=surfaceNormals,feather=max(.001,.035*Math.hypot(sx,sy));
    for(let i=0;i<s.length;i+=5){
      const light=s[i+1]*sx+s[i+2]*sy+s[i+3]*sz;
      data[2][s[i]]=s[i+4]*smooth(.5+light/feather);
    }
    phaseSlot=slot;
    return true;
  }
  function moon() {
    const points = [];
    for(let i=0;i<total;i++) {
      const region=rand();
      if(region<.43) {
        const a = rand()*PI*2, r = 95*sqrt(rand());
        const x=cos(a)*r, y=sin(a)*r;
        const maria = noise(x*.038,y*.032)+.4*noise(x*.091,y*.1)+.29*noise(x*.18,y*.23);
        const scatter=rand()**20;
        // Pigment > 1 identifies the disc, whose aspect ratio is corrected at draw time.
        points.push([x+674+scatter*gaussian()*13, y+160+scatter*gaussian()*12,
          .98-.48*scatter, 2+saturate(.92+.24*maria+.11*y/95+.1*rand()),
          x/95,y/95,sqrt(max(0,1-(r/95)**2))]);
      } else if(region<.445) {
        points.push([rand()*1000,rand()*286,rand()**3*.88,.5+rand()*.5]);
      } else {
        const t=floor(rand()*163)/163, h=t*t*189;
        const x=rand()<.32 ? 674+gaussian()*(44+112*t) : rand()*1040-20;
        const y=295+h+(1+4*t)*sin(45*t+3*sin(.013*x))+.84*gaussian();
        const reflection = 1-smooth((abs(x-674)+38*noise(.018*x,t*105))/(65+h*.77));
        const texture = saturate(.49+.66*noise(x*.022,t*130)+.25*sin(t*160));
        const glint=reflection*texture**2;
        points.push([x,y,(.36+.51*texture)*smooth((x-20)/298)*smooth((480-y)/45),
          saturate(.035+.17*texture+.96*glint)]);
      }
    }
    return points;
  }
  // Draw the sun first so spray and mountain ridges pass in front of it.
  // Negative pigment selects the warm palette. These points use the same
  // pointer, transition and flight physics as every other particle.
  function placeSun(id,points) {
    const diameter=narrow.matches ? innerWidth*.13 : min(130,max(60,innerWidth*.07));
    const rx=diameter*500/(field?.width||1000),ry=diameter*240/(field?.height||480);
    for(let i=0;i<sunCount;i++){
      const j=(total-1-i)*3;
      const a=randoms[j]*2*PI, haze=randoms[j+2]**14;
      const r=sqrt(randoms[j+1])*(1+.38*haze);
      const x=cos(a)*r,y=sin(a)*r;
      const tint=saturate((id===0 ? .24 : .83)+.19*y+.21*noise(x*5,y*5));
      points[4*i]=780+30*id+x*rx;
      points[4*i+1]=105.6+y*ry;
      points[4*i+2]=(.92-.72*smooth((y+1)/2))*(1-.62*haze);
      points[4*i+3]=-1-tint;
    }
  }
  const scene = [mountains, tide, moon];
  const palettes = [
    [[88,208,157],[0,54,40]], [[102,205,255],[0,43,128]], [[14,19,28],[255,253,240]],
    [[226,88,34],[255,203,90]]
  ];
  const swatches = palettes.map(([lo,hi])=>Array.from({length:32},(_,i)=>
    'rgb('+lo.map((channel,c)=>Math.round(mix(channel,hi[c],i/31))).join(',')+')'));
  const data = [];
  function getShape(id) {
    if(!data[id]){
      const p=scene[id]().sort((a,b)=>a[0]-b[0]);
      const result=new Float32Array(total*4);
      const surface=[];
      if(id===1){
        swell=new Float32Array(total*4);
        breaker=new Float32Array(total*4);
        ripple=new Float32Array(total*4);
      }
      const first=id===2?0:sunCount;
      if(first)placeSun(id,result);
      // Keep the particle budget fixed and sample the entire landscape evenly.
      const stride=total/(total-first);
      for(let i=first;i<total;i++) {
        const point=p[floor((i-first)*stride)];
        if(id===1)waterTrack(point,i*4);
        if(point.length===7){
          surface.push(i*4+2,point[4],point[5],point[6],point[2]);
          point.length=4;
        }
        result.set(point,i*4);
      }
      if(id===2)surfaceNormals=new Float32Array(surface);
      data[id]=result;
    }
    if(id===2)lightMoon();
    return data[id];
  }
  const randoms = Float32Array.from({length:total*3},rand);
  let current = 0, target = 0, started = 0, last = 0;
  let animating = false, visible = true, frame = 0, lastMove = -1000;
  let scale, discX=1, discY=1, progress=0, px=-1000, py=-1000;
  let pointerX=px, pointerY=py, pointerPower=0, inside=false;
  // A particle's destination is a pixel of the *current* gallery, including real
  // title glyphs. Use its layout after wrapping, cropping and responsive sizing.
  const landing=new Float32Array(total*2), pigment=new Uint8Array(total*4);
  let grain=1, depth=0, flight=null, reading=false, focal=[.66,.5];
  let stage, field, map=[0,0,1,1], dpr=1;
  const cover=wrap.closest('#cover'), main=document.querySelector('#main');
  function sampleGallery(shelf){
    const surface=document.createElement('canvas');
    const ratio=min(1.4,1400/stage.width,1000/stage.height);
    const w=surface.width=Math.ceil(stage.width*ratio), h=surface.height=Math.ceil(stage.height*ratio);
    const g=surface.getContext('2d',{willReadFrequently:true});
    g.scale(ratio,ratio);
    g.translate(-stage.left,-stage.top);
    const visible=b=>b.bottom>stage.top&&b.top<stage.bottom&&b.width>0;
    const style=getComputedStyle(document.body);
    for(const element of shelf.querySelectorAll('.thumb')){
      const box=element.getBoundingClientRect();
      if(!visible(box))continue;
      const image=element.querySelector('img');
      if(image?.naturalWidth&&!image.src.startsWith('file:')){
        const iw=image.naturalWidth,ih=image.naturalHeight;
        const zoom=max(box.width/iw,box.height/ih);
        const sw=box.width/zoom,sh=box.height/zoom;
        const align=parseFloat(getComputedStyle(image).objectPosition.split(' ')[1])/100;
        g.drawImage(image,(iw-sw)*.5,(ih-sh)*(Number.isFinite(align)?align:.5),sw,sh,
          box.left,box.top,box.width,box.height);
      }else{
        g.fillStyle=style.getPropertyValue('--mist');
        g.fillRect(box.left,box.top,box.width,box.height);
      }
    }
    g.textBaseline='middle';
    const range=document.createRange();
    for(const label of shelf.querySelectorAll('h2,h3,.meta,.sheet span,.blank p')){
      if(!visible(label.getBoundingClientRect()))continue;
      const font=getComputedStyle(label);
      g.font=font.fontWeight+' '+font.fontSize+' '+font.fontFamily;
      g.fillStyle=font.color;
      const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        const node=walker.currentNode;
        let offset=0;
        for(const ch of node.data){
          range.setStart(node,offset);
          offset+=ch.length;
          range.setEnd(node,offset);
          if(!ch.trim())continue;
          const b=range.getBoundingClientRect();
          if(visible(b))g.fillText(ch,b.left,b.top+b.height*.49);
        }
      }
    }
    const pixels=g.getImageData(0,0,w,h).data;
    const occupied=new Uint32Array(w*h);
    let n=0;
    for(let i=0;i<w*h;i++)if(pixels[4*i+3]>64)occupied[n++]=i;
    // Distribute particles over the entire inked area, independent of source order.
    const pitch=Math.sqrt(n/total);
    grain=min(5,max(1.55,pitch*1.66/ratio))*dpr;
    const jitter=min(1,pitch);
    let sequence=3971;
    for(let i=0;i<total;i++){
      sequence=(Math.imul(sequence,1664525)+1013904223)>>>0;
      const index=occupied[floor(sequence/4294967296*n)],offset=4*index;
      landing[2*i]=(index%w+.5+jitter*(randoms[i*3]-.5))/w;
      landing[2*i+1]=(floor(index/w)+.5+jitter*(randoms[i*3+1]-.5))/h;
      for(let c=0;c<4;c++)pigment[i*4+c]=pixels[offset+c];
    }
    uploadGallery();
  }

  function prepareFlight(origin,shelf){
    if(origin){
      focal=[saturate((origin.x-stage.left)/stage.width),saturate((origin.y-stage.top)/stage.height)];
    }else if(!reading){
      focal=[map[0]+map[2]*.655,map[1]+map[3]*.48];
    }
    const label=cover.querySelector('.cover-inner');
    main.style.setProperty('--focus-x',focal[0]*stage.width-label.offsetLeft+'px');
    main.style.setProperty('--focus-y',focal[1]*stage.height-label.offsetTop+'px');
    // The scene occupies only part of the screen. During flight the same drawing
    // buffer expands to the viewport so the particles can reach every heading.
    try{sampleGallery(shelf)}catch{
      pigment.fill(0);
      uploadGallery();
    }
  }
  function composite(){
    const fadeIn=smooth((depth-.805)/.183);
    const fadeOut=1-smooth((depth-.83)/.166);
    main.style.setProperty('--paper',fadeIn);
    main.style.setProperty('--dust',fadeOut);
    main.style.setProperty('--scene-opacity',1-smooth(depth/.29));
    main.style.setProperty('--push',1+smooth(depth/.45)*.66);
  }

  let draw, bind, uploadGallery=()=>{};
  if(gl) {
    const program = gl.createProgram();
    function shader(type,source) {
      const s = gl.createShader(type);
      gl.shaderSource(s,source); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    }
    shader(gl.VERTEX_SHADER, `
      precision highp float;
      attribute vec4 a,b;
      attribute vec4 swell,breaker,ripple;
      uniform vec4 seaClock;
      uniform vec3 seaChop;
      attribute vec3 r;
      attribute vec2 dest;
      attribute vec4 dye;
      uniform vec4 field;
      uniform vec3 zoom;
      uniform vec4 fx,view;
      uniform vec3 lowA,highA,lowB,highB,lowSun,highSun;
      uniform vec3 pointer;
      varying float alpha;
      varying vec3 color;
      vec2 point(vec4 pt){
        vec2 center=vec2(674.,160.);
        return pt.w>1. ? center+(pt.xy-center)*view.xy : pt.xy;
      }
      vec3 paint(float tint,vec3 low,vec3 high){
        return tint<0. ? mix(lowSun,highSun,-1.-tint) : mix(low,high,mod(tint,2.));
      }
      void main(){
        float t=fx.x, p=smoothstep(.0,.79,fx.y-.21*r.z);
        vec2 v=mix(point(a),point(b),p);
        color=mix(paint(a.w,lowA,highA),paint(b.w,lowB,highB),p);
        float drift=pow(r.y,6.);
        float burst=sin(p*3.14159265)*(.34+.66*r.z);
        float sea=mix(view.z,view.w,p);
        float water=mix(step(0.,a.w)*view.z,step(0.,b.w)*view.w,p);
        float phase=seaChop.z;
        if(water>0.){
          v+=water*(swell.xy*seaClock.x+swell.zw*seaClock.y+
                    breaker.xy*seaClock.z+breaker.zw*seaClock.w+
                    ripple.xy*seaChop.x+ripple.zw*seaChop.y);
          v.y+=water*(sin(phase*5.+v.x*.017+v.y*.014)*6.+sin(v.y*.045-phase*7.)*2.);
        }
        vec2 movement=vec2(sin(t*.8+r.x*23.+v.x*.017),cos(v.x*.01+r.y*16.+t*.53));
        if(sea>0.)movement=mix(movement,vec2(sin(phase*3.+r.x*23.+v.x*.017),cos(v.x*.01+r.y*16.+phase*2.)),sea);
        float wave=movement.x;
        v+=movement*(drift*6.+.36);
        v+=vec2(sin(25.*r.x+p*3.)*134.,(r.y-.65)*255.)*burst;
        vec2 delta=v-pointer.xy;
        float dist=length(delta);
        float repel=1.-smoothstep(0.,108.,dist);
        float lens=pointer.z*repel*repel;
        v+=lens*(delta/(dist+1.)*(16.+37.*r.z)+vec2(wave*5.,wave*7.));
        vec2 at=v/vec2(1000.,480.);
        float size=(.78+1.43*r.x*r.x+.61*drift)*fx.w*(1.+lens*.46);
        alpha=mix(a.z,b.z,p)*(.65+.35*r.z)*(1.-.39*burst)*smoothstep(0.,34.,v.y);
        if(zoom.z>0.){
          vec2 center=zoom.xy;
          float passage=.175+.45*r.z;
          at=field.xy+at*field.zw;
          if(fx.z<passage){
            // Perspective divide carries the front cloud past the eye. The
            // pointer is the vanishing point; each particle has its own depth.
            float s=fx.z/passage;
            float mag=1./max(.034,1.-s*s);
            vec2 offset=(at-center)*mag;
            at=center+offset+vec2(-offset.y,offset.x)*(.13*s*s);
            size*=min(9.,pow(mag,.84));
            alpha*=(1.-smoothstep(.80,1.,s))*smoothstep(50.,290.,v.x);
          }else{
            // On the far side, the next plane grows out of the same point.
            // Its projection gradually resolves into individual letterforms.
            float k=clamp((fx.z-passage)/(.755+.067*dest.x-passage),0.,1.);
            float spread=1.-pow(1.-k,2.62);
            vec2 offset=dest-center;
            float curl=sin(3.14159*spread)*.37;
            vec2 eddy=(r.xy-.5)*vec2(.65,1.25)+vec2(-offset.y,offset.x)*.53;
            at=center+offset*(.04+.96*spread)+eddy*curl;
            float lock=smoothstep(.05,.82,k);
            color=mix(color,dye.rgb,lock);
            alpha=smoothstep(.005,.24,k)*mix(.23,1.,lock)*dye.a;
            size=mix(size*(.82+1.15*r.y),zoom.z,lock);
          }
        }
        gl_Position=vec4(at.x*2.-1.,1.-at.y*2.,0.,1.);
        gl_PointSize=max(1.,size);
      }`);
    shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying float alpha;
      varying vec3 color;
      void main() {
        float d=length(gl_PointCoord-vec2(.5));
        gl_FragColor=vec4(color,alpha*(1.-smoothstep(.28,.5,d)));
      }`);
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const fx = gl.getUniformLocation(program,'fx'), pointer = gl.getUniformLocation(program,'pointer');
    const view = gl.getUniformLocation(program,'view');
    const seaTime=gl.getUniformLocation(program,'seaClock'),chopTime=gl.getUniformLocation(program,'seaChop');
    const plane=gl.getUniformLocation(program,'field'),zoom=gl.getUniformLocation(program,'zoom');
    const buffers = {};
    function attr(name,values) {
      const loc=gl.getAttribLocation(program,name);
      if(!buffers[name]) buffers[name]=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);
      gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      const components=name==='r'?3:name==='dest'?2:4;
      gl.vertexAttribPointer(loc,components,name==='dye'?gl.UNSIGNED_BYTE:gl.FLOAT,name==='dye',0,0);
    }
    attr('r',randoms);
    uploadGallery=()=>{attr('dest',landing);attr('dye',pigment)};
    function colors(suffix,id) {
      const [low,high]=palettes[id];
      gl.uniform3fv(gl.getUniformLocation(program,'low'+suffix),low.map(v=>v/255));
      gl.uniform3fv(gl.getUniformLocation(program,'high'+suffix),high.map(v=>v/255));
    }
    colors('Sun',3);
    let waterA=0,waterB=0;
    bind=()=>{
      attr('a',getShape(current));attr('b',getShape(target));
      if(swell&&!buffers.swell){
        attr('swell',swell);attr('breaker',breaker);attr('ripple',ripple);
      }
      colors('A',current);colors('B',target);
      waterA=Number(current===1);waterB=Number(target===1);
    };
    draw = (time) => {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(fx,time,progress,depth,scale);
      gl.uniform4fv(plane,map);
      gl.uniform3f(zoom,focal[0],focal[1],flight?grain:0);
      gl.uniform4f(view,discX,discY,waterA,waterB);
      if(waterA||waterB){
        gl.uniform4fv(seaTime,seaClock);
        gl.uniform3fv(chopTime,seaChop);
      }
      gl.uniform3f(pointer,px,py,pointerPower);
      gl.drawArrays(gl.POINTS,0,total);
    };
  } else {
    let bitmap;
    // Canvas fallback also works in browsers with GPU acceleration disabled.
    bind = () => { getShape(current); getShape(target); };
    draw = (time) => {
      const a = data[current], b = data[target];
      const W=canvas.width,H=canvas.height;
      ctx.clearRect(0,0,W,H);
      // One reusable pixel buffer avoids tens of thousands of style changes
      // per frame when blending between real photo colours without WebGL.
      if(flight){
        if(!bitmap||bitmap.width!==W||bitmap.height!==H)bitmap=ctx.createImageData(W,H);
        bitmap.data.fill(0);
      }
      const phase=seaChop[2];
      for(let i=0,j=0;i<a.length;i+=4,j+=3) {
        const r=randoms[j], k=randoms[j+1], l=randoms[j+2];
        const p=smooth((progress-.21*l)/.79);
        const sea=mix(Number(current===1),Number(target===1),p);
        let wave=sin(time*.8+r*23),bob=cos(k*16+time*.53);
        if(sea>0){
          wave=mix(wave,sin(phase*3+r*23),sea);
          bob=mix(bob,cos(k*16+phase*2),sea);
        }
        const dissolve=sin(p*PI)*(.34+.66*l);
        const disc=mix(Number(a[i+3]>1),Number(b[i+3]>1),p);
        let x=mix(a[i],b[i],p), y=mix(a[i+1],b[i+1],p);
        x+=(x-674)*(discX-1)*disc+wave*(k**6*6+.36)+sin(25*r+p*3)*134*dissolve;
        y+=(y-160)*(discY-1)*disc+bob*k**6*6+(k-.65)*225*dissolve;
        if(sea>0&&i>=sunCount*4){
          x+=sea*(swell[i]*seaClock[0]+swell[i+2]*seaClock[1]+breaker[i]*seaClock[2]+
            breaker[i+2]*seaClock[3]+ripple[i]*seaChop[0]+ripple[i+2]*seaChop[1]);
          y+=sea*(swell[i+1]*seaClock[0]+swell[i+3]*seaClock[1]+breaker[i+1]*seaClock[2]+
            breaker[i+3]*seaClock[3]+ripple[i+1]*seaChop[0]+ripple[i+3]*seaChop[1]);
          y+=sea*(sin(phase*5+x*.017+y*.014)*6+sin(y*.045-phase*7)*2);
        }
        const dx=x-px, dy=y-py, d=sqrt(dx*dx+dy*dy);
        const lens=pointerPower*(1-smooth(d/108))**2;
        const force=lens*(16+37*l)/(1+d);
        x+=force*dx; y+=force*dy;
        let size=(1.14+1.25*r*r)*scale*(1+lens*.46);
        const ink=(p>k?b:a)[i+3];
        const id=ink<0?3:(p>k?target:current),tint=ink<0?-1-ink:ink%2;
        let alpha=saturate(mix(a[i+2],b[i+2],p)*(.62+.3*l)*(1-.4*dissolve));
        if(!flight){
          ctx.fillStyle=swatches[id][Math.round(tint*31)];
          ctx.globalAlpha=alpha;
          ctx.fillRect(x*.001*W,y/480*H,size,size);
          continue;
        }
        const pass=.175+.45*l;
        let lock=0;
        if(depth<pass){
          const s=depth/pass,mag=1/max(.034,1-s*s);
          const u=(map[0]+x*.001*map[2]-focal[0])*mag, v=(map[1]+y/480*map[3]-focal[1])*mag;
          alpha*=(1-smooth((s-.80)/.2))*smooth((x-50)/240);
          x=focal[0]+u-v*.13*s*s;
          y=focal[1]+v+u*.13*s*s;
          size*=min(8,mag**.84);
        }else{
          const u=landing[i/2]-focal[0],v=landing[i/2+1]-focal[1];
          const f=saturate((depth-pass)/(.755+.067*landing[i/2]-pass));
          const spread=1-(1-f)**2.62,curl=sin(PI*spread)*.37;
          x=focal[0]+u*(.04+.96*spread)+((r-.5)*.65-v*.53)*curl;
          y=focal[1]+v*(.04+.96*spread)+((k-.5)*1.25+u*.53)*curl;
          lock=smooth((f-.05)/.77);
          alpha=smooth((f-.005)/.235)*mix(.23,1,lock)*pigment[i+3]/255;
          size=mix(size*(.82+1.15*k),grain,lock);
        }
        if(x<0||x>=1||y<0||y>=1||alpha<.01)continue;
        const [low,high]=palettes[id];
        const red=mix(mix(low[0],high[0],tint),pigment[i],lock);
        const green=mix(mix(low[1],high[1],tint),pigment[i+1],lock);
        const blue=mix(mix(low[2],high[2],tint),pigment[i+2],lock);
        const diameter=min(24,max(1,Math.round(size))),radius=diameter*.5;
        const left=floor(x*W-radius),top=floor(y*H-radius);
        for(let row=max(0,top);row<min(H,top+diameter);row++){
          const dy=row-top+.5-radius;
          const half=sqrt(max(0,radius*radius-dy*dy));
          const end=min(W,Math.ceil(left+radius+half));
          for(let col=max(0,floor(left+radius-half));col<end;col++){
            const offset=(row*W+col)*4;
            bitmap.data[offset]=red;bitmap.data[offset+1]=green;bitmap.data[offset+2]=blue;
            bitmap.data[offset+3]=alpha*255;
          }
        }
      }
      if(flight)ctx.putImageData(bitmap,0,0);
    };
  }

  // The flock occupies only the upper strip of sky. Paint it
  // behind the terrain, extending the strip all the way to the viewport edge.
  const flock=[
    // seconds behind the leader, height offset, half span, wing phase
    [0,-18,8,1.1], [.42,-34,10,4.6], [.92,4,13,3.2], [1.38,-16,15,1.7],
    [1.94,17,20,5.3], [2.65,37,12,2.6], [3.12,49,8,0]
  ];
  let flockTime=.45, lastGullFrame, skyLeft, skyScale, skyWidth, skyHeight;
  let titleEnd, headroom, belowControls;
  function sizeSky(){
    skyLeft=field.left-stage.left;
    skyScale=min(1.65,max(.68,sqrt(field.width*field.height/480000)));
    const title=document.querySelector('#book-title').getBoundingClientRect();
    titleEnd=(title.right-field.left)*1000/field.width;
    // On phones the whole scene sits below the heading. Elsewhere bank
    // above the type, fanning out only once the last letter is clear.
    const stacked=title.bottom<field.top;
    headroom=stacked?1:max(.28,min(1,(title.top-field.top-19*skyScale)/(field.height*.41)));
    const buttons=document.querySelector('#scenes').getBoundingClientRect();
    belowControls=stacked?max(0,(buttons.bottom-field.top+24*skyScale)*480/field.height-46):0;
    skyWidth=min(stage.width,skyLeft+.73*field.width);
    skyHeight=field.height*.54;
    birds.style.left=-skyLeft+'px';
    birds.style.width=skyWidth+'px';
    birds.style.height=skyHeight+'px';
    const w=Math.round(skyWidth*dpr),h=Math.round(skyHeight*dpr);
    if(birds.width!==w)birds.width=w;
    if(birds.height!==h)birds.height=h;
    ink.setTransform(dpr,0,0,dpr,0,0);
  }

  // Alternate short bouts of flapping with long glides. The outer primaries
  // trail the wrist on each reversal. Use the same pose for the shed grains.
  function gullPose(bird,age,sea){
    const [,offset,span,phase]=bird;
    const u=age/10.6;
    const from=-(skyLeft+24*skyScale)*1000/field.width;
    const x=mix(from,690,u+.028*sin(2*PI*u));
    const dive=smooth((x-445)/192);
    const lift=sin(1.19*age+phase);
    const height=103+offset*(.62+.38*sin(PI*u))+13*sin(2*PI*u+.48)+7*lift+
      9*sin(PI*u)+sea*(15+8*sin(2.1*PI*u))+67*dive;
    const y=height*mix(headroom,1,smooth((x-titleEnd)/176))+
      belowControls*(1-smooth((height-50)/125));
    const beat=age*(9.6-.13*span)+phase;
    const power=smooth((sin(1.62*age+phase)+.16)*1.52)*(1-.77*dive);
    const reach=power*sin(beat);
    const wrist=-.32-.25*reach;
    const tip=-.21-.65*power*sin(beat-.48);
    const spread=1-.22*reach*reach;
    const bank=.18*sin(age*1.45+phase)+.16*dive;
    const radius=span*skyScale*(.76+.24*sin(PI*u))*(1-.38*dive);
    return {x,y,wrist,tip,spread,bank,radius};
  }
  function drawGulls(time){
    if(lastGullFrame!==undefined)flockTime+=min(.1,max(0,time-lastGullFrame));
    lastGullFrame=time;
    if(target===2||depth>=.24||!skyWidth)return;
    ink.clearRect(0,0,skyWidth,skyHeight);
    const sea=mix(current===1?1:0,target===1?1:0,smooth(progress));
    const sx=field.width/1000,sy=field.height/480;
    // Approximate the left edge of the dense foam at y=160, using the same
    // six harmonics as the rolling surface. The ridge stays fixed.
    const crest=547+18*seaClock[0]+48*seaClock[1]+2*seaClock[2]-10*seaClock[3]
      -9*seaChop[0]-8*seaChop[1];
    const edge=mix(580,crest,sea);
    const clearance=p=>edge+.75*(160-p.y)-p.x;
    const stillTime=field.width>stage.width?7.1:8.6;
    const elapsed=motion.matches?stillTime:flockTime;
    ink.fillStyle=target===1?'#102c4a':'#132c23';
    for(const bird of flock){
      const [delay,,span,phase]=bird;
      const age=(elapsed+12.5-delay)%12.5;
      if(age>11.4)continue;
      const pose=gullPose(bird,age,sea);
      const {x,y,wrist,tip,spread,bank,radius}=pose;
      const distance=clearance(pose);
      if(distance < -105)continue;
      const solid=smooth((distance+5)/46);
      const shade=.63+span*.017;
      if(solid>0){
        ink.save();
        ink.translate(skyLeft+x*sx,y*sy);
        ink.rotate(bank);
        ink.scale(radius,radius);
        ink.globalAlpha=shade*solid;
        ink.beginPath();
        // Short tail, breast and bill seen in a banking three-quarter view.
        ink.moveTo(-.24,.11);
        ink.quadraticCurveTo(-.05,-.035,.13,-.08);
        ink.lineTo(.265,-.045);
        ink.quadraticCurveTo(.08,-.045,-.01,.085);
        ink.lineTo(-.22,.17);
        ink.closePath();
        for(const side of [-1,1]){
          const elbow=side*.46*spread+.04, end=side*spread-.1;
          ink.moveTo(-.055,0);
          ink.bezierCurveTo(side*.19,wrist*.86,elbow,wrist-.16,end,tip);
          ink.quadraticCurveTo(elbow,wrist-.015,side*.33,wrist+.12);
          ink.quadraticCurveTo(side*.15,wrist+.205,.005,.07);
          ink.closePath();
        }
        ink.fill();
        ink.restore();
      }
      if(motion.matches)continue;
      // Sample wing positions at the time each mote detached. This keeps the
      // trail continuous at any frame rate, with no accumulating particle list.
      const rate=56+span*3;
      for(let i=floor(age*rate);i>=0 && i>(age-.83)*rate;i--){
        const birth=i/rate,life=(age-birth)/.83;
        const p=gullPose(bird,birth,sea);
        const gap=clearance(p);
        if(gap < -14)continue;
        const scatter=1-smooth((gap+2)/57);
        const seed=i*37+floor(phase*57);
        const r=lut[seed&65535],q=lut[(seed+1)&65535],s=lut[(seed+2)&65535];
        const side=i%2?1:-1, t=.62+.38*r, a=1-t;
        const dx=p.radius*(-.055*a**3+3*a*a*t*side*.19+
          3*a*t*t*(side*.46*p.spread+.04)+t**3*(side*p.spread-.1));
        const dy=p.radius*(3*a*a*t*p.wrist*.86+3*a*t*t*(p.wrist-.16)+t**3*p.tip);
        const drift=(.075+life*.56+scatter*(.34+life))*skyScale;
        const left=skyLeft+p.x*sx+dx*cos(p.bank)-dy*sin(p.bank)+drift*17*q;
        const top=p.y*sy+dy*cos(p.bank)+dx*sin(p.bank)+drift*(19*s+7*sin(life*5+phase));
        const size=(1.1+.46*r+.58*scatter)*skyScale;
        ink.globalAlpha=(.55+.38*scatter)*shade*(1-life)**1.65*smooth((gap+14)/19);
        ink.fillRect(left,top,size,size);
      }
    }
    ink.globalAlpha=1;
  }

  function render(now) {
    frame=0;
    if((!visible&&!flight)||document.hidden||reading&&!flight)return;
    const active=flight||animating||now-lastMove<450;
    const interval=active?13:target===1?(gl?15:30):38;
    if(!motion.matches && now-last < interval) {
      // Keep the wing beat smooth without redrawing the whole mountain.
      if(target===0&&!active)drawGulls(now*.001);
      requestFrame();
      return;
    }
    last=now;
    if(animating){
      progress=motion.matches?1:saturate((now-started)/1120);
      if(progress===1){current=target;animating=false}
    }
    if(flight){
      if(flight.start===null)flight.start=now;
      const distance=motion.matches?1:max(0,now-flight.start)/1540;
      depth=saturate(flight.from+(flight.open?1:-1)*distance);
      composite();
      if(depth===(flight.open?1:0)){
        const done=flight.done;
        flight=null;
        done();
        if(reading)return;
      }
    }
    birds.style.opacity=target===2?0:1-smooth(depth/.24);
    if(!flight){
      px=mix(px,pointerX,.25);py=mix(py,pointerY,.25);
      pointerPower=mix(pointerPower,inside&&!motion.matches?1:0,.13);
    }
    const time=motion.matches?0:now*.001;
    if(current===1||target===1)advanceSea(time);
    drawGulls(time);
    draw(time);
    if(!motion.matches||flight)requestFrame();
  }
  function requestFrame(){if(!frame)frame=requestAnimationFrame(render)}
  function size(){
    if(!wrap.clientWidth||!wrap.clientHeight)return;
    dpr=min(2,max(gl?1.5:1,devicePixelRatio));
    stage=cover.getBoundingClientRect();
    const previous=field;
    field=wrap.getBoundingClientRect();
    sizeSky();
    map=[(field.left-stage.left)/stage.width,(field.top-stage.top)/stage.height,
      field.width/stage.width,field.height/stage.height];
    if(flight){
      canvas.style.left=stage.left-field.left+'px';
      canvas.style.top=stage.top-field.top+'px';
      canvas.style.width=stage.width+'px';
      canvas.style.height=stage.height+'px';
    }else{
      canvas.removeAttribute('style');
    }
    const box=flight?stage:field;
    const W=Math.round(box.width*dpr), H=Math.round(box.height*dpr);
    if(canvas.width!==W)canvas.width=W;
    if(canvas.height!==H)canvas.height=H;
    if((field.width!==previous?.width||field.height!==previous?.height)&&(data[0]||data[1])){
      for(const id of [0,1])if(data[id])placeSun(id,data[id]);
      if(current!==2||target!==2)bind();
    }
    const ratio=field.width*.48/field.height;
    discX=min(1/ratio,1.33);discY=discX*ratio;
    scale=sqrt(field.width*field.height/480000)*dpr*(gl?(total<60000?1.83:1.25):1.56);
    if(gl)gl.viewport(0,0,W,H);
    if(flight)prepareFlight(flight.origin,flight.shelf);
    requestFrame();
  }
  window.Landscape={
    setScene(id){
      if(target===id)return;
      if(animating&&progress>.45)current=target;
      target=id;
      bind();
      progress=0;
      animating=true;
      started=performance.now();
      requestFrame();
    },
    fly(open,origin,shelf,done){
      const continuing=!!flight;
      flight={open,from:depth,start:null,origin:continuing?flight.origin:open?origin:null,shelf,done};
      if(!continuing)size();
      composite();
      requestFrame();
    },
    rest(open){
      flight=null;
      reading=open;
      depth=open?1:0;
      if(!open){
        if(canvas.hasAttribute('style'))size();
        requestFrame();
      }
    }
  };
  wrap.addEventListener('pointermove', e=>{
    lastMove=performance.now();
    const rect=wrap.getBoundingClientRect();
    pointerX=(e.clientX-rect.left)/rect.width*1000;
    pointerY=(e.clientY-rect.top)/rect.height*480;
    if(!inside){ px=pointerX;py=pointerY; }
    inside=true;
  });
  for(const event of ['pointerleave','pointercancel']) wrap.addEventListener(event,()=>{inside=false});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible) requestFrame();
  }).observe(wrap);
  new ResizeObserver(size).observe(wrap);
  function refreshMoon(){
    if(!document.hidden&&target===2&&lightMoon()){
      bind();
      requestFrame();
    }
  }
  setInterval(refreshMoon,phaseInterval);
  window.addEventListener('pageshow',refreshMoon);
  document.addEventListener('visibilitychange',()=>{refreshMoon();requestFrame()});
  motion.addEventListener('change',requestFrame);
  size();
  bind();
})();
