(() => {
  'use strict';
  // A region is a chapter of the journal, not an astronomical classification.
  // Coordinates are relative to the free space between the sidebar and footer.
  // [slug, name, circle, landscape, portrait, arms, pitch, tilt, roll, speed]
  const chapters=[
    ['origin','初见','童年', [ .15,.22,.78 ],[.22,.13,.84],3, 5.8,.80, .62, .043],
    ['summer','盛夏','高中', [ .53,.49,1.54 ],[.46,.48,1.33],2,-5.6,.63,-.46,-.028],
    ['voyage','远行','大学', [ .83,.20,.95 ],[.78,.15,.80],4, 5.0,.35, .43, .048],
    ['quest','求索','科研',  [ .18,.75,.96 ],[.21,.79,.94],2, 4.6,.42,-.68, .035],
    ['wild','旷野','同好',   [ .81,.81,.84 ],[.70,.86,.84],3,-6.0,.87, .26,-.038],
    ['encounter','偶遇','旅途',[ .46,.09,.55 ],[.87,.57,.52],2,-3.7,.53, .96, .056],
    ['home','归途','家人',   [ .46,.91,.68 ],[.11,.41,.58],4, 6.2,.62, .22, .032]
  ].map(([id,name,circle,wide,tall,arms,pitch,tilt,roll,speed],i)=>
    ({id,name,circle,wide,tall,arms,pitch,tilt,roll,speed,i}));

  const tau=Math.PI*2;
  const clamp=x=>Math.min(1,Math.max(0,x));
  function seed(n){
    return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
  }
  // Store the spiral in its own inclined plane. Diffuse disc, compact bulge
  // and young clusters in the arms have different vertical dispersions.
  function particles(g,count){
    const rnd=seed(18237+g.i*23);
    const normal=()=>rnd()+rnd()+rnd()+rnd()-2;
    const points=new Float32Array(count*4);
    const knots=Array.from({length:130},()=>[rnd()*.79+.1,Math.floor(rnd()*g.arms),normal()*.11]);
    for(let i=0;i<points.length;i+=4){
      const kind=rnd(),bulge=kind<.13,disk=kind<.34,cluster=kind>.82;
      const knot=knots[Math.floor(rnd()*knots.length)];
      const r=bulge?.18*rnd()**1.8:cluster?knot[0]+normal()*.023:Math.pow(rnd(),.81);
      const arm=cluster?knot[1]:Math.floor(rnd()*g.arms);
      const scatter=cluster?knot[2]+normal()*.06:normal()*(.25+.19*r);
      const a=(disk?rnd()*tau:arm*tau/g.arms+g.pitch*Math.log(.3+r)+scatter)+g.i;
      const distance=r+(disk?0:normal()*.033);
      points[i]=distance*Math.cos(a);
      points[i+1]=distance*Math.sin(a);
      points[i+2]=normal()*(bulge?.086:disk?.05:cluster?.012:.026);
      points[i+3]=(.12+1.38*rnd()**6)*(bulge?.52:disk?.6:1)*clamp((1.02-r)*3.6);
    }
    return points;
  }

  // Splat stars into small, reusable buffers. Continuous subpixel weights
  // prevent the thin arms from sparkling on and off as the discs rotate.
  const light=Uint8Array.from({length:2049},(_,i)=>Math.round(255*(1-Math.exp(-i/85))));
  function tile(g,r,dpr){
    const radius=Math.ceil(Math.min(300,r*dpr));
    if(g.radius===radius)return;
    const size=2*radius+4;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    const count=Math.round(Math.min(36000,Math.max(4200,radius*radius*1.16)));
    Object.assign(g,{canvas,ctx,radius,size,ready:false,dust:particles(g,count),
      pixels:ctx.createImageData(size,size),energy:new Float32Array(size*size),
      brightness:Math.min(1.8,radius*radius/count)*Math.sqrt(g.tilt)});
  }
  function rotate(g,clock){
    const {radius:r,size:w,energy,dust,brightness,pixels}=g;
    const a=g.speed*clock,cs=Math.cos(a)*r,sn=Math.sin(a)*r;
    const cos=Math.cos(g.roll),sin=Math.sin(g.roll);
    energy.fill(0);
    for(let i=0;i<dust.length;i+=4){
      const x=dust[i]*cs-dust[i+1]*sn;
      const y=(dust[i]*sn+dust[i+1]*cs)*g.tilt+dust[i+2]*r;
      const px=r+2+x*cos-y*sin,py=r+2+x*sin+y*cos;
      if(px<0||px>=w-1||py<0||py>=w-1)continue;
      const ix=px|0,iy=py|0,k=iy*w+ix,u=px-ix,v=py-iy;
      const l=dust[i+3]*brightness*180;
      energy[k]+=(1-u)*(1-v)*l;
      energy[k+1]+=u*(1-v)*l;
      energy[k+w]+=(1-u)*v*l;
      energy[k+w+1]+=u*v*l;
    }
    const bytes=pixels.data;
    for(let i=0,j=0;i<energy.length;i++,j+=4){
      bytes[j]=bytes[j+1]=bytes[j+2]=255;
      bytes[j+3]=light[Math.min(2048,energy[i]|0)];
    }
    g.ctx.putImageData(pixels,0,0);
  }
  function bloom(ctx,x,y,r,alpha){
    const halo=ctx.createRadialGradient(x,y,0,x,y,r);
    halo.addColorStop(0,'rgba(255,255,255,'+alpha+')');
    halo.addColorStop(.22,'rgba(255,255,255,'+alpha*.32+')');
    halo.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function firmament(ctx,w,h){
    const rnd=seed(886);
    ctx.fillStyle='#fff';
    for(let i=0;i<w*h/310;i++){
      const x=rnd()*w,y=rnd()*h,l=rnd()**6;
      const s=.45+rnd()*.66+l*.77;
      ctx.globalAlpha=.14+rnd()*.3+l*.5;
      ctx.fillRect(x,y,s,s);
      if(l>.91&&rnd()<.35){
        bloom(ctx,x+s/2,y+s/2,7,.41);
        ctx.fillStyle='#fff';
      }
    }
    ctx.globalAlpha=1;
  }

  function create({enter,preview}){
    const layer=document.getElementById('universe'),ports=document.getElementById('galaxy-ports');
    const field=document.getElementById('galactic-field'),space=document.getElementById('deep-space');
    const ctx=field.getContext('2d');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let width,height,selected=null,running=false,anim=0,last=0,flight=null,time=0;
    for(const g of chapters){
      const el=document.createElement('button');
      el.type='button';el.dataset.galaxy=g.id;
      el.setAttribute('aria-label','进入'+g.name+'星系 · '+g.circle);
      const label=document.createElement('span');
      label.textContent=g.name+' · '+g.circle;
      el.append(label);
      el.onpointerenter=el.onfocus=()=>preview(g);
      el.onpointerleave=el.onblur=()=>preview(null);
      el.onclick=()=>enter(g);
      ports.append(el);g.el=el;
    }
    function resize(rect,w,h){
      width=w;height=h;
      const dpr=Math.min(devicePixelRatio||1,1.75,Math.sqrt(3100000/(w*h)));
      for(const c of [space,field]){
        c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
        c.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
      }
      firmament(space.getContext('2d'),w,h);
      const portrait=rect.w/rect.h<1.03;
      for(const g of chapters){
        const [u,v,k]=portrait?g.tall:g.wide;
        const r=Math.max(22,Math.min(rect.w*(portrait?.229:.149),rect.h*(portrait?.168:.222))*k);
        g.x=rect.x+(u-.5)*rect.w;g.y=rect.y+(v-.5)*rect.h;g.r=r;
        tile(g,r,dpr);
        const size=Math.max(44,r*1.55);
        Object.assign(g.el.style,{left:g.x+'px',top:g.y+'px',width:size+'px',height:size+'px'});
        g.el.style.setProperty('--label-y',Math.min(h-g.y-76,Math.max(21,r*.64))+'px');
      }
      if(running)paint();
    }
    function select(g){
      if(selected===g)return;
      selected?.el.classList.remove('pointed');
      selected=g;
      g?.el.classList.add('pointed');
      if(running&&!flight&&motion.matches)paint();
    }
    function nearest(x,y){
      let choice=null,best=Infinity;
      for(const g of chapters){
        const d=Math.hypot(x-g.x,y-g.y)/Math.sqrt(g.r);
        if(d<best){choice=g;best=d}
      }
      return choice;
    }
    function dive(g,t,x,y,r){
      // During a flight project the individual particles through the viewer.
      const {dust,tilt,roll}=g,a=g.speed*time;
      const cs=Math.cos(a),sn=Math.sin(a);
      const cos=Math.cos(roll),sin=Math.sin(roll);
      const s=1+45*t*t*t;
      // At speed, a fixed sample carries the foreground. The diffuse
      // light still comes from the full-resolution spiral behind it.
      const step=4*Math.ceil(dust.length/18000);
      const opacity=clamp(t*4)*clamp((1-t)*3)*.69;
      ctx.fillStyle='#fff';
      for(let i=0;i<dust.length;i+=step){
        const u=dust[i]*cs-dust[i+1]*sn,v=dust[i]*sn+dust[i+1]*cs;
        const b=v*tilt+dust[i+2];
        const depth=1-t*(v*.74+dust[i+2]*3);
        if(depth<=.04)continue;
        const k=r*s/depth;
        const px=x+(u*cos-b*sin)*k,py=y+(u*sin+b*cos)*k;
        if(px<0||py<0||px>width||py>height)continue;
        const size=1+Math.min(4.5,t*t*3/depth);
        ctx.globalAlpha=Math.min(1,opacity*dust[i+3]);
        ctx.fillRect(px,py,size,size);
      }
      ctx.globalAlpha=1;
    }
    function paint(progress=0){
      if(!width)return;
      ctx.clearRect(0,0,width,height);
      for(const g of chapters){
        const focus=g===flight?.g;
        const t=focus?progress:0;
        const opacity=focus?clamp(1-t*2.25):clamp(1-progress*2.8);
        if(!focus&&!opacity)continue;
        const x=g.x+(width*.5-g.x)*t,y=g.y+(height*.47-g.y)*t;
        const r=g.r*(g===selected?1.065:1);
        if(opacity){
          if(!flight||!g.ready){rotate(g,time);g.ready=true}
          const size=(r+2)*(1+45*t**3);
          ctx.globalAlpha=opacity*(selected&&g!==selected?.73:1);
          ctx.drawImage(g.canvas,x-size,y-size,2*size,2*size);
          ctx.save();ctx.translate(x,y);ctx.rotate(g.roll);ctx.scale(1,g.tilt);
          bloom(ctx,0,0,size*.91,.18);
          bloom(ctx,0,0,size*.22,.75);
          ctx.restore();
          ctx.globalAlpha=1;
        }
        if(t>0)dive(g,t,x,y,r);
      }
    }
    function tick(now){
      anim=0;
      if(!running||document.hidden)return;
      if(flight||now-last>32||motion.matches){
        time+=motion.matches?0:Math.min(.07,(now-last)/1000);
        last=now;
        if(flight){
          const u=motion.matches?1:clamp((now-flight.start)/880);
          const f=u*u*(3-2*u),p=flight.into?f:1-f;
          space.style.opacity=String(clamp(1-p*2));
          flight.fade(clamp((p-.31)/.64));
          paint(p);
          if(u===1){
            const fn=flight.done;
            flight=null;fn();
          }
        }else paint();
      }
      if(running&&!anim&&(flight||!motion.matches))anim=requestAnimationFrame(tick);
    }
    function wake(){
      if(running&&!document.hidden&&!anim)anim=requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange',wake);
    motion.addEventListener('change',wake);
    function stop(){
      cancelAnimationFrame(anim);anim=0;running=false;flight=null;
      layer.hidden=true;
    }
    function start(trip=null){
      running=true;layer.hidden=false;ports.hidden=!!trip;
      flight=trip&&{...trip,start:performance.now()};
      if(!trip){space.style.opacity='';paint()}
      wake();
    }
    return {resize,select,nearest,start,stop};
  }
  window.Galaxies={chapters,create};
})();
