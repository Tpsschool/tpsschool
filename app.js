// TPS School — public school file hub with Google-only uploader sign-in.
// 1) Paste your Firebase web configuration below.
// 2) Keep the Firebase project in test/development only until rules are reviewed.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, updateDoc, deleteDoc, doc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCDWL-pjSpRid_kbafezVpbQfaKrQP1iIw",
  authDomain: "sunnyclassdrive-58e61.firebaseapp.com",
  projectId: "sunnyclassdrive-58e61",
  storageBucket: "sunnyclassdrive-58e61.firebasestorage.app",
  messagingSenderId: "1063881906992",
  appId: "1:1063881906992:web:c2bc072c0ea1d7754f06f5",
  measurementId: "G-KBMG45J2LS"
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  "pdf","ppt","pptx","doc","docx","xls","xlsx","txt","png","jpg","jpeg","webp"
]);

const $ = (id) => document.getElementById(id);
const fileList = $("fileList");
const toastEl = $("toast");
let allFiles = [];
let allNotices = [];
let activeFilter = "all";
let selectedLibraryClass = "";
let selectedLibrarySubject = "";
const CLASSES = ["Class 9", "Class 10"];
const SUBJECTS = ["English", "Sanskrit", "Urdu", "Mathematics", "Science", "Social Science"];
let db, auth, currentUser = null;
const SUPABASE_URL = "https://vwewwowlpaqdtutyniou.supabase.co";
const EDGE_UPLOAD_URL = SUPABASE_URL + "/functions/v1/upload-file";
const EDGE_DELETE_URL = SUPABASE_URL + "/functions/v1/delete-file";
const EDGE_RENAME_URL = SUPABASE_URL + "/functions/v1/rename-file";
const EDGE_STORAGE_USAGE_URL = SUPABASE_URL + "/functions/v1/storage-usage";
// Replace this with your Firebase Authentication UID to enable admin controls.
const ADMIN_FIREBASE_UIDS = new Set([
  "PzIm63AR4yZg3yqB5RjecaJ5D4J2",
  "QWd1iO1NmOeN3SuWwYEXiGrsZqC3",
  "iTiM8SRYz3OIvNJURoo3QkiuLrr1"
]);
function isAdmin(user = currentUser) {
  return !!user && ADMIN_FIREBASE_UIDS.has(user.uid);
}
async function loadAdminStorageUsage(user) {
  const panel = $("adminStorageUsage");
  const output = $("storageUsageText");
  if (!panel || !output) return;
  panel.hidden = !isAdmin(user);
  if (!isAdmin(user)) return;
  output.textContent = "Loading storage details…";
  try {
    const token = await user.getIdToken();
    const response = await fetch(EDGE_STORAGE_USAGE_URL, {
      method: "POST",
      headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
      body: "{}"
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Storage report unavailable.");
    const used = result.usedBytes ? formatSize(result.usedBytes) : "0 B";
    const remaining = result.remainingBytes ? formatSize(result.remainingBytes) : "0 B";
    output.textContent = used + " used · " + remaining + " remaining of " + formatSize(result.totalBytes);
  } catch (error) {
    console.error("Admin storage report:", error);
    output.textContent = "Could not load storage usage.";
  }
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove("show"), 3500);
}
function configReady() {
  return firebaseConfig.apiKey !== "PASTE_YOUR_API_KEY" &&
    firebaseConfig.projectId !== "YOUR_PROJECT_ID";
}
function extension(name) { return (name.split(".").pop() || "").toLowerCase(); }
function category(file) {
  const ext = extension(file.name);
  if (ext === "pdf") return "PDF";
  if (["ppt","pptx"].includes(ext)) return "PPT";
  if (["doc","docx","xls","xlsx","txt"].includes(ext)) return "DOC";
  if (["png","jpg","jpeg","webp"].includes(ext)) return "IMAGE";
  return "OTHER";
}
function formatSize(bytes) {
  if (!bytes) return "—";
  const units = ["B","KB","MB","GB"];
  let size = bytes, index = 0;
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++; }
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
function formatDate(value) {
  if (!value) return "Just now";
  const date = value.toDate ? value.toDate() : new Date(value);
  return date.toLocaleDateString(undefined, { day:"numeric", month:"short", year:"numeric" });
}
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[char]));
}
function getFavouriteIds() {
  try { return new Set(JSON.parse(localStorage.getItem("scd-favourites") || "[]")); }
  catch (_) { return new Set(); }
}
let favouriteIds = getFavouriteIds();
let viewMode = "list";

function toggleFavourite(id) {
  if (favouriteIds.has(id)) favouriteIds.delete(id);
  else favouriteIds.add(id);
  try { localStorage.setItem("scd-favourites", JSON.stringify([...favouriteIds])); }
  catch (_) { toast("Could not save favourites on this device."); }
  renderFiles();
}
let pdfJsPromise = null;
let activePdfTask = null;
let activePdfDocument = null;
let activePdfRenderTask = null;
let activePdfPage = 1;

function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfJsPromise) return pdfJsPromise;
  pdfJsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.async = true;
    script.onload = () => {
      if (!window.pdfjsLib) return reject(new Error("PDF viewer library did not initialise."));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      resolve(window.pdfjsLib);
    };
    script.onerror = () => reject(new Error("Could not load the PDF viewer. Check the internet connection and try again."));
    document.head.appendChild(script);
  });
  return pdfJsPromise;
}

