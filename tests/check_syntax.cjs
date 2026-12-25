/** Syntax-only validation using the project TypeScript dependency. */
const fs=require('fs');
const path=require('path');
const ts=require("typescript");
let failures=0;
for(const file of ['src/App.tsx','src/main.tsx','src/client.ts','src/types.ts','vite.config.ts']){
 const full=path.join(__dirname,'..',file);
 const source=fs.readFileSync(full,'utf8');
 const out=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
 const errors=(out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
 if(errors.length){failures+=errors.length;for(const e of errors)console.error('FAIL',file,ts.flattenDiagnosticMessageText(e.messageText,'\n'))}
 else console.log('PASS',file,'parsed and transpiled');
}
if(failures)process.exit(1);
console.log('TypeScript syntax-only checks passed. Full typecheck requires npm install.');
