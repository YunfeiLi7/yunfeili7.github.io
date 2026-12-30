(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const atlas=$('atlas'),plane=$('sky-plane'),field=$('sky-field'),points=$('sky-points'),hint=$('sky-hint');
  const dialog=$('star-panel'),content=$('star-content'),page=$('star-page');
  let book=null;
  const ctx=field.getContext('2d'),catalog=window.StarCatalog;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(a,min,max)=>Math.min(max,Math.max(min,a));
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)};
  const lens=window.SkyCamera;
  const smallMenu=matchMedia('(max-width:599px),(max-height:569px)');
  const places=$('sky-locations');
  const contacts=new Map();
  const base='#home/stars';
  const key=(c,s)=>c.id+'-'+s.hip;
  const allGroups=catalog.map(c=>({...c}));
  const allNodes=allGroups.flatMap(c=>{
    c.nodes=c.stars.map(star=>({c,star,center:c.center===star.hip,lit:false,pending:false,entries:[],invites:[],id:key(c,star),v:lens.vector(star.ra,star.dec)}));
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
  const galaxies=window.Galaxies.create();
  // Compile the point shader on intent. No second animation runs off screen.
  const starsButton=document.querySelector('#scenes [data-scene=stars]');
  function primeGalaxy(){
    if(!atlas.hidden)return;
    const cover=$('cover');
    galaxies.resize(cover.clientWidth,cover.clientHeight);
  }
  starsButton.addEventListener('pointerenter',primeGalaxy,{once:true});
  starsButton.addEventListener('focus',primeGalaxy,{once:true});
  const universe=$('universe'),guide=atlas.querySelector('.sky-guide');
  const ui=atlas.querySelector('.atlas-ui');
  // Keep the two views on the same line breaks and wording. The outer
  // caption is passive, with no account data or atlas controls.
  atlas.querySelector('.galaxy-intro .atlas-story').append(ui.querySelector('.sky-quote').cloneNode(true));
  const touch=matchMedia('(hover:none)');
  let stage='galaxy',distance=0;
  const groups=allGroups,nodes=allNodes;
  const compass=atlas.querySelector('.sky-compass'),needle=compass.querySelector('i');
  let traveling=false,lockUntil=0,redraw=0,exitFade=null;
  const locked=()=>traveling||performance.now()<lockUntil||book||atlas.hidden||dialog.open;
  const guard=(ms=320)=>{lockUntil=performance.now()+(reduced.matches?70:ms)};
  const url=n=>base+'/'+n.c.id+'/'+n.star.hip;
  let openPhoto,view,camera,target,width,height;
  let highlight=null,hover=null,pointer=null;
  let focused=null,active=0,animation=0,status='loading';
  const home=()=>focused?base+'/'+focused.id:stage==='space'?base+'/space':base;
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

  function level(next){
    stage=atlas.dataset.level=next;
    const chart=stage==='space';
    ui.hidden=!chart;guide.hidden=chart;plane.inert=!chart;
    $('star-enter').querySelector('span').textContent=touch.matches?'轻触，进入星空':'向上滚动，进入星空';
    $('sky-help').textContent=touch.matches?'拖动环顾 · 双指缩放':reduced.matches?'拖动环顾 · 滚轮靠近':'移动鼠标环顾 · 滚轮靠近';
  }
  function transit(start){
    traveling=start;atlas.inert=start;
    atlas.classList.toggle('in-flight',start);
    if(!start)guard(120);
  }
  function resetMotion(){
    stopLook();pointer=null;
    cancelAnimationFrame(animation);animation=0;flying=false;
    cancelAnimationFrame(redraw);redraw=0;
    contacts.clear();plane.classList.remove('moving');
    clearHover();
  }
  // Both halves share one camera, one sky and a single set of interactive
  // stars. No navigation, DOM replacement or camera cut on crossing a meridian.
  function mount(inside,c=null,g=null){
    resetMotion();
    camera=target=view=null;
    plane.hidden=false;
    distance=inside?1:0;
    level(inside?'space':'galaxy');
    menu(false);
    if(!points.childElementCount)init();
    setFocus(c);
    resize();
    if(inside&&g&&!c){
      const side=lens.layout(view.rect,g.nodes.map(n=>n.v),g.i);
      camera=target={q:side.home.q,z:Math.max(1,side.unit/view.unit)};
      draw();
    }
  }
  function depth(into){
    if(traveling||into===(stage==='space'))return;
    resetMotion();menu(false);transit(true);
    const departure=camera;
    if(into){
      level('space');setFocus(null);
    }else{
      galaxies.resize(width,height,view.cy/height);
      galaxies.show(1);
    }
    galaxies.fly(into?1:0,()=>{
      if(exitFade)return;
      if(into){
        galaxies.stop();
        atlas.classList.remove('arriving');
      }
      else {level('galaxy');camera=target=view.home}
      replace();transit(false);draw();
    },d=>{
      distance=d;
      if(!into&&departure!==view.home){
        camera=lens.interpolate(view.home,departure,smooth(d),false);
      }
      draw();
    });
  }
  function back(){
    if(traveling||stage!=='space')return;
    if(focused||target.z>1.001)locate(null);
    else depth(false);
  }
  function resize(){
    if(atlas.hidden||!atlas.clientWidth||!atlas.clientHeight)return;
    clearHover();pointer=null;stopLook();
    width=atlas.clientWidth;height=atlas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(2700000/(width*height)));
    field.width=Math.round(width*ratio);field.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const edge=Math.max(24,width*.042);
    const top=smallMenu.matches?90:38;
    const bottom=height-(innerHeight<=540&&width>=580?66:width<=950?147:110);
    const w=Math.max(120,width-2*edge),h=Math.max(60,bottom-top);
    const rect={x:width/2,y:top+h/2,w,h};
    const overview=!camera||target===view?.home;
    view=lens.sphere(rect,chapters[0].nodes.map(n=>n.v));
    if(stage==='galaxy'||traveling)galaxies.resize(width,height,view.cy/height);
    if(overview||focused){
      cancelAnimationFrame(animation);animation=0;flying=false;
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
      ctx.globalAlpha=(.23+light*.51)*Math.min(1,(limit-mag)*4);
      ctx.fillRect(x-size/2,y-size/2,size,size);
      if(light>.72){
        ctx.globalAlpha*=.12;
        ctx.beginPath();ctx.arc(x,y,size*1.65,0,2*Math.PI);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  // Short notes keyed by HIP. Leave other stars unannotated, even when
  // their constellation has a longer story in the book.
  // https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/chinese-starlore.html
  // https://sprite.phys.ncku.edu.tw/astrolab/e_book/astron_chinese/captions/chinese_stars.html
  const starNotes={
    // https://science.nasa.gov/universe/stories/quick-reads/discovering-the-universe-through-the-constellation-orion/
    // https://www.amnh.org/explore/ology/ology-cards/080-orion
    // https://www.mos.org/article/getting-know-orion-stars-nebulas-meteors-oh-my
    // https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202602/t20260216_4520821.html
    26727:'民间把并排的参宿三星\n看作福、禄、寿的象征。',
    26311:'猎人腰间悬着一把剑。\n这颗星就在腰带正中。',
    25930:'「三星正南，就要过年。」\n说的就是腰带上这三颗星。',
    27989:'这颗红星在猎人俄里翁的右肩。\n相传他曾与巨蝎交锋。',
    25336:'猎人肩头的这颗星，\n拉丁名意为「女战士」。',
    24436:'从参宿四斜望过去，\n这颗蓝白星标出猎人的左脚。',
    // https://www.cnsa.gov.cn/n6758968/n6758975/c6805419/content.html
    91262:'传说织女在天上织云锦，\n每逢七夕才渡鹊桥与牛郎相会。',
    102098:'天津九星横跨银河，\n古人把这里看作天河的渡口。',
    54061:'天枢居北斗之首，\n道教尊它为贪狼星君。',
    53910:'天璇。相传南北二斗对弈，\n少年颜超献酒，得以延寿。',
    58001:'天玑，道教传说中的禄存星君。',
    59774:'天权，道教传说中的文曲星君。',
    62956:'玉衡居斗柄之首，\n道教尊它为廉贞星君。',
    65378:'开阳身旁还有一颗暗星，\n古人给它取名「辅」。',
    67301:'摇光，又写作瑶光。\n传说破军星君坐镇斗柄末端。',
    46853:'文昌第四星名叫司命，\n一说是《九歌》里的少司命。',
    4427:'这是御者王良手中的马鞭。\n「王良策马，车骑满野。」',
    8886:'在古人眼中，阁道六星\n连成一条横跨银河的长廊。',
    9640:'《晋书》把这颗亮星比作\n统领天兵的大将军。',
    // https://www.mos.org/article/demon-and-wonder-variable-stars
    // https://earthsky.org/constellations/gemini-heres-your-constellation/
    14576:'在珀尔修斯手中，\n美杜莎的一只眼睛仍在明灭。',
    36850:'双子中的卡斯托耳是凡人。\n战死后，他与兄弟在天上重逢。',
    37826:'兄弟战死后，波吕丢刻斯\n恳求宙斯收回自己的不死之身。',
    // https://user.astro.wisc.edu/~dolan/constellations/constellations/Phoenix.html
    // https://user.astro.wisc.edu/~dolan/constellations/constellations/Pavo.html
    2081:'这是凤凰座最亮的星。\n相传火鸟燃尽后，会在余烬中重生。',
    100751:'传说百眼巨人死后，\n赫拉把他的眼睛缀在孔雀尾羽上。',
    30438:'又名南极老人。\n民间的寿星公便是它的化身。',
    39953:'相传共工之子句龙平治水土，\n死后精魂化作天社六星。',
    71683:'古人把南门两星看作\n一道通往天外的门。',
    80763:'古称「大火」。《诗经》里\n「七月流火」说的就是它。',
    81266:'心宿又称商星。相传兄弟二人\n分守参、商，从此天各一方。',
    82514:'在古人的星图里，尾宿九星\n勾出了东方苍龙的长尾。',
    // https://ualr.edu/tv/2022/07/01/july-2022-dodge-the-sting-and-enjoy-some-summer-bling/
    85927:'传说地母盖亚派巨蝎追猎俄里翁，\n尾针就在这里。'
  };
  // Test the label rectangle against a line's bounds, then its normal.
  function crossesLabel([a,b],x,y,w,h){
    if(Math.max(a.x,b.x)<x-w||Math.min(a.x,b.x)>x+w||
       Math.max(a.y,b.y)<y-h||Math.min(a.y,b.y)>y+h)return false;
    const dx=b.x-a.x,dy=b.y-a.y;
    return Math.abs((x-a.x)*dy-(y-a.y)*dx)<=w*Math.abs(dy)+h*Math.abs(dx);
  }
  function showStar(n){
    const {star,c}=n,note=starNotes[star.hip];
    const caption=element('span',c.latin+' · '+c.region.name);
    hint.replaceChildren(element('strong',star.name),' ',caption);
    const people=inviteNames(n);
    if(n.pending||people){
      hint.append(element('p',[n.pending?'已邀请，待写':'',people].filter(Boolean).join(' · '),'sky-invited'));
    }
    if(note)hint.append(element('p',note));
    hint.hidden=false;

    // Anchor to the star, not to the moving cursor. Measure only when the
    // target changes. Prefer a clear patch near it, inside the sky mask.
    const rx=hint.offsetWidth/2,ry=hint.offsetHeight/2;
    const {y:cy,h}=view.rect;
    const left=rx+12,right=width-left;
    const top=Math.max(46,cy-h/2)+ry,bottom=Math.max(top,cy+h/2-ry);
    const dx=rx+24,dy=ry+21;
    const bounds=plane.getBoundingClientRect();
    const uiRects=[ui.querySelector('.atlas-story'),compass].map(el=>el.getBoundingClientRect());
    const positions=[[dx,-ry],[-dx,-ry],[dx,ry],[-dx,ry],[0,-dy],[0,dy],[dx,0],[-dx,0],
      [rx,-dy],[-rx,-dy],[rx,dy],[-rx,dy],[0,-dy-32],[0,dy+32]];
    let best=Infinity,u,v;
    for(const [ox,oy] of positions){
      const x=clamp(n.x+ox,left,right),y=clamp(n.y+oy,top,bottom);
      let score=Math.round(Math.abs(x-n.x-ox)+Math.abs(y-n.y-oy))+Math.max(0,Math.abs(oy)-dy);
      if(Math.abs(n.x-x)<rx+19&&Math.abs(n.y-y)<ry+19)score+=10000;
      for(const box of uiRects){
        if(x+rx+8>box.left-bounds.left&&x-rx-8<box.right-bounds.left&&
           y+ry+8>box.top-bounds.top&&y-ry-8<box.bottom-bounds.top)score+=1000;
      }
      for(const s of nodes){
        if(s.visible&&Math.abs(s.x-x)<rx+8&&Math.abs(s.y-y)<ry+8)score+=s.lit?260:110;
      }
      if(score>=best)continue;
      for(const group of groups){
        if(group.segments?.some(line=>crossesLabel(line,x,y,rx+5,ry+5)))score+=group===c?75:20;
      }
      if(score>=best)continue;
      u=x;v=y;best=score;
      if(!score)break;
    }
    hint.style.left=u+'px';hint.style.top=v+'px';
  }
  // A single name sits outside the figure whenever there is room. At high
  // zoom a line may span the whole screen, so fall back to the pointer.
  function showName(c,p,n){
    hint.classList.toggle('star-hint',!!n);
    hint.lang=n?'zh-CN':'en';
    if(n){showStar(n);return}
    const visible=c.nodes.filter(n=>n.visible);
    if(!visible.length&&!p){hint.hidden=true;return}
    hint.textContent=c.latin+'　·　'+c.region.name;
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
  // Draw the same catalogue before, during and after the approach. The
  // transparent buttons above it provide keyboard and pointer targets only.
  function paintStar(n,far,reveal){
    const {x,y,center,lit}=n,bright=n.c===highlight;
    const factor=n===hover?1.38:1;
    const radius=factor*(lit?(far?4.2:5.5):center?3:far?n.radius*.54:n.radius);
    const r=.76+(radius-.76)*reveal;
    const opacity=n.pending ? .74:lit?1:bright ? .92:highlight ? .41:center ? .77:.62;
    if(lit||center||bright){
      const extent=r*(n.pending?6.3:lit?7.7:3.5);
      const glow=ctx.createRadialGradient(x,y,0,x,y,extent);
      glow.addColorStop(0,lit?'#fff9d9':'#fff9e963');
      glow.addColorStop(.15,lit?'#ffe596c7':'#fff9e92b');
      glow.addColorStop(.35,lit?'#ffe5a14d':'#fff9ec0c');
      glow.addColorStop(.63,lit?'#ffe5a114':'#fff9ec03');
      glow.addColorStop(1,'#ffe5a100');
      ctx.globalAlpha=opacity*reveal;
      ctx.fillStyle=glow;
      ctx.fillRect(x-extent,y-extent,extent*2,extent*2);
    }
    ctx.globalAlpha=.27+(opacity-.27)*reveal;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(far||lit||center){
      ctx.fillStyle=lit?'#fff8d6':'#eeede5';ctx.fill();
    }else{
      ctx.globalAlpha=1;
      ctx.fillStyle='#111110';ctx.fill();
      ctx.globalAlpha=opacity;
      ctx.strokeStyle=bright?'#fff3d5':'#e0ded4';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#bcb9ad';ctx.fillRect(x-.65,y-.65,1.3,1.3);
    }
    ctx.globalAlpha=1;
  }
  function draw(){
    if(atlas.hidden||!view||!camera||book)return;
    // The observer advances through the near disk toward a more distant
    // shell. Preserve the same rays, centre and projection on both sides.
    const m=lens.matrix(camera.q),scale=view.unit*camera.z/(1+.92*(1-distance));
    const reveal=smooth((distance-.36)/.59);
    const lines=smooth((distance-.57)/.42);
    const far=camera.z<2.15;
    const positioning=stage==='space'&&!traveling&&!animation&&!looking&&!plane.classList.contains('moving');
    points.classList.toggle('motion',!positioning);
    points.classList.toggle('far',far);
    ctx.clearRect(0,0,width,height);
    background(m,scale);
    for(const n of nodes){
      const p=lens.project(m,n.v);
      n.x=p?view.cx+p[0]*scale:Infinity;
      n.y=p?view.cy+p[1]*scale:Infinity;
      n.visible=n.x>=0&&n.x<=width&&n.y>=0&&n.y<=height;
      if(!positioning)continue;
      n.el.hidden=!n.visible;
      if(n.visible){
        n.el.style.left=n.x+'px';n.el.style.top=n.y+'px';
      }
    }
    ctx.globalAlpha=lines;
    if(lines>0)for(const c of groups){
      const emphasized=highlight===c;
      c.segments=c.lines.filter(([a,b])=>Number.isFinite(a.x)&&Number.isFinite(b.x)&&
        (a.visible||b.visible||Math.hypot(a.x-b.x,a.y-b.y)<=scale*2));
      for(const [a,b] of c.segments){
        const lit=(a.entries.length||a.center)&&(b.entries.length||b.center);
        ctx.strokeStyle=lit?'#efd18e9c':emphasized?'#fff0cbb3':highlight?'#dddcd236':far?'#e4e2d962':'#e4e2d956';
        ctx.lineWidth=lit||emphasized?1.15:1;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
    for(const n of nodes)if(n.visible&&!n.lit)paintStar(n,far,reveal);
    for(const n of nodes)if(n.visible&&n.lit)paintStar(n,far,reveal);
    if(traveling||stage!=='space')return;
    const label=Number(camera.z.toFixed(1))+'×';
    if($('sky-reset').textContent!==label)$('sky-reset').textContent=label;
    $('sky-minus').disabled=false;
    $('sky-plus').disabled=target.z>=56;
    const backText=focused||target.z>1.001?'回到全景':'返回银河';
    const bearing=clamp(m[8],-1,1);
    needle.style.left=(50-bearing*47)+'%';
    compass.firstElementChild.toggleAttribute('data-facing',bearing>.12);
    compass.lastElementChild.toggleAttribute('data-facing',bearing<-.12);
    if($('sky-home').textContent!==backText)$('sky-home').textContent=backText;
  }

  function destination(c){
    return lens.locate(view,c.nodes.map(n=>n.v));
  }
  function mark(c,n=null,p=null){
    if(highlight===c&&n===hover)return;
    hover=n;
    if(highlight!==c){
      highlight=c;
      plane.classList.toggle('over-figure',!!c);
      for(const group of groups){
        group.jump.classList.toggle('preview',group===c);
      }
    }
    if(c)showName(c,p,n);else hint.hidden=true;
    draw();
  }
  function clearHover(){mark(null)}
  let flying=false,gliding=false,lastInput=0;
  function animate(next,duration,fly=false,continuous=false){
    clearHover();target=next;
    // Coalesce wheel events without cancelling the next frame when a new
    // input arrives before v-sync.
    continuous=continuous&&!reduced.matches;
    if(continuous){
      lastInput=performance.now();
      if(animation&&gliding)return;
    }
    gliding=continuous;
    cancelAnimationFrame(animation);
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
    let previous=start;
    function tick(now){
      const t=clamp((now-(continuous?lastInput:start))/duration,0,1);
      if(continuous){
        const f=1-Math.exp(-clamp(now-previous,0,65)/48);
        camera=t===1?target:lens.interpolate(camera,target,f);
        previous=now;
      }else{
        const f=fly?t*t*(3-2*t):1-(1-t)**3;
        camera=t===1?next:lens.interpolate(from,next,f,fly);
      }
      animation=t<1?requestAnimationFrame(tick):0;
      if(t===1)flying=false;
      draw();
      if(t===1&&pointer&&!contacts.size)track(pointer);
    }
    animation=requestAnimationFrame(tick);
  }
  function setFocus(c){
    focused=c;
    $('sky-info').setAttribute('aria-label',c?c.latin+' 的故事':'星图说明与来源');
    for(const group of groups){
      if(group===focused)group.jump.setAttribute('aria-current','true');
      else group.jump.removeAttribute('aria-current');
    }
  }
  function locate(c){
    if(traveling||stage!=='space')return;
    stopLook();menu(false);pointer=null;guard(115);
    setFocus(c);replace();
    animate(c?destination(c):view.home,680,true);
  }
  function reset(){if(stage==='space')locate(null)}
  function manual(){
    if(focused){setFocus(null);replace()}
    if(flying){
      cancelAnimationFrame(animation);animation=0;flying=false;target=camera;
    }
  }
  function zoom(factor,x=view.rect.x,y=view.rect.y,dx=0,dy=0,instant=false){
    stopLook();manual();
    const current=instant?camera:target;
    const z=clamp(current.z*factor,1,56);
    animate(lens.move(view,current,z,x,y,dx,dy),instant?0:260,false,!instant);
  }
  $('sky-home').onclick=back;
  $('sky-reset').onclick=reset;
  $('sky-plus').onclick=()=>zoom(1.4);
  $('sky-minus').onclick=()=>target.z<=1?back():zoom(1/1.4);
  $('star-enter').onclick=()=>depth(true);
  let press=null;
  universe.addEventListener('pointermove',e=>{
    if(e.pointerType!=='touch')galaxies.point(e.offsetX,e.offsetY);
  });
  universe.addEventListener('pointerleave',galaxies.leave);
  window.addEventListener('blur',galaxies.leave);
  universe.addEventListener('pointerdown',e=>{
    if(traveling||e.button!==0||press)return;
    press={id:e.pointerId,x:e.clientX,y:e.clientY};
    universe.setPointerCapture(e.pointerId);
  });
  universe.addEventListener('pointercancel',()=>{press=null;galaxies.leave()});
  universe.addEventListener('pointerup',e=>{
    if(!press||e.pointerId!==press.id)return;
    const {x,y}=press;press=null;
    const dx=e.clientX-x,dy=e.clientY-y;
    if(!traveling&&(Math.hypot(dx,dy)<9||dy< -30))depth(true);
  });
  let wheelAt=0,blocked=false;
  function wheel(e){
    if(atlas.hidden||exitFade||book||dialog.open||document.querySelector('dialog[open]'))return;
    if(e.target.closest('#sky-locations.open')||e.ctrlKey&&stage!=='space')return;
    const dx=e.shiftKey?e.deltaY:e.deltaX;
    const horizontal=Math.abs(dx)>Math.abs(e.deltaY)*1.15||e.shiftKey;
    if(horizontal&&stage==='galaxy')return;
    e.preventDefault();
    const now=performance.now(),continuing=now-wheelAt<145;
    wheelAt=now;
    if(!continuing)blocked=false;
    if(locked()||blocked)return;
    if(horizontal){
      if(Math.abs(dx)>.1)zoom(1,view.cx,view.cy,-dx*(e.deltaMode?18:1),0);
      return;
    }
    if(Math.abs(e.deltaY)<.1)return;
    const inward=e.deltaY<0;
    if(stage==='galaxy'){
      if(inward){blocked=true;depth(true)}
      return;
    }
    if(!inward&&target.z<=1.001){
      // Ignore the tail of a trackpad pinch at minimum zoom.
      if(!continuing&&!e.ctrlKey){blocked=true;back()}
      return;
    }
    const box=atlas.getBoundingClientRect();
    const rate=e.ctrlKey ? .009 : e.deltaMode ? .036 : .0022;
    zoom(Math.exp(clamp(-e.deltaY*rate,-.45,.45)),e.clientX-box.left,e.clientY-box.top);
  }
  document.addEventListener('wheel',wheel,{passive:false});
  document.addEventListener('keydown',e=>{
    if(atlas.hidden||exitFade||book||traveling||e.ctrlKey||e.metaKey||e.altKey||
        e.defaultPrevented||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      if(places.classList.contains('open'))menu(false);else back();
    }else if(e.key==='0')reset();
    else if(stage==='galaxy'){
      if(e.key==='ArrowUp')depth(true);
      else if(e.key==='ArrowDown')back();
      else return;
    }else{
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
  // Steering is strongest near the edge. A turn decelerates when the
  // pointer settles; lingering at the rim keeps looking around the sphere.
  let looking=0,lastLook=0,swayX=0,swayY=0,edgeX=0,edgeY=0;
  function stopLook(){
    cancelAnimationFrame(looking);looking=0;
    swayX=swayY=edgeX=edgeY=0;
  }
  function lookFrame(now){
    looking=0;
    if(!pointer||contacts.size||traveling||animation||book||dialog.open||
        document.hidden||stage!=='space'||reduced.matches){
      stopLook();draw();return;
    }
    const dt=clamp((now-lastLook)*.001,.001,.05);
    lastLook=now;
    const k=1-Math.exp(-dt*12);
    const x=swayX*k+edgeX*dt,y=swayY*k+edgeY*dt;
    swayX*=1-k;swayY*=1-k;
    camera=target=lens.turn(camera,x,y);
    if(Math.abs(swayX)+Math.abs(swayY)>.00045||edgeX||edgeY)looking=requestAnimationFrame(lookFrame);
    draw();
    if(!looking)track(pointer);
  }
  function steer(p,prev){
    if(reduced.matches||focused||animation||places.classList.contains('open')){
      if(!animation)track(p);
      return;
    }
    const u=p.x/width*2-1,v=p.y/height*2-1;
    const rim=a=>Math.sign(a)*clamp((Math.abs(a)-.74)/.26,0,1)**1.6;
    edgeX=rim(u)*1.36/camera.z;
    edgeY=rim(v)*.94/camera.z;
    const step=prev?Math.hypot(p.x-prev.x,p.y-prev.y):0;
    // A star under a slow pointer must stay still long enough to click.
    if((!looking||step<12||nearby(p,7).length)&&figureAt(p)){
      if(looking){stopLook();draw()}
      track(p);return;
    }
    const drift=(a,delta)=>Math.sign(a)*Math.max(0,Math.abs(a)-.1)*Math.min(.75,Math.max(0,Math.sign(a)*delta)*.0035);
    if(prev){
      // Let go of momentum when returning to the middle.
      if(u*(p.x-prev.x)<0)swayX*=Math.exp(-Math.abs(p.x-prev.x)/40);
      if(v*(p.y-prev.y)<0)swayY*=Math.exp(-Math.abs(p.y-prev.y)/40);
      swayX=clamp(swayX+drift(u,p.x-prev.x)/camera.z,-.46,.46);
      swayY=clamp(swayY+drift(v,p.y-prev.y)/camera.z,-.29,.29);
    }else{
      swayX+=.24*u/camera.z;swayY+=.16*v/camera.z;
    }
    if(!looking&&(Math.abs(swayX)+Math.abs(swayY)>.00045||edgeX||edgeY)){
      clearHover();lastLook=performance.now();
      looking=requestAnimationFrame(lookFrame);
    }else if(!looking)track(p);
  }
  let dragged=false,down,velocity,moveAt;
  plane.onpointerleave=()=>{
    pointer=null;
    if(looking){stopLook();draw()}
    clearHover();
  };
  plane.onpointerdown=e=>{
    if(e.button!==0||contacts.size>1||traveling)return;
    menu(false);stopLook();
    const p=point(e);
    if(!contacts.size){
      down=p;dragged=false;pointer=null;
      cancelAnimationFrame(animation);animation=0;flying=false;target=camera;
      draw();
    }else dragged=true;
    moveAt=performance.now();velocity=null;
    contacts.set(e.pointerId,p);
    plane.setPointerCapture(e.pointerId);
    clearHover();
  };
  plane.onpointermove=e=>{
    if(!contacts.has(e.pointerId)){
      if(!contacts.size&&e.pointerType==='mouse'&&!traveling){
        const prev=pointer;
        pointer=point(e);steer(pointer,prev);
      }
      return;
    }
    const p=point(e);
    if(!dragged&&Math.hypot(down.x-p.x,down.y-p.y)<5)return;
    dragged=true;plane.classList.add('moving');
    const a=gesture();contacts.set(e.pointerId,p);
    const b=gesture(),now=performance.now();
    const dx=b.x-a.x,dy=b.y-a.y;
    if(contacts.size===1){
      const dt=Math.max(8,now-moveAt);
      velocity={x:(velocity?.x||0)*.58+.42*dx/dt,y:(velocity?.y||0)*.58+.42*dy/dt};
    }else velocity=null;
    moveAt=now;
    zoom(a.r>1?b.r/a.r:1,a.x,a.y,dx,dy,true);
  };
  function up(e){
    if(!contacts.delete(e.pointerId))return;
    if(contacts.size)return;
    plane.classList.remove('moving');
    if(dragged&&velocity&&e.type==='pointerup'&&!reduced.matches&&performance.now()-moveAt<75){
      const speed=Math.hypot(velocity.x,velocity.y);
      if(speed>.12){
        const coast=Math.min(88,Math.min(width,height)*.23/speed);
        const next=lens.move(view,camera,camera.z,view.cx,view.cy,velocity.x*coast,velocity.y*coast);
        animate(next,305);return;
      }
    }
    if(dragged&&!redraw)redraw=requestAnimationFrame(()=>{redraw=0;draw()});
    if(dragged||flying||traveling||e.type!=='pointerup')return;
    const p=point(e),far=!focused&&camera.z<2.15;
    const close=nearby(p,far&&e.pointerType!=='touch'?10:19);
    const dist=n=>Math.hypot(n.x-p.x,n.y-p.y);
    if(close.length>1&&dist(close[1])-dist(close[0])<6&&!close[0].lit){
      if(far){locate(close[0].c);return}
      panel('选择星星',...close.map(n=>button(n.el.getAttribute('aria-label'),'sky-row',()=>choose(n))));
    }else if(close.length){
      if(far&&!close[0].lit)locate(close[0].c);else diveTo(close[0]);
    }
    else {
      const group=figureAt(p);
      if(group)locate(group);
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])plane.addEventListener(event,up);
  new ResizeObserver(resize).observe(atlas);

  function panel(title,...parts){
    pointer=null;stopLook();clearHover();draw();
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
    if(open&&looking){stopLook();draw()}
    places.classList.toggle('open',open);
    $('sky-list').setAttribute('aria-expanded',String(open));
  }
  smallMenu.onchange=()=>menu(false);
  $('sky-list').onclick=()=>menu(!places.classList.contains('open'));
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
      element('p','穿过银河，你就在星空中央。初始视野左侧是朋友，右侧是家人。移动鼠标或拖动环顾，滚轮或双指缩放。点倍率回正，缩到最远后再向下滚动可返回银河。'),
      element('p','靠近后，点白星读星座故事，点空心星共建回忆。用放大镜查找两边的星座。'),
      ...(account.user?[element('p','淡金色的星已发出邀请，写下第一个片段后就会更亮。点「已点亮」查看列表。')]:[]),credits);
  }
  function search(){
    menu(false);
    const input=element('input'),results=element('div',undefined,'sky-results');
    input.type='search';input.placeholder='中文名、拉丁名或星座缩写';
    input.setAttribute('aria-label','查找星座');
    const showResults=()=>{
      const q=input.value.trim().toLowerCase();
      const rows=[];
      for(const g of chapters){
        for(const c of g.groups){
          if(![c.name,c.latin,c.id,g.name].some(s=>s.toLowerCase().includes(q)))continue;
          const row=button(c.latin,'sky-row',()=>{
            dialog.close();locate(c);
          });
          row.append(element('span',g.name));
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
  const starName=n=>n.c.latin+' · '+n.star.name;
  function addField(form,id,name,input){
    const label=element('label',name);label.htmlFor=input.id=id;
    form.append(label,input);
  }
  const api='https://shanwai-content.shanwai-journal.workers.dev/v1/stars/';
  const site='https://yunfeili7.github.io';
  const sessionKey='shanwai.stars.session',pendingKey='shanwai.stars.login';
  const bytes64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const random=()=>bytes64(crypto.getRandomValues(new Uint8Array(32)));
  const cached=new Map();
  let session='',expiry,signingIn,loginError='',generation=0;
  const account={user:null,owner:false,login,logout,photo,noteFor,editNote,
    async save(data,images){
      const photos=[];
      for(const image of images){
        if(typeof image==='string')photos.push(image);
        else photos.push((await call('upload/'+data.star,image)).id);
      }
      await change('save',{...data,photos});
    },
    remove:({id,star})=>change('delete',{id,star}),
    revoke:({star,userId})=>change('revoke',{star,userId})
  };
  // A nickname belongs to a pair of GitHub IDs on this browser. Keep it off
  // the grant, entry and account objects that cross the network boundary.
  const notePrefix='shanwai.stars.note.',noteLimit=32;
  function noteKey(id){
    const owner=account.user?.id;
    if(account.owner&&Number.isSafeInteger(owner)&&owner>0&&Number.isSafeInteger(id)&&id>0){
      return notePrefix+owner+'.'+id;
    }
  }
  function noteFor(id){
    const key=noteKey(id);
    if(!key)return '';
    try{return (localStorage.getItem(key)||'').slice(0,noteLimit).trim()}
    catch{return ''}
  }
  function inviteNames(n,compact=true){
    if(!account.owner||!n.invites.length)return '';
    const people=compact?n.invites.slice(0,2):n.invites;
    const names=people.map(g=>noteFor(g.userId)||'@'+g.author);
    return names.join('、')+(people.length<n.invites.length?' 等 '+n.invites.length+' 人':'');
  }
  function refreshNotes(){
    labels();
    book?.refreshNotes();
    if(hover)showStar(hover);
  }
  window.addEventListener('storage',e=>{
    if(account.owner&&!atlas.hidden&&status==='ready'&&
       (e.key===null||e.key.startsWith(notePrefix+account.user.id+'.')))refreshNotes();
  });
  function noteForm(grant,closeOnSave){
    const id=grant.userId,key=noteKey(id);
    const form=element('form',undefined,'sky-note'),input=element('input');
    form.autocomplete=input.autocomplete='off';
    input.spellcheck=false;input.maxLength=noteLimit;input.value=noteFor(id);
    input.placeholder='怎么称呼这位朋友？';
    addField(form,'sky-note','给 @'+grant.author+' 的本地备注',input);
    const tip=element('p','只保存在当前浏览器，同一账号的所有星位共用。对方看不到。','sky-fine');
    const feedback=element('div',undefined,'sky-fine');
    feedback.setAttribute('role','status');
    const actions=element('div',undefined,'sky-actions');
    const save=element('button','保存备注');save.type='submit';
    const clear=button('清除备注','',()=>store(''));
    clear.hidden=!input.value;
    input.oninput=()=>{feedback.textContent=''};
    function store(value){
      if(!key||key!==noteKey(id)||!form.isConnected)return;
      try{
        if(value)localStorage.setItem(key,value);
        else localStorage.removeItem(key);
      }catch{
        feedback.textContent='未能更改备注，请允许此浏览器保存网站数据。';
        return;
      }
      input.value=value;clear.hidden=!value;
      refreshNotes();
      if(closeOnSave)dialog.close();
      else feedback.textContent=value?'备注已保存在此浏览器。':'本地备注已清除。';
    }
    form.onsubmit=e=>{e.preventDefault();store(input.value.trim())};
    actions.append(clear,save);
    form.append(tip,actions,feedback);
    return form;
  }
  function editNote(grant){
    if(!account.owner||!book?.node.invites.includes(grant))return;
    const form=noteForm(grant,true);
    panel('本地备注',form);
    form.querySelector('input').focus();
  }
  function clearPhotos(){
    generation++;
    for(const pending of cached.values())pending.then(URL.revokeObjectURL,()=>{});
    cached.clear();
    const viewer=$('viewer');
    if(viewer?.dataset.stars){
      viewer.close();viewer.replaceChildren();delete viewer.dataset.stars;
      viewer.onkeydown=viewer.ontouchstart=viewer.ontouchend=viewer.onclick=null;
    }
  }
  function photo(id){
    if(!/^[0-9a-f-]{36}$/.test(id))return Promise.reject(Error('照片无效'));
    if(!cached.has(id)){
      const version=generation;
      const pending=call('photo/'+id).then(blob=>{
        if(version!==generation)throw Error('页面已经关闭');
        return URL.createObjectURL(blob);
      });
      cached.set(id,pending);
      pending.catch(()=>{if(cached.get(id)===pending)cached.delete(id)});
    }
    return cached.get(id);
  }
  async function expandPhoto(record,index){
    const version=generation;
    try{
      const photos=await Promise.all(record.photos.map(id=>id.startsWith('blob:')?id:photo(id)));
      if(version!==generation||!book)return;
      const viewer=$('viewer');
      viewer.dataset.stars='1';
      viewer.addEventListener('close',()=>{
        if(viewer.dataset.stars&&!viewer.open){
          viewer.replaceChildren();delete viewer.dataset.stars;
          viewer.onkeydown=viewer.ontouchstart=viewer.ontouchend=viewer.onclick=null;
        }
      },{once:true});
      openPhoto({title:record.title,photos},index);
    }catch{
      if(version===generation&&book)panel('照片暂时无法打开',element('p','请刷新后再试。'));
    }
  }
  function forget(){
    session='';clearTimeout(expiry);
    try{sessionStorage.removeItem(sessionKey)}catch{}
    account.user=null;account.owner=false;
    clearPhotos();
    if(points.childElementCount)update([]);
  }
  function signedOut(){
    forget();
    closeBook();
    if(dialog.open)dialog.close();
    content.replaceChildren();
    if(!atlas.hidden)location.reload();
  }
  // A history snapshot can predate sign-out or the removal of a grant.
  window.addEventListener('pagehide',event=>{
    if(event.persisted&&session){hide();content.replaceChildren()}
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&session)location.reload();
  });
  document.addEventListener('visibilitychange',async()=>{
    if(document.hidden||atlas.hidden||!session||!account.user||status!=='ready')return;
    const token=active,auth=session,current=account.user;
    try{
      const next=await loadAccount();
      if(token!==active||auth!==session)return;
      const permitted=new Set(next.records.filter(r=>r.kind==='invitation').map(r=>r.star));
      if(next.user?.id!==current.id||(!next.owner&&stars.some(n=>n.invites.length&&!permitted.has(n.id)))){
        hide();content.replaceChildren();location.reload();
      }else if(!book&&!dialog.open&&account.user===current){
        // Reuse the permission check on tab return. Never replace a draft
        // or overwrite a newer result from an invitation or edit.
        applyAccount(next);draw();
      }
    }catch{/* Requests still check the live session. Keep unsaved text on network errors. */}
  });
  async function call(path,data){
    const headers={},auth=session,raw=data instanceof Blob;
    if(auth)headers.Authorization='Bearer '+auth;
    if(data)headers['Content-Type']=raw?'image/jpeg':'application/json';
    let response;
    try{
      response=await fetch(api+path,{method:data?'POST':'GET',credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',headers,signal:AbortSignal.timeout(raw?60000:30000),
        body:data?(raw?data:JSON.stringify(data)):undefined});
    }catch{throw Error('暂时无法连接，请检查网络后重试。')}
    if(response.status===401&&auth&&session===auth&&path!=='logout')signedOut();
    if(!response.ok){
      const json=await response.json().catch(()=>({}));
      throw Error(json.error||'操作失败，请稍后重试。');
    }
    if(path.startsWith('photo/'))return response.blob();
    return response.json();
  }
  async function login(){
    if(location.origin!==site){
      location.href=site+'/'+location.hash;
      return;
    }
    const {client,callback}=await call('config');
    const state=random(),verifier=random();
    const challenge=bytes64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
    sessionStorage.setItem(pendingKey,JSON.stringify({state,verifier,from:location.hash,at:Date.now()}));
    const params=new URLSearchParams({client_id:client,redirect_uri:callback,state,code_challenge:challenge,
      code_challenge_method:'S256',allow_signup:'false'});
    location.assign('https://github.com/login/oauth/authorize?'+params);
  }
  async function logout(){
    try{await call('logout',{})}finally{signedOut()}
  }
  function remember(value){
    const remaining=value?.until-Date.now();
    if(!(remaining>0)||!/^[\w-]{43}$/.test(value.session))return;
    session=value.session;
    expiry=setTimeout(signedOut,Math.min(remaining,7200000));
  }
  // Remove the OAuth response before the journal interprets the hash.
  if(location.hash.startsWith('#star-login?')){
    const params=new URLSearchParams(location.hash.split('?')[1]);
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(pendingKey));sessionStorage.removeItem(pendingKey)}catch{}
    const target=/^#home\/stars(?:\/[a-zA-Z]+(?:\/[0-9]+)?)?$/.test(saved?.from)?saved.from:base+'/space';
    history.replaceState(null,'',target);
    forget();
    if(saved&&saved.state===params.get('state')&&params.has('code')&&Date.now()-saved.at<600000){
      signingIn=call('session',{code:params.get('code'),verifier:saved.verifier}).then(({session,ttl})=>{
        const value={session,until:Date.now()+ttl*1000};
        sessionStorage.setItem(sessionKey,JSON.stringify(value));remember(value);
      }).catch(error=>{loginError=error.message});
    }else loginError='登录已取消或已过期，请重新登录。';
  }else{
    try{remember(JSON.parse(sessionStorage.getItem(sessionKey)))}catch{}
  }
  async function loadAccount(){
    if(signingIn)await signingIn;
    if(!session)return {user:null,owner:false,records:[]};
    return call('list');
  }
  function applyAccount({user,owner,records}){
    account.user=user;account.owner=!!user&&owner===true;
    status='ready';update(records);
  }
  async function change(path,data){
    const token=active,current=book;
    await call(path,data);
    if(token!==active)return;
    let next;
    try{next=await loadAccount()}catch{location.reload();return}
    if(token!==active)return;
    applyAccount(next);
    if(current&&book===current)read(current.node);
    else draw();
  }
  function invite(n){
    if(!account.owner)return;
    const form=element('form'),input=element('input');
    input.maxLength=40;input.required=true;input.placeholder='@username';
    input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;
    addField(form,'sky-login','朋友的 GitHub 用户名',input);
    const submit=element('button','核对账号','sky-action'),result=element('div',undefined,'sky-lookup');
    result.setAttribute('aria-live','polite');
    form.append(element('p','仅此星的受邀账号可以看到这里的全部回忆和照片。每个人只能编辑自己的片段。','sky-fine'),submit,result);
    let lookup=0;
    input.oninput=()=>{lookup++;submit.hidden=false;submit.disabled=false;result.replaceChildren()};
    form.onsubmit=async e=>{
      e.preventDefault();
      const name=input.value.trim().replace(/^@/,'');
      if(!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name)){
        result.textContent='请输入有效的 GitHub 用户名。';return;
      }
      const task=++lookup;
      result.textContent='正在核对账号…';submit.disabled=true;
      try{
        const profile=await call('lookup/'+encodeURIComponent(name));
        if(task!==lookup||!form.isConnected)return;
        if(n.invites.some(g=>g.userId===profile.id)){
          result.textContent='这个账号已受邀。';return;
        }
        const allow=button('确认邀请 @'+profile.login,'sky-action',async()=>{
          if(task!==lookup||!form.isConnected)return;
          allow.disabled=input.disabled=true;
          try{
            await change('invite',{star:n.id,login:profile.login,userId:profile.id});
            const grant=n.invites.find(g=>g.userId===profile.id);
            if(account.owner&&book?.node===n&&grant)panel('已授权 @'+profile.login,
              element('p','将链接发给对方。对方用受邀的 GitHub 账号登录后即可查看和共写。','sky-fine'),
              copyLink(n),noteForm(grant,false));
          }catch(error){allow.disabled=input.disabled=false;result.append(element('p',error.message,'sky-fine'))}
        });
        result.replaceChildren(external('@'+profile.login,'https://github.com/'+profile.login),' · '+starName(n),allow);
        submit.hidden=true;
      }catch(error){if(task===lookup)result.textContent=error.message}
      finally{if(task===lookup)submit.disabled=false}
    };
    panel('邀请共写',element('small',starName(n)+'　/　HIP '+n.star.hip),form);
    input.focus();
  }
  function pickStar(){
    const form=element('div'),select=element('select');
    if(!account.user){
      const note=element('p',loginError||'只有站主和受邀的 GitHub 账号可以查看和共写回忆。','sky-fine');
      const sign=button('使用 GitHub 登录','sky-action',async()=>{
        sign.disabled=true;
        try{await login()}catch(error){note.textContent=error.message;sign.disabled=false}
      });
      panel('私人回忆',note,sign);return;
    }
    const list=chapters.flatMap(g=>g.groups);
    const order=focused?[focused,...list.filter(c=>c!==focused)]:list;
    for(const c of order){
      const group=element('optgroup');group.label=c.region.name+' · '+c.latin;
      for(const n of c.nodes.filter(n=>!n.center&&(account.owner||n.invites.length)).sort((a,b)=>a.star.mag-b.star.mag)){
        const state=n.pending?'已邀请，待写':n.lit?'有回忆':'';
        const text=[starName(n)+'　/　HIP '+n.star.hip,state,inviteNames(n)].filter(Boolean).join(' · ');
        group.append(new Option(text,n.id));
      }
      if(group.childElementCount)select.append(group);
    }
    form.append(element('p','当前账号 @'+account.user.login,'sky-fine'));
    const exit=button('退出登录','sky-copy',logout);
    if(!select.options.length){
      panel('私人回忆',form,element('p','这个账号尚未收到邀请。','sky-fine'),exit);return;
    }
    addField(form,'pick-star','选择星位',select);
    const options=element('div');
    select.onchange=()=>{
      const n=stars.find(s=>s.id===select.value);
      const actions=element('div',undefined,'sky-actions');
      actions.append(button('写下片段','',()=>read(n,'write')));
      if(account.owner)actions.append(button('邀请共写','',()=>read(n,'invite')));
      options.replaceChildren(actions,button(n.entries.length?'查看这颗星的回忆':'打开星位页面','sky-copy',()=>read(n)));
    };
    select.onchange();
    panel('共建回忆',form,options,exit);
  }
  function closeBook(focus=false){
    if(!book)return;
    const {node,destroy}=book;
    book=null;
    destroy();clearPhotos();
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
    resetMotion();readAt=performance.now();
    if(location.hash!==url(n))history.pushState({starOrigin:home()},'',url(n));
    $('main').inert=$('header').inert=true;
    document.body.classList.add('reading-star');
    document.title=(n.center?n.c.latin:n.star.name)+' · 山外手记';
    page.hidden=false;
    book=window.StarBook.open({node:n,page,sky,lens,element,button,external,copyLink,
      account,addField,openPhoto:expandPhoto,invite,returnToMap,action});
    if(account.owner&&action==='invite')invite(n);
  }
  document.addEventListener('keydown',e=>{
    if(book&&e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')){
      e.preventDefault();
      if(!book.cancelEdit())returnToMap();
    }
  });
  function index(){
    const lit=stars.filter(n=>n.lit);
    const pending=lit.filter(n=>n.pending),written=lit.filter(n=>!n.pending);
    panel('共同回忆');
    for(const [title,items] of [['已邀请，待写',pending],['已有回忆',written]]){
      if(!items.length)continue;
      content.append(element('small',title+' · '+items.length+' 颗','sky-section'));
      for(const n of items){
        const people=inviteNames(n,false);
        const row=button(undefined,'sky-row sky-memory',()=>read(n));
        const line=element('div',n.pending?people||starName(n):n.entries[0].title);
        if(!n.pending&&people)line.append(element('small',people));
        row.append(line,element('span',n.pending&&!people?'待写':starName(n)));
        content.append(row);
      }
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
  // The optional directory lists both sides in parallel.
  function init(){
    places.replaceChildren();points.replaceChildren();
    for(const g of chapters)places.append(element('span',g.name,'sky-group'));
    for(const c of chapters[0].groups.flatMap((c,i)=>[c,chapters[1].groups[i]])){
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
      n.radius=clamp(12-n.star.mag*1.17,6,12)*.5;
      el.dataset.hip=n.star.hip;
      el.dataset.constellation=n.c.id;
      if(starNotes[n.star.hip])el.setAttribute('aria-description',starNotes[n.star.hip]);
      el.onfocus=()=>{if(el.matches(':focus-visible')&&!animation)mark(n.c,n,n)};
      el.onblur=()=>{if(hover===n)clearHover()};
      points.append(el);n.el=el;
    }
    labels();
  }
  function update(records){
    const data=new Map(),invites=new Map();
    for(const item of records){
      if(item.kind==='invitation'){
        if(!invites.has(item.star))invites.set(item.star,[]);
        invites.get(item.star).push(item);
        continue;
      }
      if(!Array.isArray(item.photos))continue;
      if(!data.has(item.star))data.set(item.star,[]);
      data.get(item.star).push(item);
    }
    for(const n of allNodes){
      n.entries=data.get(n.id)||[];
      n.invites=invites.get(n.id)||[];
      n.pending=!n.center&&!n.entries.length&&n.invites.length>0;
      n.lit=!n.center&&(n.pending||n.entries.length>0);
    }
    hint.replaceChildren();
    if(hover)showStar(hover);
    labels();
  }
  function labels(){
    for(const n of nodes){
      n.el.classList.toggle('lit',n.lit);
      n.el.classList.toggle('pending',n.pending);
      n.el.classList.toggle('center',n.center);
      const state=n.center?'星座故事':n.pending?'已邀请，待写':n.lit?n.entries[0].title:'待点亮';
      n.el.setAttribute('aria-label',[starName(n),state,inviteNames(n)].filter(Boolean).join(' · '));
    }
    for(const c of groups){
      const number=c.nodes.filter(n=>n.lit).length;
      c.badge.textContent=number||'';
    }
    const slots=stars;
    const counter=$('sky-count'),total=slots.filter(n=>n.lit).length;
    counter.replaceChildren();
    if(status==='ready'){
      const pending=slots.filter(n=>n.pending).length;
      const label='已点亮 '+total+' / '+slots.length+' 颗'+(pending?' · '+pending+' 颗待写':'');
      if(!account.user)counter.textContent='私人回忆';
      else counter.append(total?button(label+'  ›','',index):label);
    }else counter.textContent=status==='loading'?'读取回忆中…':'回忆暂时无法读取';
    $('sky-add').disabled=status==='loading';
    $('sky-add').lastChild.textContent=status==='error'?' 重新加载':account.user?' 共建回忆':' 登录共写';
  }
  function stop(){
    exitFade?.cancel();exitFade=null;
    resetMotion();galaxies.stop();
    plane.getAnimations().forEach(a=>a.cancel());
    traveling=false;atlas.classList.remove('in-flight','arriving');atlas.inert=false;
    blocked=false;lockUntil=0;press=null;
  }
  function hide(fade=false){
    active++;
    if(fade&&!atlas.hidden&&!book&&!dialog.open&&!exitFade&&!reduced.matches){
      // Let the existing disk finish in place over the incoming landscape.
      // Re-entering the atlas cancels this fade and its pending teardown.
      resetMotion();galaxies.leave();atlas.inert=true;
      const animation=atlas.animate([{opacity:1},{opacity:0}],
        {duration:560,easing:'cubic-bezier(.4,0,.24,1)',fill:'forwards'});
      exitFade=animation;
      animation.onfinish=()=>{if(exitFade===animation)hide()};
      return;
    }
    closeBook();
    stop();
    atlas.hidden=true;
    if(points.childElementCount)update([]);
    if(dialog.open)dialog.close();
    openPhoto=null;
  }
  async function show({lightbox,constellation,hip,origin}){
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
    const inside=!!group||constellation==='space';
    status='loading';mount(inside,desired,group);
    if(!inside){
      atlas.classList.toggle('arriving',!!origin);
      galaxies.show(0,origin);
    }
    else if(!desired&&group)replace();
    try{
      const next=await loadAccount();
      if(token!==active)return;
      applyAccount(next);
    }catch{
      if(token!==active)return;
      status='error';update([]);
    }
    draw();
    const linked=desired?.nodes.find(n=>n.star.hip===Number(hip));
    if(linked&&url(linked)===location.hash)choose(linked);
    if(loginError){
      const message=loginError;loginError='';
      panel('GitHub 登录',element('p',message,'sky-fine'),button('重新登录','sky-action',pickStar));
    }
  }
  window.StarMap={show,hide,reset};
})();
