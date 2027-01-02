// Liste fermée. Aucune résolution de fichier à partir d'une URL ou d'une requête.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import ts from "typescript";
const resolve=createRequire(import.meta.url).resolve;
const sources={
  agence:"app/agence/page.tsx",cabinet:"app/cabinet/page.tsx",
  icons:"app/icones.tsx", fragment:"app/fragment.ts", nav:"app/navigation.tsx",
  tableau:"app/courtier/tableau.tsx", suivi:"app/client/suivi/[id]/mobile.tsx",
  assistant:"app/courtier/assistant.tsx", questions:"lib/questions-dossier.ts",
  estimation:"lib/estimation.ts", memoire:"app/calculatrices/memoire.ts",
  echeances:"app/calculatrices/echeances.tsx", achat:"app/calculatrices/page.tsx",
  regroupement:"app/calculatrices/regroupement/page.tsx", net:"lib/net-verifie.ts",
  preuve:"app/courtier/preuve-panneau.tsx", exemple:"app/courtier/exemple/page.tsx",
  public:"demo-publique/interface.tsx.txt"
};
const lire=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const prod=(pkg,nom)=>readFileSync(join(dirname(resolve(pkg+"/package.json")),"cjs",nom+".production.js"),"utf8");
let cache;
export function interfacePublique(){
  if(cache)return cache;
  const modules={react:prod("react","react"),"react/jsx-runtime":prod("react","react-jsx-runtime"),
    scheduler:prod("scheduler","scheduler"),"react-dom":prod("react-dom","react-dom"),
    client:prod("react-dom","react-dom-client")};
  for(const [nom,path] of Object.entries(sources)){
    const source=lire(path);
    modules[nom]=ts.transpileModule(source,{fileName:nom+".tsx",compilerOptions:{
      jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true
    }}).outputText;
  }
  const code=Object.entries(modules).map(([nom,src])=>JSON.stringify(nom)+":function(module,exports,require){\n"+src+"\n}").join(",\n");
  cache="(()=>{const modules={"+code+"};\n"+lire("demo-publique/liaisons.js")+"\n})();";
  return cache;
}
export function stylesPublics(){
  return ["app/globals.css","app/epure.css","app/calculatrices/page.module.css","demo-publique/demo.css"].map(lire).join("\n");
}
