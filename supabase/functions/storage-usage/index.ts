import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const quota=1024*1024*1024;
serve(async(req)=>{
if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
if(req.method!=="POST")return Response.json({error:"Method not allowed."},{status:405,headers:cors});
try{
const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return Response.json({error:"Sign in required."},{status:401,headers:cors});
const apiKey=Deno.env.get("FIREBASE_WEB_API_KEY"),url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const admins=(Deno.env.get("ADMIN_FIREBASE_UIDS")||Deno.env.get("ADMIN_FIREBASE_UID")||"").split(",").map(v=>v.trim()).filter(Boolean);
if(!apiKey||!url||!service)return Response.json({error:"Storage report is not configured."},{status:500,headers:cors});
const verified=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+apiKey,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token})});
if(!verified.ok)return Response.json({error:"Sign in expired."},{status:401,headers:cors});
const user=(await verified.json()).users?.[0];if(!user||!admins.includes(user.localId))return Response.json({error:"Admin access required."},{status:403,headers:cors});
let usedBytes=0,objectCount=0;
for(const prefix of ["","public-uploads"]){
  let offset=0;
  while(true){
    const response=await fetch(url+"/storage/v1/object/list/school-files",{method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":"application/json"},body:JSON.stringify({prefix,limit:1000,offset,sortBy:{column:"name",order:"asc"}})});
    if(!response.ok){console.error("Storage listing failed:",await response.text());return Response.json({error:"Could not read storage usage."},{status:502,headers:cors});}
    const objects=await response.json();if(!Array.isArray(objects))throw new Error("Unexpected storage listing response.");
    for(const object of objects){const size=Number(object.metadata?.size??object.metadata?.contentLength??object.size??0);if(Number.isFinite(size)&&size>0)usedBytes+=size;if(size>0)objectCount++;}
    if(objects.length<1000)break;offset+=objects.length;if(offset>=100000)break;
  }
}
return Response.json({usedBytes,totalBytes:quota,remainingBytes:Math.max(0,quota-usedBytes),objectCount},{headers:cors});
}catch(error){console.error("Storage usage error:",error);return Response.json({error:"Unexpected storage report error."},{status:500,headers:cors});}
});