async function renderActivePdfPage() {
  if (!activePdfDocument) return;
  const body = $("previewBody");
  const canvas = body.querySelector("canvas");
  const status = body.querySelector("[data-pdf-status]");
  const pageLabel = body.querySelector("[data-pdf-page]");
  const previous = body.querySelector("[data-pdf-prev]");
  const next = body.querySelector("[data-pdf-next]");
  if (!canvas) return;
  if (activePdfRenderTask) {
    try { activePdfRenderTask.cancel(); } catch (_) {}
    activePdfRenderTask = null;
  }
  try {
    const page = await activePdfDocument.getPage(activePdfPage);
    const base = page.getViewport({scale:1});
    const maxWidth = Math.max(260, Math.min(body.clientWidth - 24, 1000));
    const scale = Math.min(1.5, maxWidth / base.width);
    const viewport = page.getViewport({scale});
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = Math.floor(viewport.width) + "px";
    canvas.style.height = Math.floor(viewport.height) + "px";
    const context = canvas.getContext("2d", {alpha:false});
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    activePdfRenderTask = page.render({canvasContext:context, viewport});
    await activePdfRenderTask.promise;
    if (status) status.textContent = "Page " + activePdfPage + " of " + activePdfDocument.numPages;
    if (pageLabel) pageLabel.textContent = activePdfPage + " / " + activePdfDocument.numPages;
    if (previous) previous.disabled = activePdfPage <= 1;
    if (next) next.disabled = activePdfPage >= activePdfDocument.numPages;
  } catch (error) {
    if (error?.name !== "RenderingCancelledException") console.error("PDF page render:", error);
  }
}

async function openPreview(file) {
  const modal = $("previewModal");
  const body = $("previewBody");
  const title = $("previewTitle");
  const open = $("previewOpen");
  const download = $("previewDownload");
  const url = file.downloadURL || "";
  const type = category(file);
  title.textContent = file.name || "File preview";
  open.href = url;
  download.href = url;
  body.innerHTML = "";
  if (activePdfTask) { try { await activePdfTask.destroy(); } catch (_) {} }
  activePdfTask = null;
  activePdfDocument = null;
  activePdfRenderTask = null;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  if (type === "PDF") {
    body.innerHTML = '<div class="pdf-viewer"><div class="pdf-viewer-toolbar"><button type="button" data-pdf-prev disabled>‹</button><span data-pdf-page>Loading PDF…</span><button type="button" data-pdf-next disabled>›</button></div><p class="pdf-viewer-status" data-pdf-status>Preparing document…</p><canvas aria-label="PDF page preview"></canvas></div>';
    body.querySelector("[data-pdf-prev]").addEventListener("click", async () => { if (activePdfPage > 1) { activePdfPage--; await renderActivePdfPage(); } });
    body.querySelector("[data-pdf-next]").addEventListener("click", async () => { if (activePdfDocument && activePdfPage < activePdfDocument.numPages) { activePdfPage++; await renderActivePdfPage(); } });
    try {
      const pdfjs = await loadPdfJs();
      activePdfPage = 1;
      activePdfTask = pdfjs.getDocument({url, withCredentials:false});
      activePdfDocument = await activePdfTask.promise;
      if (modal.hidden) return;
      await renderActivePdfPage();
    } catch (error) {
      console.error("PDF preview failed:", error);
      body.innerHTML = '<div class="preview-unavailable"><strong>PDF preview could not be loaded.</strong><p>Use “Open in new tab” or “Download file”. If those also fail, the file link or storage response needs checking.</p></div>';
    }
  } else if (type === "IMAGE") {
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.src = url;
    image.alt = file.name || "Image preview";
    image.className = "preview-image";
    body.appendChild(image);
  } else {
    const message = document.createElement("div");
    message.className = "preview-unavailable";
    message.innerHTML = "<strong>Preview isn't available for this file type.</strong><p>You can open it in a new tab or download it.</p>";
    body.appendChild(message);
  }
}
function closePreview() {
  $("previewModal").hidden = true;
  $("previewBody").innerHTML = "";
  if (activePdfRenderTask) { try { activePdfRenderTask.cancel(); } catch (_) {} }
  if (activePdfTask) { try { activePdfTask.destroy(); } catch (_) {} }
  activePdfTask = null;
  activePdfDocument = null;
  activePdfRenderTask = null;
  document.body.classList.remove("modal-open");
}
function renderFolderBrowser() {
  const browser = $("folderBrowser");
  const filesSection = $("filesSection");
  if (!browser) return;
  const searchActive = !!$("searchInput").value.trim();
  browser.hidden = activeFilter === "FAVOURITES" || searchActive;
  if (!selectedLibraryClass) {
    browser.innerHTML = `
      <div class="folder-browser-heading"><div><p class="eyebrow">BROWSE YOUR LIBRARY</p><h2>Select your class</h2><p>Choose a class to see its subject folders.</p></div></div>
      <div class="folder-card-grid">
        ${CLASSES.map(className => {
          const count = allFiles.filter(file => file.className === className).length;
          return `<button class="folder-card class-folder-card" type="button" data-class-folder="${safeText(className)}"><span class="folder-card-icon">▰</span><strong>${safeText(className)}</strong><small>${count} file${count === 1 ? "" : "s"}</small></button>`;
        }).join("")}
      </div>`;
  } else if (!selectedLibrarySubject) {
    browser.innerHTML = `
      <div class="folder-browser-heading"><button class="folder-back-btn" type="button" data-folder-back="classes">← All classes</button><p class="eyebrow">SELECTED CLASS</p><h2>${safeText(selectedLibraryClass)} — Choose a subject</h2></div>
      <div class="folder-card-grid subject-folder-grid">
        ${SUBJECTS.map(subject => {
          const count = allFiles.filter(file => file.className === selectedLibraryClass && file.subject === subject).length;
          return `<button class="folder-card subject-folder-card" type="button" data-subject-folder="${safeText(subject)}"><span class="folder-card-icon">📁</span><strong>${safeText(subject)}</strong><small>${count} file${count === 1 ? "" : "s"}</small></button>`;
        }).join("")}
      </div>`;
  } else {
    browser.innerHTML = `
      <div class="folder-browser-heading"><button class="folder-back-btn" type="button" data-folder-back="subjects">← ${safeText(selectedLibraryClass)} subjects</button><p class="eyebrow">OPEN FOLDER</p><h2>${safeText(selectedLibraryClass)} / ${safeText(selectedLibrarySubject)}</h2></div>`;
  }
  if (filesSection) filesSection.hidden = !selectedLibrarySubject && !searchActive && activeFilter === "all";
}


