import { ImageResponse } from "next/og";

export async function GET(_: Request, {params}: {params: Promise<{taille:string}>}) {
  const {taille} = await params;
  if (taille !== "192" && taille !== "512") return new Response(null, {status:404});
  const size = Number(taille);
  return new ImageResponse(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",width:"100%",height:"100%",
      background:"#073e32",color:"#ecf6c6",fontSize:size * 0.62,fontWeight:700}}>J</div>,
    {width:size,height:size},
  );
}
