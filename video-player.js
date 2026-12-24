(function () {
  function byId(id) { return document.getElementById(id); }
  var form = byId("videoLinkForm");
  var input = byId("videoLinkInput");
  var stage = byId("videoStage");
  var hint = byId("videoPlayerHint");
  var controls = byId("videoControls");
  var media = null;
  var rotation = 0;

  if (!form || !input || !stage || !hint) return;
  hint.textContent = "Player ready — paste a lesson link.";

  function youtubeId(value) {
    var match = value.match(/(?:youtu\\.be\\/|youtube\\.com\\/(?:watch\\?(?:.*&)?v=|embed\\/|shorts\\/|live\\/))([A-Za-z0-9_-]{11})/i);
    return match ? match[1] : null;
  }
  function addControls() {
    controls.hidden = false;
    var rotate = byId("videoRotate");
    if (rotate) rotate.onclick = function () {
      rotation = (rotation + 90) % 360;
      stage.style.transform = "rotate(" + rotation + "deg)";
      stage.style.transformOrigin = "center center";
      rotate.textContent = rotation ? rotation + "° Rotate" : "↻ Rotate";
    };
    var landscape = byId("videoLandscape");
    if (landscape) landscape.onclick = function () {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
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
  function loadVideo(value) {
    var normalized = value;
    if (normalized.indexOf("http://") !== 0 && normalized.indexOf("https://") !== 0) normalized = "https://" + normalized;
    input.value = normalized;
    stage.innerHTML = "";
    stage.style.transform = "";
    rotation = 0;
    media = null;
    if (controls) controls.hidden = true;
    hint.textContent = "Loading video…";

    var id = youtubeId(normalized);
    if (id) {
      var frame = document.createElement("iframe");
      frame.setAttribute("src", "https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&rel=0");
      frame.setAttribute("title", "Lesson video");
      frame.setAttribute("allow", "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture");
      frame.setAttribute("allowfullscreen", "allowfullscreen");
      frame.style.width = "100%";
      frame.style.height = "100%";
      frame.style.minHeight = "240px";
      frame.style.border = "0";
      stage.appendChild(frame);
      addControls();
      hint.textContent = "If the video stays blank, embedding may be blocked for this video or browser. Use the YouTube link below.";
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

    if (/\\.(mp4|webm|ogg|m4v)(\\?.*)?$/i.test(normalized)) {
      var video = document.createElement("video");
      video.src = normalized;
      video.controls = true;
      video.playsInline = true;
      video.style.width = "100%";
      video.style.height = "100%";
      stage.appendChild(video);
      media = video;
      addControls();
      hint.textContent = "Use the video controls for sound and speed.";
      return;
    }
    hint.textContent = "This link format is not supported. Paste a YouTube, Vimeo, or direct MP4/WebM link.";
    stage.innerHTML = '<div class="video-placeholder">Unsupported link<span>Paste a full YouTube or MP4 link.</span></div>';
  }

  form.addEventListener("submit", function (event) {
    if (event && event.preventDefault) event.preventDefault();
    var value = input.value.replace(/^\\s+|\\s+$/g, "");
    if (!value) {
      hint.textContent = "Paste a YouTube link first.";
      input.focus();
      return false;
    }
    loadVideo(value);
    return false;
  });
  var loadButton = byId("videoLoadButton");
  if (loadButton) loadButton.onclick = function (event) {
    if (event && event.preventDefault) event.preventDefault();
    if (form.requestSubmit) form.requestSubmit();
    else {
      var value = input.value.replace(/^\\s+|\\s+$/g, "");
      if (value) loadVideo(value);
      else hint.textContent = "Paste a YouTube link first.";
    }
    return false;
  };
  addControls();
})();