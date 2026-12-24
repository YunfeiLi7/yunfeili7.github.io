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

const isMemory=label=>label?.name?.toLowerCase()==='memory';
function approved(issue,owner){
  if(issue.author.login.toLowerCase()===owner)return true;
  if(!issue.labels.nodes.some(isMemory))return false;
  // updatedAt also changes on comments. Check body edits and title changes only.
  const latest=issue.history.nodes.findLast(event=>isMemory(event.label));
  const rename=issue.history.nodes.findLast(event=>event.__typename==='RenamedTitleEvent');
  const edited=Math.max(Date.parse(issue.lastEditedAt??issue.createdAt),Date.parse(rename?.createdAt??issue.createdAt));
  return latest?.__typename==='LabeledEvent'&&latest.actor?.login?.toLowerCase()===owner
    && Date.parse(latest.createdAt)>edited;
}

export function toMemory(issue,owner,stars){
  if(issue?.state!=='OPEN'||!issue.author?.login||!Number.isSafeInteger(issue.number)||issue.number<1
    ||typeof issue.body!=='string'||typeof issue.title!=='string'||typeof issue.createdAt!=='string'
    ||!/^\d{4}-\d{2}-\d{2}T/.test(issue.createdAt)||!Number.isFinite(Date.parse(issue.createdAt)))return;
  const match=issue.title.match(/^\[([a-z]{3}-[1-9]\d*)\] +([^\r\n]+)$/i);
  if(!match)return;
  const star=stars.get(match[1].toLowerCase()),title=match[2].trim();
  if(!star||!title||!approved(issue,owner.toLowerCase()))return;
  const {text,photos}=content(issue.body);
  if(!text&&!photos.length)return;
  return {star,title,author:issue.author.login,date:issue.createdAt.slice(0,10),text,photos,issue:issue.number};
}

// Ask for issue history in the same request as the content it approves.
const history=`history: timelineItems(last:100,before:$before,itemTypes:[LABELED_EVENT,UNLABELED_EVENT,RENAMED_TITLE_EVENT]) {
  pageInfo { hasPreviousPage startCursor }
  nodes {
    __typename
    ... on LabeledEvent { createdAt actor { login } label { name } }
    ... on UnlabeledEvent { createdAt label { name } }
    ... on RenamedTitleEvent { createdAt }
  }
}`;
const list=`query ($owner:String!,$name:String!,$after:String,$before:String) {
  repository(owner:$owner,name:$name) {
    visibility
    issues(first:50,states:[OPEN],orderBy:{field:CREATED_AT,direction:ASC},after:$after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title body createdAt lastEditedAt state author { login }
        labels(first:100) { nodes { name } }
        ${history}
      }
    }
  }
}`;
const earlier=`query ($owner:String!,$name:String!,$number:Int!,$before:String) {
  repository(owner:$owner,name:$name) { visibility issue(number:$number) { ${history} } }
}`;

export async function readMemories(stars,{GITHUB_TOKEN,GITHUB_REPOSITORY}=process.env,request=fetch){
  const [owner,name]=GITHUB_REPOSITORY?.split('/')??[];
  if(!owner||!name||!GITHUB_TOKEN)throw Error('GITHUB_REPOSITORY and GITHUB_TOKEN are required');
  async function github(query,variables){
    const response=await request('https://api.github.com/graphql',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+GITHUB_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({query,variables:{owner,name,...variables}})
    });
    if(!response.ok)throw Error('GitHub HTTP '+response.status);
    const {data,errors}=await response.json();
    if(errors?.length||data?.repository?.visibility!=='PUBLIC')throw Error('Unable to read public repository');
    return data.repository;
  }
  const memories=[];
  let after=null;
  do{
    const {issues}=await github(list,{after});
    for(const issue of issues.nodes){
      let page=issue.history;
      while(page.pageInfo.hasPreviousPage&&issue.labels.nodes.some(isMemory)&&!page.nodes.some(e=>isMemory(e.label))){
        const repo=await github(earlier,{number:issue.number,before:page.pageInfo.startCursor});
        page=repo.issue.history;
        issue.history.nodes.unshift(...page.nodes);
      }
      const memory=toMemory(issue,owner,stars);
      if(memory)memories.push(memory);
    }
    after=issues.pageInfo.hasNextPage?issues.pageInfo.endCursor:null;
  }while(after);
  return memories;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const stars=starIndex(await readFile('assets/sky.js','utf8'));
  const memories=await readMemories(stars);
  await writeFile('memories.json',JSON.stringify(memories,null,2)+'\n');
  console.log('Published memories: '+memories.length);
}
