import http from 'node:http';
import fs from 'node:fs/promises';
import {imports,resolveImport,describe} from './analyzer.mjs';
const ui=await fs.readFile(new URL('./public/index.html',import.meta.url));
const token=process.env.GITHUB_TOKEN,port=Number(process.env.PORT||3001);
const source=/\.(?:[cm]?js|jsx|[cm]?ts|tsx)$/i;
const ignored=/(^|\/)(node_modules|dist|build|vendor|\.next|\.git|coverage)(\/|$)/;
function repoURL(input){let u;try{u=new URL(input);}catch{throw Error('Enter a full https://github.com/owner/repo URL');}const m=u.pathname.match(/^\/([\w.-]+)\/([\w.-]+?)\/?$/);if(u.protocol!=='https:'||u.hostname!=='github.com'||u.port||u.username||u.password||!m||m[1]==='.'||m[1]==='..')throw Error('Enter a GitHub repository URL, not a file or branch URL');const repo=m[2].replace(/\.git$/,'');if(!repo||repo==='.'||repo==='..')throw Error('Invalid repository name');return [m[1],repo];}
async function gh(endpoint){const r=await fetch('https://api.github.com'+endpoint,{headers:{Accept:'application/vnd.github+json','User-Agent':'RepoLens','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})},signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok){const e=Error(r.status===403||r.status===429?'GitHub rate limit or access denied. Try later or configure a local token.':r.status===404?'Repository or file not found.':'GitHub API returned '+r.status);e.status=r.status===404?404:502;throw e;}return r.json();}
async function analyze(input){
 const [owner,repo]=repoURL(input),base='/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo);
 const meta=await gh(base);if(meta.private)throw Error('Public repositories only');
 const branch=await gh(base+'/branches/'+encodeURIComponent(meta.default_branch));
 const tree=await gh(base+'/git/trees/'+encodeURIComponent(branch.commit.commit.tree.sha)+'?recursive=1');
 const all=tree.tree.filter(x=>x.type==='blob'&&!ignored.test(x.path));
 const paths=new Set(all.map(x=>x.path));
 const candidates=all.filter(x=>source.test(x.path)&&x.size<=120000).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path)).slice(0,12);
 const files=all.slice(0,1000).map(x=>({path:x.path,size:x.size,description:describe(x.path)}));
 const edges=[],errors=[],scannedPaths=[];
 for(let i=0;i<candidates.length;i+=3){
  await Promise.all(candidates.slice(i,i+3).map(async f=>{try{const blob=await gh(base+'/git/blobs/'+f.sha);const code=Buffer.from(blob.content,'base64').toString('utf8');for(const spec of imports(code,f.path)){const target=resolveImport(f.path,spec,paths);if(target&&!edges.some(e=>e.from===f.path&&e.to===target))edges.push({from:f.path,to:target});}scannedPaths.push(f.path);}catch(e){errors.push(f.path+': '+e.message);}}));
  if(errors.some(e=>/rate limit/.test(e)))break;
 }
 return {name:meta.full_name,description:meta.description,branch:meta.default_branch,language:meta.language,stars:meta.stargazers_count,files,edges,scanned:scannedPaths.length,scannedPaths,total:all.length,truncated:tree.truncated||all.length>1000,errors,method:'Babel AST: up to 12 small JS/TS files; relative imports only.'};
}
const sampleCode={'src/main.jsx':"import App from './App.jsx';",'src/App.jsx':"import Login from './components/Login.jsx'; import {login} from './services/auth.js';",'src/components/Login.jsx':"import {login} from '../services/auth.js';",'src/services/auth.js':"import {request} from '../api/client.js';",'src/api/client.js':"export const request = () => null;",'README.md':''};
function sample(){const paths=new Set(Object.keys(sampleCode)),edges=[];for(const [file,code] of Object.entries(sampleCode)){if(!source.test(file))continue;for(const spec of imports(code,file)){const target=resolveImport(file,spec,paths);if(target)edges.push({from:file,to:target});}}return {name:'example/web-app',language:'JavaScript',files:[...paths].map(p=>({path:p,description:describe(p)})),edges,scanned:5,scannedPaths:[...paths].filter(p=>source.test(p)),total:paths.size,truncated:false,errors:[],method:'Illustrative sample, parsed locally with Babel. Not a live GitHub repository.'};}
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};let busy=false;const cache=new Map();
http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');try{
 const u=new URL(req.url,'http://localhost');
 if(req.method==='GET'&&u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(ui);}
 if(req.method==='GET'&&u.pathname==='/api/sample')return json(res,200,sample());
 if(req.method!=='POST'||u.pathname!=='/api/analyze')return json(res,404,{error:'Not found'});
 if(busy)return json(res,429,{error:'Analysis in progress. Try again shortly.'});
 if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'Origin rejected'});
 let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)return json(res,413,{error:'Request too large'});}
 let input;try{input=JSON.parse(body).url;}catch{return json(res,400,{error:'Invalid JSON'});}
 const key=repoURL(input).join('/').toLowerCase(),hit=cache.get(key);
 if(hit&&Date.now()-hit.time<300000)return json(res,200,hit.data);
 if(busy)return json(res,429,{error:'Analysis in progress'});busy=true;
 try{const data=await analyze(input);if(cache.size>=20)cache.delete(cache.keys().next().value);cache.set(key,{time:Date.now(),data});return json(res,200,data);}finally{busy=false;}
 }catch(e){return json(res,e.status||400,{error:e.message});}}).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('RepoLens: http://localhost:'+port));
