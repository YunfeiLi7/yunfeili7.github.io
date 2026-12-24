import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';

// Only execute the site's own star catalogue. Issue data stays plain text.
export function starIndex(source){
  const window={};
  runInNewContext(source,{window},{filename:'assets/sky.js',timeout:1000});
  const stars=new Map();
  for(const {id,center,stars:points} of window.StarCatalog){
    if(!/^[a-z]{3}$/i.test(id)||!points.some(p=>p.hip===center))throw Error('Invalid constellation');
    for(const {hip} of points){
      if(hip===center)continue;
      if(!Number.isSafeInteger(hip)||hip<1)throw Error('Invalid HIP number');
      const key=id+'-'+hip;
      stars.set(key.toLowerCase(),key);
    }
  }
  if(!stars.size)throw Error('Empty star catalogue');
  return stars;
}

const attachment=/^https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function content(body){
  const photos=new Set();
  // GitHub's editor inserts either Markdown or an HTML img with dimensions.
  const text=body.replace(/\r\n?/g,'\n')
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(/!\[[^\[\]\n]*\]\(([^()\s]+)\)|<img\b[^<>]*>|^[ \t]*https:\/\/github\.com\/user-attachments\/assets\/\S+[ \t]*$/gim,(match,src)=>{
      const url=src??match.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1]??match.trim();
      if(attachment.test(url))photos.add(url);
      return '';
    })
    .replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
  return {text,photos:[...photos]};
}

const validId=id=>Number.isSafeInteger(id)&&id>0;
const validLogin=name=>typeof name==='string'&&/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name);
function matches(user,id,login){
  return user?.type==='User'&&validId(id)&&user.id===id&&validLogin(user.login)
    &&validLogin(login)&&user.login.toLowerCase()===login.toLowerCase();
}
function validDate(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));
}
function owned(issue,owner){
  return issue?.state==='open'&&!issue.pull_request&&validId(issue.number)
    &&matches(issue.user,owner?.id,owner?.login)&&validDate(issue.created_at)
    &&typeof issue.body==='string'&&typeof issue.title==='string';
}
function fragment(source,star,title,issue){
  const {text,photos}=content(source.body);
  if(!title||(!text&&!photos.length))return;
  return {star,title,author:source.user.login,date:source.created_at.slice(0,10),text,photos,issue};
}

// Only the blog owner can publish directly. A label cannot grant write access.
export function toMemory(issue,owner,stars){
  if(!owned(issue,owner))return;
  const match=issue.title.match(/^\[([a-z]{3}-[1-9]\d*)\] +([^\r\n]+)$/i);
  const star=match&&stars.get(match[1].toLowerCase());
  if(star)return fragment(issue,star,match[2].trim(),issue.number);
}

// Each open invitation is a single (issue, star, GitHub user ID) grant. The
// title and marker must agree. Neither a comment nor its author picks the star.
export function toInvitation(issue,owner,stars){
  if(!owned(issue,owner))return;
  const match=issue.title.match(/^\[星图邀请 ([a-z]{3}-[1-9]\d*)\] @([a-z\d-]+)$/i);
  if(!match||!validLogin(match[2]))return;
  const star=stars.get(match[1].toLowerCase());
  const markers=issue.body.split(/\r?\n/).filter(line=>line.startsWith('<!-- shanwai:invite'));
  if(!star||markers.length!==1)return;
  const marker=markers[0].match(/^<!-- shanwai:invite ([A-Za-z]{3}-[1-9]\d*) ([1-9]\d*) -->$/);
  if(!marker||marker[1]!==star)return;
  const userId=Number(marker[2]);
  if(!validId(userId)||userId===owner.id||match[2].toLowerCase()===owner.login.toLowerCase())return;
  return {star,author:match[2],userId,issue:issue.number};
}

export function toFragment(comment,invitation){
  if(!invitation||!matches(comment?.user,invitation.userId,invitation.author)
    ||!validId(comment.id)||!validDate(comment.created_at)||typeof comment.body!=='string')return;
  if(comment.issue_url&&!comment.issue_url.endsWith('/issues/'+invitation.issue))return;
  // Ordinary conversation is not a submission. Only a Markdown heading opts in.
  const entry=comment.body.trim().match(/^# +([^\r\n]+)\r?\n([\s\S]+)$/);
  if(!entry)return;
  const result=fragment({...comment,body:entry[2]},invitation.star,entry[1].trim(),invitation.issue);
  if(result)return {...result,comment:comment.id};
}

export async function readMemories(stars,{GITHUB_TOKEN,GITHUB_REPOSITORY}=process.env,request=fetch){
  if(!GITHUB_TOKEN||!/^[-\w]+\/[.\w-]+$/.test(GITHUB_REPOSITORY))throw Error('GITHUB_REPOSITORY and GITHUB_TOKEN are required');
  const api='https://api.github.com/repos/'+GITHUB_REPOSITORY;
  async function github(path){
    const response=await request(api+path,{
      redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+GITHUB_TOKEN,Accept:'application/vnd.github+json'}
    });
    if(!response.ok)throw Error('GitHub HTTP '+response.status);
    return response.json();
  }
  async function* list(path){
    for(let page=1;;page++){
      const rows=await github(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page);
      if(!Array.isArray(rows))throw Error('Invalid GitHub list');
      yield* rows;
      if(rows.length<100)break;
    }
  }
  const repo=await github('');
  const {owner}=repo;
  if(repo.visibility!=='public'||repo.private!==false||!matches(owner,owner?.id,GITHUB_REPOSITORY.split('/')[0])){
    throw Error('Unable to read public repository');
  }
  const memories=[];
  for await(const issue of list('/issues?creator='+owner.login+'&state=open&sort=created&direction=asc')){
    const memory=toMemory(issue,owner,stars);
    if(memory){memories.push(memory);continue}
    const grant=toInvitation(issue,owner,stars);
    if(!grant)continue;
    const {star,author,issue:number}=grant;
    memories.push({kind:'invitation',star,author,issue:number});
    for await(const comment of list('/issues/'+number+'/comments')){
      const entry=toFragment(comment,grant);
      if(entry)memories.push(entry);
    }
  }
  return memories;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const stars=starIndex(await readFile('assets/sky.js','utf8'));
  const memories=await readMemories(stars);
  await writeFile('memories.json',JSON.stringify(memories,null,2)+'\n');
  console.log('Published fragments: '+memories.filter(item=>item.kind!=='invitation').length);
}
