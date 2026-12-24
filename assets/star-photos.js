(() => {
  'use strict';
  const attachment=/^https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const marker=/【照片 ([1-9]\d*)】/g;
  // Legacy attachment parsing is for old drafts only. A private draft treats
  // all URLs as plain text and accepts photos only from its own marker table.
  const image=/【照片 ([1-9]\d*)】|!\[([^\[\]\n]*)\]\(([^()\s]+)\)|<img\b[^<>]*>|^[ \t]*https:\/\/github\.com\/user-attachments\/assets\/\S+[ \t]*$/gim;
  const formats=['image/jpeg','image/png','image/webp'];

  async function decode(src){
    const photo=new Image();
    photo.src=src;
    await photo.decode();
    const pixels=photo.naturalWidth*photo.naturalHeight;
    if(!pixels||pixels>50000000)throw Error('图片尺寸过大或无法读取。');
    return photo;
  }
  async function png(src){
    const photo=await decode(src);
    const canvas=document.createElement('canvas');
    canvas.width=photo.naturalWidth;
    canvas.height=photo.naturalHeight;
    canvas.getContext('2d').drawImage(photo,0,0);
    return new Promise((resolve,reject)=>{
      canvas.toBlob(blob=>blob?resolve(blob):reject(Error('无法复制照片。')),'image/png');
    });
  }
  async function copyPhoto(src){
    if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('浏览器不支持复制图片。');
    // Pass a promise so clipboard.write still runs in the user's click handler.
    await navigator.clipboard.write([new ClipboardItem({'image/png':png(src)})]);
  }

  // Flatten transparency and drop embedded metadata before any upload.
  async function jpeg(image){
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,2560/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.9,.78,.65]){
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
      if(blob?.size&&blob.type==='image/jpeg'&&blob.size<=6*1024*1024)return blob;
    }
    throw Error('照片压缩失败。');
  }
  function create({textarea,onChange=()=>{},onError=()=>{},onBusy=()=>{},initial}){
    const photos=new Map();
    const privateDraft=Array.isArray(initial);
    if(privateDraft){
      textarea.value=initial.map(block=>{
        if(typeof block.text==='string')return block.text;
        const number=photos.size+1;
        photos.set(number,{number,src:block.id,value:block.id,caption:block.caption,stored:true});
        return '【照片 '+number+'】';
      }).join('\n\n');
    }
    const picker=document.createElement('input');
    picker.type='file';picker.multiple=true;picker.hidden=true;
    picker.accept=formats.join(',');
    document.body.append(picker);
    let closed=false,pending=0;
    function insert(lines){
      if(closed)return false;
      const {value,selectionStart:start,selectionEnd:end}=textarea;
      const before=start>0&&value[start-1]!=='\n'?'\n':'';
      const after=value[end]==='\n'?'':'\n';
      const text=before+lines.join('\n')+after;
      textarea.setRangeText(text,start,end,'end');
      if(!after)textarea.setSelectionRange(start+text.length+1,start+text.length+1);
      textarea.focus({preventScroll:true});
      textarea.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    }
    function insertUrl(url){
      const src=typeof url==='string'?url.trim():'';
      if(!attachment.test(src)){
        onError('请输入 GitHub 上传后生成的图片附件链接。');
        return false;
      }
      return insert(['![]('+src+')']);
    }
    async function prepare(files){
      const lines=[];
      const remaining=privateDraft?12-blocks().filter(b=>b.src).length:Infinity;
      for(const file of files){
        if(closed)return;
        if(lines.length>=remaining)break;
        if(!formats.includes(file.type)||!file.size||file.size>24*1024*1024){
          onError('请选择 24 MB 以内的 JPG、PNG 或 WebP 照片。');
          continue;
        }
        let src=URL.createObjectURL(file),value=file;
        try{
          const image=await decode(src);
          if(privateDraft){
            value=await jpeg(image);
            URL.revokeObjectURL(src);
            src=URL.createObjectURL(value);
          }
        }catch{
          URL.revokeObjectURL(src);
          if(!closed)onError('照片无法读取或尺寸过大，请换一张。');
          continue;
        }
        if(closed){URL.revokeObjectURL(src);return}
        const number=photos.size+1;
        photos.set(number,{number,src,value,copy:()=>copyPhoto(src)});
        lines.push('【照片 '+number+'】');
      }
      if(lines.length)insert(lines);
      if(!closed&&files.length>remaining)onError('每个片段最多添加 12 张照片。');
    }
    async function attach(files){
      if(closed)return;
      pending++;onBusy(true);
      try{await prepare(files)}
      finally{pending--;if(!closed)onBusy(pending>0)}
    }
    picker.onchange=()=>{
      const files=Array.from(picker.files);
      picker.value='';
      attach(files);
    };
    function transfer(e){
      const files=e.clipboardData?.files??e.dataTransfer?.files;
      if(!files?.length)return;
      e.preventDefault();
      attach(Array.from(files));
    }
    function drag(e){
      if(e.dataTransfer?.types.includes('Files'))e.preventDefault();
    }
    const changed=()=>onChange();
    const handlers={input:changed,paste:transfer,dragover:drag,drop:transfer};
    for(const [type,fn] of Object.entries(handlers))textarea.addEventListener(type,fn);

    function blocks(){
      const raw=textarea.value.replace(/\r\n?/g,'\n');
      const source=privateDraft?raw:raw.replace(/<!--[\s\S]*?-->/g,'');
      const result=[],seen=new Set();
      let offset=0,pending='';
      function flush(){
        const text=pending.trim();
        if(text)result.push({text});
        pending='';
      }
      for(const match of source.matchAll(privateDraft?marker:image)){
        const [tag,id,alt,url]=match;
        pending+=source.slice(offset,match.index);
        offset=match.index+tag.length;
        const local=photos.get(Number(id));
        if(id&&!local){pending+=tag;continue}
        const src=local?.src??url??tag.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1]??tag.trim();
        if(!local&&!attachment.test(src)||seen.has(src))continue;
        flush();seen.add(src);
        if(privateDraft)result.push({src,value:local.value,caption:local.caption});
        else if(local)result.push({src,number:local.number,local:true});
        else{
          const caption=(alt??tag.match(/\salt\s*=\s*(["'])(.*?)\1/i)?.[2])?.trim();
          result.push(caption&&!/^(?:image|图片|照片)$/i.test(caption)?{src,caption}:{src});
        }
      }
      pending+=source.slice(offset);flush();
      return result;
    }
    function markdown(){
      return textarea.value.replace(marker,(tag,id)=>photos.has(Number(id))?'【在此粘贴照片 '+id+'】':tag);
    }
    function localPhotos(){
      return blocks().filter(block=>block.local).map(block=>photos.get(block.number));
    }
    function destroy(){
      closed=true;
      for(const [type,fn] of Object.entries(handlers))textarea.removeEventListener(type,fn);
      picker.onchange=null;picker.remove();
      // Keep deleted markers available for undo until the draft is closed.
      for(const photo of photos.values())if(!photo.stored)URL.revokeObjectURL(photo.src);
      photos.clear();
    }
    if(privateDraft)return {pick:()=>picker.click(),blocks,busy:()=>pending>0,destroy};
    return {pick:()=>picker.click(),insertUrl,blocks,markdown,localPhotos,destroy};
  }
  window.StarPhotos={create};
})();
