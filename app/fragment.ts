"use client";
import {useSyncExternalStore} from "react";
function ecouter(fn:()=>void) {
  window.addEventListener("hashchange",fn);
  window.addEventListener("popstate",fn);
  return ()=>{window.removeEventListener("hashchange",fn);window.removeEventListener("popstate",fn);};
}


export function useFragment() {
  return useSyncExternalStore(ecouter,()=>location.hash,()=>"");
}