let adminManagerMode = false;
function renderAdminFileManager() {
  const section = $("adminFileManager");
  if (!section || !isAdmin()) return;
  const search = ($("adminManagerSearch")?.value || "").trim().toLowerCase();
  const classFilter = $("adminManagerClass")?.value || "";
  const subjectFilter = $("adminManagerSubject")?.value || "";
  const visible = allFiles.filter(file =>
    (!search || String(file.name || "").toLowerCase().includes(search) || String(file.originalName || "").toLowerCase().includes(search)) &&
    (!classFilter || file.className === classFilter) &&
    (!subjectFilter || file.subject === subjectFilter)
  ).sort((a,b) => {
    const at = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
    const bt = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
    return bt-at;
  });
  $("adminManagerCount").textContent = visible.length + " of " + allFiles.length + " files";
  const selected = new Set([...document.querySelectorAll("[data-manager-select]:checked")].map(input => input.value));
  const list = $("adminManagerList");
  if (!visible.length) {
    list.innerHTML = '<p class="admin-manager-empty">No files match these filters.</p>';
  } else {
    list.innerHTML = visible.map(file => {
      const checked = selected.has(file.id) ? "checked" : "";
      const type = category(file);
      const typeLabel = type === "IMAGE" ? "IMAGE" : type;
      const fileIcon = type === "PDF" ? "PDF" : type === "PPT" ? "PPT" : type === "IMAGE" ? "IMG" : type === "DOC" ? "DOC" : "FILE";
      return `<article class="admin-manager-card">
        <div class="admin-manager-card-top">
          <input type="checkbox" data-manager-select value="${safeText(file.id)}" aria-label="Select ${safeText(file.name)}" ${checked}>
          <span class="admin-manager-file-icon ${type.toLowerCase()}">${fileIcon}</span>
          <span class="admin-manager-type">${typeLabel}</span>
        </div>
        <div class="admin-manager-file"><strong title="${safeText(file.name)}">${safeText(file.name)}</strong><small>${safeText(file.className || "Unsorted")} · ${safeText(file.subject || "No subject")}</small></div>
        <div class="admin-manager-card-meta"><span>${formatSize(file.size)}</span><span>Uploaded ${formatDate(file.createdAt)}</span></div>
        <div class="admin-manager-card-actions">
          <button type="button" class="admin-manager-preview" data-manager-preview="${safeText(file.id)}">Preview here</button>
          <button type="button" class="admin-manager-open" data-manager-open="${safeText(file.id)}">Open file ↗</button>
          <button type="button" class="admin-manager-single-delete" data-manager-delete="${safeText(file.id)}" aria-label="Delete ${safeText(file.name)}" title="Delete file">×</button>
        </div>
      </article>`;
    }).join("");
  }
  const selectedCount = document.querySelectorAll("[data-manager-select]:checked").length;
  $("adminManagerDeleteSelected").disabled = selectedCount === 0;
  $("adminManagerDeleteSelected").textContent = "Delete selected (" + selectedCount + ")";
  const selectAll = $("adminManagerSelectAll");
  if (selectAll) {
    selectAll.checked = visible.length > 0 && visible.every(file => selected.has(file.id));
    selectAll.indeterminate = selected.size > 0 && !selectAll.checked;
  }
}
async function deleteAdminManagedFile(file) {
  if (!isAdmin() || !currentUser) throw new Error("Admin access required.");
  const token = await currentUser.getIdToken();
  const response = await fetch(EDGE_DELETE_URL, {
    method: "POST",
    headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ fileId: file.id })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = [result.error, result.storageStatus ? "Storage status: " + result.storageStatus : "", result.storageError || ""].filter(Boolean).join(" — ");
    throw new Error(detail || "Could not delete file from storage.");
  }
  await deleteDoc(doc(db, "schoolFiles", file.id));
  favouriteIds.delete(file.id);
}

