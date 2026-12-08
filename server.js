'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { URL } = require('node:url');
const { makeZip } = require('./lib/zip');

const ROOT = __dirname;
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const agents = [
  ['Researcher','Indigo','#5966d9','🔎','skills/01-researcher.md','01-spec.md'],
  ['Designer','Emerald','#159b83','🎨','skills/02-designer.md','02-ui.md'],
  ['Logic Builder','Amber','#d99a19','🛠️','skills/03-logic-builder.md','03-code/'],
  ['QA & Debugger','Coral','#ef795c','🧪','skills/04-qa-debugger.md','04-qa-report.md'],
  ['Security','Crimson','#c93e56','🛡️','skills/05-security.md','05-security-report.md'],
  ['Software Packager','Royal Purple','#7652b8','📦','skills/06-packager.md','06-package/']
].map(([name,theme,color,avatar,skill,output],i)=>({id:i+1,name,theme,color,avatar,skill,output}));
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/markdown; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const safePath = (value) => {
  if (typeof value !== 'string' || value.length > 180 || value.includes('\\') || value.startsWith('/') || /^[a-zA-Z]:/.test(value)) return null;
  const parts=value.split('/'); if (parts.some(p=>!p || p==='.' || p==='..' || !/^[\w .@+-]+$/.test(p))) return null;
  return parts.join('/');
};
function send(res,status,data,headers={}) { const body=Buffer.isBuffer(data)?data:Buffer.from(typeof data==='string'?data:JSON.stringify(data)); res.writeHead(status,{'Content-Length':body.length,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',...headers});res.end(body); }
function readBody(req) { return new Promise((resolve,reject)=>{let size=0,chunks=[];req.on('data',c=>{size+=c.length;if(size>config.maxRequestBytes){reject(Object.assign(new Error('Request too large'),{status:413}));req.destroy();}else chunks.push(c);});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'));}catch{reject(Object.assign(new Error('Invalid JSON body'),{status:400}));}});req.on('error',reject);}); }
function parseFiles(text,stage) {
  const files=[]; const re=/```([^\n`]*)\n([\s\S]*?)```/g; let m;
  while((m=re.exec(text))){ const info=m[1].trim(); const nameMatch=info.match(/(?:name|path)=([^\s]+)/i); let p=nameMatch?.[1] || (/^(?:[\w.+-]+\/)+[\w.+-]+$/.test(info)?info:null); if(!p) continue;
    p=safePath(p); if(!p) continue;
    const prefix=stage===3?'03-code/':stage===4?'04-qa-code/':stage===5?'05-secure-code/':stage===6?'06-package/':'';
    if(prefix && !p.startsWith(prefix))p=prefix+p;
    files.push({path:p,content:m[2].replace(/\n$/,''),mime:'text/plain'});
  }
  return files;
}
function stageReport(stage,text){const report={1:'01-spec.md',2:'02-ui.md',4:'04-qa-report.md',5:'05-security-report.md'}[stage];return report?[{path:report,content:text,mime:'text/markdown'}]:[];}
async function ollamaChat(payload,model,images) {
  const base=new URL(config.ollamaUrl); if(!['localhost','127.0.0.1','::1'].includes(base.hostname)) throw new Error('ollamaUrl must point to a local Ollama host.');
  const endpoint=new URL('/api/chat',base); const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),Math.max(1000,config.requestTimeoutMs));
  try { const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({model,messages:payload,stream:false,options:{num_predict:config.maxOutputTokens,temperature:0.25},...(images?.length?{images}:{})})});
    const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error||`Ollama returned HTTP ${response.status}`); const content=data.message?.content; if(typeof content!=='string')throw new Error('Ollama returned no message content.'); return content;
  } catch(e){if(e.name==='AbortError')throw new Error(`Ollama timed out after ${config.requestTimeoutMs} ms.`);throw e;} finally{clearTimeout(timer);}
}
async function apiRun(body) {
  const stage=Number(body.stage); if(!Number.isInteger(stage)||stage<1||stage>6)throw Object.assign(new Error('Stage must be 1–6.'),{status:400});
  const request=String(body.request||'').trim(); if(!request||request.length>30000)throw Object.assign(new Error('Request is required and must be under 30,000 characters.'),{status:400});
  const agent=agents[stage-1]; const skill=fs.readFileSync(path.join(ROOT,agent.skill),'utf8');
  const attachments=Array.isArray(body.attachments)?body.attachments.slice(0,12):[]; let attachmentText=''; const images=[]; const notes=[];
  for(const item of attachments){if(!item||typeof item.name!=='string')continue; if(item.type==='image'&&typeof item.data==='string'){
      const match=item.data.match(/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i); if(!match){notes.push(`Skipped unsupported image: ${item.name}`);continue;} if(config.visionModel)images.push(match[2]);else notes.push(`Image not analyzed (no visionModel configured): ${item.name}`);
    } else if(typeof item.text==='string')attachmentText+=`\n\n[Attached file: ${item.name}]\n${item.text.slice(0,20000)}`;
  }
  const model=images.length&&config.visionModel?config.visionModel:config.defaultModel;
  const context=Array.isArray(body.context)?body.context.slice(-5).map(x=>`${String(x.label||'Previous stage').slice(0,80)}:\n${String(x.content||'').slice(0,9000)}`).join('\n\n'):'No previous stage output.';
  const user=`USER REQUEST (respond in the same language as this request; UI labels remain English):\n${request}\n\nAPPROVED STAGE CONTEXT:\n${context}\n\nATTACHMENTS:\n${attachmentText||'None.'}\n\nREVISION GUIDANCE (if present, revise this stage output; do not advance):\n${String(body.revision||'').slice(0,6000)||'None.'}\n\nOUTPUT CONTRACT: Do the work for Agent ${stage} (${agent.name}) only. Be direct and concise. For every deliverable file, emit a fenced code block with info string ` + '`name=relative/path`' + `. Do not claim tests/builds were run unless you actually ran them. Keep any progress narration out of the final response.`;
  const result=await ollamaChat([{role:'system',content:skill},{role:'user',content:user}],model,images);
  const files=[...stageReport(stage,result),...parseFiles(result,stage)]; if(stage===6&&!files.some(f=>f.path==='06-package/HOW_TO_BUILD.txt')) notes.push('Packager response did not include a HOW_TO_BUILD.txt file block.');
  return {stage,agent:agent.name,model,result,files,notes};
}
async function handle(req,res){
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&url.pathname==='/api/config')return send(res,200,{agents,defaultModel:config.defaultModel,visionModel:config.visionModel,ollamaUrl:config.ollamaUrl});
  if(req.method==='GET'&&url.pathname==='/api/models'){
    try{const r=await fetch(new URL('/api/tags',config.ollamaUrl),{signal:AbortSignal.timeout(3500)});const d=await r.json();return send(res,r.ok?200:502,{models:(d.models||[]).map(x=>x.name)});}catch{return send(res,503,{models:[],error:'Ollama is unavailable. Start Ollama and refresh.'});}
  }
  if(req.method==='POST'&&url.pathname==='/api/run'){
    try{return send(res,200,await apiRun(await readBody(req)));}catch(e){return send(res,e.status||500,{error:e.message||'Agent request failed.'});}
  }
  if(req.method==='POST'&&url.pathname==='/api/package'){
    try{const body=await readBody(req);if(!Array.isArray(body.files)||body.files.length>250)throw Object.assign(new Error('Invalid package file list.'),{status:400});const entries=[];
      for(const f of body.files){const p=safePath(f.path);if(!p||typeof f.content!=='string'||f.content.length>2_000_000)continue;if(/(^|\/)(\.env(?:\.|$)|id_rsa|credentials\.json)$/i.test(p)||/\.pem$/i.test(p))continue;entries.push({name:p,data:Buffer.from(f.content,'utf8')});}
      if(!entries.length)throw Object.assign(new Error('No safe files to archive.'),{status:400});return send(res,200,{filename:'six-agent-project.zip',data:makeZip(entries).toString('base64'),count:entries.length});
    }catch(e){return send(res,e.status||500,{error:e.message||'Could not create ZIP.'});}
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Method not allowed.'},{Allow:'GET, HEAD'});
  const rel=url.pathname==='/'?'public/index.html':decodeURIComponent(url.pathname).replace(/^\/+/, '');const clean=safePath(rel);if(!clean)return send(res,400,'Bad path',{'Content-Type':'text/plain; charset=utf-8'});
  const file=path.join(ROOT,clean);if(!file.startsWith(ROOT+path.sep))return send(res,403,'Forbidden',{'Content-Type':'text/plain; charset=utf-8'});
  fs.readFile(file,(err,data)=>{if(err)return send(res,404,'Not found',{'Content-Type':'text/plain; charset=utf-8'});send(res,200,req.method==='HEAD'?'':data,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'"});});
}
if(process.argv.includes('--build')){
  const names=['server.js','config.json','package.json','README.md','HOW_TO_BUILD.txt','build.bat','build.sh','.gitignore','lib/zip.js','public/index.html','public/app.js','public/style.css',...agents.map(a=>a.skill),'skills/README.md'];
  const entries=names.map(name=>({name,data:fs.readFileSync(path.join(ROOT,name))}));fs.mkdirSync(path.join(ROOT,'dist'),{recursive:true});fs.writeFileSync(path.join(ROOT,'dist/six-agent-software-studio.zip'),makeZip(entries));console.log(`Created dist/six-agent-software-studio.zip (${entries.length} files)`);process.exit(0);
}
const server=http.createServer((req,res)=>{handle(req,res).catch(e=>{if(!res.headersSent)send(res,500,{error:'Internal server error.'});});});
server.listen(config.port,config.host,()=>console.log(`Six-Agent Studio: http://${config.host}:${config.port}`));
