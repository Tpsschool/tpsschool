(function () {
  function byId(id) { return document.getElementById(id); }
  var form = byId("videoLinkForm"), input = byId("videoLinkInput");
  var stage = byId("videoStage"), hint = byId("videoPlayerHint");
  var controls = byId("videoControls"), landscapeMode = false, lockPending = false, videoPlayer = null;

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
    if (!request) return null;
    try { return request.call(element); }
    catch (e) { return null; }
  }
  function exitFullscreen() {
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) {
      try {
        var result = exit.call(document);
        if (result && result.catch) result.catch(function () {});
      } catch (e) {}
    }
  }
  function useLandscapeFallback() {
    document.body.classList.add("video-landscape-fallback");
    var button = byId("videoLandscape");
    if (button) button.textContent = "↙ Exit landscape";
  }
  function lockLandscape() {
    if (!landscapeMode || !fullscreenActive()) {
      useLandscapeFallback();
      return;
    }
    var orientation = window.screen && window.screen.orientation;
    if (!orientation || !orientation.lock) {
      useLandscapeFallback();
      return;
    }
    try {
      var result = orientation.lock("landscape");
      if (result && result.then) {
        result.then(function () {
          document.body.classList.remove("video-landscape-fallback");
        }).catch(useLandscapeFallback);
      } else {
        useLandscapeFallback();
      }
    } catch (e) { useLandscapeFallback(); }
  }
  function setLandscapeOff() {
    landscapeMode = false;
    lockPending = false;
    var orientation = window.screen && window.screen.orientation;
    if (orientation && orientation.unlock) {
      try { orientation.unlock(); } catch (e) {}
    }
    document.body.classList.remove("video-landscape-fallback");
    var button = byId("videoLandscape");
    if (button) button.textContent = "▱ Landscape";
  }
  function showControls() {
    if (controls) controls.hidden = false;
    var landscape = byId("videoLandscape");
    if (!landscape || landscape.dataset.bound === "1") return;
    landscape.dataset.bound = "1";
    landscape.onclick = function () {
      if (landscapeMode) {
        setLandscapeOff();
        if (fullscreenActive()) exitFullscreen();
        return;
      }
      landscapeMode = true;
      var button = byId("videoLandscape");
      if (button) button.textContent = "↙ Exit landscape";
      var shell = document.querySelector(".video-standalone-shell") || document.documentElement;
      var result = enterFullscreen(shell);
      if (result && result.then) {
        result.then(function () { lockLandscape(); }).catch(useLandscapeFallback);
      } else if (fullscreenActive()) {
        lockLandscape();
      } else {
        useLandscapeFallback();
      }
    };
  }
  document.addEventListener("fullscreenchange", function () {
    if (landscapeMode && fullscreenActive() && lockPending) {
      lockPending = false;
      lockLandscape();
    }
  });
  document.addEventListener("webkitfullscreenchange", function () {
    if (landscapeMode && fullscreenActive() && lockPending) {
      lockPending = false;
      lockLandscape();
    }
  });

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
    if (landscapeMode) {
      setLandscapeOff();
      if (fullscreenActive()) exitFullscreen();
    }
    if (videoPlayer) { try { videoPlayer.dispose(); } catch (e) {} videoPlayer = null; }\n    stage.innerHTML = "";
    if (controls) controls.hidden = true;
    hint.textContent = "Loading video…";

    var id = youtubeId(normalized);
    if (id) {
      embedFrame("https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&rel=0", "YouTube lesson");
      hint.textContent = "Use YouTube's own sound and speed controls. Use Landscape for a wider view.";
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
      hint.textContent = "Use Vimeo's own sound and playback controls. Use Landscape for a wider view.";
      return;
    }
    if (/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(normalized)) {
      var video = document.createElement("video");
      video.id = "tpsVideoJsPlayer";
      video.className = "video-js vjs-default-skin vjs-big-play-centered";
      video.setAttribute("controls", "");
      video.setAttribute("playsinline", "");
      video.setAttribute("preload", "metadata");
      video.setAttribute("data-setup", "{}");
      var source = document.createElement("source");
      source.src = normalized;
      source.type = /\.webm(\?.*)?$/i.test(normalized) ? "video/webm" : (/\.ogg(\?.*)?$/i.test(normalized) ? "video/ogg" : "video/mp4");
      video.appendChild(source);
      stage.appendChild(video);
      if (window.videojs) {
        videoPlayer = window.videojs(video, {
          controls: true,
          fluid: true,
          responsive: true,
          playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
          controlBar: { volumePanel: { inline: false } }
        });
        videoPlayer.ready(function () {
          this.on("error", function () {
            hint.textContent = "This video could not be played. Check the video link or format.";
          });
        });
      } else {
        video.controls = true;
        video.style.width = "100%";
      }
      showControls();
      hint.textContent = "Video.js player ready. Speed, volume and fullscreen controls are available.";
      return;
    }
    hint.textContent = "Unsupported link. Paste a YouTube, Vimeo, or direct MP4/WebM link.";
    stage.innerHTML = '<div class="video-placeholder">Unsupported link<span>Paste a full YouTube, Vimeo or MP4 link.</span></div>';
  }
  form.addEventListener("submit", function (event) {
    if (event && event.preventDefault) event.preventDefault();
    var value = input.value.replace(/^\\s+|\\s+$/g, "");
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