function renderFiles() {
  renderFolderBrowser();
  const search = $("searchInput").value.trim().toLowerCase();
  if (!selectedLibrarySubject && !search && activeFilter === "all") {
    $("totalFiles").textContent = allFiles.length;
    $("totalPpt").textContent = allFiles.filter(f => category(f) === "PPT").length;
    $("totalDocs").textContent = allFiles.filter(f => ["PDF","DOC"].includes(category(f))).length;
    $("allCount").textContent = allFiles.length;
    $("favouriteCount").textContent = favouriteIds.size;
    return;
  }
  const globalSearch = !selectedLibrarySubject && !!search;
  const globalView = !selectedLibrarySubject && !selectedLibraryClass && (!!search || activeFilter !== "all");
  const selectedClass = globalView ? "all" : (selectedLibraryClass || "all");
  const selectedSubject = globalView ? "all" : (selectedLibrarySubject || "all");
  let shown = allFiles.filter(file => {
    if (selectedClass !== "all" && file.className !== selectedClass) return false;
    if (selectedSubject !== "all" && file.subject !== selectedSubject) return false;
    const matchesCategory = activeFilter === "all" || activeFilter === "FAVOURITES"
      ? (activeFilter !== "FAVOURITES" || favouriteIds.has(file.id))
      : category(file) === activeFilter;
    const matchesSearch = String(file.name || "").toLowerCase().includes(search);
    return matchesCategory && matchesSearch;
  });
  const sort = $("sortSelect").value;
  shown.sort((a,b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "size") return (b.size || 0) - (a.size || 0);
    const aTime = a.createdAt?.toMillis?.() || 0;
    const bTime = b.createdAt?.toMillis?.() || 0;
    return sort === "oldest" ? aTime - bTime : bTime - aTime;
  });

  $("totalFiles").textContent = allFiles.length;
  $("totalPpt").textContent = allFiles.filter(f => category(f) === "PPT").length;
  $("totalDocs").textContent = allFiles.filter(f => ["PDF","DOC"].includes(category(f))).length;
  $("allCount").textContent = allFiles.length;
  $("favouriteCount").textContent = favouriteIds.size;
  $("filesHeading").textContent = globalSearch ? `Search results for “${$("searchInput").value.trim()}”` : activeFilter === "FAVOURITES" ? "Favourite files" : activeFilter !== "all" ? `${activeFilter} files` : `${selectedLibraryClass} / ${selectedLibrarySubject} files`;
  fileList.classList.toggle("grid-view", viewMode === "grid");
  fileList.parentElement.classList.toggle("grid-mode", viewMode === "grid");

  if (!shown.length) {
    fileList.innerHTML = `<div class="empty-state"><div>☁</div><h3>${activeFilter === "FAVOURITES" ? "No favourites yet" : allFiles.length ? "No matching files" : "No files uploaded yet"}</h3><p>${activeFilter === "FAVOURITES" ? "Tap the star on any file to save it here." : allFiles.length ? "Try another search or category." : "Upload the first file to your school workspace."}</p></div>`;
    return;
  }
  fileList.innerHTML = shown.map(file => {
    const type = category(file);
    const iconClass = type === "PDF" ? "pdf" : type === "PPT" ? "ppt" : type === "DOC" ? "doc" : type === "IMAGE" ? "image" : "other";
    const icon = type === "PDF" ? "PDF" : type === "PPT" ? "PPT" : type === "DOC" ? "DOC" : type === "IMAGE" ? "IMG" : "FILE";
    const fav = favouriteIds.has(file.id);
    const isOwner = !!currentUser && file.uploadedBy === currentUser.uid;
    const adminUser = isAdmin();
    const canManage = isOwner || adminUser;
    return `<div class="file-row">
      <div class="file-name"><div class="file-symbol ${iconClass}">${icon}</div><div style="min-width:0"><strong title="${safeText(file.name)}">${safeText(file.name)}</strong><small>${safeText(file.className || "Unsorted")} · ${safeText(file.subject || "No subject")} · ${safeText(file.originalName || file.name)}</small></div></div>
      <div class="file-meta"><span class="type-tag">${type}</span></div>
      <div class="file-meta file-size">${formatSize(file.size)}</div>
      <div class="file-meta file-date">${formatDate(file.createdAt)}</div>
      <div class="file-actions">
        <button class="row-action preview-btn" type="button" data-preview="${safeText(file.id)}" title="Preview file" aria-label="Preview ${safeText(file.name)}">◉</button>
        <button class="row-action favourite-btn ${fav ? "is-favourite" : ""}" type="button" data-favourite="${safeText(file.id)}" title="${fav ? "Remove favourite" : "Add favourite"}" aria-label="${fav ? "Remove from" : "Add to"} favourites">${fav ? "★" : "☆"}</button>
        <button class="download-btn" title="Download ${safeText(file.name)}" aria-label="Download ${safeText(file.name)}" data-download="${safeText(file.downloadURL)}">↓</button>
        ${canManage ? `<button class="row-action" type="button" data-rename="${safeText(file.id)}" title="Rename file" aria-label="Rename ${safeText(file.name)}">✎</button><button class="row-action delete-file-btn" type="button" data-delete="${safeText(file.id)}" title="Delete file" aria-label="Delete ${safeText(file.name)}">×</button>` : ""}
      </div>
    </div>`;
  }).join("");
}
async function uploadOne(file) {
  const className = $("uploadClass").value;
  const subject = $("uploadSubject").value;
  if (!CLASSES.includes(className) || !SUBJECTS.includes(subject)) throw new Error("Choose Class 9 or Class 10 and one subject before uploading.");
  if (!currentUser) throw new Error("Please sign in before uploading.");
  const ext = extension(file.name);
  if (!ALLOWED_EXTENSIONS.has(ext)) throw new Error(file.name + ": file type not supported.");
  if (file.size > MAX_FILE_SIZE) throw new Error(file.name + ": larger than 50 MB.");
  if (!file.size) throw new Error(file.name + ": empty files cannot be uploaded.");
  const safeName = file.name.replace(/[^\w.\-() ]/g, "_").slice(0, 100);
  const token = await currentUser.getIdToken();
  $("uploadProgress").hidden = false;
  $("progressTitle").textContent = "Uploading " + file.name;
  $("progressDetail").textContent = "Please keep this page open.";
  $("progressPercent").textContent = "Uploading…";
  $("progressBar").style.width = "0%";
  const response = await fetch(EDGE_UPLOAD_URL, {
    method: "POST",
    headers: { "Authorization": "Bearer " + token, "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(safeName) },
    body: file
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Upload failed (" + response.status + ").");
  if (!result.path || !result.publicUrl) throw new Error("Upload service returned an incomplete response.");
  $("progressPercent").textContent = "100%";
  $("progressBar").style.width = "100%";
  await addDoc(collection(db, "schoolFiles"), { name: safeName, originalName: safeName, storagePath: result.path, downloadURL: result.publicUrl, size: file.size, contentType: file.type || "application/octet-stream", uploadedBy: currentUser.uid, className, subject, createdAt: serverTimestamp() });
}
const uploadSuccessAudio = new Audio("./assets/Fahhh- sound effect (HD).mp3");
uploadSuccessAudio.preload = "auto";
function prepareUploadChime() { uploadSuccessAudio.load(); }
function playUploadChime() {
  try {
    uploadSuccessAudio.pause();
    uploadSuccessAudio.currentTime = 0;
    uploadSuccessAudio.play().catch(error => console.warn("Upload success sound could not play:", error));
  } catch (error) {
    console.warn("Upload success sound is unavailable:", error);
  }
}

function showUploadLoading() {
  const screen = $("uploadSuccessScreen");
  if (!screen) return;
  screen.classList.add("is-loading");
  $("uploadSuccessTitle").textContent = "Uploading your file…";
  $("uploadSuccessMessage").textContent = "Please wait while your file is securely added to TPS School.";
  screen.hidden = false;
  document.body.classList.add("modal-open");
}
function showUploadSuccess(successCount, failedCount) {
  const screen = $("uploadSuccessScreen");
  if (!screen) return;
  screen.classList.remove("is-loading");
  playUploadChime();
  $("uploadSuccessTitle").textContent = failedCount ? "Upload Partially Complete" : "Upload Successful!";
  $("uploadSuccessMessage").textContent = failedCount
    ? successCount + " file" + (successCount === 1 ? "" : "s") + " saved successfully. " + failedCount + " could not be uploaded."
    : successCount + " file" + (successCount === 1 ? "" : "s") + " safely added to the school library.";
  window.setTimeout(() => {
    window.location.href = "./?skipIntro=1";
  }, 2500);
}
async function handleFiles(files) {
  if (!files?.length) return;
  if (!currentUser) { toast("Please sign in to upload files."); return; }
  if (!configReady()) {
    toast("First add your Firebase configuration in app.js.");
    return;
  }
  prepareUploadChime();
  showUploadLoading();
  let successCount = 0;
  let failedCount = 0;
  for (const file of files) {
    try {
      await uploadOne(file);
      successCount += 1;
    } catch (error) {
      failedCount += 1;
      console.error(error);
      toast(error.message || `Could not upload ${file.name}.`);
    }
  }
  $("uploadProgress").hidden = true;
  $("fileInput").value = "";
  if (successCount) {
    showUploadSuccess(successCount, failedCount);
  } else {
    const screen = $("uploadSuccessScreen");
    if (screen) {
      screen.hidden = true;
      screen.classList.remove("is-loading");
    }
    document.body.classList.remove("modal-open");
  }
}
function renderNotices() {
  const list = $("noticeList");
  if (!list) return;
  const adminUser = isAdmin();
  if (!allNotices.length) {
    list.innerHTML = '<p class="notice-empty">No announcements yet.</p>';
    return;
  }
  list.innerHTML = allNotices.map(notice => `
    <article class="notice-card">
      <div><strong>${safeText(notice.title || "Announcement")}</strong><p>${safeText(notice.message || "")}</p><small>${formatDate(notice.createdAt)}</small></div>
      ${adminUser ? `<button type="button" class="row-action" data-delete-notice="${safeText(notice.id)}" aria-label="Delete announcement">×</button>` : ""}
    </article>`).join("");
}
function installAuthUI() {
  document.querySelector(".topbar").insertAdjacentHTML("afterend",
    '<section class="auth-panel" id="authPanel"></section>' +
    '<div class="auth-form" id="authForm" hidden>' +
    '<strong>Welcome to TPS School</strong>' +
    '<p class="auth-intro">Continue with Google, or use your email and password. New email accounts must verify their email address.</p>' +
    '<button class="auth-action auth-wide google-auth-btn" id="googleSignIn" type="button"><span class="google-mark" aria-hidden="true">G</span> Continue with Google</button>' +
    '<div class="auth-divider"><span>OR</span></div>' +
    '<form id="emailAuthForm">' +
    '<label for="authEmail">Email address<input id="authEmail" type="email" autocomplete="email" placeholder="you@example.com" required></label>' +
    '<label for="authPassword">Password<input id="authPassword" type="password" autocomplete="current-password" minlength="6" placeholder="At least 6 characters" required></label>' +
    '<button class="auth-action auth-wide email-auth-btn" id="emailAuthSubmit" type="submit">Create account</button>' +
    '</form>' +
    '<button class="auth-mode-toggle" id="forgotPasswordBtn" type="button" hidden>Forgot password?</button>' +
    '<button class="auth-mode-toggle" id="authModeToggle" type="button">Already registered? Sign in</button>' +
    '<button class="auth-action auth-wide" id="closeAuth" type="button">Close</button>' +
    '<p id="authMessage" aria-live="polite"></p></div>');
  let createMode = true;
  const message = text => { $("authMessage").textContent = text; };
  const modeButton = $("authModeToggle");
  const submitButton = $("emailAuthSubmit");
  const passwordInput = $("authPassword");
  const updateMode = () => {
    submitButton.textContent = createMode ? "Create account" : "Sign in with email";
    passwordInput.autocomplete = createMode ? "new-password" : "current-password";
    modeButton.textContent = createMode ? "Already registered? Sign in" : "New to TPS School? Create account";
    $("forgotPasswordBtn").hidden = createMode;
    message("");
  };
  modeButton.addEventListener("click", () => { createMode = !createMode; updateMode(); });
  $("forgotPasswordBtn").addEventListener("click", async () => {
    const email = $("authEmail").value.trim();
    if (!email) {
      message("Enter your email address first, then tap Forgot password? again.");
      $("authEmail").focus();
      return;
    }
    const resetButton = $("forgotPasswordBtn");
    resetButton.disabled = true;
    message("Sending password reset email…");
    try {
      await sendPasswordResetEmail(auth, email);
      message("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.");
    } catch (error) {
      const messages = {
        "auth/invalid-email":"Enter a valid email address.",
        "auth/user-not-found":"If an account exists for this email, a password reset link will be sent.",
        "auth/too-many-requests":"Too many attempts. Please wait and try again."
      };
      message(messages[error.code] || "Could not send the reset email. Please try again.");
    } finally {
      resetButton.disabled = false;
    }
  });
  $("googleSignIn").addEventListener("click", async () => {
    const button = $("googleSignIn");
    button.disabled = true;
    message("Opening Google sign-in…");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
      $("authForm").hidden = true;
      toast("Signed in with Google.");
    } catch (error) {
      message(error.code === "auth/popup-closed-by-user"
        ? "Sign-in was cancelled. You can try again."
        : error.message || "Google sign-in failed. Please try again.");
    } finally {
      button.disabled = false;
    }
  });
  $("emailAuthForm").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("authEmail").value.trim();
    const password = passwordInput.value;
    submitButton.disabled = true;
    message(createMode ? "Creating your account…" : "Signing you in…");
    try {
      if (createMode) {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(credential.user);
        await signOut(auth);
        message("Account created. Check your inbox and verify your email, then return here and sign in.");
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user);
          await signOut(auth);
          message("Please verify your email first. We sent you a fresh verification link.");
          return;
        }
        $("authForm").hidden = true;
        toast("Signed in successfully.");
      }
    } catch (error) {
      const messages = {
        "auth/email-already-in-use":"This email already has an account. Switch to Sign in.",
        "auth/weak-password":"Choose a password with at least 6 characters.",
        "auth/invalid-email":"Enter a valid email address.",
        "auth/invalid-credential":"Email or password is incorrect.",
        "auth/user-disabled":"This account has been disabled.",
        "auth/too-many-requests":"Too many attempts. Please wait and try again."
      };
      message(messages[error.code] || error.message || "Email sign-in failed. Please try again.");
    } finally {
      submitButton.disabled = false;
    }
  });
  $("closeAuth").addEventListener("click", () => { $("authForm").hidden = true; });
}
function connectFirebase() {
  if (!configReady()) {
    fileList.innerHTML = `<div class="empty-state"><div>☁</div><h3>Firebase setup required</h3><p>Follow SETUP.md and add your Firebase web config in app.js.</p></div>`;
    $("totalFiles").textContent = "—";
    $("totalPpt").textContent = "—";
    $("totalDocs").textContent = "—";
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    installAuthUI();
    onAuthStateChanged(auth, user => {
      currentUser = user;
      const adminUser = isAdmin(user);
      $("postNoticeBtn").hidden = !adminUser;
      $("adminFileManagerNav").hidden = !adminUser;
      if (!adminUser) { adminManagerMode = false; $("adminFileManager").hidden = true; }
      const panel = $("authPanel");
      if (user) {
        panel.innerHTML = '<div class="auth-status">Signed in as <strong>' + safeText(user.displayName || user.email || "Google user") + '</strong><button class="auth-action" id="signOutBtn">Sign out</button></div>';
        $("uploadTopBtn").hidden = false;
        $("signOutBtn").addEventListener("click", () => signOut(auth).catch(error => toast(error.message)));
      } else {
        panel.innerHTML = '<div class="auth-status">Sign in to upload. Anyone can browse and download.<button class="auth-action" id="showAuthBtn">Sign in / Register</button></div>';
        $("uploadTopBtn").hidden = true;
        $("showAuthBtn").addEventListener("click", () => { $("authForm").hidden = false; });
      }
      renderFiles();
      renderNotices();
      loadAdminStorageUsage(user);
    });
    const noticesQuery = query(collection(db, "notices"), orderBy("createdAt", "desc"));
    onSnapshot(noticesQuery, snapshot => {
      allNotices = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
      renderNotices();
    }, error => { console.error(error); toast("Could not load announcements."); });
    renderFolderBrowser();
    const filesQuery = query(collection(db, "schoolFiles"), orderBy("createdAt", "desc"));
    onSnapshot(filesQuery, snapshot => {
      allFiles = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      renderFiles();
      renderAdminFileManager();
    }, error => {
      console.error(error);
      fileList.innerHTML = `<div class="empty-state"><div>⚠</div><h3>Could not load files</h3><p>Check Firestore rules and internet connection.</p></div>`;
      toast("Firebase error. Check your project setup and rules.");
    });
  } catch (error) {
    console.error(error);
    toast("Firebase configuration is invalid. Check app.js.");
  }
}

