(() => {
  'use strict';
  const glyphs={
    back:'M20 12H4m7-7-7 7 7 7',
    link:'M10 14l4-4m-6.5 1-2.4 2.4a4 4 0 0 0 5.6 5.6l3.1-3.1M16.5 13l2.4-2.4A4 4 0 0 0 13.3 5l-3.1 3.1',
    pen:'M4 20l4.7-1 11-11a2.6 2.6 0 0 0-3.7-3.7l-11 11L4 20Zm10-13.7 3.7 3.7',
    picture:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5M15.5 8.5h.01',
    plus:'M12 4v16M4 12h16'
  };
  function icon(name){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');path.setAttribute('d',glyphs[name]);
    svg.append(path);return svg;
  }

  // Draw the actual constellation on the title page, projected independently
  // from the interactive atlas so reading never changes the visitor's camera.
  function chart(canvas,node,lens,sky){
    const ctx=canvas.getContext('2d'),group=node.c;
    function paint(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const dpr=Math.min(devicePixelRatio||1,2.5),mobile=w<680;
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      const x=w*(mobile ? .745 : .715),y=h*(mobile ? .54 : .55);
      const frame={rect:{x,y,w:Math.min(w*.46,710),h:h*(mobile ? .43 : .72)},unit:110,cx:x,cy:y,home:{q:[1,0,0,0]}};
      const camera=lens.locate(frame,group.nodes.map(n=>n.v)),m=lens.matrix(camera.q);
      const unit=frame.unit*camera.z;
      function glow(px,py,r,stops){
        const gradient=ctx.createRadialGradient(px,py,0,px,py,r);
        for(const [at,color] of stops)gradient.addColorStop(at,color);
        ctx.fillStyle=gradient;ctx.fillRect(px-r,py-r,2*r,2*r);
      }
      function dot(px,py,r,color){
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();
      }
      glow(x,y,Math.max(w*.4,h*.97),[[0,'#35342b80'],[.5,'#2e2c2340'],[1,'#24221900']]);
      // Faint grain behind the catalogue keeps the empty space between stars soft.
      let seed=node.star.hip;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      for(let i=0;i<w*h/730;i++){
        const px=random()*w,py=random()*h;
        ctx.globalAlpha=(.15+random()*.35)*(.3+.7*px/w);
        dot(px,py,.2+random()*.55,'#efeadd');
      }
      const project=v=>{
        const p=lens.project(m,v);
        return p?[x+p[0]*unit,y+p[1]*unit]:null;
      };
      const cutoff=Math.min(7.5,5.5+Math.log2(unit/320)*.74);
      for(const v of sky){
        if(v[3]>cutoff)break;
        const p=project(v);
        if(!p||p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue;
        const light=Math.max(.06,Math.min(1,(8-v[3])/5));
        ctx.globalAlpha=(.24+light*.58)*Math.min(1,.28+p[0]/w)*(mobile ? .68 : 1);
        dot(...p,.35+light*.9,'#faf7ea');
      }
      ctx.globalAlpha=1;
      const positions=new Map(group.nodes.map(n=>[n,project(n.v)]));
      ctx.strokeStyle='#efe9d58f';ctx.lineWidth=.85;
      ctx.beginPath();
      for(const [a,b] of group.lines){
        ctx.moveTo(...positions.get(a));ctx.lineTo(...positions.get(b));
      }
      ctx.stroke();
      for(const [n,[px,py]] of positions){
        if(n===node)continue;
        const r=Math.max(1.25,2.8-n.star.mag*.3)*(mobile ? .8 : 1);
        glow(px,py,r*4.8,[[0,'#fffce5a8'],[.4,'#fffae028'],[1,'#fffce500']]);
        dot(px,py,r,'#fffcf2');
      }
      const [px,py]=positions.get(node),r=mobile?3.55:4.65;
      glow(px,py,r*13,[[0,'#fffbcae8'],[.11,'#ffe89992'],[.28,'#ffe89b3b'],[.58,'#ffe9a20f'],[1,'#ffefad00']]);
      glow(px,py,r*2.8,[[0,'#ffffff'],[.32,'#fffde5'],[.54,'#fff2b978'],[1,'#ffe79000']]);
      dot(px,py,r*.82,'#fffff6');
    }
    const observer=new ResizeObserver(paint);
    observer.observe(canvas);
    return ()=>observer.disconnect();
  }

  // Existing records have only text and photos. New records also preserve order.
  function blocksOf(record){
    if(Array.isArray(record.blocks)&&record.blocks.length)return record.blocks;
    const blocks=record.text?[{text:record.text}]:[];
    return blocks.concat(record.photos.map((_,photo)=>({photo})));
  }
  function open({node:n,page,sky,lens,element:el,button,external,copyLink,
    account,addField,openPhoto,invite,returnToMap,action}){
    const {star,c}=n;
    const user=Number.isSafeInteger(account?.user?.id)&&account.user.id>0?account.user:null;
    const owner=!!user&&account.owner===true;
    const allowed=!!user&&!n.center&&(owner||n.invites.some(g=>g.userId===user.id&&g.star===n.id));
    const entries=allowed?n.entries.filter(r=>r.star===n.id):[];
    const invites=allowed?n.invites.filter(g=>g.star===n.id):[];
    const noteRows=[];
    function refreshNotes(){
      for(const {grant,name,edit} of noteRows){
        const value=account.noteFor(grant.userId);
        name.textContent=value;
        name.hidden=!value;
        edit.textContent=value?'修改备注':'添加备注';
        edit.setAttribute('aria-label',edit.textContent+' · @'+grant.author);
      }
    }
    let draft=null,editing=false,priorScroll=0,closed=false;
    const title=n.center?c.latin:star.name;
    const hero=el('header',undefined,'star-hero'),canvas=el('canvas');
    canvas.setAttribute('aria-hidden','true');
    const toolbar=el('div',undefined,'star-toolbar book-width');
    const back=button('返回星图','star-back',()=>{if(!cancelEdit())returnToMap()});
    back.prepend(icon('back'));
    const links=el('div',undefined,'star-tools');
    const share=copyLink(n);
    share.textContent='复制链接';share.prepend(icon('link'));links.append(share);
    const write=button('写下片段','star-start',()=>edit());
    write.prepend(icon('pen'));
    if(allowed)links.append(write);
    toolbar.append(back,links);
    const heading=el('div',undefined,'star-heading book-width');
    const kicker=el('p',undefined,'star-kicker');
    kicker.append(el('span',c.region.name));
    if(!n.center){const latin=el('i',c.latin);latin.lang='en';kicker.append(latin)}
    const h1=el('h1',title);h1.id='star-title';
    const stats=el('div',undefined,'star-stats');
    if(n.center)stats.append(el('span','星座故事'));
    else{
      stats.append(el('span','HIP '+star.hip),el('span',allowed?entries.length+' 个片段':'私人回忆'));
      const count=entries.reduce((total,item)=>total+item.photos.length,0);
      if(count)stats.append(el('span',count+' 张照片'));
    }
    heading.append(kicker,h1,stats);
    hero.append(canvas,toolbar,heading);
    const paper=el('div',undefined,'star-paper book-width');
    const stories=el('div',undefined,'star-stories');
    paper.append(stories);
    page.replaceChildren(hero,paper);page.scrollTop=0;
    const stopChart=chart(canvas,n,lens,sky);

    function renderBlocks(parent,record,preview=false){
      const blocks=blocksOf(record);
      for(let i=0;i<blocks.length;){
        const block=blocks[i++];
        if(typeof block.text==='string'){
          for(const p of block.text.split(/\n{2,}/))if(p.trim())parent.append(el('p',p.trim(),'star-prose'));
          continue;
        }
        const images=[block];
        while(i<blocks.length&&Number.isInteger(blocks[i].photo))images.push(blocks[i++]);
        const strip=el('div',undefined,'star-strip');
        if(images.length>1)strip.classList.add('several');
        if(images.length%2)strip.classList.add('odd');
        for(const {photo:id,caption} of images){
          if(!Number.isInteger(id)||!record.photos[id])continue;
          const figure=el('figure'),img=el('img');
          img.alt=caption||record.title+' · '+(id+1);
          img.loading='lazy';img.referrerPolicy='no-referrer';
          const unavailable=()=>{
            if(closed||!figure.isConnected)return;
            img.hidden=true;figure.classList.add('unavailable');figure.append(el('small','照片暂时无法加载'));
          };
          img.onerror=unavailable;
          const src=record.photos[id];
          if(preview&&src.startsWith('blob:'))img.src=src;
          else account.photo(src).then(url=>{
            if(!closed&&img.isConnected){
              if(typeof url==='string'&&url.startsWith('blob:'))img.src=url;
              else unavailable();
            }
          }).catch(unavailable);
          const expand=button(undefined,'star-expand',()=>openPhoto(record,id));
          expand.append(img);figure.append(expand);
          if(caption)figure.append(el('figcaption',caption));
          strip.append(figure);
        }
        if(strip.childElementCount)parent.append(strip);
      }
    }
    function task(label,cls,operation,notice,question){
      const control=button(label,cls,async()=>{
        if(closed||control.disabled||question&&!confirm(question))return;
        control.disabled=true;notice.textContent='';
        try{await operation()}
        catch(error){if(!closed)notice.textContent=error.message||'操作失败，请稍后重试。'}
        finally{control.disabled=false}
      });
      return control;
    }
    function alertLine(){
      const notice=el('p',undefined,'draft-error');
      notice.setAttribute('role','alert');
      return notice;
    }
    function byline(login){
      return external('@'+login,'https://github.com/'+encodeURIComponent(login));
    }
    function story(record,i){
      const article=el('article',undefined,'star-entry');
      const rail=el('div',undefined,'star-byline');
      const number=el('span',String(i+1).padStart(2,'0'),'star-number');
      number.setAttribute('aria-hidden','true');
      const date=el('time',record.date.replaceAll('-','.'));date.dateTime=record.date;
      rail.append(number,date,byline(record.author));
      const body=el('div',undefined,'star-body');
      body.append(el('h2',record.title));
      renderBlocks(body,record);
      if(record.authorId===user.id){
        const actions=el('div',undefined,'star-own-actions'),notice=alertLine();
        actions.append(button('编辑','star-text-button',()=>edit(false,record)),
          task('删除','star-text-button',()=>account.remove(record),notice,'确定删除《'+record.title+'》？此操作无法撤销。'));
        body.append(actions,notice);
      }
      article.append(rail,body);return article;
    }
    if(n.center){
      const myth=el('article',undefined,'star-myth');
      myth.append(el('p',c.myth),button('返回星图','star-text-button',returnToMap));
      stories.append(myth);
    }else if(!allowed){
      const start=el('div',undefined,'star-blank star-locked'),notice=alertLine();
      start.append(el('h2','这颗星的回忆仅对站主和受邀者开放'));
      if(user){
        start.append(el('p','当前账号 @'+user.login+' 没有这颗星的访问权限。','draft-fine'),
          task('退出登录','book-plain',()=>account.logout(),notice));
      }else{
        start.append(el('p','请使用收到邀请的 GitHub 账号登录。','draft-fine'),
          task('使用 GitHub 登录','book-solid',()=>account.login(),notice));
      }
      start.append(notice);stories.append(start);
    }else{
      entries.forEach((record,i)=>stories.append(story(record,i)));
      if(!entries.length){
        const start=el('div',undefined,'star-blank');
        const create=button('写下第一个片段','book-solid',()=>edit());
        const image=button('插入照片','book-plain',()=>edit(true));image.prepend(icon('picture'));
        start.append(el('h2','这颗星还没有回忆'),create,image);
        stories.append(start);
      }
      const foot=el('footer',undefined,'star-colophon');
      const credits=el('div',undefined,'star-authors'),notice=alertLine();
      credits.append(el('span','当前账号 @'+user.login),task('退出登录','star-text-button',()=>account.logout(),notice));
      const manage=el('div',undefined,'star-manage');
      if(owner){
        const inviteButton=button('邀请共写','star-text-button',()=>invite(n));
        inviteButton.prepend(icon('plus'));manage.append(inviteButton);
      }
      if(entries.length)manage.append(button('写下片段','book-solid',()=>edit()));
      foot.append(credits,manage);stories.append(foot);
      if(owner&&invites.length){
        const grants=el('div',undefined,'star-grants');
        grants.append(el('span','受邀共写'));
        const authors=new Set(entries.map(r=>r.authorId));
        for(const grant of invites){
          const row=el('div'),person=el('div',undefined,'star-person'),name=el('bdi');
          person.append(name,byline(grant.author));
          const state=el('small',authors.has(grant.userId)?'已写片段':'还没写');
          const edit=button(undefined,'star-text-button',()=>account.editNote(grant));
          noteRows.push({grant,name,edit});
          const revoke=task('撤销','star-text-button',()=>account.revoke(grant),notice,
            '撤销 @'+grant.author+' 对这颗星的访问权限？此账号将无法继续查看或写入。');
          revoke.setAttribute('aria-label','撤销 @'+grant.author+' 的访问权限');
          row.append(person,state,edit,revoke);
          grants.append(row);
        }
        refreshNotes();
        if(entries.length)stories.append(grants);
        else stories.prepend(grants);
      }
      stories.append(notice,el('p','仅站主和这颗星的受邀者可见。每个人只能修改自己的片段。','draft-fine'));
    }
    function cancelEdit(){
      if(!editing)return false;
      if(draft.busy())return true;
      editing=false;
      draft.form.hidden=true;
      stories.hidden=false;write.hidden=false;
      hero.classList.remove('compact');
      back.lastChild.textContent='返回星图';
      page.scrollTop=priorScroll;write.focus({preventScroll:true});
      return true;
    }
    function edit(pick=false,record=null){
      if(!allowed||editing||record&&record.authorId!==user.id)return;
      if(draft&&draft.id!==record?.id){
        if(draft.changed()&&!confirm('切换片段会丢弃尚未保存的修改。继续吗？'))return;
        draft.photos.destroy();draft.form.remove();draft=null;
      }
      priorScroll=page.scrollTop;editing=true;stories.hidden=true;write.hidden=true;
      back.lastChild.textContent='返回回忆';
      hero.classList.add('compact');
      if(!draft){draft=compose(record);paper.append(draft.form)}
      draft.form.hidden=false;page.scrollTop=0;
      if(pick)draft.photos.pick();
      else draft.title.focus({preventScroll:true});
    }
    function compose(record){
      const form=el('form',undefined,'star-composer');
      form.autocomplete='off';
      const editArea=el('div',undefined,'draft-write'),proof=el('section',undefined,'draft-proof');
      editArea.append(el('p','署名 @'+user.login+'　·　仅这颗星的成员可见','star-signature'));
      const title=el('input');
      title.type='text';title.maxLength=160;title.placeholder='给这段回忆起个名字';title.required=true;
      title.value=record?.title||'';
      addField(editArea,'memory-title','标题',title);
      const text=el('textarea');
      text.rows=7;text.placeholder='我还记得那天……';
      const tools=el('div',undefined,'draft-tools');
      const label=el('label','正文');label.htmlFor=text.id='memory-text';
      const pick=button('插入照片','star-text-button',()=>photos.pick());
      pick.prepend(icon('picture'));
      tools.append(label,pick);
      const error=alertLine();
      const tips=el('p','可在光标处粘贴或拖入照片，最多 12 张。删除照片标记即可移除该图。','draft-fine');
      const previewTitle=el('h2'),previewBody=el('div',undefined,'draft-body');
      const initial=record?blocksOf(record).map(block=>typeof block.text==='string'?block:
        {id:record.photos[block.photo],caption:block.caption}):[];
      let saving=false;
      const labelSend=record?'保存修改':'发布片段';
      const send=el('button',labelSend,'book-solid');send.type='submit';
      const cancel=button('返回回忆','book-plain',cancelEdit);
      const controls=el('div',undefined,'draft-buttons');
      controls.append(cancel,send);
      editArea.append(tools,text,tips,error,controls);
      proof.append(el('div','图文预览','draft-label'),previewTitle,previewBody);
      form.append(editArea,proof);
      const photos=window.StarPhotos.create({
        textarea:text,initial,onChange:refresh,onError:message=>{error.textContent=message},
        onBusy:busy=>{
          send.disabled=pick.disabled=busy||saving;
          send.textContent=busy?'处理照片中…':labelSend;
        }
      });
      const original=text.value;
      function assemble(){
        const blocks=[],images=[],sources=[];
        for(const block of photos.blocks()){
          if(!block.src){blocks.push({text:block.text});continue}
          const photo=images.push(block.value)-1;
          sources.push(block.src);
          blocks.push(block.caption?{photo,caption:block.caption}:{photo});
        }
        return {blocks,images,sources};
      }
      function refresh(){
        error.textContent='';title.setCustomValidity('');
        previewTitle.textContent=title.value.trim()||'未命名的片段';
        const {blocks,sources}=assemble();
        previewBody.replaceChildren();
        renderBlocks(previewBody,{title:previewTitle.textContent,photos:sources,blocks},true);
        if(!blocks.length)previewBody.append(el('p','写下文字或插入一张照片。','draft-fine'));
      }
      title.oninput=refresh;
      refresh();
      form.onsubmit=async e=>{
        e.preventDefault();
        if(saving||photos.busy()||closed||!editing)return;
        const name=title.value.trim();
        if(!name){title.setCustomValidity('请填写标题');title.reportValidity();return}
        const {blocks,images}=assemble();
        if(!blocks.length){
          error.textContent='请写一点文字，或插入一张照片。';text.focus();return;
        }
        if(images.length>12){error.textContent='每个片段最多添加 12 张照片。';return}
        error.textContent='';
        const data={star:n.id,title:name,blocks};
        if(record)data.id=record.id;
        saving=true;
        back.disabled=cancel.disabled=title.disabled=text.disabled=pick.disabled=send.disabled=true;
        send.textContent='正在保存…';
        try{await account.save(data,images)}
        catch(reason){
          if(!closed)error.textContent=reason.message||'暂时无法保存，请重试。';
        }finally{
          saving=false;
          back.disabled=cancel.disabled=title.disabled=text.disabled=pick.disabled=send.disabled=false;
          send.textContent=labelSend;
        }
      };
      const changed=()=>title.value!==(record?.title||'')||text.value!==original;
      return {id:record?.id,form,photos,title,changed,busy:()=>saving||photos.busy()};
    }
    page.focus({preventScroll:true});
    if(action==='write'&&allowed)edit();
    const hasDraft=()=>editing||!!draft&&draft.changed();
    return {node:n,cancelEdit,hasDraft,refreshNotes,destroy(){closed=true;stopChart();draft?.photos.destroy()}};
  }
  window.StarBook={open};
})();
