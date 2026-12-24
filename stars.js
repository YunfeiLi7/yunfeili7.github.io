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
  const sky=window.StarField.map(([a,d,mag])=>[...lens.vector(a,d),mag]);
  const positions=nodes.map(n=>n.v);
  const url=n=>base+'/'+n.c.id+'/'+n.star.hip;
  let openPhoto,view,camera,target,width,height;
  let highlight=null,hover=null,pointer=null;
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
    clearHover();pointer=null;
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
  // A single name sits outside the figure whenever there is room. At high
  // zoom a line may span the whole screen, so fall back to the pointer.
  function showName(c,p){
    const visible=c.nodes.filter(n=>n.visible);
    if(!visible.length&&!p){hint.hidden=true;return}
    hint.textContent=c.latin;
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
      const emphasized=highlight===c;
      c.segments=c.lines.filter(([a,b])=>Number.isFinite(a.x)&&Number.isFinite(b.x)&&
        (a.visible||b.visible||Math.hypot(a.x-b.x,a.y-b.y)<=scale*2));
      for(const [a,b] of c.segments){
        const lit=(a.lit||a.center)&&(b.lit||b.center);
        ctx.strokeStyle=lit?'#f3d28fd6':emphasized?'#fff3d5f0':highlight?'#dddcd277':far?'#eeede4b8':'#eeede49e';
        ctx.lineWidth=lit||emphasized?1.32:1;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
    }
    $('sky-reset').textContent=Number(camera.z.toFixed(1))+'×';
    $('sky-minus').disabled=target.z<=.64;
    $('sky-plus').disabled=target.z>=56;
    $('sky-home').hidden=target===view.home;
  }

  function destination(c){
    return lens.locate(view,c.nodes.map(n=>n.v));
  }
  function mark(c,n=null,p=null){
    if(n!==hover){
      hover?.el.classList.remove('hovered');hover=n;
      hover?.el.classList.add('hovered');
    }
    if(highlight===c)return;
    highlight=c;
    plane.classList.toggle('over-figure',!!c);
    for(const group of groups){
      group.jump.classList.toggle('preview',group===c);
      for(const node of group.nodes)node.el.classList.toggle('emphasis',group===c);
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
      animation=0;camera=target;draw();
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
    menu(false);pointer=null;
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
    if(dragged||e.type!=='pointerup')return;
    const p=point(e),far=camera.z<2.15;
    const close=nearby(p,far&&e.pointerType!=='touch'?10:19);
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    if(close.length>1&&dist(close[1])-dist(close[0])<6&&!close[0].lit){
      if(far){locate(close[0].c);return}
      panel('选择星星',...close.map(n=>button(n.el.getAttribute('aria-label'),'sky-row',()=>choose(n))));
    }else if(close.length)choose(close[0]);
    else {
      const group=figureAt(p);
      if(group)locate(group);
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])plane.addEventListener(event,up);
  new ResizeObserver(resize).observe(plane);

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
    if(c){
      panel(c.name+' · '+c.latin,element('p',c.myth),
        button('定位'+c.name,'sky-action',()=>{dialog.close();locate(c)}));
      return;
    }
    const credits=element('details',undefined,'sky-fine');
    credits.append(element('summary','星图来源'),
      external('HYG 4.1','https://github.com/astronexus/HYG-Database/tree/main/hyg'),' · ',
      external('Stellarium','https://github.com/Stellarium/stellarium/tree/master/skycultures'),' · ',
      external('数据署名','assets/sky.js'),' · ',external('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));
    panel('相遇星图',
      element('p','拖动星图，用滚轮或双指缩放。点连线或从列表中选择星座，就能靠近它。'),
      element('p','点中心的白星，读一段星座故事。选一颗空心星，写下我们一起经历的事。'),credits);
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
  function backToStar(n){
    return button('返回这颗星','sky-copy',()=>read(n));
  }
  function writeMemory(n){
    const form=element('form');
    const title=element('input');
    title.required=true;title.maxLength=48;title.placeholder='给这段回忆起个名字';
    const text=element('textarea');
    text.rows=3;text.maxLength=300;text.placeholder='我还记得那天……';
    addField(form,'memory-title','标题',title);
    addField(form,'memory-text','片段（选填）',text);
    const submit=element('button','去 GitHub 添加照片并提交 ↗','sky-action');
    submit.type='submit';
    form.append(element('p','仅收录站主提交的 Issue。请保留标题开头的星位编号。提交后图文公开。','sky-fine'),submit);
    title.oninput=()=>title.setCustomValidity('');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!title.value.trim()){
        title.setCustomValidity('请填写回忆的标题');title.reportValidity();return;
      }
      const href=newIssue('['+n.id+'] '+title.value.trim(),
        text.value.trim()+'\n\n<!-- 可在这里拖入照片，提交后公开。请保留标题开头的星位编号。 -->');
      window.open(href,'_blank','noopener,noreferrer');
    };
    replace(url(n));
    panel('站主写作',element('small',starName(n)),form,backToStar(n));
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
    replace(url(n));
    panel('邀请共写',element('small',starName(n)+'　/　HIP '+n.star.hip),form,backToStar(n));
    login.focus();
  }
  function collaboration(n){
    const box=element('div',undefined,'sky-collaboration');
    if(n.invites.length){
      box.append(element('h3','受邀共写'));
      for(const grant of n.invites){
        const link=external('@'+grant.author,issueLink(grant));
        link.className='sky-row';
        link.append(element('span','打开邀请 ↗'));box.append(link);
      }
      const guide=element('details',undefined,'sky-fine');
      guide.append(element('summary','共写说明'),
        element('p','点自己的账号，在邀请下评论。首行输入「# 标题」，换行写正文或加照片。编辑原评论即可修改。图文公开可见。'),
        element('p','站主关闭邀请后，将撤销权限并从星图撤下该邀请下的片段。'));
      box.append(guide);
    }
    const actions=element('div',undefined,'sky-actions');
    actions.append(button('站主写作','',()=>writeMemory(n)),button('邀请共写','',()=>invite(n)));
    box.append(actions);
    return box;
  }
  function pickStar(){
    const form=element('div'),select=element('select');
    const order=focused?[focused,...groups.filter(c=>c!==focused)]:groups;
    for(const c of order){
      const group=element('optgroup');group.label=c.name;
      for(const n of c.nodes.filter(n=>!n.center).sort((a,b)=>a.star.mag-b.star.mag)){
        group.append(new Option(starName(n)+'　/　HIP '+n.star.hip+(n.lit?'　· 已点亮':n.invites.length?'　· 已邀请':''),n.id));
      }
      select.append(group);
    }
    addField(form,'pick-star','选择星位',select);
    const options=element('div');
    select.onchange=()=>{
      const n=stars.find(s=>s.id===select.value);
      options.replaceChildren(collaboration(n),n.lit?
        button('查看这颗星的回忆','sky-copy',()=>read(n)):copyLink(n));
    };
    select.onchange();
    panel('共建回忆',form,options);
  }
  function read(n){
    const {star,entries,c}=n;
    replace(url(n));
    panel(star.name,element('small',c.name+'　/　HIP '+star.hip+(entries.length?'　·　'+entries.length+' 个片段':'')),copyLink(n));
    for(const record of entries){
      const article=element('article');
      article.append(element('h3',record.title));
      const by=element('small');
      by.append(external('@'+record.author,issueLink(record)),'　'+record.date.replaceAll('-','.'));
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
    content.append(collaboration(n));
  }
  function index(){
    const lit=stars.filter(n=>n.lit);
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
  function init(){
    for(const c of groups){
      const jump=button(c.latin,'',()=>locate(c));
      jump.lang='en';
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
      el.style.setProperty('--size',clamp(12-n.star.mag*1.17,6,12)+'px');
      el.dataset.hip=n.star.hip;
      el.dataset.constellation=n.c.id;
      el.onfocus=()=>{if(el.matches(':focus-visible')&&!animation)mark(n.c,n,n)};
      el.onblur=()=>{if(hover===n)clearHover()};
      points.append(el);n.el=el;
    }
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
    for(const n of nodes){
      n.entries=data.get(n.id)||[];
      n.invites=invites.get(n.id)||[];
      n.lit=n.entries.length>0;
      n.el.classList.toggle('lit',n.lit);
      n.el.classList.toggle('center',n.center);
      n.el.setAttribute('aria-label',n.c.name+' · '+n.star.name+' · '+(n.center?'星座故事':n.lit?n.entries[0].title:n.invites.length?'受邀共写':'待点亮'));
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
    $('sky-add').lastChild.textContent=status==='error'?' 重新加载':' 共建回忆';
  }
  function hide(){
    active++;
    atlas.hidden=true;
    if(dialog.open)dialog.close();
    cancelAnimationFrame(animation);animation=0;
    contacts.clear();pointer=null;clearHover();openPhoto=null;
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
    clearHover();menu(false);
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
