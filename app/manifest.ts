import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Projet Jacques · Démo fictive",
    short_name: "Projet Jacques",
    start_url: "/client",
    scope: "/",
    display: "standalone",
    theme_color: "#073e32",
    background_color: "#ffffff",
    icons: [192, 512].map(size => ({ src: "/icone/" + size, sizes: size + "x" + size, type: "image/png" })),
  };
}