function closeNoticeForm() {
  $("noticeFormModal").hidden = true;
  $("noticeForm").reset();
  $("publishNoticeBtn").disabled = false;
  $("publishNoticeBtn").textContent = "Publish Notice";
  document.body.classList.remove("modal-open");
}

$("postNoticeBtn").addEventListener("click", () => {
  if (!isAdmin()) return toast("Admin access required.");
  $("noticeFormModal").hidden = false;
  document.body.classList.add("modal-open");
  $("noticeTitle").focus();
});

$("cancelNoticeBtn").addEventListener("click", closeNoticeForm);
$("cancelNoticeBtnBottom").addEventListener("click", closeNoticeForm);
$("noticeFormModal").addEventListener("click", event => {
  if (event.target.matches("[data-close-notice]")) closeNoticeForm();
});
$("noticeForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!isAdmin()) return toast("Admin access required.");
  const title = $("noticeTitle").value.trim();
  const message = $("noticeMessage").value.trim();
  if (!title || !message) return toast("Enter both a title and message.");
  const publishButton = $("publishNoticeBtn");
  publishButton.disabled = true;
  publishButton.textContent = "Publishing…";
  try {
    await addDoc(collection(db, "notices"), { title: title.slice(0,100), message: message.slice(0,1000), postedBy: currentUser.uid, createdAt: serverTimestamp() });
    closeNoticeForm();
    toast("Announcement published.");
  } catch (error) {
    console.error(error);
    toast("Could not publish announcement.");
    publishButton.disabled = false;
    publishButton.textContent = "Publish Notice";
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("noticeFormModal").hidden) closeNoticeForm();
});
$("noticeList").addEventListener("click", async event => {
  const button = event.target.closest("[data-delete-notice]");
  if (!button) return;
  if (!isAdmin()) return toast("Admin access required.");
  if (!window.confirm("Delete this announcement?")) return;
  try { await deleteDoc(doc(db, "notices", button.dataset.deleteNotice)); toast("Announcement deleted."); }
  catch (error) { console.error(error); toast("Could not delete announcement."); }
});
function closeUploadOptions() {
  $("uploadOptionsModal").hidden = true;
  document.body.classList.remove("modal-open");
}
$("uploadTopBtn").addEventListener("click", () => {
  if (!currentUser) return toast("Please sign in to upload.");
  $("uploadOptionsModal").hidden = false;
  document.body.classList.add("modal-open");
  $("uploadClass").focus();
});
$("closeUploadOptions").addEventListener("click", closeUploadOptions);
$("cancelUploadOptions").addEventListener("click", closeUploadOptions);
$("uploadOptionsModal").addEventListener("click", event => {
  if (event.target.matches("[data-close-upload]")) closeUploadOptions();
});
$("chooseUploadFiles").addEventListener("click", event => {
  // Keep the native file-picker activation attached to the user's direct tap.
  // This is more reliable in Android WebViews than calling click() on a display:none input.
  if (!CLASSES.includes($("uploadClass").value)) {
    event.preventDefault();
    toast("Please choose Class 9 or Class 10 first.");
    return;
  }
  if (!SUBJECTS.includes($("uploadSubject").value)) {
    event.preventDefault();
    toast("Please choose a subject first.");
  }
});
$("fileInput").addEventListener("change", event => {
  if (event.target.files?.length) closeUploadOptions();
  handleFiles(event.target.files);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("uploadOptionsModal").hidden) closeUploadOptions();
});
let searchDebounce;
$("searchInput").addEventListener("input", () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(renderFiles, 140);
});
$("sortSelect").addEventListener("change", renderFiles);
$("folderBrowser").addEventListener("click", event => {
  const classButton = event.target.closest("[data-class-folder]");
  const subjectButton = event.target.closest("[data-subject-folder]");
  const backButton = event.target.closest("[data-folder-back]");
  if (classButton) {
    selectedLibraryClass = classButton.dataset.classFolder;
    selectedLibrarySubject = "";
    renderFolderBrowser();
  } else if (subjectButton) {
    selectedLibrarySubject = subjectButton.dataset.subjectFolder;
    renderFolderBrowser();
    renderFiles();
  } else if (backButton?.dataset.folderBack === "classes") {
    selectedLibraryClass = "";
    selectedLibrarySubject = "";
    renderFolderBrowser();
  } else if (backButton?.dataset.folderBack === "subjects") {
    selectedLibrarySubject = "";
    renderFolderBrowser();
  }
});
document.querySelectorAll(".nav-item[data-filter]").forEach(button => button.addEventListener("click", () => {\n  document.body.classList.remove("video-player-mode");
  document.querySelectorAll(".nav-item[data-filter]").forEach(item => item.classList.toggle("active", item === button));
  activeFilter = button.dataset.filter;
  selectedLibraryClass = "";
  selectedLibrarySubject = "";
  $("searchInput").value = "";
  adminManagerMode = false;
  $("adminFileManager").hidden = true;
  $("folderBrowser").hidden = false;
  $("official-datesheet").hidden = false;
  $("breadcrumbName").textContent = activeFilter === "FAVOURITES" ? "Favourites" : "All files";
  renderFiles();
  $("sidebar").classList.remove("open");
  $("mobileMenuBtn")?.setAttribute("aria-expanded", "false");
}));

