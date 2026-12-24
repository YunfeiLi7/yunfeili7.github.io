// The mountain cover uses a fixed point in Wuhan, never the visitor's location.
// Open-Meteo model data (CC BY 4.0) is translated into particle motion and density.
(() => {
  const field=document.querySelector('#landscape');
  const foot=document.querySelector('#cover .cover-foot');
  if(!field||!foot)return;
  const url='https://api.open-meteo.com/v1/forecast?latitude=30.58&longitude=114.30&current=weather_code,cloud_cover,precipitation,snowfall,wind_speed_10m,wind_direction_10m&timeformat=unixtime&timezone=Asia%2FShanghai';
  const minute=60000, cacheKey='shanwai.wuhan.weather.v1';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=x=>Math.max(0,Math.min(1,x));
  const wrap=x=>x-Math.floor(x);
  const layer=document.createElement('canvas');
  const ctx=layer.getContext('2d');
  if(!ctx)return;
  layer.id='wuhan-weather';
  layer.setAttribute('aria-hidden','true');
  const credit=document.createElement('a');
  credit.id='wuhan-source';
  credit.href='https://open-meteo.com/';
  credit.target='_blank';
  credit.rel='noopener noreferrer';
  const css=document.createElement('style');
  css.textContent=`
    #wuhan-weather{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;
      --edge:linear-gradient(90deg,transparent 10%,#000 41%);
      mask-image:var(--edge),linear-gradient(transparent,#000 10%,#000 88%,transparent);
      mask-composite:intersect}
    #wuhan-source{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;
      font-size:12px;letter-spacing:.09em;color:var(--quiet);pointer-events:auto;padding:8px 0}
    #wuhan-source small{font:11px Georgia,serif;letter-spacing:.03em;margin-left:9px}
    #wuhan-source:hover{color:var(--accent);text-decoration:underline;text-underline-offset:4px}
    @media(max-width:720px),(max-aspect-ratio:4/5){
      #wuhan-source{top:auto;bottom:100%;right:0;left:auto;transform:none;font-size:11px;padding:1px 0}
      #wuhan-weather{--edge:linear-gradient(90deg,transparent 15%,#000 28%)}
    }
  `;

  // WMO groups. Accumulations are for the current model interval, in mm and cm.
  function conditions(c){
    const code=c.weather_code,precip=Math.max(0,c.precipitation||0);
    const storm=code>=95, fog=code===45||code===48;
    const snow=(code>=71&&code<=77)||code===85||code===86||c.snowfall>0;
    const rain=!snow&&(storm||(code>=51&&code<=67)||(code>=80&&code<=82)||precip>0);
    const heavy=storm||[55,65,67,75,82,86].includes(code);
    const level=heavy ? 1 : [53,63,73,81].includes(code) ? .62 : .28;
    const strength=Math.max(level,clamp(Math.sqrt(precip/2)),clamp(c.snowfall||0));
    const cover=clamp((c.cloud_cover??[0,18,53,100][code]??80)/100);
    const clouds=Math.max(cover,code===2 ? .42 : 0,code===3||fog ? .88 : 0,rain||snow ? .68 : 0);
    const wind=-Math.sin((c.wind_direction_10m||0)*Math.PI/180)*Math.min(40,c.wind_speed_10m||0);
    const label=storm?'雷雨':snow?'雪':rain?(code<60&&code>=51?'细雨':'雨'):
      fog?'雾':code===3?'阴':code===2?'多云':code===1?'少云':'晴';
    const cloudsOnly=!rain&&!snow&&clouds>.25;
    return {label,rain,snow,storm,fog,strength,clouds,wind,cloudsOnly};
  }

  // Cache stippled cloud banks. Only their positions change between frames.
  function cloudBank(){
    const bank=document.createElement('canvas');
    bank.width=900;bank.height=290;
    const g=bank.getContext('2d');
    const gaussian=()=>Math.random()+Math.random()+Math.random()-1.5;
    for(let i=0;i<22;i++){
      const x=110+i*32, bulge=Math.sin(i/21*Math.PI);
      const y=200-bulge*(25+Math.random()*66);
      const h=24+bulge*(48+Math.random()*27);
      for(let j=0;j<960;j++){
        const dx=gaussian()*100,dy=gaussian()*h;
        const size=.65+Math.random()**2*2.55;
        g.fillStyle=dy<0?'#8fa9a2':'#647f7a';
        g.globalAlpha=(.12+.48*Math.random())*(.23+.77*bulge)*clamp(1.3-Math.abs(dy/h));
        g.fillRect(x+dx,y+dy,size,size);
      }
    }
    return bank;
  }
  const banks=[], flakes=[];
  const tracks=[[.49,.083,.45],[.89,.14,.52],[.69,.245,.42],[.29,.19,.36],[.99,.046,.39]];
  let active=false,weather=null,frame=0,last=0,elapsed=0,request,timer;
  let w=0,h=0,px=-1000,py=-1000;
  let sky,veil,dirty=true;
  function size(force=false){
    if(!active||!weather)return;
    const width=field.clientWidth,height=field.clientHeight;
    if(!width||!height){w=h=0;return}
    // Soft cloud banks need fewer pixels than rain and snow on a large screen.
    const budget=weather.cloudsOnly?1500000:3000000;
    const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(budget/(width*height)));
    const W=Math.max(1,Math.round(width*dpr)),H=Math.max(1,Math.round(height*dpr));
    if(!force&&width===w&&height===h&&layer.width===W&&layer.height===H)return;
    w=width;h=height;
    if(layer.width!==W)layer.width=W;
    if(layer.height!==H)layer.height=H;
    ctx.setTransform(W/w,0,0,H/h,0,0);
    dirty=true;
    last=0;
    redraw();
  }
  function atmosphere(t,bottom){
    const {clouds,fog,wind,rain,snow,storm}=weather;
    if(clouds<.08)return;
    if(dirty){
      const shade=storm ? .25 : rain ? .17 : snow ? .14 : .075;
      sky=ctx.createLinearGradient(0,0,0,h*.75);
      sky.addColorStop(0,'rgba(104,136,134,'+shade*clouds+')');
      sky.addColorStop(1,'rgba(104,136,134,0)');
      if(clouds>.57){
        const r=Math.min(w*.113,h*.245);
        veil=ctx.createRadialGradient(.78*w,.22*h,0,.78*w,.22*h,r);
        veil.addColorStop(0,'#e6efeb');veil.addColorStop(.38,'#e6efeb');veil.addColorStop(1,'#e6efeb00');
      }
    }
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,w,Math.min(bottom,h*.75));
    if(clouds>.57){
      // Let the sun recede into the cloud layer without changing the terrain canvas.
      const r=Math.min(w*.113,h*.245);
      ctx.globalAlpha=clamp((clouds-.57)*(rain||fog||snow?2.3:1.64));
      ctx.fillStyle=veil;ctx.fillRect(.78*w-r,.22*h-r,2*r,2*r);
    }
    if(!banks.length)banks.push(cloudBank(),cloudBank(),cloudBank());
    const breeze=(wind<0?-1:1)*(2.6+Math.abs(wind)*.36);
    const count=1+Math.round(clouds*4);
    for(let i=0;i<count;i++){
      const [x,y,span]=tracks[i],width=span*w;
      const height=Math.min(.27*h,width*.27);
      const center=wrap(x+t*breeze*(1+i*.19)/w)*w;
      const top=(y+.013*Math.sin(t*.14+i))*h-height*.37;
      ctx.globalAlpha=clamp(.13+clouds*(storm?1:.72));
      for(const offset of [-w,0,w]){
        const left=center-width*.5+offset;
        if(left<w&&left+width>0)ctx.drawImage(banks[i%3],left,top,width,height);
      }
    }
    if(fog){
      for(let i=0;i<4;i++){
        ctx.globalAlpha=.52;
        const y=h*(.29+.104*i+.025*Math.sin(i+t*.18));
        const strip=ctx.createLinearGradient(0,y,0,y+h*.29);
        strip.addColorStop(0,'#f4faf700');strip.addColorStop(.55,'#f4faf7');strip.addColorStop(1,'#f4faf700');
        ctx.fillStyle=strip;ctx.fillRect(0,y,w,h*.29);
        ctx.drawImage(banks[i%3],(.07+.12*Math.sin(i+t*.06))*w,y,w,h*.17);
      }
    }
    ctx.globalAlpha=1;
  }
  function particles(t){
    const {rain,snow,wind,strength}=weather;
    const density=rain?360+640*strength:snow?215+395*strength:68;
    const count=Math.ceil(density*Math.max(.38,Math.min(1.8,w*h/680000)));
    const slope=wind*.017;
    const speed=rain?390+235*strength:snow?48:-8;
    while(flakes.length<count)flakes.push([Math.random(),Math.random(),Math.random(),Math.random()*6.28]);
    ctx.lineCap='round';
    for(let i=0;i<count;i++){
      const [u,v,z,a]=flakes[i];
      const fall=t*speed*(.62+.75*z);
      let y=wrap(v+fall/(h+46))*(h+46)-23;
      let x=wrap(u+(rain?slope*fall:t*wind*.84+Math.sin(t*(.7+.5*z)+a)*19)/w)*w;
      const dx=x-px,dy=y-py,d2=dx*dx+dy*dy;
      if(d2<72*72){
        const dist=Math.sqrt(d2);
        const force=(1-dist/72)**2*(20+26*z)/(dist+1);
        x+=dx*force;y+=dy*force;
      }
      ctx.globalAlpha=clamp(y/34)*clamp((h-y)/(h*.21))*(.34+.6*z);
      if(rain){
        const length=(6+12*z)*(.68+strength*.58);
        ctx.strokeStyle=y>h*.46?'#a2c4be':'#557f79';
        ctx.lineWidth=.55+z*.74;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-slope*length,y-length);ctx.stroke();
      }else{
        ctx.fillStyle=snow?(y<h*.36?'#f9fffe':'#fff'):'#dc923d';
        ctx.beginPath();ctx.arc(x,y,(snow ? .75 : .5)+z*z*(snow?2.1:1.2),0,2*Math.PI);ctx.fill();
        if(snow){ctx.lineWidth=.5;ctx.strokeStyle='#96b5ae';ctx.stroke()}
      }
    }
    ctx.globalAlpha=1;
  }
  function render(now){
    frame=0;
    if(!active||!weather||!w||!h)return;
    const {cloudsOnly,fog}=weather;
    if(!reduced.matches&&last&&now-last<(cloudsOnly?66:33)){redraw();return}
    if(last)elapsed+=Math.min(cloudsOnly?250:80,now-last)/1000;
    last=now;
    // The lowest moving cloud ends at 42.9% and the sun veil at 46.5%.
    // Keep the static lower sky intact, with the cut on a whole backing pixel.
    const bottom=cloudsOnly&&!fog&&!dirty?Math.ceil(.47*layer.height)*h/layer.height:h;
    ctx.clearRect(0,0,w,bottom);
    atmosphere(elapsed,bottom);
    if(!cloudsOnly)particles(elapsed);
    dirty=false;
    if(!reduced.matches)redraw();
  }
  function redraw(){if(active&&weather&&!frame)frame=requestAnimationFrame(render)}
  function clear(){
    cancelAnimationFrame(frame);frame=last=0;
    layer.remove();credit.remove();css.remove();weather=null;
    if(layer.width>1)layer.width=1;
  }
  function show(c){
    weather=conditions(c);
    if(!layer.isConnected){
      document.head.append(css);
      field.querySelector('#particles').after(layer);
      foot.append(credit);
    }
    const time=new Date(c.time*1000).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit'});
    credit.title='武汉 '+time+' · 天气数据来自 Open-Meteo（CC BY 4.0），已转为粒子效果';
    const source=document.createElement('small');
    source.textContent='Open-Meteo';
    credit.replaceChildren('武汉 · '+weather.label+' ',source);
    size(true);
  }

  let cached=null;
  function valid(c){
    return c&&Number.isInteger(c.weather_code)&&Number.isFinite(c.time)
      &&c.time*1000<=Date.now()+minute&&Date.now()-c.time*1000<90*minute;
  }
  async function refresh(){
    if(!active||request)return;
    if(!valid(cached))try{cached=JSON.parse(localStorage.getItem(cacheKey))}catch{}
    if(valid(cached)){
      if(!weather)show(cached);
      const until=cached.time*1000+15*minute-Date.now();
      if(until>0){timer=setTimeout(refresh,until+2000);return}
    }else clear();
    const controller=new AbortController();
    request=controller;
    const timeout=setTimeout(()=>controller.abort(),9000);
    let delay=5*minute;
    try{
      const res=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!res.ok)return;
      const {current}=await res.json();
      if(!active||request!==controller||!valid(current))return;
      cached=current;
      try{localStorage.setItem(cacheKey,JSON.stringify(current))}catch{}
      show(current);
      delay=Math.max(minute,current.time*1000+15*minute-Date.now()+2000);
    }catch{
      // Missing weather must never prevent reading the journal.
    }finally{
      clearTimeout(timeout);
      if(request===controller){
        request=null;
        if(active)timer=setTimeout(refresh,delay);
      }
    }
  }
  function sync(){
    const on=!document.hidden&&document.body.matches('.home[data-scene="mountain"][data-view="cover"]');
    if(active===on)return;
    active=on;
    if(on){refresh();return}
    clearTimeout(timer);request?.abort();request=null;
    px=py=-1000;clear();
  }
  field.addEventListener('pointermove',event=>{
    if(!active||!weather||weather.cloudsOnly||reduced.matches)return;
    const rect=field.getBoundingClientRect();
    px=event.clientX-rect.left;py=event.clientY-rect.top;
  });
  field.addEventListener('pointerleave',()=>{px=py=-1000});
  new ResizeObserver(()=>size()).observe(field);
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class','data-scene','data-view']});
  reduced.addEventListener('change',()=>{last=0;redraw()});
  document.addEventListener('visibilitychange',sync);
  sync();
})();
