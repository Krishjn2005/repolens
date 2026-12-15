import {parse} from '@babel/parser';
import path from 'node:path';

export function imports(code,file){
 const plugins=[];
 if(/\.[cm]?tsx?$/.test(file))plugins.push('typescript');
 if(/\.(jsx|tsx|js|mjs|cjs)$/.test(file))plugins.push('jsx');
 const ast=parse(code,{sourceType:'unambiguous',plugins});
 const found=new Set();
 function add(n){if(n?.type==='StringLiteral'&&n.value.startsWith('.'))found.add(n.value);}
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression'].includes(n.type))add(n.source);
  if(n.type==='CallExpression'&&(n.callee.type==='Import'||(n.callee.type==='Identifier'&&n.callee.name==='require')))add(n.arguments[0]);
  for(const [k,v] of Object.entries(n)){if(['loc','start','end','extra','comments','tokens'].includes(k))continue;if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v);}
 }
 visit(ast);return [...found];
}
export function resolveImport(file,spec,paths){
 const base=path.posix.normalize(path.posix.join(path.posix.dirname(file),spec));
 const ext=['.js','.jsx','.ts','.tsx','.mjs','.cjs','.mts','.cts','.json'];
 return [base,...ext.map(e=>base+e),...ext.map(e=>base+'/index'+e)].find(x=>paths.has(x));
}
export function impact(file,edges){
 const seen=new Set([file]),queue=[file],result=[];
 for(let i=0;i<queue.length;i++){
  for(const e of edges)if(e.to===queue[i]&&!seen.has(e.from)){seen.add(e.from);queue.push(e.from);result.push(e.from);}
 }
 return result;
}
export function describe(p){
 const f=p.toLowerCase();
 if(/(^|\/)readme(?:\.|$)/.test(f))return 'Project documentation';
 if(/package\.json$/.test(f))return 'Node.js dependencies and scripts';
 if(/(^|\/)(routes?|router)(\/|\.)/.test(f))return 'Likely routing or endpoint definitions';
 if(/controller/.test(f))return 'Likely request handlers';
 if(/middleware/.test(f))return 'Likely shared request-processing logic';
 if(/model|schema/.test(f))return 'Likely data models or schemas';
 if(/test|spec/.test(f))return 'Likely automated tests';
 if(/component/.test(f))return 'Likely reusable UI components';
 if(/service/.test(f))return 'Likely application services';
 if(/(^|\/)(index|main|app|server)\.[^.]+$/.test(f))return 'Possible application entry or root module';
 return 'Source or project resource';
}
