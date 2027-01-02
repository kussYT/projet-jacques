// Le processus public ne charge pas Next.js, ses actions, ses fichiers .env ou pg.
const mode=process.env.EPURE_PUBLIC_DEMO;
if(process.argv.includes("--public-only") && mode!=="true")throw Error("EPURE_PUBLIC_DEMO=true requis pour ce lanceur");
if(mode==="true"){
  const {serveurPublic}=await import("../demo-publique/serveur.mjs");
  const args=process.argv.slice(2);
  const port=Number((args.includes("--port")?args[args.indexOf("--port")+1]:undefined)||process.env.PORT||3000);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error("Port de démo invalide. Utiliser PORT ou --port.");
  serveurPublic().listen(port,"127.0.0.1",()=>console.log("Épure · démonstration synthétique sur le port",port));
}else{
  if(mode!==undefined&&mode!=="false")throw Error("EPURE_PUBLIC_DEMO doit valoir true ou false");
  process.argv.splice(2,0,"start");
  await import("next/dist/bin/next");
}