const adminManagerNav = $("adminFileManagerNav");
if (adminManagerNav) {
  adminManagerNav.addEventListener("click", () => {\n    document.body.classList.remove("video-player-mode");
    if (!isAdmin()) return toast("Admin access required.");
    adminManagerMode = true;
    $("adminFileManager").hidden = false;
    $("folderBrowser").hidden = true;
    $("filesSection").hidden = true;
    $("official-datesheet").hidden = true;
    document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item === adminManagerNav));
    $("breadcrumbName").textContent = "File Manager";
    renderAdminFileManager();
    $("sidebar").classList.remove("open");
    $("mobileMenuBtn")?.setAttribute("aria-expanded", "false");
  });
}
["adminManagerSearch","adminManagerClass","adminManagerSubject"].forEach(id => {
  $(id)?.addEventListener("input", renderAdminFileManager);
  $(id)?.addEventListener("change", renderAdminFileManager);
});
$("adminManagerList")?.addEventListener("change", event => {
  if (event.target.matches("[data-manager-select]")) renderAdminFileManager();
});
$("adminManagerSelectAll")?.addEventListener("change", event => {
  document.querySelectorAll("[data-manager-select]").forEach(input => { input.checked = event.target.checked; });
  renderAdminFileManager();
});
$("adminManagerList")?.addEventListener("click", async event => {
  const previewButton = event.target.closest("[data-manager-preview]");
  if (previewButton) {
    const file = allFiles.find(item => item.id === previewButton.dataset.managerPreview);
    if (!file || !isAdmin()) return toast("Admin access required.");
    openPreview(file);
    return;
  }
  const openButton = event.target.closest("[data-manager-open]");
  if (openButton) {
    const file = allFiles.find(item => item.id === openButton.dataset.managerOpen);
    if (!file || !isAdmin()) return toast("Admin access required.");
    if (!file.downloadURL) return toast("This file has no available download link.");
    const opened = window.open(file.downloadURL, "_blank", "noopener,noreferrer");
    if (!opened) toast("Allow pop-ups to open this file.");
    return;
  }
  const button = event.target.closest("[data-manager-delete]");
  if (!button) return;
  const file = allFiles.find(item => item.id === button.dataset.managerDelete);
  if (!file || !isAdmin()) return toast("Admin access required.");
  if (!window.confirm('Permanently delete "' + file.name + '"?')) return;
  button.disabled = true;
  try {
    await deleteAdminManagedFile(file);
    toast("File deleted.");
    renderAdminFileManager();
  } catch (error) {
    console.error(error);
    toast(error.message || "Could not delete file.");
    button.disabled = false;
  }
});
$("adminManagerDeleteSelected")?.addEventListener("click", async () => {
  if (!isAdmin() || !currentUser) return toast("Admin access required.");
  const ids = [...document.querySelectorAll("[data-manager-select]:checked")].map(input => input.value);
  const files = ids.map(id => allFiles.find(file => file.id === id)).filter(Boolean);
  if (!files.length) return;
  if (!window.confirm("Permanently delete " + files.length + " selected file(s)? This cannot be undone.")) return;
  const button = $("adminManagerDeleteSelected");
  button.disabled = true;
  button.textContent = "Deleting…";
  let deleted = 0, failed = 0;
  for (const file of files) {
    try { await deleteAdminManagedFile(file); deleted++; }
    catch (error) { console.error("Bulk delete failed:", file.name, error); failed++; }
  }
  try { localStorage.setItem("scd-favourites", JSON.stringify([...favouriteIds])); } catch (_) {}
  toast(deleted + " deleted" + (failed ? " · " + failed + " failed" : ""));
  renderAdminFileManager();
  renderFiles();
});

