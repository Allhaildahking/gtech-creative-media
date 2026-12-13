"use client";
import {useEffect,useState} from "react";
import Image from "next/image";
import Image from "next/image";

type GalleryItem={id:string;title:string;previewUrl:string;previewContentType:string;downloadEnabled:boolean;downloadUrl:string|null};
type GalleryResponse={galleries?:GalleryItem[];error?:string};

export default function ClientProjectGallery({projectId,fallbackDeliveries}:{projectId:string;fallbackDeliveries:{id:string;title:string;expires_at:Date|null;download_enabled:boolean}[]}){
 const [items,setItems]=useState<GalleryItem[]>([]);
 const [message,setMessage]=useState("Loading your private gallery…");
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   try{
    const response=await fetch(`/api/client/projects/${projectId}/deliveries`,{cache:"no-store"});
    const data=await response.json() as GalleryResponse;
    if(!response.ok)throw new Error(data.error||"Gallery is unavailable.");
    if(active){setItems(data.galleries??[]);setMessage(data.galleries?.length?"":"Your previews will appear here when GTECH uploads them.");}
   }catch(error){if(active)setMessage(error instanceof Error?error.message:"Could not load the gallery.");}
  };
  void load();
  return()=>{active=false;};
 },[projectId]);
 if(!items.length)return <div><p style={{color:"var(--muted)"}}>{message}</p>{fallbackDeliveries.length>0&&<p style={{fontSize:12,color:"var(--muted)"}}>Your final files are being prepared. Full-resolution downloads remain locked until the invoice balance is settled.</p>}</div>;
 return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:14}}>
  {items.map(item=><article key={item.id} style={{border:"1px solid var(--line)",borderRadius:14,overflow:"hidden"}}>
   {item.previewContentType.startsWith("video/")?<video src={item.previewUrl} controls playsInline preload="metadata" style={{width:"100%",aspectRatio:"16/9",objectFit:"cover",background:"#080808"}}/>:<Image src={item.previewUrl} alt={item.title} width={1000} height={750} unoptimized loading="lazy" style={{width:"100%",height:"auto",aspectRatio:"4/3",objectFit:"cover",background:"#080808"}}/>}
   <div style={{padding:14}}><strong>{item.title}</strong><p style={{fontSize:12,color:"var(--muted)"}}>Private preview · Watermarked / reduced resolution</p>{item.downloadEnabled&&item.downloadUrl?<a className="gold" href={item.downloadUrl}>Download final file ↗</a>:<span style={{fontSize:12,color:"var(--muted)"}}>Final download unlocks after full payment.</span>}</div>
  </article>)}
 </div>;
}
