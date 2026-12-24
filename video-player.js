(() => {
  const $ = id => document.getElementById(id);
  const nav=$("videoPlayerNav"), section=$("videoPlayerSection");
  if(!section)return;
  const stage=$("videoStage"), controls=$("videoControls");
  let media=null, gestureStart=null, lastTap=0, rotation=0;
  function showPlayer(){
    document.body.classList.add("video-player-mode");
    addRotateControl();
    document.querySelectorAll(".nav-item").forEach(item=>item.classList.toggle("active",item===nav));
    ["folderBrowser","filesSection","adminFileManager","official-datesheet"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
    section.hidden=false;
    document.querySelectorAll(".main-content > *").forEach(el=>{if(el.id!=="videoPlayerSection" && !el.classList.contains("topbar"))el.hidden=true;});
    document.querySelectorAll(".sidebar-bottom").forEach(el=>el.hidden=true);
    const crumb=$("breadcrumbName");if(crumb)crumb.textContent="Video Player";
    $("sidebar")?.classList.remove("open");$("mobileMenuBtn")?.setAttribute("aria-expanded","false");
  }
  nav?.addEventListener("click",showPlayer,true);
  function getYouTubeId(url){
    try{
      const u=new URL(url), host=u.hostname.toLowerCase(), parts=u.pathname.split("/").filter(Boolean);
      if(host==="youtu.be"||host.endsWith(".youtu.be"))return parts[0]||null;
      if(host.includes("youtube.com")){
        const fromQuery=u.searchParams.get("v");
        if(fromQuery)return fromQuery;
        const marker=parts.findIndex(part=>["embed","shorts","live","v"].includes(part));
        if(marker>=0)return parts[marker+1]||null;
      }
    }catch(_){}
    return null;
  }
  function addRotateControl(){
    controls.hidden=false;
    let rotate=$("videoRotate");
    if(!rotate){
      rotate=document.createElement("button");
      rotate.id="videoRotate";rotate.type="button";rotate.textContent="↻ Rotate";
      controls.append(rotate);
    }
    rotate.onclick=()=>{
      rotation=(rotation+90)%360;
      stage.style.setProperty("--video-rotation",rotation+"deg");
      stage.classList.toggle("video-rotated",rotation!==0);
      rotate.textContent=rotation===0?"↻ Rotate":rotation+"° · Rotate";
      rotate.setAttribute("aria-label",rotation===0?"Rotate video 90 degrees":"Video rotated "+rotation+" degrees; rotate again");
    };
    let landscape=$("videoLandscape");
    if(!landscape){
      landscape=document.createElement("button");
      landscape.id="videoLandscape";landscape.type="button";landscape.textContent="▱ Landscape";
      controls.append(landscape);
    }
    landscape.onclick=async()=>{
      const active=document.body.classList.contains("video-landscape-fallback")||Boolean(document.fullscreenElement);
      if(active){
        document.body.classList.remove("video-landscape-fallback");
        try{screen.orientation?.unlock?.();}catch(_){}
        if(document.fullscreenElement)try{await document.exitFullscreen();}catch(_){}
        landscape.textContent="▱ Landscape";
        return;
      }
      try{
        if(stage.requestFullscreen)await stage.requestFullscreen();
        if(screen.orientation?.lock)await screen.orientation.lock("landscape");
        else document.body.classList.add("video-landscape-fallback");
      }catch(_){document.body.classList.add("video-landscape-fallback");}
      landscape.textContent="↙ Exit landscape";
    };
  }
  function addCustomControls(){
    controls.hidden=false;
    addRotateControl();
    if(!$("videoBack10")){
      const back=document.createElement("button");back.id="videoBack10";back.type="button";back.textContent="↶ 10s";
      const forward=document.createElement("button");forward.id="videoForward10";forward.type="button";forward.textContent="10s ↷";
      const theatre=document.createElement("button");theatre.id="videoTheatre";theatre.type="button";theatre.textContent="▣ Theatre";
      const pip=document.createElement("button");pip.id="videoPip";pip.type="button";pip.textContent="▣ Mini player";
      controls.append(back,forward,theatre,pip);
      back.onclick=()=>{if(media)media.currentTime=Math.max(0,media.currentTime-10);};
      forward.onclick=()=>{if(media)media.currentTime=Math.min(media.duration||Infinity,media.currentTime+10);};
      theatre.onclick=()=>{stage.classList.toggle("video-theatre");theatre.textContent=stage.classList.contains("video-theatre")?"▣ Exit theatre":"▣ Theatre";};
      pip.onclick=async()=>{if(media&&document.pictureInPictureEnabled){try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await media.requestPictureInPicture();}catch(_){}}};
    }
  }
  function load(url){
    let parsed;try{parsed=new URL(url);}catch(_){alert("Please enter a valid video link.");return;}
    stage.replaceChildren();stage.classList.remove("video-theatre","video-rotated");stage.style.removeProperty("--video-rotation");document.body.classList.remove("video-landscape-fallback");rotation=0;controls.hidden=true;media=null;
    $("videoPlayPause").hidden=false;$("videoVolume").closest("label").hidden=false;$("videoSpeed").closest("label").hidden=false;
    const yt=getYouTubeId(url);let frameUrl=null;
    if(yt)frameUrl="https://www.youtube.com/embed/"+encodeURIComponent(yt)+"?playsinline=1&rel=0";
    else if(parsed.hostname.includes("vimeo.com")){const id=parsed.pathname.split("/").filter(Boolean).pop();if(/^\d+$/.test(id||""))frameUrl="https://player.vimeo.com/video/"+id+"?title=0&byline=0&portrait=0";}
    if(frameUrl){
      const frame=document.createElement("iframe");
      frame.src=frameUrl;frame.title="Lesson video";
      frame.referrerPolicy="strict-origin-when-cross-origin";
      frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen=true;\n      frame.onload=()=>{ $("videoPlayerHint").textContent="Video player loaded. If playback stays blank, this video may block embedding; use the YouTube link below."; };\n      stage.append(frame);addRotateControl();
      $("videoPlayPause").hidden=true;$("videoVolume").closest("label").hidden=true;$("videoSpeed").closest("label").hidden=true;
      let fallback=$("videoExternalFallback");
      if(!fallback){fallback=document.createElement("a");fallback.id="videoExternalFallback";fallback.target="_blank";fallback.rel="noopener noreferrer";fallback.style.cssText="display:inline-block;margin:10px 0;color:var(--accent,#62b6ff);font-size:13px";$("videoPlayerHint").before(fallback);}
      fallback.href=yt?"https://www.youtube.com/watch?v="+encodeURIComponent(yt):parsed.href;
      fallback.textContent=yt?"If the video does not play here, open it on YouTube ↗":"If the video does not play here, open it on Vimeo ↗";
      fallback.hidden=false;
      $("videoPlayerHint").textContent="Use the controls inside the video for sound and playback speed. If the school board browser blocks embedded playback, use the link below the player.";
      return;
    }
    const fallback=$("videoExternalFallback");if(fallback)fallback.hidden=true;
    if(!/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(parsed.pathname+parsed.search)){stage.innerHTML='<div class="video-placeholder">Unsupported link<span>Use YouTube, Vimeo, or a direct MP4/WebM video URL.</span></div>';return;}
    const video=document.createElement("video");video.src=url;video.controls=true;video.playsInline=true;video.preload="metadata";stage.append(video);media=video;addCustomControls();
    $("videoVolume").value="1";$("videoSpeed").value="1";$("videoPlayerHint").textContent="Double-tap left/right to seek 10 seconds. Swipe up/down to adjust volume. Theatre, rotate and mini-player are available for direct videos.";
    stage.addEventListener("touchstart",e=>{const t=e.touches[0];gestureStart={x:t.clientX,y:t.clientY,volume:media?.volume||1};},{passive:true});
    stage.addEventListener("touchend",e=>{if(!media||!gestureStart)return;const t=e.changedTouches[0],dx=t.clientX-gestureStart.x,dy=t.clientY-gestureStart.y;
      if(Math.abs(dy)>35&&Math.abs(dy)>Math.abs(dx)){media.volume=Math.max(0,Math.min(1,gestureStart.volume-dy/220));$("videoVolume").value=media.volume;}
      else if(Math.abs(dx)<25){const now=Date.now();if(now-lastTap<300){const rect=stage.getBoundingClientRect();media.currentTime=Math.max(0,Math.min(media.duration||Infinity,media.currentTime+(t.clientX<rect.left+rect.width/2?-10:10)));}lastTap=now;}
      gestureStart=null;
    },{passive:true});
  }
  const linkForm=$("videoLinkForm"), linkInput=$("videoLinkInput");
  function submitVideoLink(e){
    e.preventDefault();
    let value=(linkInput.value||"").trim();
    if(value && value.indexOf("http://")!==0 && value.indexOf("https://")!==0) value="https://"+value;
    if(!value){$("videoPlayerHint").textContent="Paste a YouTube, Vimeo, or direct MP4 video link first.";linkInput.focus();return;}
    linkInput.value=value;
    load(value);
  }
  linkForm.addEventListener("submit",submitVideoLink);
  $("videoLoadButton")?.addEventListener("click",submitVideoLink);
  $("videoPlayPause").addEventListener("click",()=>{if(!media)return;if(media.paused)media.play().catch(()=>{});else media.pause();});
  $("videoVolume").addEventListener("input",e=>{if(media)media.volume=Number(e.target.value);});
  $("videoSpeed").addEventListener("change",e=>{if(media)media.playbackRate=Number(e.target.value);});
  $("videoFullscreen").addEventListener("click",()=>{if(media&&media.requestFullscreen)media.requestFullscreen().catch(()=>{});else{const frame=stage.querySelector("iframe");frame?.requestFullscreen?.().catch(()=>{});}});
  if(!nav){document.body.classList.add("video-player-standalone");addRotateControl();}
})();