(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const atlas=$('atlas'),plane=$('sky-plane'),field=$('sky-field'),points=$('sky-points'),hint=$('sky-hint');
  const dialog=$('star-panel'),content=$('star-content'),page=$('star-page');
  let book=null;
  const ctx=field.getContext('2d'),catalog=window.StarCatalog;
  const repo='https://github.com/YunfeiLi7/yunfeili7.github.io';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(a,min,max)=>Math.min(max,Math.max(min,a));
  const lens=window.SkyCamera;
  const smallMenu=matchMedia('(max-width:599px),(max-height:569px)');
  const places=$('sky-locations');
  const contacts=new Map();
  const base='#home/stars';
  const key=(c,s)=>c.id+'-'+s.hip;
  const allGroups=catalog.map(c=>({...c}));
  const allNodes=allGroups.flatMap(c=>{
    c.nodes=c.stars.map(star=>({c,star,center:c.center===star.hip,lit:false,entries:[],invites:[],id:key(c,star),v:lens.vector(star.ra,star.dec)}));
    const byHip=new Map(c.nodes.map(n=>[n.star.hip,n]));
    c.lines=c.lines.map(([a,b])=>[byHip.get(a),byHip.get(b)]);
    return c.nodes;
  });
  const stars=allNodes.filter(n=>!n.center);
  const sky=window.StarField.map(([a,d,mag])=>[...lens.vector(a,d),mag]);
  const {chapters}=window.Galaxies;
  const byId=new Map(allGroups.map(c=>[c.id,c]));
  const regions=new Map();
  for(const g of chapters){
    g.groups=lens.regions[g.i].map(id=>byId.get(id));
    g.nodes=g.groups.flatMap(c=>{c.region=g;return c.nodes});
    regions.set(g.id,g);
  }
  const galaxies=window.Galaxies.create({enter,preview});
  let region=null,groups=[],nodes=[],positions=[];
  let selected=null,traveling=false,lockUntil=0,redraw=0;
  const locked=()=>traveling||performance.now()<lockUntil||book||atlas.hidden||dialog.open;
  const guard=(ms=320)=>{lockUntil=performance.now()+(reduced.matches?70:ms)};
  const url=n=>base+'/'+n.c.id+'/'+n.star.hip;
  let openPhoto,view,camera,target,width,height;
  let highlight=null,hover=null,pointer=null;
  let focused=null,active=0,animation=0,status='loading';
  const home=()=>focused?base+'/'+focused.id:region?base+'/'+region.id:base;
  const replace=(hash=home())=>history.replaceState(null,'',hash);

  function element(tag,text,cls){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function button(text,cls,action){
    const el=element('button',text,cls);
    el.type='button';
    el.onclick=action;
    return el;
  }
  function external(name,href){
    const a=element('a',name);
    a.href=href;
    a.target='_blank';
    a.rel='noopener noreferrer';
    return a;
  }

  function preview(g){
    if(region||traveling)return;
    selected?.jump?.classList.remove('preview');
    selected=g;g?.jump.classList.add('preview');
    galaxies.select(g);
  }
  function resetMotion(){
    clearHover();pointer=null;
    cancelAnimationFrame(animation);animation=0;flying=false;
    cancelAnimationFrame(redraw);redraw=0;
    contacts.clear();plane.classList.remove('moving');
  }
  function mount(g,c=null){
    // Read the shared frame before changing the list. Measuring after
    // inserting hundreds of paths and buttons would force a layout here.
    width=atlas.clientWidth;height=atlas.clientHeight;
    const rect=frameRect();
    resetMotion();
    preview(null);
    region=g;
    groups=g?.groups||[];nodes=g?.nodes||[];positions=nodes.map(n=>n.v);
    camera=target=view=null;
    plane.hidden=!g;
    plane.style.opacity='';
    atlas.dataset.level=g?'region':'universe';
    $('sky-list').firstElementChild.textContent=g?g.name:'星图';
    $('sky-list').setAttribute('aria-label',g?g.name+' · 浏览星座':'浏览星系');
    $('sky-help').textContent=g?'向上靠近 · 向下返回':'指向星系，向上滚动进入';
    $('sky-home').hidden=!g;
    menu(false);init();setFocus(c);
    frame(rect);
  }
  function enter(g,c=null){
    if(traveling||!g)return;
    if(region===g){locate(c);return}
    if(region||reduced.matches){
      galaxies.stop();mount(g,c);replace();return;
    }
    mount(g,c);replace();
    flight(g,true);
  }
  function flight(g,into){
    traveling=true;
    atlas.classList.add('in-flight');
    atlas.inert=true;
    const fade=value=>{plane.style.opacity=String(value)};
    fade(into?0:1);
    galaxies.start({g,into,fade,done(){
      traveling=false;atlas.classList.remove('in-flight');atlas.inert=false;
      if(into){galaxies.stop();plane.style.opacity=''}
      else {mount(null);galaxies.start()}
      guard(175);
    }});
  }
  function leave(){
    if(traveling||!region)return;
    menu(false);resetMotion();replace(base);
    if(reduced.matches){mount(null);galaxies.start();return}
    // Match the incoming flight even for bookmarks that skip the opening.
    galaxies.resize(frameRect(),width,height);
    flight(region,false);
  }
  function back(){
    if(!region||traveling)return;
    if(focused||target!==view.home)locate(null);
    else leave();
  }
  function frameRect(){
    const edge=Math.max(20,width*.042);
    const left=smallMenu.matches?edge:places.getBoundingClientRect().right+Math.max(22,width*.027);
    const right=width-edge,top=smallMenu.matches?(height<340?55:96):26;
    const bottom=height-(innerHeight<=540&&width>=580?62:width<=950?143:105);
    const w=Math.max(120,right-left),h=Math.max(72,bottom-top);
    return {x:left+w/2,y:top+h/2,w,h};
  }
  function resize(){
    if(atlas.hidden||!atlas.clientWidth||!atlas.clientHeight)return;
    clearHover();pointer=null;
    width=atlas.clientWidth;height=atlas.clientHeight;
    frame(frameRect());
  }
  function frame(rect){
    if(!width||!height)return;
    if(!region||traveling)galaxies.resize(rect,width,height);
    if(!region)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    field.width=Math.round(width*ratio);field.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const overview=!camera||target===view?.home;
    view=lens.layout(rect,positions);
    if(overview||focused){
      cancelAnimationFrame(animation);animation=0;
      camera=target=focused?destination(focused):view.home;
    }
    draw();
  }
  function background(m,scale){
    const limit=clamp(6.04+Math.log2(scale/475)*.84,4.7,7.5);
    // Ordered by apparent magnitude. Bring fainter stars into view gradually.
    const deep=Math.log2(scale/475);
    const {cx,cy}=view;
    ctx.fillStyle='#efeee9';
    for(let i=0;i<sky.length;i++){
      const s=sky[i],mag=s[3];
      if(mag>limit)break;
      const a=s[0],b=s[1],c=s[2],den=1+m[6]*a+m[7]*b+m[8]*c;
      if(den<.001)continue;
      const factor=scale/den;
      const x=cx+(m[0]*a+m[1]*b+m[2]*c)*factor;
      if(x<0||x>=width)continue;
      const y=cy+(m[3]*a+m[4]*b+m[5]*c)*factor;
      if(y<0||y>=height)continue;
      const light=clamp((6.8-mag+deep*.48)/5,0,1);
      const size=.82+light*1.35;
      ctx.globalAlpha=(.26+light*.6)*Math.min(1,(limit-mag)*4);
      ctx.fillRect(x-size/2,y-size/2,size,size);
      if(light>.72){
        ctx.globalAlpha*=.18;
        ctx.beginPath();ctx.arc(x,y,size*1.65,0,2*Math.PI);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  // A single name sits outside the figure whenever there is room. At high
  // zoom a line may span the whole screen, so fall back to the pointer.
  function showName(c,p){
    const visible=c.nodes.filter(n=>n.visible);
    if(!visible.length&&!p){hint.hidden=true;return}
    hint.textContent=c.name+' · '+c.latin;
    hint.hidden=false;
    const rx=hint.offsetWidth/2,ry=hint.offsetHeight/2;
    const {x,y,w,h}=view.rect;
    const left=x-w/2-16+rx,right=x+w/2+16-rx;
    const top=y-h/2-19+ry,bottom=y+h/2+19-ry;
    const candidates=[];
    if(visible.length){
      const xs=visible.map(n=>n.x),ys=visible.map(n=>n.y);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      const mx=(l+r)/2,my=(t+b)/2;
      candidates.push([mx,t-ry-16],[mx,b+ry+16],[l-rx-16,my],[r+rx+16,my]);
    }
    if(p)candidates.push([p.x,p.y-38],[p.x,p.y+38]);
    const options=candidates.map(([u,v])=>[clamp(u,left,right),clamp(v,top,bottom)]);
    const [u,v]=options.find(([a,b])=>
      (!p||Math.abs(a-p.x)>rx+10||Math.abs(b-p.y)>ry+10)&&
      !nodes.some(n=>n.visible&&Math.abs(n.x-a)<rx+9&&Math.abs(n.y-b)<ry+9))||options[0];
    hint.style.left=u+'px';hint.style.top=v+'px';
  }
  // Two reusable halos replace hundreds of blurred layers. The invisible
  // buttons only need to follow the view when the camera comes to rest.
  function halo(bright){
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=80;
    const context=sprite.getContext('2d');
    const light=context.createRadialGradient(40,40,0,40,40,40);
    light.addColorStop(0,bright?'#fff':'#ffffffba');
    light.addColorStop(.25,bright?'#ffffffac':'#ffffff39');
    light.addColorStop(.56,bright?'#ffffff3a':'#ffffff0d');
    light.addColorStop(1,'#ffffff00');
    context.fillStyle=light;context.fillRect(0,0,80,80);
    return sprite;
  }
  const faint=halo(false),litHalo=halo(true);
  function paintStar(n,far){
    const {x,y,center,lit}=n,bright=n.c===highlight;
    const factor=n===hover?1.38:1;
    const r=factor*(lit?(far?4.2:5.5):center?3:far?n.radius*.54:n.radius);
    if(highlight&&!bright&&!lit)ctx.globalAlpha=.61;
    if(lit||far||center||bright){
      const extent=lit?r*5.1:r*(bright?4.4:3.5);
      ctx.drawImage(lit?litHalo:faint,x-extent,y-extent,extent*2,extent*2);
    }
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(far||lit||center){
      ctx.fillStyle='#fafafa';ctx.fill();
    }else{
      ctx.fillStyle='#121212';ctx.fill();
      ctx.strokeStyle=bright?'#fff':'#dedede';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#aaa';ctx.fillRect(x-.65,y-.65,1.3,1.3);
    }
    ctx.globalAlpha=1;
  }
  function draw(){
    if(atlas.hidden||!view||!camera||book)return;
    const m=lens.matrix(camera.q),scale=view.unit*camera.z;
    const far=!focused&&camera.z<2.15;
    const positioning=!animation&&!contacts.size;
    ctx.clearRect(0,0,width,height);
    background(m,scale);
    for(const n of nodes){
      const p=lens.project(m,n.v);
      n.x=p?view.cx+p[0]*scale:Infinity;
      n.y=p?view.cy+p[1]*scale:Infinity;
      n.visible=n.x>=0&&n.x<=width&&n.y>=0&&n.y<=height;
      if(!positioning)continue;
      if(n.el.hidden!==!n.visible)n.el.hidden=!n.visible;
      if(n.visible){
        n.el.style.transform='translate('+n.x.toFixed(2)+'px,'+n.y.toFixed(2)+'px) translate(-50%,-50%)';
      }
    }
    for(const c of groups){
      const emphasized=highlight===c;
      c.segments=c.lines.filter(([a,b])=>Number.isFinite(a.x)&&Number.isFinite(b.x)&&
        (a.visible||b.visible||Math.hypot(a.x-b.x,a.y-b.y)<=scale*2));
      for(const [a,b] of c.segments){
        const lit=(a.lit||a.center)&&(b.lit||b.center);
        ctx.strokeStyle=lit||emphasized?'#fffffff0':highlight?'#cccccc66':far?'#eeeeeea0':'#eeeeee89';
        ctx.lineWidth=lit||emphasized?1.32:1;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
    }
    for(const n of nodes)if(n.visible&&!n.lit)paintStar(n,far);
    for(const n of nodes)if(n.visible&&n.lit)paintStar(n,far);
    const label=Number(camera.z.toFixed(1))+'×';
    if($('sky-reset').textContent!==label)$('sky-reset').textContent=label;
    $('sky-minus').disabled=false;
    $('sky-plus').disabled=target.z>=56;
    const backText=focused||target!==view.home?'回到'+region.name:'返回星系群';
    if($('sky-home').textContent!==backText)$('sky-home').textContent=backText;
  }

  function destination(c){
    return lens.locate(view,c.nodes.map(n=>n.v));
  }
  function mark(c,n=null,p=null){
    if(highlight===c&&n===hover)return;
    hover=n;
    if(highlight===c){draw();return}
    highlight=c;
    plane.classList.toggle('over-figure',!!c);
    for(const group of groups){
      group.jump.classList.toggle('preview',group===c);
    }
    if(c)showName(c,p);else hint.hidden=true;
    draw();
  }
  function clearHover(){mark(null)}
  let flying=false;
  function animate(next,duration,fly=false){
    clearHover();
    cancelAnimationFrame(animation);
    target=next;
    flying=fly&&!reduced.matches;
    if(!duration||reduced.matches){
      animation=0;camera=target;
      if(!duration){
        if(!redraw)redraw=requestAnimationFrame(()=>{redraw=0;draw()});
      }else draw();
      if(pointer&&!contacts.size)track(pointer);
      return;
    }
    const from=camera,start=performance.now();
    function tick(now){
      const t=clamp((now-start)/duration,0,1);
      const f=fly?t*t*(3-2*t):1-(1-t)**3;
      camera=t===1?next:lens.interpolate(from,next,f,fly);
      animation=t<1?requestAnimationFrame(tick):0;
      if(t===1)flying=false;
      draw();
      if(t===1&&pointer&&!contacts.size)track(pointer);
    }
    animation=requestAnimationFrame(tick);
  }
  function setFocus(c){
    focused=c;
    $('sky-info').setAttribute('aria-label',c?c.name+'的故事':'星图说明与来源');
    for(const group of groups){
      if(group===focused)group.jump.setAttribute('aria-current','true');
      else group.jump.removeAttribute('aria-current');
    }
  }
  function locate(c){
    if(traveling||!region)return;
    menu(false);pointer=null;guard(655);
    setFocus(c);replace();
    animate(c?destination(c):view.home,680,true);
  }
  function reset(){if(region)locate(null);else menu(false)}
  function zoom(factor,x=view.rect.x,y=view.rect.y,dx=0,dy=0,instant=false){
    if(focused){setFocus(null);replace()}
    // A drag or wheel event can interrupt a shortcut without snapping to its destination.
    const current=instant||flying?camera:target;
    flying=false;
    const z=clamp(current.z*factor,1,56);
    animate(lens.move(view,current,z,x,y,dx,dy),instant?0:210);
  }
  $('sky-home').onclick=back;
  $('sky-reset').onclick=reset;
  $('sky-plus').onclick=()=>zoom(1.4);
  $('sky-minus').onclick=()=>target.z<=1?back():zoom(1/1.4);
  // One wheel gesture crosses at most one boundary. A long trackpad tail
  // should never send somebody straight through to an empty memory.
  let wheelAt=0,blocked=false;
  atlas.addEventListener('wheel',e=>{
    if(e.shiftKey||e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    if(e.target.closest('#sky-locations')&&(places.scrollHeight>places.clientHeight||smallMenu.matches))return;
    e.preventDefault();
    const now=performance.now(),continuing=now-wheelAt<118;
    wheelAt=now;
    if(!continuing)blocked=false;
    if(locked()||blocked||Math.abs(e.deltaY)<.8)return;
    const box=atlas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
    const inward=e.deltaY<0;
    if(!region){
      if(inward){blocked=true;enter(selected||galaxies.nearest(x,y))}
      return;
    }
    const p={x,y},n=nearby(p,focused?17:11)[0];
    if(inward){
      if(n&&(focused===n.c||camera.z>2.14)){
        blocked=true;diveTo(n);return;
      }
      const group=n?.c||figureAt(p);
      if(group&&group!==focused){
        blocked=true;locate(group);return;
      }
    }else if(focused||target.z<=1.001){
      blocked=true;back();return;
    }
    zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode?.036:.0022),-.45,.45)),x,y);
  },{passive:false});
  atlas.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||traveling)return;
    if(e.key==='Escape'){
      if(places.classList.contains('open'))menu(false);else back();
    }else if(e.key==='0')reset();
    else if(!region)return;
    else{
      const directions={ArrowUp:[0,64],ArrowDown:[0,-64],ArrowLeft:[64,0],ArrowRight:[-64,0]};
      if(Object.hasOwn(directions,e.key)){
        const [dx,dy]=directions[e.key];zoom(1,view.rect.x,view.rect.y,dx,dy);
      }else if(e.key==='+'||e.key==='=')zoom(1.4);
      else if(e.key==='-')$('sky-minus').click();
      else return;
    }
    e.preventDefault();
  });
  function gesture(){
    const [a,b]=contacts.values();
    if(!b)return {...a,r:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,r:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function point(e){
    const b=plane.getBoundingClientRect();
    return {x:e.clientX-b.left,y:e.clientY-b.top};
  }
  function nearby(p,radius){
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    return nodes.filter(n=>n.visible&&dist(n)<=(n.lit?Math.max(radius,14):radius)).sort((a,b)=>dist(a)-dist(b));
  }
  const figureAt=p=>lens.hitGroup(groups,p,camera.z<2.15?14:18);
  function track(p){
    const [n]=nearby(p,camera.z<2.15?9:15);
    mark(n?.c||figureAt(p),n,p);
  }
  let dragged=false,down;
  plane.onpointerleave=()=>{pointer=null;clearHover()};
  plane.onpointerdown=e=>{
    if(e.button!==0||contacts.size>1)return;
    menu(false);
    const p=point(e);
    if(!contacts.size){
      down=p;dragged=false;
      pointer=null;
    }else dragged=true;
    contacts.set(e.pointerId,p);
    plane.setPointerCapture(e.pointerId);
    clearHover();
  };
  plane.onpointermove=e=>{
    if(!contacts.has(e.pointerId)){
      if(!contacts.size&&e.pointerType!=='touch'){
        pointer=point(e);
        if(!animation)track(pointer);
      }
      return;
    }
    const p=point(e);
    if(!dragged&&Math.hypot(down.x-p.x,down.y-p.y)<5)return;
    dragged=true;plane.classList.add('moving');
    const a=gesture();contacts.set(e.pointerId,p);
    const b=gesture();
    zoom(a.r>1?b.r/a.r:1,a.x,a.y,b.x-a.x,b.y-a.y,true);
  };
  function up(e){
    if(!contacts.delete(e.pointerId))return;
    if(contacts.size)return;
    plane.classList.remove('moving');
    if(dragged&&!redraw)redraw=requestAnimationFrame(()=>{redraw=0;draw()});
    if(dragged||flying||traveling||e.type!=='pointerup')return;
    const p=point(e),far=!focused&&camera.z<2.15;
    const close=nearby(p,far&&e.pointerType!=='touch'?10:19);
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    if(close.length>1&&dist(close[1])-dist(close[0])<6&&!close[0].lit){
      if(far){locate(close[0].c);return}
      panel('选择星星',...close.map(n=>button(n.el.getAttribute('aria-label'),'sky-row',()=>choose(n))));
    }else if(close.length){
      if(far)locate(close[0].c);else diveTo(close[0]);
    }
    else {
      const group=figureAt(p);
      if(group)locate(group);
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])plane.addEventListener(event,up);
  new ResizeObserver(resize).observe(atlas);

  function panel(title,...parts){
    pointer=null;clearHover();
    $('star-heading').textContent=title;
    content.replaceChildren(...parts);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const b=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dialog.close();
  });
  dialog.onclose=()=>{
    if(dialog.open)return;
    content.replaceChildren();
  };
  function menu(open){
    places.classList.toggle('open',open);
    $('sky-list').setAttribute('aria-expanded',String(open||!smallMenu.matches));
  }
  smallMenu.onchange=()=>menu(false);
  $('sky-list').onclick=()=>smallMenu.matches?menu(!places.classList.contains('open')):reset();
  function info(c){
    if(c){
      return read(c.nodes.find(n=>n.center));
    }
    const credits=element('details',undefined,'sky-fine');
    credits.append(element('summary','星图来源'),
      external('HYG 4.1','https://github.com/astronexus/HYG-Database/tree/main/hyg'),' · ',
      external('Stellarium','https://github.com/Stellarium/stellarium/tree/master/skycultures'),' · ',
      external('数据署名','assets/sky.js'),' · ',external('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));
    panel('相遇星图',
      element('p','指向一个星系，向上滚动进入。指向星座，再向上滚动靠近。向下滚动可逐层返回。也可以直接点选，拖动星图或双指缩放。'),
      element('p','靠近后，点白星读星座故事，点空心星共建回忆。用放大镜查找全部 88 个星座。'),credits);
  }
  function search(){
    menu(false);
    const input=element('input'),results=element('div',undefined,'sky-results');
    input.type='search';input.placeholder='中文名、拉丁名或星座缩写';
    input.setAttribute('aria-label','搜索 88 个星座');
    const showResults=()=>{
      const q=input.value.trim().toLowerCase();
      const rows=[];
      for(const g of chapters){
        for(const c of g.groups){
          if(![c.name,c.latin,c.id,g.name,g.circle].some(s=>s.toLowerCase().includes(q)))continue;
          const row=button(c.name,'sky-row',()=>{
            dialog.close();enter(g,c);
          });
          row.append(element('i',c.latin),element('span',g.name+' · '+g.circle));
          rows.push(row);
        }
      }
      results.replaceChildren(...(rows.length?rows:[element('p','没有匹配的星座')]));
      results.scrollTop=0;
    };
    input.oninput=showResults;
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    showResults();panel('查找星座',input,results);input.focus();
  }
  $('sky-search').onclick=search;
  $('sky-info').onclick=()=>{menu(false);info(focused)};
  function copyLink(n){
    const copy=button('复制这颗星的链接','sky-copy',async()=>{
      const href=new URL(url(n),location.href).href;
      try{
        await navigator.clipboard.writeText(href);
        copy.textContent='链接已复制';
      }catch{
        const link=element('input');
        link.value=href;link.readOnly=true;link.setAttribute('aria-label','这颗星的链接');
        copy.replaceWith(link);link.select();
      }
    });
    return copy;
  }
  const starName=n=>n.c.name+' · '+n.star.name;
  const issueLink=record=>repo+'/issues/'+record.issue+
    (Number.isSafeInteger(record.comment)?'#issuecomment-'+record.comment:'');
  function newIssue(title,body){
    const next=new URL(repo+'/issues/new');
    next.searchParams.set('title',title);
    next.searchParams.set('body',body);
    return next.href;
  }
  function addField(form,id,name,input){
    const label=element('label',name);label.htmlFor=input.id=id;
    form.append(label,input);
  }
  function invitationLink(n,user){
    const body=[
      '@'+user.login+'，想和你一起写下属于这颗星的回忆。',
      '',
      '['+starName(n)+'](https://yunfeili7.github.io/'+url(n)+')',
      '',
      '用受邀账号在这里评论，第一行用 `# ` 加标题，另起一行写正文或拖入照片。例如',
      '',
      '~~~',
      '# 那天的晚风',
      '回去的路上，我们绕远去看了海。',
      '~~~',
      '',
      '每条这样的评论都是一段回忆。编辑或删除自己的评论，星图会随之更新。普通回复不会收录。',
      '**邀请、评论和照片都公开可见。** 关闭此 Issue 会撤销共写权限，同时从星图撤下这里的片段。',
      '',
      '<!-- shanwai:invite '+n.id+' '+user.id+' -->'
    ].join('\n');
    return newIssue('[星图邀请 '+n.id+'] @'+user.login,body);
  }
  // The browser only prepares a draft. GitHub verifies the creator and the
  // publication job enforces the grant independently of all client input.
  function invite(n){
    const form=element('form'),login=element('input');
    login.required=true;login.maxLength=40;login.autocomplete='off';
    login.spellcheck=false;login.autocapitalize='none';login.placeholder='@username';
    addField(form,'sky-login','朋友的 GitHub 用户名',login);
    const submit=element('button','核对账号','sky-action');
    submit.type='submit';
    const result=element('div',undefined,'sky-lookup');
    result.setAttribute('aria-live','polite');
    form.append(element('p','仅站主在 GitHub 提交邀请后生效。对方可以在这颗星上新增和修改自己的片段。邀请和图文公开可见。','sky-fine'),submit,result);
    let lookup=0;
    login.oninput=()=>{
      lookup++;
      submit.hidden=false;submit.disabled=false;result.replaceChildren();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const name=login.value.trim().replace(/^@/,'');
      if(!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name)){
        result.textContent='请输入有效的 GitHub 用户名。';return;
      }
      if(name.toLowerCase()==='yunfeili7'){
        result.textContent='站主可以直接写作，无需邀请自己。';return;
      }
      const existing=n.invites.find(item=>item.author.toLowerCase()===name.toLowerCase());
      if(existing){
        result.replaceChildren('已邀请过这位朋友。',external('查看邀请 ↗',issueLink(existing)));return;
      }
      const task=++lookup;
      result.textContent='正在核对账号…';submit.disabled=true;
      try{
        const response=await fetch('https://api.github.com/users/'+name,{
          credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)
        });
        if(task!==lookup)return;
        if(response.status===404){result.textContent='没有找到这个 GitHub 账号。';return}
        if(!response.ok)throw Error('lookup');
        const user=await response.json();
        if(task!==lookup||!form.isConnected)return;
        if(user.type!=='User'||user.login?.toLowerCase()!==name.toLowerCase()||!Number.isSafeInteger(user.id)||user.id<1){
          result.textContent='请选择有效的 GitHub 个人账号。';return;
        }
        const link=external('去 GitHub 确认邀请 ↗',invitationLink(n,user));
        link.className='sky-action';
        result.replaceChildren(external('@'+user.login,'https://github.com/'+user.login),
          '　·　'+n.star.name,link);
        submit.hidden=true;
      }catch{
        if(task===lookup)result.textContent='暂时无法连接 GitHub，请稍后重试。';
      }finally{
        if(task===lookup)submit.disabled=false;
      }
    };
    panel('邀请共写',element('small',starName(n)+'　/　HIP '+n.star.hip),form);
    login.focus();
  }
  function pickStar(){
    const form=element('div'),select=element('select');
    const list=region?groups:chapters.flatMap(g=>g.groups);
    const order=focused?[focused,...list.filter(c=>c!==focused)]:list;
    for(const c of order){
      const group=element('optgroup');group.label=c.region.name+' · '+c.name;
      for(const n of c.nodes.filter(n=>!n.center).sort((a,b)=>a.star.mag-b.star.mag)){
        group.append(new Option(starName(n)+'　/　HIP '+n.star.hip+(n.lit?'　· 已点亮':n.invites.length?'　· 已邀请':''),n.id));
      }
      select.append(group);
    }
    addField(form,'pick-star','选择星位',select);
    const options=element('div');
    select.onchange=()=>{
      const n=stars.find(s=>s.id===select.value);
      const actions=element('div',undefined,'sky-actions');
      actions.append(button('写下片段','',()=>read(n,'write')),button('邀请共写','',()=>read(n,'invite')));
      options.replaceChildren(actions,button(n.lit?'查看这颗星的回忆':'打开星位页面','sky-copy',()=>read(n)));
    };
    select.onchange();
    panel('共建回忆',form,options);
  }
  function closeBook(focus=false){
    if(!book)return;
    const {node,destroy}=book;
    book=null;
    destroy();
    page.hidden=true;
    page.replaceChildren();
    $('main').inert=$('header').inert=false;
    document.body.classList.remove('reading-star');
    if(focus){
      document.title='山外手记';
      draw();
      (node.el?.isConnected&&node.visible?node.el:plane).focus({preventScroll:true});
      guard();
    }
  }
  function returnToMap(){
    if(!book)return;
    if(history.state?.starOrigin===home())history.back();
    else {replace();closeBook(true)}
  }
  function diveTo(n){
    if(traveling||book)return;
    if(reduced.matches){choose(n);return}
    // Keep the real camera unchanged so the same star stays under the
    // pointer on return. Expand the current projection around that star.
    resetMotion();traveling=true;atlas.inert=true;
    const transition=plane.animate([
      {transform:'scale(1)',opacity:1},
      {transform:'scale(2.8)',opacity:.03}
    ],{duration:360,easing:'cubic-bezier(.52,.04,.72,.58)'});
    plane.style.transformOrigin=n.x+'px '+n.y+'px';
    const token=active;
    transition.onfinish=()=>{
      if(token!==active)return;
      traveling=false;atlas.inert=false;choose(n);
    };
  }
  // Preserve normal scrolling for long stories. Only a new gesture past
  // the end returns to the map, never while editing a draft or viewing a photo.
  let readAt=0,lastScroll=0;
  page.addEventListener('scroll',()=>{lastScroll=performance.now()});
  page.addEventListener('wheel',e=>{
    const now=performance.now();
    if(!book||e.ctrlKey||e.shiftKey||e.deltaY<=0||Math.abs(e.deltaX)>e.deltaY||
       document.querySelector('dialog[open]')||book.hasDraft()||
       page.scrollHeight-page.clientHeight-page.scrollTop>2||now-readAt<650||now-lastScroll<220)return;
    if(e.deltaY<5&&!e.deltaMode)return;
    e.preventDefault();returnToMap();
  },{passive:false});
  function read(n,action){
    if(dialog.open)dialog.close();
    closeBook();
    if(region!==n.c.region){galaxies.stop();mount(n.c.region,n.c);replace()}
    resetMotion();readAt=performance.now();
    if(location.hash!==url(n))history.pushState({starOrigin:home()},'',url(n));
    $('main').inert=$('header').inert=true;
    document.body.classList.add('reading-star');
    document.title=(n.center?n.c.name:n.star.name)+' · 山外手记';
    page.hidden=false;
    book=window.StarBook.open({node:n,page,sky,lens,element,button,external,copyLink,
      issueLink,newIssue,addField,openPhoto,invite,returnToMap,action});
    if(action==='invite')invite(n);
  }
  document.addEventListener('keydown',e=>{
    if(book&&e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')){
      e.preventDefault();
      if(!book.cancelEdit())returnToMap();
    }
  });
  function index(){
    const lit=(region?nodes:stars).filter(n=>n.lit);
    panel('共同回忆',element('small',lit.length+' 颗已点亮'));
    for(const n of lit){
      const row=button(n.entries[0].title,'sky-row',()=>read(n));
      row.append(element('span',n.c.name+' · '+n.star.name));content.append(row);
    }
    content.append(button('共建回忆','sky-action',pickStar));
  }
  function choose(n){
    if(n.center){info(n.c);return}
    if(status!=='ready'){
      panel('共同回忆',element('p',status==='loading'?'正在读取星图，请稍候。':'回忆加载失败，请重新加载。'),
        button('重新加载','sky-action',()=>location.reload()));
      return;
    }
    read(n);
  }
  $('sky-add').onclick=()=>{
    menu(false);
    if(status==='ready')pickStar();else location.reload();
  };

  // Miniatures are projections of the same catalogue as the chart.
  function miniature(c){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 32 26');svg.setAttribute('aria-hidden','true');
    const frame={unit:16,rect:{x:16,y:13,w:32,h:26},cx:16,cy:13,home:{q:[1,0,0,0]}};
    const fit=lens.locate(frame,c.nodes.map(n=>n.v)),m=lens.matrix(fit.q);
    const coords=new Map(c.nodes.map(n=>{
      const [x,y]=lens.project(m,n.v);
      return [n,[(16+x*fit.z*frame.unit).toFixed(2),(13+y*fit.z*frame.unit).toFixed(2)]];
    }));
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',c.lines.map(([a,b])=>'M'+coords.get(a)+'L'+coords.get(b)).join(''));
    svg.append(path);
    for(const [x,y] of coords.values()){
      const dot=document.createElementNS(svg.namespaceURI,'circle');
      dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('r','1.28');
      dot.setAttribute('stroke','none');dot.setAttribute('fill','currentColor');svg.append(dot);
    }
    return svg;
  }
  // The full index is available for links and search. Only the chosen
  // chapter's miniatures and interactive stars are attached to the page.
  function init(){
    places.replaceChildren();points.replaceChildren();
    places.scrollTop=0;
    if(!region){
      for(const g of chapters){
        const jump=button('', 'chapter',()=>enter(g));
        jump.append(element('span',String(g.i+1).padStart(2,'0')),element('strong',g.name),element('i',g.circle));
        jump.onpointerenter=jump.onfocus=()=>preview(g);
        jump.onpointerleave=jump.onblur=()=>preview(null);
        g.jump=jump;places.append(jump);
      }
    }
    for(const c of groups){
      const jump=button(c.name,'',()=>locate(c));
      jump.setAttribute('title',c.latin);
      jump.prepend(miniature(c));
      c.badge=element('small');jump.append(c.badge);
      c.jump=jump;places.append(jump);
      jump.onpointerenter=e=>{
        if(e.pointerType!=='touch'&&!animation&&!contacts.size)mark(c);
      };
      jump.onpointerleave=()=>{if(highlight===c)clearHover()};
      jump.onfocus=()=>{if(jump.matches(':focus-visible')&&!animation)mark(c)};
      jump.onblur=()=>{if(highlight===c)clearHover()};
    }
    for(const n of nodes){
      const el=button(undefined,'sky-dot',e=>{if(e.detail===0)choose(n)});
      n.radius=clamp(12-n.star.mag*1.17,6,12)*.5;
      el.dataset.hip=n.star.hip;
      el.dataset.constellation=n.c.id;
      el.onfocus=()=>{if(el.matches(':focus-visible')&&!animation)mark(n.c,n,n)};
      el.onblur=()=>{if(hover===n)clearHover()};
      points.append(el);n.el=el;
    }
    labels();
  }
  function update(records){
    const data=new Map(),invites=new Map();
    for(const item of records){
      if(!Number.isSafeInteger(item.issue)||item.issue<1)continue;
      if(item.kind==='invitation'){
        if(!invites.has(item.star))invites.set(item.star,[]);
        invites.get(item.star).push(item);
        continue;
      }
      if(!Array.isArray(item.photos))continue;
      item.photos=item.photos.filter(src=>/^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]{36}$/i.test(src));
      if(!data.has(item.star))data.set(item.star,[]);
      data.get(item.star).push(item);
    }
    for(const n of allNodes){
      n.entries=data.get(n.id)||[];
      n.invites=invites.get(n.id)||[];
      n.lit=n.entries.length>0;
    }
    labels();
  }
  function labels(){
    for(const n of nodes){
      n.el.classList.toggle('lit',n.lit);
      n.el.classList.toggle('center',n.center);
      n.el.setAttribute('aria-label',n.c.name+' · '+n.star.name+' · '+(n.center?'星座故事':n.lit?n.entries[0].title:n.invites.length?'受邀共写':'待点亮'));
    }
    for(const c of groups){
      const number=c.nodes.filter(n=>n.lit).length;
      c.badge.textContent=number||'';
    }
    const slots=region?nodes.filter(n=>!n.center):stars;
    const counter=$('sky-count'),total=slots.filter(n=>n.lit).length;
    counter.replaceChildren();
    if(status==='ready'){
      const label=(region?groups.length:allGroups.length)+' 个星座　·　已点亮 '+total+' / '+slots.length;
      counter.append(total?button(label+'  ›','',index):label);
    }else counter.textContent=status==='loading'?'读取回忆中…':'回忆暂时无法读取';
    $('sky-add').disabled=status==='loading';
    $('sky-add').lastChild.textContent=status==='error'?' 重新加载':' 共建回忆';
  }
  function stop(){
    resetMotion();galaxies.stop();
    plane.getAnimations().forEach(a=>a.cancel());
    traveling=false;atlas.classList.remove('in-flight');atlas.inert=false;
    blocked=false;lockUntil=0;
  }
  function hide(){
    active++;
    closeBook();
    stop();
    atlas.hidden=true;
    if(dialog.open)dialog.close();
    openPhoto=null;
  }
  async function show({lightbox,constellation,hip}){
    if(dialog.open)dialog.close();
    if(book&&!hip&&location.hash===home()){
      closeBook(true);
      return;
    }
    closeBook();
    stop();
    const token=++active;
    openPhoto=lightbox;
    atlas.hidden=false;
    const desired=byId.get(constellation)||null;
    const group=desired?.region||regions.get(constellation)||null;
    status='loading';mount(group,desired);
    if(!group)galaxies.start();
    try{
      const result=await fetch('./memories.json',{credentials:'omit',cache:'no-cache'});
      if(!result.ok)throw Error('memories');
      const records=await result.json();
      if(token!==active)return;
      status='ready';update(records);
    }catch{
      if(token!==active)return;
      status='error';update([]);
    }
    draw();
    const linked=desired?.nodes.find(n=>n.star.hip===Number(hip));
    if(linked&&url(linked)===location.hash)choose(linked);
  }
  window.StarMap={show,hide,reset};
})();
