(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const atlas=$('atlas'),plane=$('sky-plane'),field=$('sky-field'),points=$('sky-points'),hint=$('sky-hint');
  const dialog=$('star-panel'),content=$('star-content');
  const ctx=field.getContext('2d'),catalog=window.StarCatalog;
  const repo='https://github.com/YunfeiLi7/yunfeili7.github.io';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(a,min,max)=>Math.min(max,Math.max(min,a));
  const {sin,cos,PI}=Math,rad=PI/180;
  let chart,person,origin,nodes=[],sky=[],lines=[],memories=new Map(),status='loading';
  let width,height,midX,midY,unit,turn=0,active=0;
  const initial=()=>({x:0,y:0,z:1});
  let camera=initial(),target=initial(),animation=0,last=0;
  const contacts=new Map();
  const key=(c,s)=>c.id+'-'+s.hip;
  const stories=(c,s)=>memories.get(key(c,s))||[];
  const available=c=>c.stars.filter(s=>s.hip!==c.center);
  const count=c=>available(c).filter(s=>stories(c,s).length).length;
  const url=hip=>'#home/stars/'+chart.id+(hip?'/'+hip:'');
  const replace=hip=>history.replaceState(null,'',url(hip));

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

  // A gnomonic chart about a real star. Roll the entire chart as one on wide
  // screens. No independent jitter or fabricated positions for the HIP stars.
  function project(ra,dec){
    const a=(ra-origin.ra)*rad,d=dec*rad,d0=origin.dec*rad;
    const facing=sin(d0)*sin(d)+cos(d0)*cos(d)*cos(a);
    if(facing<.55)return null;
    const x=-cos(d)*sin(a)/facing, y=(sin(d0)*cos(d)*cos(a)-cos(d0)*sin(d))/facing;
    return {u:x*cos(turn)-y*sin(turn),v:x*sin(turn)+y*cos(turn)};
  }
  function resize(){
    if(atlas.hidden||!plane.clientWidth||!plane.clientHeight)return;
    width=plane.clientWidth;height=plane.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2);
    field.width=Math.round(width*ratio);field.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const compact=matchMedia('(max-width:950px),(max-aspect-ratio:6/5)').matches&&!(innerHeight<=540&&width>=580);
    const top=compact?Math.min(138,height*.27):28;
    const bottom=compact?Math.min(144,height*.27):Math.min(100,height*.17);
    const left=compact?26:width*.27, right=width-(compact?26:Math.max(48,width*.06));
    const orion=chart.id==='Ori';
    const sideways=orion&&(!compact||width>(height-top-bottom)*1.18);
    turn=sideways?rad*88:0;
    midX=compact?width*(sideways?.394:.50):width*(orion?.53:.565);
    midY=top+(height-top-bottom)*(orion?(sideways?.56:.677):.51);
    unit=Infinity;
    for(const n of nodes){
      Object.assign(n,project(n.star.ra,n.star.dec));
      if(n.u)unit=Math.min(unit,(n.u<0?left-midX:right-midX)/n.u);
      if(n.v)unit=Math.min(unit,(n.v<0?top-midY:height-bottom-midY)/n.v);
    }
    unit=Math.max(1,unit*.97);
    sky=[];
    for(const [ra,dec,mag] of window.StarField){
      const pos=project(ra,dec);
      if(pos)sky.push({...pos,mag});
    }
    bound(target);bound(camera);draw();
  }
  function circle(x,y,r){
    ctx.beginPath();ctx.arc(x,y,r,0,2*PI);
  }
  function background(x,y,scale){
    // Fixed field stars recede more slowly than the foreground figure.
    const depth=camera.z**.62;
    const bx=midX+camera.x*depth/camera.z*.74,by=midY+camera.y*depth/camera.z*.74;
    for(const s of sky){
      const px=bx+s.u*unit*depth,py=by+s.v*unit*depth;
      if(px<0||px>width||py<0||py>height)continue;
      const size=clamp((7.3-s.mag)*.245,.54,1.65)*depth**.16;
      ctx.fillStyle='rgba(235,232,222,'+clamp((7.7-s.mag)*.138,.21,.76)+')';
      circle(px,py,size);ctx.fill();
    }
    // The inner and outer circles are angular distances from the centre.
    for(const deg of [5,10,20,30]){
      const r=Math.tan(deg*rad)*scale;
      if(r<42||r>Math.hypot(width,height)*2)continue;
      ctx.strokeStyle='rgba(245,228,196,.115)';
      ctx.lineWidth=.7;circle(x,y,r);ctx.stroke();
      if(r<104)continue;
      ctx.beginPath();
      for(let k=0;k<120;k++){
        const t=turn+PI*k/60,dx=cos(t),dy=sin(t);
        const len=k%10===0?8:k%5===0?5:2.5;
        ctx.moveTo(x+dx*r,y+dy*r);ctx.lineTo(x+dx*(r+len),y+dy*(r+len));
      }
      ctx.strokeStyle='rgba(245,228,196,.23)';ctx.stroke();
    }
  }
  function labels(){
    const ordered=nodes.filter(n=>!n.obscured).sort((a,b)=>Number(b.owner)-Number(a.owner)||Number(b.lit)-Number(a.lit)||a.star.mag-b.star.mag);
    const boxes=ordered.map(n=>[n.x-(n.owner?24:11),n.y-(n.owner?24:11),n.x+(n.owner?24:11),n.y+(n.owner?24:11)]);
    const small=width<620;
    ctx.font=(small?'12':'13')+'px Journal, "Songti SC", SimSun, serif';
    ctx.textBaseline='middle';ctx.textAlign='center';
    let dim=0;
    for(const n of ordered){
      if(n.x<0||n.y<0||n.x>width||n.y>height)continue;
      if(!n.owner&&!n.lit&&dim>=(small?4:7)*Math.max(1,camera.z))continue;
      const text=n.owner?person.name:n.star.name;
      const w=ctx.measureText(text).width/2+4;
      const gap=n.lit?24:17;
      const side=n.x<midX+camera.x?-1:1;
      const places=n.owner?[[0,n.el.offsetWidth/2+19],[0,-n.el.offsetWidth/2-19],[0,n.el.offsetWidth/2+42],[0,-n.el.offsetWidth/2-42]]:
        [[side*(w+gap-5),0],[-side*(w+gap-5),0],[0,gap+3],[0,-gap-3]];
      for(const [dx,dy] of places){
        const x=n.x+dx,y=n.y+dy;
        if(x<w||x>width-w||y<12||y>height-12||boxes.some(([l,t,r,b])=>x+w>l&&x-w<r&&y+11>t&&y-11<b))continue;
        boxes.push([x-w,y-11,x+w,y+11]);
        ctx.lineWidth=4;ctx.strokeStyle='#10100fe0';ctx.strokeText(text,x,y);
        ctx.fillStyle=n.owner||n.lit?'#ffebc2':'#b2afa6';ctx.fillText(text,x,y);
        if(!n.owner&&!n.lit)dim++;
        break;
      }
    }
  }
  function draw(){
    if(atlas.hidden||!width)return;
    const x=midX+camera.x,y=midY+camera.y,scale=unit*camera.z;
    ctx.clearRect(0,0,width,height);
    background(x,y,scale);
    const radius=$('sky-owner').offsetWidth/2;
    for(const n of nodes){
      n.x=x+n.u*scale;n.y=y+n.v*scale;
      // The portrait can cover the two neighbours in Orion's belt. Let
      // them resolve with magnification, without moving them off the chart.
      n.obscured=!n.owner&&!n.lit&&Math.hypot(n.x-x,n.y-y)<radius+10;
      n.el.classList.toggle('obscured',n.obscured);
      n.el.style.left=n.x+'px';n.el.style.top=n.y+'px';
    }
    for(const [a,b] of lines){
      const lit=(a.lit||a.owner)&&(b.lit||b.owner);
      ctx.strokeStyle=lit?'#f3d28fb8':'#dcd8c26b';
      ctx.lineWidth=lit?1.25:.95;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
    labels();
    $('sky-reset').textContent=Number(camera.z.toFixed(1))+'×';
    $('sky-minus').disabled=target.z<=.5;
    $('sky-plus').disabled=target.z>=12;
  }

  // Motion in screen coordinates keeps the selected star under the pointer.
  function bound(c){
    const scale=unit*c.z;
    const constrain=(value,size,mid,axis)=>{
      const p=nodes.map(n=>n[axis]*scale);
      return clamp(value,Math.min(0,55-mid-Math.max(...p)),Math.max(0,size-55-mid-Math.min(...p)));
    };
    c.x=constrain(c.x,width,midX,'u');
    c.y=constrain(c.y,height,midY,'v');
  }
  function step(time){
    const amount=reduced.matches?1:1-Math.exp(-Math.min(60,time-last)/82);
    last=time;
    for(const key of ['z','x','y'])camera[key]+=(target[key]-camera[key])*amount;
    const delta=Math.hypot(camera.x-target.x,camera.y-target.y,(camera.z-target.z)*100);
    if(delta<.05){camera={...target};animation=0}
    else animation=requestAnimationFrame(step);
    draw();
  }
  function move(instant=false){
    hint.hidden=true;
    bound(target);
    if(instant||reduced.matches){
      cancelAnimationFrame(animation);animation=0;
      camera={...target};draw();
    }else if(!animation){
      last=performance.now();animation=requestAnimationFrame(step);
    }
  }
  function zoom(factor,x=midX,y=midY,dx=0,dy=0,instant=false){
    const next=clamp(target.z*factor,.5,12);
    const f=next/target.z;
    target.x=(target.x+midX-x)*f+x-midX+dx;
    target.y=(target.y+midY-y)*f+y-midY+dy;
    target.z=next;
    move(instant);
  }
  function reset(){target=initial();move()}
  $('sky-reset').onclick=reset;
  $('sky-plus').onclick=()=>zoom(1.4);
  $('sky-minus').onclick=()=>zoom(1/1.4);
  plane.addEventListener('wheel',e=>{
    if(e.shiftKey||e.ctrlKey||!e.deltaY)return;
    e.preventDefault();
    const box=plane.getBoundingClientRect();
    zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode?.036:.0022),-.45,.45)),e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  plane.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const directions={ArrowUp:[0,64],ArrowDown:[0,-64],ArrowLeft:[64,0],ArrowRight:[-64,0]};
    if(Object.hasOwn(directions,e.key)){
      const [dx,dy]=directions[e.key];target.x+=dx;target.y+=dy;move();
    }else if(e.key==='+'||e.key==='=')zoom(1.4);
    else if(e.key==='-')zoom(1/1.4);
    else if(e.key==='0')reset();
    else return;
    e.preventDefault();
  };
  function gesture(){
    const [a,b]=contacts.values();
    if(!b)return {...a,r:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,r:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function point(e){
    const b=plane.getBoundingClientRect();
    return {x:e.clientX-b.left,y:e.clientY-b.top};
  }
  let dragged=false,down;
  plane.onpointerdown=e=>{
    if(e.button!==0||contacts.size>1)return;
    const p=point(e);
    if(!contacts.size){down=p;dragged=false}
    else dragged=true;
    contacts.set(e.pointerId,p);
    plane.setPointerCapture(e.pointerId);
    hint.hidden=true;
  };
  plane.onpointermove=e=>{
    if(!contacts.has(e.pointerId))return;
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
    const p=point(e);
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    const close=nodes.filter(n=>!n.obscured&&dist(n)<=(n.owner?n.el.offsetWidth/2:19)).sort((a,b)=>dist(a)-dist(b));
    if(close.length>1&&dist(close[1])-dist(close[0])<9){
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
    if(!atlas.hidden&&location.hash.startsWith(url()+'/'))replace();
    content.replaceChildren();
  };
  function list(){
    panel('选择星座');
    for(const c of catalog){
      const row=button(c.name,'sky-row',()=>{
        dialog.close();select(c);replace();
      });
      row.append(element('small',c.latin),element('span',count(c)+' / '+available(c).length));
      if(c===chart)row.setAttribute('aria-current','true');
      content.append(row);
    }
    content.append(element('small','每颗亮星是一段共同回忆。数字表示已点亮的星数和可点亮的总数。'));
  }
  $('sky-list').onclick=list;
  function info(){
    panel(chart.name+' · '+chart.latin,element('p',chart.myth),
      element('p',person.name+'在中心的'+origin.name+'。放大星图，选一颗空心星，写下我们一起经历的事。星星点亮后，其他人也可以在同一颗星下补上自己记得的片段。'));
    const credits=element('p',undefined,'sky-fine');
    credits.append('按 J2000 星位投影，连线采用现代西方星图画法。星位来自 ',
      external('HYG 4.1', 'https://github.com/astronexus/HYG-Database/tree/main/hyg'),
      '，连线与中文星名来自 ',external('Stellarium','https://github.com/Stellarium/stellarium/tree/master/skycultures'),
      '。',external('数据署名','assets/sky.js'),' · ',external('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));
    content.append(credits,button('查看全部星座','sky-action',list));
  }
  $('sky-info').onclick=info;
  function copyLink(star){
    const copy=button('复制这颗星的链接','sky-copy',async()=>{
      const href=new URL(url(star.hip),location.href).href;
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
  function contribute(star,adding=false){
    const choices=adding?[star]:available(chart).filter(s=>!stories(chart,s).length).sort((a,b)=>a.mag-b.mag);
    if(!choices.length){index();return}
    star=star||choices[0];
    const form=element('form');
    const select=element('select');
    select.id='pick-star';
    for(const s of choices)select.add(new Option(chart.name+' · '+s.name+'   /   HIP '+s.hip,s.hip,false,s===star));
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
      next.searchParams.set('title','['+key(chart,star)+'] '+title.value.trim());
      next.searchParams.set('body',text.value.trim()+'\n\n<!-- 可在这里拖入照片，提交后公开。请保留标题开头的星位编号。 -->');
      window.open(next.href,'_blank','noopener,noreferrer');
    };
    let share=copyLink(star);
    select.onchange=()=>{
      star=choices.find(s=>s.hip===Number(select.value));replace(star.hip);
      const next=copyLink(star);share.replaceWith(next);share=next;
    };
    replace(star.hip);
    panel(adding?'补上我的片段':'共建回忆',form,share);
  }
  function read(star){
    const entries=stories(chart,star);
    replace(star.hip);
    panel(star.name,element('small',chart.name+'　/　HIP '+star.hip+'　·　'+entries.length+' 个片段'),copyLink(star));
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
        const open=button(undefined,'',()=>person.lightbox(record,i));
        open.append(photo);article.append(open);
      });
      content.append(article);
    }
    content.append(button('补上我的片段','sky-action',()=>contribute(star,true)));
  }
  function index(){
    const lit=available(chart).filter(s=>stories(chart,s).length);
    panel(chart.name+' · 共同回忆',element('small',lit.length+' 颗已点亮'));
    for(const s of lit){
      const row=button(stories(chart,s)[0].title,'sky-row',()=>read(s));
      row.append(element('span',s.name));content.append(row);
    }
    if(lit.length<available(chart).length)content.append(button('共建新回忆','sky-action',()=>contribute()));
  }
  function choose(n){
    if(n.owner){info();return}
    if(status!=='ready'){
      panel('共同回忆',element('p',status==='loading'?'正在读取星图，请稍候。':'回忆加载失败，请重新加载。'),
        button('重新加载','sky-action',()=>location.reload()));
      return;
    }
    if(n.lit)read(n.star);else contribute(n.star);
  }
  $('sky-add').onclick=()=>status==='ready'?contribute():location.reload();

  function select(c){
    chart=c;origin=c.stars.find(s=>s.hip===c.center);
    contacts.clear();plane.classList.remove('moving');hint.hidden=true;
    cancelAnimationFrame(animation);animation=0;target=initial();camera=initial();
    $('sky-latin').textContent=c.latin;
    $('sky-title').textContent=c.name;
    const number=count(c),total=available(c).length;
    const counter=$('sky-count');
    counter.replaceChildren();
    if(status==='ready'){
      const label='已点亮 '+number+' / '+total+' 颗';
      counter.append(number?button(label+'  ›','',index):label);
    }else counter.textContent=status==='loading'?'读取回忆中…':'回忆暂时无法读取';
    $('sky-add').disabled=status==='loading';
    $('sky-add').lastChild.textContent=status==='error'?' 重新加载':number===total?' 查看回忆':' 共建回忆';
    points.replaceChildren();
    nodes=c.stars.map(star=>{
      const owner=star===origin,items=stories(c,star),lit=items.length>0;
      const n={star,owner,lit};
      const el=button(undefined,owner?'':'sky-dot'+(lit?' lit':''),e=>{
        if(e.detail===0)choose(n); // keyboard / assistive activation
      });
      if(owner){
        el.id='sky-owner';
        const photo=element('img');photo.src=person.portrait;photo.alt=person.name;photo.draggable=false;el.append(photo);
      }else el.style.setProperty('--size',clamp(12-star.mag*1.17,6,12)+'px');
      const label=star.name+' · '+(owner?person.name:lit?items[0].title:'待点亮');
      el.setAttribute('aria-label',label);
      el.dataset.hip=star.hip;
      el.onpointerenter=e=>{
        if(e.pointerType==='touch'||contacts.size||animation)return;
        hint.textContent=label;hint.hidden=false;
        hint.style.left=clamp(n.x-hint.offsetWidth/2,6,width-hint.offsetWidth-6)+'px';
        hint.style.top=(n.y<65?n.y+28:n.y-62)+'px';
      };
      el.onpointerleave=()=>{hint.hidden=true};
      el.onfocus=()=>{
        if(!el.matches(':focus-visible')||contacts.size||dialog.open)return;
        if(n.obscured||n.x<24||n.y<24||n.x>width-24||n.y>height-24){
          if(n.obscured)target.z=clamp(52/(unit*Math.hypot(n.u,n.v)),1,12);
          target.x=-n.u*unit*target.z;target.y=-n.v*unit*target.z;move(true);
        }
      };
      points.append(el);n.el=el;
      return n;
    });
    const byHip=new Map(nodes.map(n=>[n.star.hip,n]));
    lines=c.lines.map(([a,b])=>[byHip.get(a),byHip.get(b)]);
    resize();
  }
  function hide(){
    active++;
    atlas.hidden=true;
    if(dialog.open)dialog.close();
    cancelAnimationFrame(animation);animation=0;
    points.replaceChildren();contacts.clear();nodes=[];sky=[];person=null;
  }
  async function show(profile){
    const token=++active;
    if(dialog.open)dialog.close();
    person=profile;
    atlas.hidden=false;
    const desired=catalog.find(c=>c.id===profile.constellation)||catalog[0];
    status='loading';
    select(desired);
    try{
      const result=await fetch('./memories.json',{credentials:'omit',cache:'no-cache'});
      if(!result.ok)throw Error('memories');
      const records=await result.json();
      if(token!==active)return;
      const next=new Map();
      for(const item of records){
        if(!Array.isArray(item.photos)||!Number.isSafeInteger(item.issue))continue;
        item.photos=item.photos.filter(src=>/^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]{36}$/i.test(src));
        if(!next.has(item.star))next.set(item.star,[]);
        next.get(item.star).push(item);
      }
      memories=next;status='ready';
    }catch{
      if(token!==active)return;
      status='error';
    }
    const saved={...target};
    select(chart);
    target=saved;move(true);
    const linked=chart===desired&&nodes.find(n=>n.star.hip===Number(profile.hip));
    if(linked)choose(linked);
  }
  window.StarMap={show,hide,reset};
})();
