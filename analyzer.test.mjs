import test from 'node:test';
import assert from 'node:assert/strict';
import {imports,resolveImport,impact} from './analyzer.mjs';
test('AST extracts imports without matching comments or strings',()=>{
 const code="// import x from './fake.js'\nimport x from './real.js'; export {x} from './other.js'; const y = require('./cjs'); const z=import('./lazy.js'); const s=\"import z from './fake2'\";";
 assert.deepEqual(imports(code,'app.js'),['./real.js','./other.js','./cjs','./lazy.js']);
});
test('TypeScript and JSX imports',()=>assert.deepEqual(imports("import type {T} from './types'; const X = (p:T) => <div/>;",'App.tsx'),['./types']));
test('resolve relative and index paths',()=>{
 const paths=new Set(['src/utils/index.ts','src/api.js']);
 assert.equal(resolveImport('src/App.tsx','./utils',paths),'src/utils/index.ts');
 assert.equal(resolveImport('src/components/X.jsx','../api',paths),'src/api.js');
 assert.equal(resolveImport('src/App.tsx','./missing',paths),undefined);
});
test('impact walks reverse dependencies and terminates on cycles',()=>{
 const edges=[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'A'},{from:'D',to:'A'}];
 assert.deepEqual(impact('C',edges),['B','A','D']);
});
