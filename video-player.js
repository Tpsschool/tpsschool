(function () {
  function byId(id) { return document.getElementById(id); }
  var form = byId("videoLinkForm"), input = byId("videoLinkInput");
  var stage = byId("videoStage"), hint = byId("videoPlayerHint");
  var controls = byId("videoControls"), rotation = 0, landscapeFallback = false, landscapeMode = false;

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
  function fullscreenActive() {
    return document.fullscreenElement || document.webkitFullscreenElement;
  }
  function enterFullscreen(element) {
    var request = element.requestFullscreen || element.webkitRequestFullscreen;
    if (!request) return false;
    try {
      var result = request.call(element);
      if (result && result.catch) result.catch(function () {});
      return true;
    } catch (e) { return false; }
  }
  function exitFullscreen() {
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) {
      try { exit.call(document); } catch (e) {}
    }
  }
  function setLandscape(active) {
    landscapeMode = active;
    var button = byId("videoLandscape");
    var orientation = screen.orientation;
    if (active) {
      var locked = false;
      if (orientation && orientation.lock) {
        try {
          var promise = orientation.lock("landscape");
          if (promise && promise.then) {
            promise.then(function () {
              document.body.classList.remove("video-landscape-fallback");
              landscapeFallback = false;
            }).catch(function () {
              document.body.classList.add("video-landscape-fallback");
              landscapeFallback = true;
            });
            locked = true;
          }
        } catch (e) {}
      }
      if (!locked) {
        document.body.classList.add("video-landscape-fallback");
        landscapeFallback = true;
      }
      if (button) button.textContent = "↙ Exit landscape";
    } else {
      if (orientation && orientation.unlock) {
        try { orientation.unlock(); } catch (e) {}
      }
      document.body.classList.remove("video-landscape-fallback");
      landscapeFallback = false;
      if (button) button.textContent = "▱ Landscape";
    }
  }
  function showControls(isNativeVideo) {
    if (controls) controls.hidden = false;
    var play = byId("videoPlayPause"), volume = byId("videoVolume");
    var speed = byId("videoSpeed"), fullscreen = byId("videoFullscreen");
    if (play) play.style.display = isNativeVideo ? "" : "none";
    if (volume) volume.parentNode.style.display = isNativeVideo ? "" : "none";
    if (speed) speed.parentNode.style.display = isNativeVideo ? "" : "none";
    if (fullscreen) fullscreen.onclick = function () {
      if (fullscreenActive()) exitFullscreen();
      else if (!enterFullscreen(stage)) hint.textContent = "Fullscreen is not supported by this browser.";
    };
    var rotate = byId("videoRotate");
    if (rotate) rotate.onclick = function () {
      rotation = (rotation + 90) % 360;
      var mediaFrame = stage.querySelector("iframe,video");
      if (mediaFrame) {
        mediaFrame.style.transform = "rotate(" + rotation + "deg)";
        mediaFrame.style.transformOrigin = "center center";
      }
      rotate.textContent = rotation ? rotation + "° Rotate" : "↻ Rotate";
    };
    var landscape = byId("videoLandscape");
    if (landscape) landscape.onclick = function () {
      var active = landscapeMode;
      if (active) {
        setLandscape(false);
        if (fullscreenActive()) exitFullscreen();
      } else {
        if (!fullscreenActive()) enterFullscreen(stage);
        setLandscape(true);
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
    showControls(false);
  }
  function loadVideo(value) {
    var normalized = value;
    if (normalized.indexOf("http://") !== 0 && normalized.indexOf("https://") !== 0) normalized = "https://" + normalized;
    input.value = normalized;
    stage.innerHTML = "";
    stage.style.transform = "";
    var oldMedia = stage.querySelector("iframe,video");
    if (oldMedia) oldMedia.style.transform = "";
    rotation = 0;
    setLandscape(false);
    if (controls) controls.hidden = true;
    hint.textContent = "Loading video…";

    var id = youtubeId(normalized);
    if (id) {
      embedFrame("https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&rel=0", "YouTube lesson");
      hint.textContent = "Use YouTube's own sound and speed controls. Rotate and Landscape work from the buttons below.";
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
      hint.textContent = "Use Vimeo's own sound and playback controls. Rotate and Landscape work below.";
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
      showControls(true);
      var play = byId("videoPlayPause"), volume = byId("videoVolume");
      var speed = byId("videoSpeed");
      if (play) play.onclick = function () {
        if (video.paused) video.play();
        else video.pause();
      };
      if (volume) volume.oninput = function () { video.volume = Number(volume.value); };
      if (speed) speed.onchange = function () { video.playbackRate = Number(speed.value); };
      hint.textContent = "Video loaded. Play, volume, speed, fullscreen, rotate and landscape controls are available.";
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
  showControls(false);
})();