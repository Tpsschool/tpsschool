import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type, x-file-name, x-class-name, x-subject","Access-Control-Allow-Methods":"POST, OPTIONS"};
const classes=new Set(["Class 9","Class 10"]),subjects=new Set(["English","Sanskrit","Urdu","Mathematics","Science","Social Science"]);
const extensions=new Set(["pdf","ppt","pptx","doc","docx","xls","xlsx","txt","png","jpg","jpeg","webp"]);
const types=new Set(["application/pdf","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain","image/png","image/jpeg","image/webp","application/octet-stream"]);
async function sha256(value:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes)).map(v=>v.toString(16).padStart(2,"0")).join("");}
serve(async(req)=>{
if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
if(req.method!=="POST")return Response.json({error:"Method not allowed."},{status:405,headers:cors});
try{
const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return Response.json({error:"Guest upload session missing."},{status:401,headers:cors});
const apiKey=Deno.env.get("FIREBASE_WEB_API_KEY"),url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if(!apiKey||!url||!service)return Response.json({error:"Public upload service is not configured."},{status:500,headers:cors});
const verified=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+apiKey,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token})});
if(!verified.ok)return Response.json({error:"Guest session expired. Refresh this page."},{status:401,headers:cors});
const user=(await verified.json()).users?.[0];if(!user||user.disabled||(user.providerUserInfo||[]).length>0)return Response.json({error:"This page requires a guest upload session."},{status:403,headers:cors});
const className=req.headers.get("X-Class-Name")||"",subject=req.headers.get("X-Subject")||"";
if(!classes.has(className)||!subjects.has(subject))return Response.json({error:"Choose a valid class and subject."},{status:400,headers:cors});
const name=decodeURIComponent(req.headers.get("X-File-Name")||"school-file").replace(/[^\w.() -]/g,"_").slice(0,100);
const ext=(name.split(".").pop()||"").toLowerCase(),type=(req.headers.get("Content-Type")||"application/octet-stream").split(";")[0].trim().toLowerCase();
if(!extensions.has(ext)||!types.has(type))return Response.json({error:"This file type is not supported."},{status:415,headers:cors});
const length=Number(req.headers.get("Content-Length")||0);if(length>50*1024*1024)return Response.json({error:"File must be 50 MB or smaller."},{status:413,headers:cors});
const bytes=await req.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>50*1024*1024)return Response.json({error:"File must be non-empty and 50 MB or smaller."},{status:413,headers:cors});
const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||(req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim();
const ipHash=await sha256(ip+":"+(Deno.env.get("PUBLIC_UPLOAD_RATE_SALT")||apiKey));
const limited=await fetch(url+"/rest/v1/rpc/consume_public_upload_slot",{method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":"application/json"},body:JSON.stringify({p_ip_hash:ipHash})});
if(!limited.ok){console.error("Rate check failed:",await limited.text());return Response.json({error:"Upload protection is temporarily unavailable."},{status:503,headers:cors});}
if((await limited.json())!==true)return Response.json({error:"This network reached its limit of 8 public uploads per hour. Please try again later."},{status:429,headers:cors});
const path="public-uploads/"+Date.now()+"_"+crypto.randomUUID()+"_"+name;
const uploaded=await fetch(url+"/storage/v1/object/school-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Authorization":"Bearer "+service,"apikey":service,"Content-Type":type,"x-upsert":"false"},body:bytes});
if(!uploaded.ok){console.error("Storage upload failed:",await uploaded.text());return Response.json({error:"Could not save this file. Please try again."},{status:502,headers:cors});}
const publicUrl=url+"/storage/v1/object/public/school-files/"+path.split("/").map(encodeURIComponent).join("/");
return Response.json({path,publicUrl,className,subject,uploadedBy:user.localId},{headers:cors});
}catch(error){console.error("Public upload error:",error);return Response.json({error:"Unexpected upload error."},{status:500,headers:cors});}
});