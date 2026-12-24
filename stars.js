(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const atlas=$('atlas'),plane=$('sky-plane'),field=$('sky-field'),points=$('sky-points'),hint=$('sky-hint');
  const dialog=$('star-panel'),content=$('star-content');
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
  const groups=catalog.map(c=>({...c}));
  const nodes=groups.flatMap(c=>{
    c.nodes=c.stars.map(star=>({c,star,center:c.center===star.hip,lit:false,entries:[],id:key(c,star),v:lens.vector(star.ra,star.dec)}));
    const byHip=new Map(c.nodes.map(n=>[n.star.hip,n]));
    c.lines=c.lines.map(([a,b])=>[byHip.get(a),byHip.get(b)]);
    return c.nodes;
  });
  const stars=nodes.filter(n=>!n.center);
  // Small figures have fewer clear spots next to their lines. Label them
  // first so larger neighbouring figures can use the opposite side.
  const labelOrder=groups.slice().sort((a,b)=>a.nodes.length-b.nodes.length);
  const sky=window.StarField.map(([a,d,mag])=>[...lens.vector(a,d),mag]);
  const positions=nodes.map(n=>n.v);
  const url=n=>base+'/'+n.c.id+'/'+n.star.hip;
  let openPhoto,view,camera,target,highlight,hover,width,height;
  let focused=null,active=0,animation=0,status='loading';
  const home=()=>focused?base+'/'+focused.id:base;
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

  // The sky and the links all use one projection. The usable rectangle
  // frames shortcuts only. It never clips the sky or bounds a drag.
  function resize(){
    if(atlas.hidden||!plane.clientWidth||!plane.clientHeight)return;
    width=plane.clientWidth;height=plane.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2);
    field.width=Math.round(width*ratio);field.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const edge=Math.max(24,width*.042);
    const left=smallMenu.matches?edge:places.getBoundingClientRect().right+Math.max(30,width*.046);
    const right=width-edge,top=smallMenu.matches?90:38;
    const bottom=height-(innerHeight<=540&&width>=580?66:width<=950?147:110);
    const w=Math.max(120,right-left),h=Math.max(60,bottom-top);
    const rect={x:left+w/2,y:top+h/2,w,h};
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
  function labels(far){
    const {x,y,w,h}=view.rect;
    const left=x-w/2-19,right=x+w/2+19,top=y-h/2-23,bottom=y+h/2+23;
    const boxes=[];
    const clear=(x,y,rx,ry)=>x-rx>=left&&x+rx<=right&&y-ry>=top&&y+ry<=bottom&&
      !boxes.some(b=>Math.abs(b.x-x)<b.rx+rx&&Math.abs(b.y-y)<b.ry+ry);
    for(const n of nodes){
      if(n.visible)boxes.push({x:n.x,y:n.y,rx:n.lit?13:5,ry:n.lit?13:5});
    }
    for(const c of labelOrder){
      const visible=c.nodes.filter(n=>n.visible);
      const el=c.label;
      if(visible.length<2){el.hidden=true;continue}
      const xs=visible.map(n=>n.x),ys=visible.map(n=>n.y);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      const mx=(l+r)/2,my=(t+b)/2,rx=width<800?29:35,ry=12;
      const choices=[[mx,t-22],[mx,b+22],[r+rx+9,my],[l-rx-9,my],
        [l,t-22],[r,b+22],[r,t-22],[l,b+22],[mx,t-41],[mx,b+41]];
      // At a small screen edge, slide the caption along the boundary.
      if(far)for(const offset of [20,36,56,76]){
        for(const sign of [-1,1]){
          choices.push([mx+sign*offset,t-20],[mx+sign*offset,b+20],[mx+sign*offset,my],
            [mx,my+sign*(offset+28)],[mx+sign*offset,t-48],[mx+sign*offset,b+48]);
        }
      }
      let show=false;
      for(const [a,d] of choices){
        const u=clamp(a,left+rx,right-rx),v=clamp(d,top+ry,bottom-ry);
        if(Math.abs(u-a)>44||Math.abs(v-d)>30)continue;
        if(!clear(u,v,rx,ry))continue;
        show=true;
        el.style.left=u+'px';el.style.top=v+'px';
        boxes.push({x:u,y:v,rx,ry});break;
      }
      el.hidden=!show;
    }
    if(far)return;
    ctx.font=(width<620?'12':'13')+'px Journal, "Songti SC", SimSun, serif';
    ctx.textBaseline='middle';ctx.textAlign='center';
    const ordered=nodes.filter(n=>n.visible&&!n.center).sort((a,b)=>Number(b.lit)-Number(a.lit)||a.star.mag-b.star.mag);
    let dim=0;
    for(const n of ordered){
      if(!n.lit&&dim>=(width<620?5:12))continue;
      const text=n.star.name;
      const rx=ctx.measureText(text).width/2+5;
      const gap=n.lit?24:17;
      const side=n.x<view.rect.x?-1:1;
      for(const [dx,dy] of [[side*(rx+gap-4),0],[-side*(rx+gap-4),0],[0,gap+4],[0,-gap-4]]){
        const u=n.x+dx,v=n.y+dy;
        if(!clear(u,v,rx,11))continue;
        boxes.push({x:u,y:v,rx,ry:11});
        ctx.lineWidth=4;ctx.strokeStyle='#10100fe0';ctx.strokeText(text,u,v);
        ctx.fillStyle=n.lit?'#ffebc2':'#b2afa6';ctx.fillText(text,u,v);
        if(!n.lit)dim++;
        break;
      }
    }
  }
  function draw(){
    if(atlas.hidden||!view||!camera)return;
    const m=lens.matrix(camera.q),scale=view.unit*camera.z;
    const far=camera.z<2.15;
    points.classList.toggle('far',far);
    ctx.clearRect(0,0,width,height);
    background(m,scale);
    for(const n of nodes){
      const p=lens.project(m,n.v);
      n.x=p?view.cx+p[0]*scale:Infinity;
      n.y=p?view.cy+p[1]*scale:Infinity;
      n.visible=n.x>=0&&n.x<=width&&n.y>=0&&n.y<=height;
      n.el.hidden=!n.visible;
      if(n.visible){
        n.el.style.left=n.x+'px';n.el.style.top=n.y+'px';
      }
    }
    for(const c of groups){
      const emphasized=highlight===c||hover?.c===c;
      for(const [a,b] of c.lines){
        if(!Number.isFinite(a.x)||!Number.isFinite(b.x))continue;
        if(!a.visible&&!b.visible&&Math.hypot(a.x-b.x,a.y-b.y)>scale*2)continue;
        const lit=(a.lit||a.center)&&(b.lit||b.center);
        ctx.strokeStyle=lit?'#f3d28fd6':emphasized?'#fff0c9cd':far?'#e0dfd495':'#e0dfd477';
        ctx.lineWidth=lit||emphasized?1.25:.9;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
    }
    labels(far);
    $('sky-reset').textContent=Number(camera.z.toFixed(1))+'×';
    $('sky-minus').disabled=target.z<=.64;
    $('sky-plus').disabled=target.z>=56;
    $('sky-home').hidden=target===view.home;
  }

  function destination(c){
    return lens.locate(view,c.nodes.map(n=>n.v));
  }
  function clearHover(){
    hint.hidden=true;
    hover?.el.classList.remove('hovered');hover=null;
  }
  let flying=false;
  function animate(next,duration,fly=false){
    clearHover();
    cancelAnimationFrame(animation);
    target=next;
    flying=fly&&!reduced.matches;
    if(!duration||reduced.matches){
      animation=0;camera=target;draw();return;
    }
    const from=camera,start=performance.now();
    function tick(now){
      const t=clamp((now-start)/duration,0,1);
      const f=fly?t*t*(3-2*t):1-(1-t)**3;
      camera=t===1?next:lens.interpolate(from,next,f,fly);
      animation=t<1?requestAnimationFrame(tick):0;
      if(t===1)flying=false;
      draw();
    }
    animation=requestAnimationFrame(tick);
  }
  function setFocus(c){
    focused=c;
    for(const group of groups){
      for(const el of [group.jump,group.label]){
        if(group===focused)el.setAttribute('aria-current','true');
        else el.removeAttribute('aria-current');
      }
    }
  }
  function locate(c){
    menu(false);highlight=null;
    setFocus(c);replace();
    animate(c?destination(c):view.home,680,true);
  }
  function reset(){locate(null)}
  function zoom(factor,x=view.rect.x,y=view.rect.y,dx=0,dy=0,instant=false){
    if(focused){setFocus(null);replace()}
    // A drag or wheel event can interrupt a shortcut without snapping to its destination.
    const current=instant||flying?camera:target;
    flying=false;
    const z=clamp(current.z*factor,.64,56);
    animate(lens.move(view,current,z,x,y,dx,dy),instant?0:210);
  }
  $('sky-home').onclick=$('sky-reset').onclick=reset;
  $('sky-plus').onclick=()=>zoom(1.4);
  $('sky-minus').onclick=()=>zoom(1/1.4);
  atlas.addEventListener('wheel',e=>{
    if(e.shiftKey||e.ctrlKey||!e.deltaY||e.target.closest('#sky-locations.open'))return;
    e.preventDefault();
    const box=plane.getBoundingClientRect();
    zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode ? .036 : .0022),-.45,.45)),e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  atlas.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const directions={ArrowUp:[0,64],ArrowDown:[0,-64],ArrowLeft:[64,0],ArrowRight:[-64,0]};
    if(Object.hasOwn(directions,e.key)){
      const [dx,dy]=directions[e.key];zoom(1,view.rect.x,view.rect.y,dx,dy);
    }else if(e.key==='+'||e.key==='=')zoom(1.4);
    else if(e.key==='-')zoom(1/1.4);
    else if(e.key==='0')reset();
    else if(e.key==='Escape')menu(false);
    else return;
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
  function track(e){
    if(animation||e.pointerType==='touch')return;
    const [n]=e.target.closest('.sky-caption')?[]:nearby(point(e),camera.z<2.15?9:15);
    if(n===hover)return;
    clearHover();
    if(n){
      hover=n;n.el.classList.add('hovered');
      hint.textContent=n.el.getAttribute('aria-label');hint.hidden=false;
      hint.style.left=clamp(n.x-hint.offsetWidth/2,6,width-hint.offsetWidth-6)+'px';
      hint.style.top=(n.y<65?n.y+28:n.y-62)+'px';
    }
    draw();
  }
  let dragged=false,down,caption;
  plane.onpointerleave=()=>{if(hover){clearHover();draw()}};
  plane.onpointerdown=e=>{
    if(e.button!==0||contacts.size>1)return;
    menu(false);
    const p=point(e);
    if(!contacts.size){
      down=p;dragged=false;
      caption=groups.find(c=>c.label===e.target);
    }else dragged=true;
    contacts.set(e.pointerId,p);
    plane.setPointerCapture(e.pointerId);
    clearHover();
  };
  plane.onpointermove=e=>{
    if(!contacts.has(e.pointerId)){if(!contacts.size)track(e);return}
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
    if(dragged||e.type!=='pointerup')return;
    if(caption){locate(caption);return}
    const p=point(e),far=camera.z<2.15;
    const close=nearby(p,far&&e.pointerType!=='touch'?10:19);
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    if(close.length>1&&dist(close[1])-dist(close[0])<6&&!close[0].lit){
      if(far){locate(close[0].c);return}
      panel('选择星星',...close.map(n=>button(n.el.getAttribute('aria-label'),'sky-row',()=>choose(n))));
    }else if(close.length)choose(close[0]);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])plane.addEventListener(event,up);
  new ResizeObserver(resize).observe(plane);

  function panel(title,...parts){
    hint.hidden=true;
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
    if(!atlas.hidden&&location.hash.startsWith(base+'/')&&location.hash.split('/').length===4)replace();
    content.replaceChildren();
  };
  function menu(open){
    places.classList.toggle('open',open);
    $('sky-list').setAttribute('aria-expanded',String(open||!smallMenu.matches));
  }
  smallMenu.onchange=()=>menu(false);
  $('sky-list').onclick=()=>smallMenu.matches?menu(!places.classList.contains('open')):reset();
  function info(c){
    panel(c?c.name+' · '+c.latin:'相遇星图',
      element('p',c?c.myth:'八个星座在同一片天空里。拖动星图，滚轮或双指缩放。点星座名称可以靠近，点中心的白星可以读到它的故事。'),
      element('p','放大星图，选一颗空心星，写下我们一起经历的事。星星点亮后，其他人也可以在同一颗星下补上自己记得的片段。'));
    const credits=element('p',undefined,'sky-fine');
    credits.append('按 J2000 星位投影，连线采用现代西方星图画法。星位来自 ',
      external('HYG 4.1', 'https://github.com/astronexus/HYG-Database/tree/main/hyg'),
      '，连线与中文星名来自 ',external('Stellarium','https://github.com/Stellarium/stellarium/tree/master/skycultures'),
      '。',external('数据署名','assets/sky.js'),' · ',external('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));
    content.append(credits);
    if(c)content.append(button('定位'+c.name,'sky-action',()=>{dialog.close();locate(c)}));
  }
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
  function contribute(n,adding=false){
    const choices=adding?[n]:stars.filter(s=>!s.lit);
    if(!choices.length){index();return}
    const preferred=n?.c||focused;
    const form=element('form');
    const select=element('select');
    select.id='pick-star';
    const order=preferred?[preferred,...groups.filter(c=>c!==preferred)]:groups;
    for(const c of order){
      const group=element('optgroup');group.label=c.name;
      const values=choices.filter(v=>v.c===c).sort((a,b)=>a.star.mag-b.star.mag);
      if(!values.length)continue;
      n??=values[0];
      for(const v of values)group.append(new Option(c.name+' · '+v.star.name+'   /   HIP '+v.star.hip,v.id,false,v===n));
      select.append(group);
    }
    select.disabled=adding;
    const title=element('input');
    title.id='memory-title';title.required=true;title.maxLength=48;title.placeholder='给这段回忆起个名字';
    const text=element('textarea');
    text.id='memory-text';text.rows=3;text.maxLength=300;text.placeholder='我还记得那天……';
    function field(name,input){
      const label=element('label',name);label.htmlFor=input.id;
      form.append(label,input);
    }
    field(adding?'一起续写':'选择一颗待点亮的星',select);
    field('标题',title);field('片段（选填）',text);
    const note=element('p',undefined,'sky-fine');
    note.append('下一步登录 GitHub，可在正文里粘贴或拖入照片。请保留标题开头的星位编号，提交文字或照片。',element('br'),
      element('strong','提交后图文立即在 GitHub 公开。'),'站主确认后才会在星图展示。');
    const submit=element('button','去 GitHub 添加照片并提交 ↗','sky-action');
    submit.type='submit';
    form.append(note,submit);
    title.oninput=()=>title.setCustomValidity('');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!title.value.trim()){
        title.setCustomValidity('请填写回忆的标题');title.reportValidity();return;
      }
      const next=new URL(repo+'/issues/new');
      next.searchParams.set('title','['+n.id+'] '+title.value.trim());
      next.searchParams.set('body',text.value.trim()+'\n\n<!-- 可在这里拖入照片，提交后公开。请保留标题开头的星位编号。 -->');
      window.open(next.href,'_blank','noopener,noreferrer');
    };
    let share=copyLink(n);
    select.onchange=()=>{
      n=choices.find(s=>s.id===select.value);replace(url(n));
      const next=copyLink(n);share.replaceWith(next);share=next;
    };
    replace(url(n));
    panel(adding?'补上我的片段':'共建回忆',form,share);
  }
  function read(n){
    const {star,entries,c}=n;
    replace(url(n));
    panel(star.name,element('small',c.name+'　/　HIP '+star.hip+'　·　'+entries.length+' 个片段'),copyLink(n));
    for(const record of entries){
      const article=element('article');
      article.append(element('h3',record.title));
      const by=element('small');
      by.append(external('@'+record.author,repo+'/issues/'+record.issue),'　'+record.date.replaceAll('-','.'));
      article.append(by);
      if(record.text)article.append(element('p',record.text));
      record.photos.forEach((src,i)=>{
        const photo=element('img');
        photo.src=src;photo.alt=record.title+' · '+(i+1);
        photo.loading='lazy';photo.referrerPolicy='no-referrer';
        const open=button(undefined,'',()=>openPhoto(record,i));
        open.append(photo);article.append(open);
      });
      content.append(article);
    }
    content.append(button('补上我的片段','sky-action',()=>contribute(n,true)));
  }
  function index(){
    const lit=stars.filter(n=>n.lit);
    panel('共同回忆',element('small',lit.length+' 颗已点亮'));
    for(const n of lit){
      const row=button(n.entries[0].title,'sky-row',()=>read(n));
      row.append(element('span',n.c.name+' · '+n.star.name));content.append(row);
    }
    if(lit.length<stars.length)content.append(button('共建新回忆','sky-action',()=>contribute()));
  }
  function choose(n){
    if(n.center){info(n.c);return}
    if(status!=='ready'){
      panel('共同回忆',element('p',status==='loading'?'正在读取星图，请稍候。':'回忆加载失败，请重新加载。'),
        button('重新加载','sky-action',()=>location.reload()));
      return;
    }
    if(n.lit)read(n);else contribute(n);
  }
  $('sky-add').onclick=()=>{
    menu(false);
    if(status==='ready')contribute();else location.reload();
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
  function init(){
    for(const c of groups){
      const jump=button(c.name,'',()=>locate(c));
      jump.setAttribute('aria-label','定位'+c.name);
      jump.title='定位'+c.name+' · '+c.latin;
      jump.prepend(miniature(c));
      c.badge=element('small');jump.append(c.badge);
      c.jump=jump;places.append(jump);
      const label=button(c.name,'sky-caption',e=>{if(e.detail===0)locate(c)});
      label.setAttribute('aria-label','靠近'+c.name);
      for(const el of [jump,label]){
        el.onpointerenter=()=>{if(!animation&&!contacts.size){highlight=c;draw()}};
        el.onpointerleave=()=>{if(highlight===c){highlight=null;draw()}};
      }
      c.label=label;points.append(label);
    }
    for(const n of nodes){
      const el=button(undefined,'sky-dot',e=>{if(e.detail===0)choose(n)});
      el.style.setProperty('--size',clamp(12-n.star.mag*1.17,6,12)+'px');
      el.dataset.hip=n.star.hip;
      el.dataset.constellation=n.c.id;
      points.append(el);n.el=el;
    }
  }
  function update(records){
    const data=new Map();
    for(const item of records){
      if(!Array.isArray(item.photos)||!Number.isSafeInteger(item.issue))continue;
      item.photos=item.photos.filter(src=>/^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]{36}$/i.test(src));
      if(!data.has(item.star))data.set(item.star,[]);
      data.get(item.star).push(item);
    }
    for(const n of nodes){
      n.entries=data.get(n.id)||[];
      n.lit=n.entries.length>0;
      n.el.classList.toggle('lit',n.lit);
      n.el.classList.toggle('center',n.center);
      n.el.setAttribute('aria-label',n.c.name+' · '+n.star.name+' · '+(n.center?'星座故事':n.lit?n.entries[0].title:'待点亮'));
    }
    for(const c of groups){
      const number=c.nodes.filter(n=>n.lit).length;
      c.badge.textContent=number||'';
    }
    const counter=$('sky-count'),total=stars.filter(n=>n.lit).length;
    counter.replaceChildren();
    if(status==='ready'){
      const label='已点亮 '+total+' / '+stars.length+' 颗';
      counter.append(total?button(label+'  ›','',index):label);
    }else counter.textContent=status==='loading'?'读取回忆中…':'回忆暂时无法读取';
    $('sky-add').disabled=status==='loading';
    $('sky-add').lastChild.textContent=status==='error'?' 重新加载':total===stars.length?' 查看回忆':' 共建回忆';
  }
  function hide(){
    active++;
    atlas.hidden=true;
    if(dialog.open)dialog.close();
    cancelAnimationFrame(animation);animation=0;
    contacts.clear();openPhoto=null;
  }
  async function show({lightbox,constellation,hip}){
    const token=++active;
    if(dialog.open)dialog.close();
    openPhoto=lightbox;
    cancelAnimationFrame(animation);animation=0;flying=false;
    atlas.hidden=false;
    if(!points.hasChildNodes())init();
    const desired=groups.find(c=>c.id===constellation)||null;
    setFocus(desired);camera=target=null;
    clearHover();menu(false);highlight=null;
    contacts.clear();plane.classList.remove('moving');
    status='loading';update([]);resize();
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
