"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ActualiserSuivi() {
  const router = useRouter();

  useEffect(() => {
    const actualiser = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const minuteur = window.setInterval(actualiser, 15000);
    window.addEventListener("focus", actualiser);
    return () => {
      window.clearInterval(minuteur);
      window.removeEventListener("focus", actualiser);
    };
  }, [router]);

  return null;
}