const mobileMenuButton = $("mobileMenuBtn");
if (mobileMenuButton) {
  mobileMenuButton.addEventListener("click", () => {
    const isOpen = $("sidebar").classList.toggle("open");
    mobileMenuButton.setAttribute("aria-expanded", String(isOpen));
    mobileMenuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
}
fileList.addEventListener("click", async event => {
  const renameButton = event.target.closest("[data-rename]");
  if (renameButton) {
    const file = allFiles.find(item => item.id === renameButton.dataset.rename);
    const adminUser = isAdmin();
    if (!file || !currentUser || (file.uploadedBy !== currentUser.uid && !adminUser)) return toast("You do not have permission to rename this file.");
    const entered = window.prompt("Enter a new file name:", file.name);
    if (entered === null) return;
    const newName = entered.trim();
    if (!newName || newName.length > 100 || /[\\/\\\\]/.test(newName)) return toast("Use a name of 1–100 characters without slashes.");
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch(EDGE_RENAME_URL, {
        method: "POST",
        headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: file.id, newName })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = [
          result.error || "Could not rename file.",
          result.storageStatus ? "Storage status: " + result.storageStatus : "",
          result.storageError || "",
          result.firestoreStatus ? "Firestore status: " + result.firestoreStatus : ""
        ].filter(Boolean).join(" — ");
        throw new Error(detail);
      }
      toast(result.warning || "File renamed successfully in TPS School and Supabase Storage.");
    } catch (error) { console.error(error); toast(error.message || "Could not rename file."); }
    return;
  }
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    const file = allFiles.find(item => item.id === deleteButton.dataset.delete);
    const adminUser = isAdmin();
    if (!file || !currentUser || (file.uploadedBy !== currentUser.uid && !adminUser)) return toast("You do not have permission to delete this file.");
    if (!window.confirm('Delete "' + file.name + '" permanently? This cannot be undone.')) return;
    deleteButton.disabled = true;
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch(EDGE_DELETE_URL, { method: "POST", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ fileId: file.id }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = [result.error, result.storageStatus ? "Storage status: " + result.storageStatus : "", result.storageError || ""].filter(Boolean).join(" — ");
        throw new Error(detail || "Could not delete file from storage.");
      }
      await deleteDoc(doc(db, "schoolFiles", file.id));
      favouriteIds.delete(file.id);
      try { localStorage.setItem("scd-favourites", JSON.stringify([...favouriteIds])); } catch (_) {}
      toast("File deleted successfully.");
    } catch (error) { console.error(error); toast(error.message || "Could not delete file."); deleteButton.disabled = false; }
    return;
  }
  const favouriteButton = event.target.closest("[data-favourite]");
  if (favouriteButton) { toggleFavourite(favouriteButton.dataset.favourite); return; }
  const previewButton = event.target.closest("[data-preview]");
  if (previewButton) {
    const file = allFiles.find(item => item.id === previewButton.dataset.preview);
    if (file) openPreview(file);
    return;
  }
  const button = event.target.closest("[data-download]");
  if (!button) return;
  const url = button.dataset.download;
  if (!url) return toast("Download link is unavailable.");
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
});
document.querySelectorAll("[data-close-preview]").forEach(button => button.addEventListener("click", closePreview));
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("previewModal").hidden) closePreview(); });
$("viewToggle").addEventListener("click", () => {
  viewMode = viewMode === "list" ? "grid" : "list";
  $("viewToggle").textContent = viewMode === "list" ? "▦" : "☷";
  $("viewToggle").setAttribute("aria-label", viewMode === "list" ? "Switch to grid view" : "Switch to list view");
  renderFiles();
});
// Uploads are started from the top Upload files button and its class/subject options modal.
const yearElement = $("year");
if (yearElement) yearElement.textContent = new Date().getFullYear();

