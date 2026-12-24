(() => {
  const $ = id => document.getElementById(id);
  const nav = $("videoPlayerNav"), section = $("videoPlayerSection");
  if (!nav || !section) return;
  const stage = $("videoStage"), controls = $("videoControls");
  let media = null;
  function showPlayer() {\n    document.body.classList.add("video-player-mode");
    document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item === nav));
    ["folderBrowser","filesSection","adminFileManager","official-datesheet"].forEach(id => { const el=$(id); if(el) el.hidden=true; });
    section.hidden=false;
    const crumb=$("breadcrumbName"); if(crumb) crumb.textContent="Video Player";
    $("sidebar")?.classList.remove("open");
    $("mobileMenuBtn")?.setAttribute("aria-expanded","false");
  }
  nav.addEventListener("click",showPlayer);
  function youtubeId(url) {
    try { const u=new URL(url); if(u.hostname.includes("youtu.be")) return u.pathname.slice(1); if(u.hostname.includes("youtube.com")) return u.searchParams.get("v") || (u.pathname.includes("/embed/") ? u.pathname.split("/embed/")[1].split("/")[0] : null); } catch(_){} return null;
  }
  function load(url) {
    let parsed; try { parsed=new URL(url); } catch(_) { alert("Please enter a valid video link."); return; }
    stage.replaceChildren(); controls.hidden=true; media=null;
    const yt=youtubeId(url);
    let frameUrl=null;
    if(yt) frameUrl="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(yt)+"?rel=0";
    else if(parsed.hostname.includes("vimeo.com")) { const id=parsed.pathname.split("/").filter(Boolean).pop(); if(/^\d+$/.test(id||"")) frameUrl="https://player.vimeo.com/video/"+id; }
    if(frameUrl) {
      const frame=document.createElement("iframe"); frame.src=frameUrl; frame.title="Lesson video"; frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"; frame.allowFullscreen=true; stage.append(frame);
      return;
    }
    if(!/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(parsed.pathname+parsed.search)) { stage.innerHTML='<div class="video-placeholder">Unsupported link<span>Use YouTube, Vimeo, or a direct MP4/WebM video URL.</span></div>'; return; }
    const video=document.createElement("video"); video.src=url; video.controls=true; video.playsInline=true; video.preload="metadata"; stage.append(video); media=video; controls.hidden=false;
    $("videoVolume").value="1"; $("videoSpeed").value="1";
  }
  $("videoLinkForm").addEventListener("submit",e=>{e.preventDefault();load($("videoLinkInput").value.trim());});
  $("videoPlayPause").addEventListener("click",()=>{ if(!media)return; if(media.paused) media.play().catch(()=>{}); else media.pause(); });
  $("videoVolume").addEventListener("input",e=>{if(media)media.volume=Number(e.target.value);});
  $("videoSpeed").addEventListener("change",e=>{if(media)media.playbackRate=Number(e.target.value);});
  $("videoFullscreen").addEventListener("click",()=>{if(!media)return; if(media.requestFullscreen)media.requestFullscreen().catch(()=>{});});
})();