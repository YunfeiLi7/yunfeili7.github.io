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
    issueLink,newIssue,addField,openPhoto,invite,returnToMap,action}){
    const {star,c,entries,invites}=n;
    let draft=null,editing=false,priorScroll=0;
    const title=n.center?c.name:star.name;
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
    if(!n.center)links.append(write);
    toolbar.append(back,links);
    const heading=el('div',undefined,'star-heading book-width');
    const kicker=el('p',undefined,'star-kicker');
    kicker.append(el('span',c.region.name+(n.center?'':' · '+c.name)));
    const latin=el('i',c.latin);latin.lang='en';kicker.append(latin);
    const h1=el('h1',title);h1.id='star-title';
    const stats=el('div',undefined,'star-stats');
    if(n.center)stats.append(el('span','星座故事'));
    else{
      stats.append(el('span','HIP '+star.hip),el('span',entries.length+' 个片段'));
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

    function renderBlocks(parent,record){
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
          img.src=record.photos[id];img.alt=caption||record.title+' · '+(id+1);
          img.loading='lazy';img.referrerPolicy='no-referrer';
          img.onerror=()=>{img.hidden=true;figure.classList.add('unavailable');figure.append(el('small','照片暂时无法加载'))};
          const expand=button(undefined,'star-expand',()=>openPhoto(record,id));
          expand.append(img);figure.append(expand);
          if(caption)figure.append(el('figcaption',caption));
          strip.append(figure);
        }
        if(strip.childElementCount)parent.append(strip);
      }
    }
    function story(record,i){
      const article=el('article',undefined,'star-entry');
      const rail=el('div',undefined,'star-byline');
      const number=el('span',String(i+1).padStart(2,'0'),'star-number');
      number.setAttribute('aria-hidden','true');
      const date=el('time',record.date.replaceAll('-','.'));date.dateTime=record.date;
      rail.append(number,date,external('@'+record.author,issueLink(record)));
      const body=el('div',undefined,'star-body');
      body.append(el('h2',record.title));
      renderBlocks(body,record);
      article.append(rail,body);return article;
    }
    if(n.center){
      const myth=el('article',undefined,'star-myth');
      myth.append(el('p',c.myth),button('返回星图','star-text-button',returnToMap));
      stories.append(myth);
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
      const credits=el('div',undefined,'star-authors');
      if(invites.length){
        credits.append(el('span','受邀共写'));
        for(const grant of invites)credits.append(external('@'+grant.author+' ↗',issueLink(grant)));
      }
      const manage=el('div',undefined,'star-manage');
      const inviteButton=button('邀请共写','star-text-button',()=>invite(n));
      inviteButton.prepend(icon('plus'));manage.append(inviteButton);
      if(entries.length)manage.append(button('写下片段','book-solid',()=>edit()));
      foot.append(credits,manage);stories.append(foot);
      if(invites.length){
        const guide=el('details',undefined,'star-instructions');
        guide.append(el('summary','共写说明'),el('p','点受邀账号打开原邀请。首行输入「# 标题」，换行写正文，在段落间粘贴或拖入照片。编辑原评论即可更新，提交的图文公开可见。'),
          el('p','站主关闭邀请会撤销权限，该邀请下的片段也会从星图撤下。'));
        stories.append(guide);
      }
    }
    function cancelEdit(){
      if(!editing)return false;
      editing=false;
      draft.form.hidden=true;
      stories.hidden=false;write.hidden=false;
      hero.classList.remove('compact');
      back.lastChild.textContent='返回星图';
      page.scrollTop=priorScroll;write.focus({preventScroll:true});
      return true;
    }
    function edit(pick=false){
      priorScroll=page.scrollTop;editing=true;stories.hidden=true;write.hidden=true;
      back.lastChild.textContent='返回回忆';
      hero.classList.add('compact');
      if(!draft){draft=compose();paper.append(draft.form)}
      draft.form.hidden=false;page.scrollTop=0;
      if(pick)draft.photos.pick();
      else draft.title.focus({preventScroll:true});
    }
    function compose(){
      const form=el('form',undefined,'star-composer');
      const editArea=el('div',undefined,'draft-write'),proof=el('section',undefined,'draft-proof');
      const author=el('select');
      if(invites.length)author.append(new Option('选择你的 GitHub 账号',''));
      author.append(new Option('站主 · @YunfeiLi7','owner'));
      for(const grant of invites)author.append(new Option('受邀 · @'+grant.author,String(grant.issue)));
      author.required=true;
      addField(editArea,'star-writer','发布身份',author);
      const title=el('input');
      title.type='text';title.maxLength=80;title.placeholder='给这段回忆起个名字';title.required=true;
      addField(editArea,'memory-title','标题',title);
      const text=el('textarea');
      text.rows=7;text.placeholder='我还记得那天……';
      const tools=el('div',undefined,'draft-tools');
      const label=el('label','正文');label.htmlFor=text.id='memory-text';
      const pick=button('插入照片','star-text-button',()=>photos.pick());
      pick.prepend(icon('picture'));
      const link=button('图片链接','star-text-button',()=>{
        urlField.hidden=!urlField.hidden;
        if(!urlField.hidden)address.focus();
      });
      const urlField=el('div',undefined,'draft-url'),address=el('input');
      address.placeholder='粘贴 GitHub 图片附件链接';address.setAttribute('aria-label',address.placeholder);
      const insert=button('插入','book-plain',()=>{
        if(photos.insertUrl(address.value)){address.value='';urlField.hidden=true}
      });
      address.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();insert.click()}};
      urlField.append(address,insert);urlField.hidden=true;
      tools.append(label,pick,link);
      const error=el('p',undefined,'draft-error');error.setAttribute('role','alert');
      const tips=el('p','照片会插到光标处，也可以粘贴或拖入。选自设备的照片仅供预览，最后需在 GitHub 同一位置粘贴或拖入。','draft-fine');
      const previewTitle=el('h2'),previewBody=el('div',undefined,'draft-body');
      const copies=el('div',undefined,'draft-photos');
      const photos=window.StarPhotos.create({textarea:text,onChange:refresh,onError:message=>{error.textContent=message}});
      const step=el('section',undefined,'draft-send');
      const send=el('button','准备提交','book-solid');send.type='submit';
      const controls=el('div',undefined,'draft-buttons');
      controls.append(button('返回回忆','book-plain',cancelEdit),send);
      editArea.append(tools,urlField,text,tips,error,controls,step);
      proof.append(el('div','图文预览','draft-label'),previewTitle,previewBody,copies);
      form.append(editArea,proof);
      function refresh(){
        step.replaceChildren();error.textContent='';
        title.setCustomValidity('');
        previewTitle.textContent=title.value.trim()||'未命名的片段';
        const record={title:previewTitle.textContent,photos:[],blocks:[]};
        for(const block of photos.blocks()){
          if(block.src){
            const photo=record.photos.push(block.src)-1;
            record.blocks.push({photo,caption:block.caption});
          }else record.blocks.push(block);
        }
        previewBody.replaceChildren();copies.replaceChildren();
        renderBlocks(previewBody,record);
        if(!record.blocks.length)previewBody.append(el('p','写下文字或插入一张照片。','draft-fine'));
        const local=photos.localPhotos();
        for(const item of local){
          const copy=button('复制照片 '+item.number,'book-plain',async()=>{
            try{await item.copy();copy.textContent='已复制照片 '+item.number}
            catch{copy.textContent='请在 GitHub 直接拖入原图'}
          });
          copies.append(copy);
        }
      }
      title.oninput=refresh;
      author.onchange=()=>step.replaceChildren();
      refresh();
      form.onsubmit=e=>{
        e.preventDefault();
        const name=title.value.trim(),grant=invites.find(g=>String(g.issue)===author.value);
        if(!name){title.setCustomValidity('请填写标题');title.reportValidity();return}
        if(!photos.blocks().length){
          error.textContent='请写一点文字，或插入一张照片。';text.focus();return;
        }
        if(!grant&&author.value!=='owner')return;
        const markdown=photos.markdown().trim(),local=photos.localPhotos();
        const full=grant?'# '+name+'\n'+markdown:markdown;
        // Keep long drafts out of URLs. GitHub remains the identity check,
        // the attachment host and the final submit step for both types of writer.
        const issueTitle='['+n.id+'] '+name;
        const url=grant?issueLink(grant):newIssue(issueTitle,full);
        const paste=!!grant||url.length>1900;
        const destination=external(grant?'打开原邀请 ↗':'打开 GitHub 草稿 ↗',
          paste&&!grant?newIssue(issueTitle,''):url);
        destination.className='book-solid';
        step.replaceChildren();
        step.append(el('strong',grant?'在原邀请下发表评论':'在 GitHub 创建回忆'));
        if(paste){
          const body=el('textarea');body.readOnly=true;body.rows=4;body.value=full;
          body.setAttribute('aria-label','待粘贴的图文');
          const copy=button('复制图文','book-plain',async()=>{
            try{await navigator.clipboard.writeText(full);copy.textContent='已复制'}
            catch{body.focus();body.select();copy.textContent='已选中，请手动复制'}
          });
          step.append(el('p',grant?'复制下面的内容，使用 @'+grant.author+' 在原邀请下粘贴为新评论。保留首行标题。':
            '内容较长，请复制下方内容，粘贴到新 Issue 的正文里。','draft-fine'),body,copy);
        }
        if(local.length)step.append(el('p','在 GitHub 选中每个照片标记，再粘贴对应照片。可从预览区复制，也可拖入原图。等图片上传完再提交。','draft-fine'));
        step.append(el('p','提交后图文公开可见。','draft-fine'),destination);
        step.scrollIntoView({block:'nearest'});
      };
      return {form,photos,title};
    }
    page.focus({preventScroll:true});
    if(action==='write')edit();
    const hasDraft=()=>editing||!!draft&&(!!draft.title.value||draft.photos.blocks().length>0);
    return {node:n,cancelEdit,hasDraft,destroy(){stopChart();draft?.photos.destroy()}};
  }
  window.StarBook={open};
})();
