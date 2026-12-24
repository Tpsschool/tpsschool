(function () {
  function byId(id) { return document.getElementById(id); }
  var form = byId("videoLinkForm");
  var input = byId("videoLinkInput");
  var stage = byId("videoStage");
  var hint = byId("videoPlayerHint");
  var controls = byId("videoControls");
  var rotation = 0;

  if (!form || !input || !stage || !hint) return;
  hint.textContent = "Player ready — paste a lesson link.";

  function youtubeId(value) {
    var match = value.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/i);
    return match ? match[1] : null;
  }
  function vimeoId(value) {
    var match = value.match(/vimeo\.com\/(?:video\/)?([0-9]+)/i);
    return match ? match[1] : null;
  }
  function showControls() {
    if (controls) controls.hidden = false;
    var rotate = byId("videoRotate");
    if (rotate) rotate.onclick = function () {
      rotation = (rotation + 90) % 360;
      stage.style.transform = "rotate(" + rotation + "deg)";
      stage.style.transformOrigin = "center center";
      rotate.textContent = rotation ? rotation + "° Rotate" : "↻ Rotate";
    };
    var landscape = byId("videoLandscape");
    if (landscape) landscape.onclick = function () {
      var active = document.fullscreenElement || document.webkitFullscreenElement;
      if (active) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        landscape.textContent = "▱ Landscape";
      } else {
        var request = stage.requestFullscreen || stage.webkitRequestFullscreen;
        if (request) {
          var result = request.call(stage);
          if (result && result.catch) result.catch(function () {});
        } else {
          document.body.classList.toggle("video-landscape-fallback");
        }
        landscape.textContent = "↙ Exit landscape";
      }
    };
  }
  function embedFrame(url, title) {
    var frame = document.createElement("iframe");
    frame.src = url;
    frame.title = title;
    frame.setAttribute("allow", "autoplay; fullscreen; picture-in-picture; encrypted-media");
    frame.setAttribute("allowfullscreen", "allowfullscreen");
    frame.style.width = "100%";
    frame.style.height = "100%";
    frame.style.minHeight = "240px";
    frame.style.border = "0";
    stage.appendChild(frame);
    showControls();
  }
  function loadVideo(value) {
    var normalized = value;
    if (normalized.indexOf("http://") !== 0 && normalized.indexOf("https://") !== 0) normalized = "https://" + normalized;
    input.value = normalized;
    stage.innerHTML = "";
    stage.style.transform = "";
    rotation = 0;
    if (controls) controls.hidden = true;
    hint.textContent = "Loading video…";

    var id = youtubeId(normalized);
    if (id) {
      embedFrame("https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&rel=0", "YouTube lesson");
      hint.textContent = "Use the YouTube player's own sound and speed controls. If embedding is blocked, open the lesson on YouTube.";
      var old = byId("videoExternalFallback");
      if (!old) {
        old = document.createElement("a");
        old.id = "videoExternalFallback";
        old.target = "_blank";
        old.rel = "noopener noreferrer";
        hint.parentNode.insertBefore(old, hint);
      }
      old.href = "https://www.youtube.com/watch?v=" + id;
      old.textContent = "Open this lesson on YouTube ↗";
      old.style.display = "inline-block";
      old.style.margin = "10px 0";
      return;
    }

    var vimeo = vimeoId(normalized);
    if (vimeo) {
      embedFrame("https://player.vimeo.com/video/" + vimeo, "Vimeo lesson");
      hint.textContent = "Use the Vimeo player's own sound and playback controls.";
      return;
    }

    if (/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(normalized)) {
      var video = document.createElement("video");
      video.src = normalized;
      video.controls = true;
      video.playsInline = true;
      video.style.width = "100%";
      video.style.height = "100%";
      video.style.minHeight = "240px";
      stage.appendChild(video);
      showControls();
      var play = byId("videoPlayPause");
      var volume = byId("videoVolume");
      var speed = byId("videoSpeed");
      if (play) play.onclick = function () {
        if (video.paused) video.play();
        else video.pause();
      };
      if (volume) volume.oninput = function () { video.volume = Number(volume.value); };
      if (speed) speed.onchange = function () { video.playbackRate = Number(speed.value); };
      var fullscreen = byId("videoFullscreen");
      if (fullscreen) fullscreen.onclick = function () {
        var request = video.requestFullscreen || video.webkitRequestFullscreen;
        if (request) request.call(video);
      };
      hint.textContent = "Video loaded. Sound, speed and fullscreen controls are available.";
      return;
    }

    hint.textContent = "Unsupported link. Paste a YouTube, Vimeo, or direct MP4/WebM link.";
    stage.innerHTML = '<div class="video-placeholder">Unsupported link<span>Paste a full YouTube, Vimeo or MP4 link.</span></div>';
  }

  form.addEventListener("submit", function (event) {
    if (event && event.preventDefault) event.preventDefault();
    var value = input.value.replace(/^\s+|\s+$/g, "");
    if (!value) {
      hint.textContent = "Paste a video link first.";
      input.focus();
      return false;
    }
    loadVideo(value);
    return false;
  });
  showControls();
})();