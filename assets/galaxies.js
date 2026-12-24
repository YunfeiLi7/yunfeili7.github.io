// The Milky Way consists entirely of moving points. Its far sky is the
// interactive J2000 catalogue, projected by stars.js throughout the flight.
(() => {
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const chapters=[{id:'friends',name:'朋友',i:0},{id:'family',name:'家人',i:1}];

  // Sample the stellar disk, bulge and halo. Noise changes the probability
  // of finding stars along the dark rift; there is no image behind the points.
  function disk(count,publish){
    let seed=477;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const gauss=()=>1.73*(rand()+rand()+rand()+rand()-2);
    const grid=Float32Array.from({length:8192},()=>rand()*2-1);
    function noise(x,y){
      const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
      const k=a+127*b;
      return mix(mix(grid[k&8191],grid[(k+1)&8191],u),mix(grid[(k+127)&8191],grid[(k+128)&8191],u),v);
    }
    // Place stars in the plane of an inclined galaxy. The two long arms
    // fork into irregular spurs, with narrow dust lanes on their inner edges.
    const turn=Math.PI*2;
    const data=new Float32Array(count*8);
    let start=0;
    for(let i=0;i<data.length;){
      const layer=rand(),bulge=layer<.128,halo=layer>.964;
      let x,y,dust=1,warm,light;
      if(bulge){
        const s=.016+.139*rand()**1.28;
        x=gauss()*s;y=gauss()*s*1.27;
        const h=Math.hypot(x,y);
        warm=.50+.4*clamp(h*7);
        light=.38+.57*clamp(h*11);
      }else{
        const r=halo?rand()*1.2:Math.sqrt(rand())*1.18;
        if(!halo&&rand()>.24+.76*Math.exp(-r*1.85))continue;
        if(r>1.04&&rand()>1-(r-1.04)/.16)continue;
        const a=3.56*Math.log((r+.134)/1.11)+.78;
        const side=rand()<.5;
        const angle=a+(side?Math.PI+.125*Math.cos(r*8+.7):.096*Math.cos(r*11));
        const spread=.095+.35*rand()**1.55+.04*noise(9*r,2);
        const spur=rand()<.194;
        let phi=angle+spread*gauss()+(spur?1.34+.35*Math.sin(6*r):0);
        if(halo||rand()<.085)phi=rand()*turn;
        x=r*Math.cos(phi);y=r*Math.sin(phi);
        const f=1+.041*noise(x*5,y*5)+.019*noise(13*x,13*y)+.011*noise(35*x,35*y);
        x*=f;y*=f;
        const warp=noise(x*7,y*7),fold=noise(x*17+warp,y*17);
        const knots=noise(x*41+warp,y*41+fold)+.45*noise(x*97,y*97);
        const turbulence=.138*warp+.107*fold+.044*knots;
        const seam=Math.abs(Math.sin(phi-a-.258+turbulence));
        const split=Math.abs(Math.sin(phi-a-.68+.22*warp-.1*fold));
        dust=halo?1:(.045+.955*smooth(clamp(seam/.236)))*(.12+.88*smooth(clamp(split/.126)));
        const density=clamp(.60+.48*warp+.52*fold+.45*knots);
        if(!halo&&rand()>.22+density*.78)continue;
        const edge=smooth(clamp((1.16-r)/.41));
        light=halo ? .135:(.61+1.12*density)*(.045+.955*edge)*(.83+.17*clamp(1.3-r));
        warm=clamp(.97-1.29*r+.17*warp+.16*knots+.14*rand());
        const ridge=noise(81*x,81*y);
        light*=.89+.46*clamp(1-Math.abs(ridge)*4);
        if(!halo&&knots>.82&&fold>.2)light*=1.32;
        y+=gauss()*(halo ? .21:.007+.01*r);
      }
      // A distribution of broad, faint points supplies the unresolved
      // starlight between the individually visible pinpoints.
      const faint=rand()<.40,spark=rand()**5;
      const diameter=faint?4+rand()*5.8:.63+.56*rand()+1.11*spark;
      const opacity=faint ? .024+.088*rand():.25+.58*spark+.18*rand();
      data[i++]=x;
      data[i++]=y;
      data[i++]=.18+.81*(.58*rand()+.42*(bulge ? .92:halo?rand():.24+rand()*.69));
      data[i++]=rand()**6;
      // A negative diameter selects the wider light falloff in both renderers.
      data[i++]=faint?-diameter:diameter;
      data[i++]=opacity*light*dust;
      data[i++]=warm;
      data[i++]=rand()*turn;
      if(publish&&(i-start===8192*8||i===data.length)){
        publish(data.slice(start,i));
        start=i;
      }
    }
    return data;
  }

  // Generate the dense disk in small batches off the main thread. The
  // deterministic seed keeps every point in place when more stars arrive.
  if(typeof document==='undefined'){
    self.onmessage=({data:count})=>disk(count,points=>self.postMessage(points,[points.buffer]));
    return;
  }
  const workerUrl=document.currentScript?.src;

  // Transform a circular disk to the actual viewport without stretching
  // the nucleus. A portrait view follows the long axis of the phone.
  function projection(w,h){
    const roll=Math.PI*.55*h*h/(w*w+h*h)-.027;
    const c=Math.cos(roll),s=Math.sin(roll);
    const q=Math.max(.34,Math.min(.58,.93*Math.min(w,h)/Math.max(w,h)));
    const radius=Math.min(.47*Math.max(w,h),.455*w/Math.hypot(c,s*q),.45*h/Math.hypot(s,c*q));
    return [radius*c/w,-radius*s/h,radius*s*q/w,radius*c*q/h];
  }

  // Like the moon, draw round point primitives and move them in the vertex
  // shader. Every point crosses the eye at its own distance along the path.
  function gpuRenderer(gl,count,refresh){
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      precision highp float;
      attribute vec4 star,light;
      uniform vec4 view;
      uniform vec2 motion;
      uniform vec4 axes;
      uniform vec4 lens;
      attribute vec4 origin,dye;
      uniform vec2 arrival;
      varying vec4 ink;
      varying float haze;
      void main(){
        float t=motion.x,depth=motion.y;
        float pass=depth/max(.01,star.z);
        if(pass>=.987){
          gl_Position=vec4(2.,2.,0.,1.);haze=0.;
          gl_PointSize=1.;ink=vec4(0.);return;
        }
        float mag=1./(1.-pass),drift=star.w,phase=light.w;
        float wave=sin(t*(.49+.36*light.z)+phase);
        float flow=(.0028+.054*drift)*wave+.007*sin(star.x*8.+star.y*4.+t*.51);
        vec2 orbit=star.xy+vec2(-star.y,star.x)*flow;
        orbit+=vec2(wave,cos(phase*3.+t*.56))*(.0013+.008*drift);
        vec2 offset=(axes.xy*orbit.x+axes.zw*orbit.y)*mag;
        vec2 center=vec2(.5,view.w);
        vec2 pos=center+offset;
        haze=step(light.x,0.);
        float size=abs(light.x)*view.z*min(mix(4.2,1.82,haze),pow(mag,.55));
        float alpha=light.y*(.88+.12*wave)*(1.-smoothstep(.30,.985,pass));
        vec3 color=mix(vec3(.795,.855,.975),vec3(1.,.93,.825),min(1.,light.z*2.));
        color=mix(color,vec3(1.,.765,.56),max(0.,light.z*2.-1.));
        float p=arrival.x;
        if(p<1.){
          // Release in waves. Each grain follows a curved path into one star.
          // The rest of the disk condenses out of the same cloud a little later.
          bool grain=origin.z>0.;
          float seed=grain?origin.w:phase*.15915494;
          float spread=smoothstep(.085*seed,.43+.08*seed,p);
          float gather=smoothstep(.30+.20*seed,.82+.18*seed,p);
          float angle=6.283185*(fract(seed*37.1)+.12*spread+.14*gather);
          vec2 halo=vec2(cos(angle),sin(angle))*vec2(.37,.49)*(.18+.91*fract(seed*83.7));
          vec2 cloud=center+halo+(grain?(origin.xy-center)*.60:offset*.55);
          vec2 loose=grain?mix(origin.xy,cloud,spread):cloud;
          pos=mix(loose,pos,gather)+vec2(-offset.y,offset.x)*gather*(1.-gather)*1.06;
          float dust=arrival.y*(1.04+1.15*fract(seed*73.));
          float glint=.14+.27*fract(seed*11.1);
          size=mix(grain?mix(origin.z*arrival.y,dust,spread):dust,size,gather*gather);
          alpha=mix(grain?mix(dye.a,glint,spread):0.,alpha,gather);
          vec3 silver=vec3(.87,.85,.80);
          color=mix(grain?mix(dye.rgb,silver,spread):silver,color,gather);
          haze*=gather;
        }
        // Match the landscape lens in screen space, after projecting the
        // inclined disk. Neither its pivot nor its orbital phase is displaced.
        if(lens.w>.001){
          vec2 delta=(pos*view.xy-lens.xy)/lens.z;
          float d2=dot(delta,delta);
          if(d2<1.){
            float falloff=1.-smoothstep(0.,1.,sqrt(d2));
            float power=lens.w*falloff*falloff;
            float scatter=.15+.34*phase*.15915494;
            pos+=power*lens.z*(delta*inversesqrt(d2+.0036)*scatter+wave*vec2(.046,.065))/view.xy;
            size*=1.+power*.46;
          }
        }
        ink=vec4(color,min(1.,alpha*min(1.,size*size)));
        gl_Position=vec4(pos*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        gl_PointSize=max(1.,size);
      }`);
    attach(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec4 ink;
      varying float haze;
      void main(){
        float d=length(gl_PointCoord-vec2(.5));
        float light=mix(1.-smoothstep(.16,.50,d),1.-smoothstep(.0,.47,d),haze);
        float a=ink.a*light;
        gl_FragColor=vec4(ink.rgb*a,a);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const diskBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,diskBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,count*32,gl.STATIC_DRAW);
    let ready=0,worker=null;
    function stopWorker(){
      worker?.terminate();worker=null;
    }
    function append(points){
      gl.bindBuffer(gl.ARRAY_BUFFER,diskBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,ready*32,points);
      ready+=points.length/8;
      if(ready===count)stopWorker();
      refresh();
    }
    function fill(){
      stopWorker();
      append(disk(count).subarray(ready*8));
    }
    gl.canvas.addEventListener('webglcontextlost',stopWorker,{once:true});
    if(workerUrl&&window.Worker){
      try{
        worker=new Worker(workerUrl);
        worker.onmessage=e=>{if(worker)append(e.data)};
        worker.onerror=()=>{if(worker)fill()};
        worker.postMessage(count);
      }catch{fill()}
    }else fill();
    for(const [index,name] of ['star','light'].entries()){
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,index*16);
    }
    const view=gl.getUniformLocation(program,'view'),motion=gl.getUniformLocation(program,'motion');
    const axes=gl.getUniformLocation(program,'axes'),arrival=gl.getUniformLocation(program,'arrival');
    const lens=gl.getUniformLocation(program,'lens');
    const from=gl.getAttribLocation(program,'origin'),dye=gl.getAttribLocation(program,'dye');
    const origins=gl.createBuffer(),colors=gl.createBuffer();
    let grains=0;
    function upload(source){
      grains=source.points.length/4;
      gl.bindBuffer(gl.ARRAY_BUFFER,origins);
      gl.bufferData(gl.ARRAY_BUFFER,source.points,gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(from,4,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,colors);
      gl.bufferData(gl.ARRAY_BUFFER,source.colors,gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(dye,4,gl.UNSIGNED_BYTE,true,0,0);
    }
    gl.enable(gl.BLEND);
    function draw(w,h,size,cy,t,depth,basis,ratio,p,source,hover){
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(view,w,h,size,cy);
      gl.uniform2f(motion,t,depth);
      gl.uniform4fv(axes,basis);
      gl.uniform2f(arrival,p,ratio);
      gl.uniform4f(lens,hover.x,hover.y,hover.radius,hover.power);
      // Use the landscape's coverage on paper, then accumulate starlight.
      gl.blendFuncSeparate(gl.ONE,p<.45?gl.ONE_MINUS_SRC_ALPHA:gl.ONE_MINUS_SRC_COLOR,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      if(source){
        gl.enableVertexAttribArray(from);gl.enableVertexAttribArray(dye);
        gl.drawArrays(gl.POINTS,0,grains);
        gl.disableVertexAttribArray(from);gl.disableVertexAttribArray(dye);
        if(p>.30&&ready>grains)gl.drawArrays(gl.POINTS,grains,ready-grains);
      }else gl.drawArrays(gl.POINTS,0,ready);
    }
    draw.upload=upload;
    draw.canGather=()=>ready>=grains;
    return draw;
  }
  // A smaller sample follows the same trajectories on devices without WebGL.
  function softwareRenderer(ctx,data){
    const colors=['#ccdafa','#e9e8ec','#ffebcd','#ffd0a1'];
    return (w,h,size,cy,t,depth,basis,ratio,p,source,hover)=>{
      const stride=source?source.points.length*2/data.length:0;
      if(source&&!source.palette){
        const {colors:ink}=source;
        source.palette=Array.from({length:ink.length/4},(_,n)=>{
          const j=n*4;
          return 'rgb('+ink[j]+','+ink[j+1]+','+ink[j+2]+')';
        });
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,w,h);
      size/=ratio;
      for(let i=0;i<data.length;i+=8){
        const z=data[i+2],pass=depth/z;
        if(pass>=.987)continue;
        const mag=1/(1-pass),drift=data[i+3],phase=data[i+7],warm=data[i+6];
        const wave=Math.sin(t*(.49+.36*warm)+phase);
        const u=data[i],v=data[i+1];
        const flow=(.0028+.054*drift)*wave+.007*Math.sin(u*8+v*4+t*.51);
        const dx0=u-v*flow+wave*(.0013+.008*drift);
        const dy0=v+u*flow+Math.cos(phase*3+t*.56)*(.0013+.008*drift);
        const dx=(basis[0]*dx0+basis[2]*dy0)*mag,dy=(basis[1]*dx0+basis[3]*dy0)*mag;
        let x=.5+dx,y=cy+dy;
        const faint=data[i+4]<0;
        const point=faint?-data[i+4]*.21:data[i+4];
        let diameter=point*size*Math.min(faint?1.82:4.2,Math.pow(mag,.55));
        let alpha=clamp((faint?5:1)*data[i+5]*(.88+.12*wave)*(1-smooth(clamp((pass-.30)/.685))));
        let color=colors[Math.min(3,Math.floor(warm*4))];
        if(source){
          const {points,colors:ink}=source;
          const j=4*Math.floor(i/8*stride),seed=points[j+3];
          const spread=smooth(clamp((p-.085*seed)/(.43-.005*seed)));
          const gather=smooth(clamp((p-.30-.20*seed)/(.52-.02*seed)));
          const angle=Math.PI*2*(seed*37.1+.12*spread+.14*gather);
          const r=.18+.91*(seed*83.7%1),curl=gather*(1-gather)*1.06;
          const sx=points[j],sy=points[j+1];
          x=mix(mix(sx,.5+(sx-.5)*.60+Math.cos(angle)*r*.37,spread),x,gather)-dy*curl;
          y=mix(mix(sy,cy+(sy-cy)*.60+Math.sin(angle)*r*.49,spread),y,gather)+dx*curl;
          diameter=mix(mix(points[j+2]*Math.sqrt(stride),1.3+seed,spread),diameter,gather*gather);
          alpha=mix(mix(ink[j+3]/255,.14+.27*(seed*11.1%1),spread),alpha,gather);
          // Dither the colour change without allocating interpolated CSS colours.
          if(gather<seed)color=spread>seed?'#ddd9cc':source.palette[j/4];
        }
        x*=w;y*=h;
        if(x< -12||x>w+12||y< -12||y>h+12)continue;
        if(hover.power>.001){
          const u=(x-hover.x)/hover.radius,v=(y-hover.y)/hover.radius,d2=u*u+v*v;
          if(d2<1){
            const power=hover.power*(1-smooth(Math.sqrt(d2)))**2;
            const force=(.15+.34*phase/(2*Math.PI))/Math.sqrt(d2+.0036);
            x+=power*hover.radius*(u*force+wave*.046);
            y+=power*hover.radius*(v*force+wave*.065);
            diameter*=1+power*.46;
          }
        }
        ctx.globalAlpha=alpha;
        ctx.fillStyle=color;
        ctx.fillRect(x-diameter/2,y-diameter/2,diameter,diameter);
      }
      ctx.globalAlpha=1;
    };
  }

  function create(){
    const layer=document.getElementById('universe');
    let canvas=document.getElementById('galactic-field');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let W=0,H=0,cy=.46,ratio=1,size=1,basis;
    const axes=new Float32Array(4);
    let render,count,hardware=false;
    let running=false,raf=0,then=0,clock=0,depth=0,travel=null;
    let source=null,arrival=1;
    const hover={x:0,y:0,radius:1,power:0};
    let pointerX=0,pointerY=0,inside=false;
    function point(x,y){
      if(!running||travel||reduced.matches)return;
      pointerX=x;pointerY=y;
      if(!inside&&hover.power===0){hover.x=x;hover.y=y}
      inside=true;
    }
    function leave(){inside=false}
    function resetLens(){inside=false;hover.power=0}
    function followPointer(dt){
      if(reduced.matches){resetLens();return}
      if(!inside&&!hover.power)return;
      // Same 41 ms follow and 96 ms release as the mountain, sea and moon.
      // Hold the last position on leave so it cannot sweep across the disk.
      if(inside){
        const follow=-Math.expm1(-dt/.041);
        hover.x=mix(hover.x,pointerX,follow);
        hover.y=mix(hover.y,pointerY,follow);
      }
      const target=inside?smooth(clamp((arrival-.76)/.24)):0;
      hover.power=mix(hover.power,target,-Math.expm1(-dt/.096));
      if(!inside&&hover.power<.001)hover.power=0;
    }
    function software(replace){
      if(replace){
        const next=canvas.cloneNode(false);
        canvas.replaceWith(next);canvas=next;
      }
      hardware=false;count=W<650?15000:26500;
      render=softwareRenderer(canvas.getContext('2d'),disk(count));
    }
    function prepare(){
      let gl;
      try{
        gl=canvas.getContext('webgl',{alpha:true,depth:false,antialias:false});
        if(!gl?.createShader){software(false);return}
        count=W<650?74000:196000;
        render=gpuRenderer(gl,count,()=>{if(running&&reduced.matches)wake()});
        hardware=true;
        canvas.addEventListener('webglcontextlost',e=>{
          e.preventDefault();
          software(true);measure();if(running)paint();
        },{once:true});
      }catch{software(!!gl)}
    }
    function measure(){
      ratio=Math.min(hardware?2:1.25,Math.max(1.2,devicePixelRatio||1),Math.sqrt(2200000/(W*H)));
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
      // Keep density stable across aspect ratios and display pixel densities.
      size=ratio*Math.sqrt(W*H/count)*(hardware ? .445:.31);
      basis=projection(W,H);
      hover.radius=82*Math.min(W/1000,H/480,1.45);
    }
    function resize(w,h,center=.46){
      if(!w||!h)return;
      cy=center;
      if(w===W&&h===H)return;
      W=w;H=h;
      if(!render)prepare();
      measure();
      if(running)paint();
    }
    function paint(){
      if(!render)return;
      // Spin in the inclined disk's own plane. Compose with the projection
      // once per frame so the fixed nucleus never chases the pointer.
      const angle=clock*Math.PI/54,c=Math.cos(angle),s=Math.sin(angle);
      for(let i=0;i<2;i++){
        axes[i]=basis[i]*c+basis[i+2]*s;
        axes[i+2]=basis[i+2]*c-basis[i]*s;
      }
      render(W,H,size,cy,clock,depth,axes,ratio,arrival,source,hover);
    }
    function tick(now){
      raf=0;
      if(!running||document.hidden)return;
      const dt=Math.max(0,Math.min(70,now-then))*.001;
      then=now;
      if(!reduced.matches)clock+=dt;
      if(source){
        // A slow worker must not cause the cloud to fall into an empty disk.
        const limit=render.canGather&&!render.canGather()&&!travel ? .30:1;
        arrival=reduced.matches?1:Math.min(limit,arrival+dt/1.4);
        if(arrival===1)source=null;
      }
      followPointer(dt);
      if(travel){
        const t=reduced.matches?1:clamp((now-travel.at)/travel.duration);
        depth=mix(travel.from,travel.to,smooth(t));
        travel.project(depth);
        if(t===1){
          const done=travel.done;
          travel=null;done();
        }
      }
      if(running)paint();
      if(travel||!reduced.matches)wake();
    }
    function wake(){
      if(running&&!document.hidden&&!raf)raf=requestAnimationFrame(tick);
    }
    function show(start=0,origin=null){
      resetLens();
      layer.hidden=false;running=true;travel=null;
      depth=start;source=reduced.matches?null:origin;
      arrival=source?0:1;
      if(source)render?.upload?.(source);
      then=performance.now();
      paint();wake();
    }
    function fly(to,done,project=()=>{}){
      leave();
      running=true;layer.hidden=false;
      travel={from:depth,to,project,done,at:performance.now(),duration:1530};
      if(reduced.matches){cancelAnimationFrame(raf);tick(performance.now())}
      else wake();
    }
    function stop(){
      resetLens();
      cancelAnimationFrame(raf);raf=0;travel=null;source=null;arrival=1;running=false;layer.hidden=true;
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)resetLens();else wake()});
    reduced.addEventListener('change',wake);
    return {resize,show,stop,fly,point,leave};
  }
  window.Galaxies={chapters,create};
})();