// Progressive Web App install support.
let deferredInstallPrompt = null;
const installBtn = $("installBtn");
const installHelp = $("installHelp");

function isAppInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true;
}

function showInstallHelp() {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) {
    installHelp.innerHTML = 'To install on iPhone/iPad: tap the <b>Share</b> button in Safari, then choose <b>Add to Home Screen</b>.';
  } else if (/Android/i.test(ua)) {
    installHelp.innerHTML = 'If the install popup does not appear: open Chrome’s <b>⋮ menu</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.';
  } else {
    installHelp.innerHTML = 'Open your browser menu and choose <b>Install TPS School</b> or <b>Install app</b>, if available.';
  }
  installHelp.hidden = false;
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.hidden = false;
  installHelp.hidden = true;
});

installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    showInstallHelp();
    return;
  }

  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice && choice.outcome === "accepted") {
      installBtn.hidden = true;
      installHelp.hidden = true;
    } else {
      showInstallHelp();
    }
  } catch (error) {
    console.warn("PWA install prompt could not be opened:", error);
    showInstallHelp();
  }
});

window.addEventListener("appinstalled", () => {
  installBtn.hidden = true;
  installHelp.hidden = true;
  toast("TPS School installed successfully.");
});

// Keep a working manual-install option visible on browsers that do not
// expose beforeinstallprompt (including iOS Safari).
if (isAppInstalled()) {
  installBtn.hidden = true;
  installHelp.hidden = true;
} else {
  installBtn.hidden = false;
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(error => console.warn("PWA service worker registration failed:", error));
  });
}

// Play the brand intro only once in this browser tab's session.
const brandIntro = $("brandIntro");
if (brandIntro) {
  const skipIntroAfterUpload = new URLSearchParams(window.location.search).get("skipIntro") === "1";
  let shouldPlayIntro = false;
  if (skipIntroAfterUpload) {
    brandIntro.remove();
    window.history.replaceState({}, "", window.location.pathname + window.location.hash);
  } else {
    try {
      shouldPlayIntro = sessionStorage.getItem("tpsschoolIntroPlayed") !== "1";
      if (shouldPlayIntro) sessionStorage.setItem("tpsschoolIntroPlayed", "1");
    } catch (error) {
      console.warn("TPS School intro session state could not be saved:", error);
      shouldPlayIntro = true;
    }
    // On Back/Forward navigation or refresh, remove the intro before it can flash.
    if (!shouldPlayIntro) {
      brandIntro.remove();
    } else {
      const introLogo = brandIntro.querySelector("img");
      let introStarted = false;
      const showWorkspace = () => {
        if (introStarted) return;
        introStarted = true;
        window.setTimeout(() => {
          brandIntro.classList.add("is-leaving");
          window.setTimeout(() => brandIntro.remove(), 650);
        }, 1800);
      };
      if (introLogo && introLogo.complete && introLogo.naturalWidth > 0) showWorkspace();
      else if (introLogo) {
        introLogo.addEventListener("load", showWorkspace, { once: true });
        introLogo.addEventListener("error", showWorkspace, { once: true });
        window.setTimeout(showWorkspace, 4000);
      } else showWorkspace();
    }
  }
}

connectFirebase();
