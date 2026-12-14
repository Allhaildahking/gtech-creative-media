import Link from "next/link";
export default function RegisterPage(){
 return <main className="shell" style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24}}><section className="glass" style={{width:"min(480px,100%)",borderRadius:22,padding:32}}><Link href="/" className="gold" style={{fontSize:12,letterSpacing:".16em"}}>GTECH CREATIVE MEDIA</Link><h1 style={{fontSize:34,margin:"28px 0 10px"}}>No account needed.</h1><p style={{color:"var(--muted)",lineHeight:1.7}}>GTECH Stage One uses private booking links instead of customer accounts. Send your booking request and use the secure link to review your quote, submit your deposit reference and track approval.</p><Link className="gold" href="/book">Start a booking ↗</Link></section></main>;
}
