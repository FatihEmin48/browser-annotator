import { idbGet, idbSet, idbDel } from "./db.js";

const CLASS_COLORS = [
  "#4f8cff", "#ff6b6b", "#51cf66", "#ffd43b", "#cc5de8",
  "#22b8cf", "#ff922b", "#a9e34b", "#f06595", "#748ffc",
];

const fileInput = document.getElementById("file-input");
const importInput = document.getElementById("import-input");
const imageList = document.getElementById("image-list");
const imageCountEl = document.getElementById("image-count");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const emptyHint = document.getElementById("empty-hint");
const imageNameEl = document.getElementById("image-name");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const classList = document.getElementById("class-list");
const classForm = document.getElementById("class-form");
const classNameInput = document.getElementById("class-name-input");
const selectedBoxPanel = document.getElementById("selected-box-panel");
const annotationListEl = document.getElementById("annotation-list");
const exportBtn = document.getElementById("export-btn");
const exportMenu = document.getElementById("export-menu");

let classes = [];
let imageMeta = [];
let currentImageId = null;
let currentImage = null;
let currentAnnotations = [];
let activeClassId = null;
let selectedAnnotationId = null;
let interaction = null;

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function classById(id) {
  return classes.find((c) => c.id === id);
}

function persistClasses() {
  return idbSet("classes", classes);
}

function persistImageMeta() {
  return idbSet("imageMeta", imageMeta);
}

function persistAnnotations(imageId, annotations) {
  return idbSet(`ann:${imageId}`, annotations);
}

async function init() {
  classes = (await idbGet("classes")) || [];
  imageMeta = (await idbGet("imageMeta")) || [];
  renderClassList();
  renderImageList();
  if (imageMeta.length > 0) {
    await selectImage(imageMeta[0].id);
  } else {
    updateCanvasVisibility();
  }
}

function updateCanvasVisibility() {
  const hasImage = !!currentImageId;
  canvas.classList.toggle("hidden", !hasImage);
  emptyHint.style.display = hasImage ? "none" : "block";
}

// ---------- Images ----------

fileInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  fileInput.value = "";
  for (const file of files) {
    await addImageFile(file);
  }
});

async function addImageFile(file) {
  const id = uid();
  const bitmap = await loadImageBitmap(file);
  await idbSet(`blob:${id}`, file);
  await idbSet(`ann:${id}`, []);
  const meta = { id, name: file.name, width: bitmap.width, height: bitmap.height };
  imageMeta.push(meta);
  await persistImageMeta();
  renderImageList();
  if (!currentImageId) {
    await selectImage(id);
  }
}

function loadImageBitmap(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(fileOrBlob);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

async function selectImage(id) {
  const meta = imageMeta.find((m) => m.id === id);
  if (!meta) return;
  currentImageId = id;
  selectedAnnotationId = null;
  const blob = await idbGet(`blob:${id}`);
  currentImage = await loadImageBitmap(blob);
  currentAnnotations = (await idbGet(`ann:${id}`)) || [];
  canvas.width = currentImage.width;
  canvas.height = currentImage.height;
  imageNameEl.textContent = meta.name;
  updateCanvasVisibility();
  renderImageList();
  renderAnnotationList();
  renderSelectedBoxPanel();
  drawCanvas();
}

async function deleteImage(id) {
  await idbDel(`blob:${id}`);
  await idbDel(`ann:${id}`);
  imageMeta = imageMeta.filter((m) => m.id !== id);
  await persistImageMeta();
  if (currentImageId === id) {
    currentImageId = null;
    currentImage = null;
    currentAnnotations = [];
    if (imageMeta.length > 0) {
      await selectImage(imageMeta[0].id);
    } else {
      updateCanvasVisibility();
      imageNameEl.textContent = "Bir görsel seçin veya yükleyin";
    }
  }
  renderImageList();
}

function renderImageList() {
  imageCountEl.textContent = imageMeta.length ? `(${imageMeta.length})` : "";
  imageList.innerHTML = "";
  for (const meta of imageMeta) {
    const item = document.createElement("div");
    item.className = "image-item" + (meta.id === currentImageId ? " active" : "");
    item.addEventListener("click", () => selectImage(meta.id));

    const thumb = document.createElement("img");
    idbGet(`blob:${meta.id}`).then((blob) => {
      if (blob) thumb.src = URL.createObjectURL(blob);
    });
    item.appendChild(thumb);

    const name = document.createElement("span");
    name.className = "image-item-name";
    name.textContent = meta.name;
    item.appendChild(name);

    const delBtn = document.createElement("button");
    delBtn.className = "delete-image";
    delBtn.textContent = "×";
    delBtn.title = "Görseli sil";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (confirm(`"${meta.name}" silinsin mi?`)) deleteImage(meta.id);
    });
    item.appendChild(delBtn);

    imageList.appendChild(item);
  }
}

prevBtn.addEventListener("click", () => {
  const idx = imageMeta.findIndex((m) => m.id === currentImageId);
  if (idx > 0) selectImage(imageMeta[idx - 1].id);
});

nextBtn.addEventListener("click", () => {
  const idx = imageMeta.findIndex((m) => m.id === currentImageId);
  if (idx >= 0 && idx < imageMeta.length - 1) selectImage(imageMeta[idx + 1].id);
});

// ---------- Classes ----------

classForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = classNameInput.value.trim();
  if (!name) return;
  const color = CLASS_COLORS[classes.length % CLASS_COLORS.length];
  const cls = { id: uid(), name, color };
  classes.push(cls);
  await persistClasses();
  if (!activeClassId) activeClassId = cls.id;
  classNameInput.value = "";
  renderClassList();
  drawCanvas();
});

async function deleteClass(id) {
  classes = classes.filter((c) => c.id !== id);
  await persistClasses();
  if (activeClassId === id) {
    activeClassId = classes.length ? classes[0].id : null;
  }
  renderClassList();
  renderAnnotationList();
  renderSelectedBoxPanel();
  drawCanvas();
}

function renderClassList() {
  classList.innerHTML = "";
  for (const cls of classes) {
    const item = document.createElement("div");
    item.className = "class-item" + (cls.id === activeClassId ? " active" : "");
    item.addEventListener("click", () => {
      activeClassId = cls.id;
      renderClassList();
    });

    const swatch = document.createElement("span");
    swatch.className = "class-color";
    swatch.style.background = cls.color;
    item.appendChild(swatch);

    const name = document.createElement("span");
    name.className = "class-name";
    name.textContent = cls.name;
    item.appendChild(name);

    const delBtn = document.createElement("button");
    delBtn.className = "delete-class";
    delBtn.textContent = "×";
    delBtn.title = "Sınıfı sil";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteClass(cls.id);
    });
    item.appendChild(delBtn);

    classList.appendChild(item);
  }
}

// ---------- Annotation list & selected box panel ----------

function renderAnnotationList() {
  annotationListEl.innerHTML = "";
  currentAnnotations.forEach((ann, i) => {
    const cls = classById(ann.classId);
    const item = document.createElement("div");
    item.className = "annotation-item" + (ann.id === selectedAnnotationId ? " selected" : "");
    item.addEventListener("click", () => {
      selectedAnnotationId = ann.id;
      renderAnnotationList();
      renderSelectedBoxPanel();
      drawCanvas();
    });

    const swatch = document.createElement("span");
    swatch.className = "class-color";
    swatch.style.background = cls ? cls.color : "#888";
    item.appendChild(swatch);

    const label = document.createElement("span");
    label.textContent = `${i + 1}. ${cls ? cls.name : "(sınıf silindi)"}`;
    item.appendChild(label);

    annotationListEl.appendChild(item);
  });
}

function renderSelectedBoxPanel() {
  const ann = currentAnnotations.find((a) => a.id === selectedAnnotationId);
  if (!ann) {
    selectedBoxPanel.innerHTML = '<p class="muted">Bir kutu seçmek için üzerine tıklayın.</p>';
    return;
  }
  selectedBoxPanel.innerHTML = "";

  const select = document.createElement("select");
  for (const cls of classes) {
    const opt = document.createElement("option");
    opt.value = cls.id;
    opt.textContent = cls.name;
    if (cls.id === ann.classId) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener("change", async () => {
    ann.classId = select.value;
    await persistAnnotations(currentImageId, currentAnnotations);
    renderAnnotationList();
    drawCanvas();
  });
  selectedBoxPanel.appendChild(select);

  const delBtn = document.createElement("button");
  delBtn.className = "btn";
  delBtn.textContent = "Kutuyu Sil";
  delBtn.addEventListener("click", async () => {
    currentAnnotations = currentAnnotations.filter((a) => a.id !== ann.id);
    selectedAnnotationId = null;
    await persistAnnotations(currentImageId, currentAnnotations);
    renderAnnotationList();
    renderSelectedBoxPanel();
    drawCanvas();
  });
  selectedBoxPanel.appendChild(delBtn);
}

document.addEventListener("keydown", async (e) => {
  if (e.target.tagName === "INPUT") return;
  if ((e.key === "Delete" || e.key === "Backspace") && selectedAnnotationId) {
    currentAnnotations = currentAnnotations.filter((a) => a.id !== selectedAnnotationId);
    selectedAnnotationId = null;
    await persistAnnotations(currentImageId, currentAnnotations);
    renderAnnotationList();
    renderSelectedBoxPanel();
    drawCanvas();
  }
});

// ---------- Canvas drawing & interaction ----------

const HANDLE_TOLERANCE_CSS = 10;

function getScale() {
  const rect = canvas.getBoundingClientRect();
  return { scaleX: canvas.width / rect.width, scaleY: canvas.height / rect.height, rect };
}

function getCanvasPos(e) {
  const { scaleX, scaleY, rect } = getScale();
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function annToPixelBox(ann) {
  return {
    x1: ann.x * canvas.width,
    y1: ann.y * canvas.height,
    x2: (ann.x + ann.w) * canvas.width,
    y2: (ann.y + ann.h) * canvas.height,
  };
}

function handlesForBox(box) {
  return {
    tl: { x: box.x1, y: box.y1 },
    tr: { x: box.x2, y: box.y1 },
    bl: { x: box.x1, y: box.y2 },
    br: { x: box.x2, y: box.y2 },
  };
}

function drawCanvas() {
  if (!currentImage) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(currentImage, 0, 0, canvas.width, canvas.height);

  ctx.lineWidth = Math.max(2, canvas.width * 0.0025);
  ctx.font = `${Math.max(14, canvas.width * 0.02)}px sans-serif`;
  ctx.textBaseline = "top";

  for (const ann of currentAnnotations) {
    const cls = classById(ann.classId);
    const color = cls ? cls.color : "#888888";
    const box = annToPixelBox(ann);
    ctx.strokeStyle = color;
    ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);

    const label = cls ? cls.name : "(silindi)";
    const textWidth = ctx.measureText(label).width;
    const labelH = Math.max(18, canvas.width * 0.025);
    ctx.fillStyle = color;
    ctx.fillRect(box.x1, box.y1 - labelH, textWidth + 10, labelH);
    ctx.fillStyle = "#0b0d11";
    ctx.fillText(label, box.x1 + 5, box.y1 - labelH + 2);

    if (ann.id === selectedAnnotationId) {
      const handles = handlesForBox(box);
      const hs = Math.max(6, canvas.width * 0.008);
      ctx.fillStyle = color;
      for (const h of Object.values(handles)) {
        ctx.fillRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
      }
    }
  }

  if (interaction && interaction.type === "draw") {
    const cls = classById(activeClassId);
    ctx.strokeStyle = cls ? cls.color : "#4f8cff";
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(
      Math.min(interaction.startX, interaction.curX),
      Math.min(interaction.startY, interaction.curY),
      Math.abs(interaction.curX - interaction.startX),
      Math.abs(interaction.curY - interaction.startY)
    );
    ctx.setLineDash([]);
  }
}

canvas.addEventListener("mousedown", (e) => {
  if (!currentImage) return;
  const pos = getCanvasPos(e);
  const { scaleX } = getScale();
  const tolerance = HANDLE_TOLERANCE_CSS * scaleX;

  const selected = currentAnnotations.find((a) => a.id === selectedAnnotationId);
  if (selected) {
    const box = annToPixelBox(selected);
    const handles = handlesForBox(box);
    for (const [key, h] of Object.entries(handles)) {
      if (Math.abs(pos.x - h.x) <= tolerance && Math.abs(pos.y - h.y) <= tolerance) {
        interaction = { type: "resize", handle: key, ann: selected, orig: { ...box } };
        return;
      }
    }
  }

  for (let i = currentAnnotations.length - 1; i >= 0; i--) {
    const ann = currentAnnotations[i];
    const box = annToPixelBox(ann);
    if (pos.x >= box.x1 && pos.x <= box.x2 && pos.y >= box.y1 && pos.y <= box.y2) {
      selectedAnnotationId = ann.id;
      renderAnnotationList();
      renderSelectedBoxPanel();
      interaction = { type: "move", ann, offsetX: pos.x - box.x1, offsetY: pos.y - box.y1, w: box.x2 - box.x1, h: box.y2 - box.y1 };
      drawCanvas();
      return;
    }
  }

  if (!activeClassId) {
    alert("Önce bir sınıf ekleyin ve seçin.");
    return;
  }

  selectedAnnotationId = null;
  renderAnnotationList();
  renderSelectedBoxPanel();
  interaction = { type: "draw", startX: pos.x, startY: pos.y, curX: pos.x, curY: pos.y };
  drawCanvas();
});

canvas.addEventListener("mousemove", (e) => {
  if (!interaction) return;
  const pos = getCanvasPos(e);

  if (interaction.type === "draw") {
    interaction.curX = clamp(pos.x, 0, canvas.width);
    interaction.curY = clamp(pos.y, 0, canvas.height);
    drawCanvas();
  } else if (interaction.type === "move") {
    const newX1 = clamp(pos.x - interaction.offsetX, 0, canvas.width - interaction.w);
    const newY1 = clamp(pos.y - interaction.offsetY, 0, canvas.height - interaction.h);
    interaction.ann.x = newX1 / canvas.width;
    interaction.ann.y = newY1 / canvas.height;
    drawCanvas();
  } else if (interaction.type === "resize") {
    const box = { ...interaction.orig };
    const clampedX = clamp(pos.x, 0, canvas.width);
    const clampedY = clamp(pos.y, 0, canvas.height);
    if (interaction.handle === "tl") { box.x1 = clampedX; box.y1 = clampedY; }
    if (interaction.handle === "tr") { box.x2 = clampedX; box.y1 = clampedY; }
    if (interaction.handle === "bl") { box.x1 = clampedX; box.y2 = clampedY; }
    if (interaction.handle === "br") { box.x2 = clampedX; box.y2 = clampedY; }

    const x1 = Math.min(box.x1, box.x2);
    const x2 = Math.max(box.x1, box.x2);
    const y1 = Math.min(box.y1, box.y2);
    const y2 = Math.max(box.y1, box.y2);
    interaction.ann.x = x1 / canvas.width;
    interaction.ann.y = y1 / canvas.height;
    interaction.ann.w = (x2 - x1) / canvas.width;
    interaction.ann.h = (y2 - y1) / canvas.height;
    drawCanvas();
  }
});

window.addEventListener("mouseup", async () => {
  if (!interaction) return;

  if (interaction.type === "draw") {
    const x1 = Math.min(interaction.startX, interaction.curX);
    const y1 = Math.min(interaction.startY, interaction.curY);
    const w = Math.abs(interaction.curX - interaction.startX);
    const h = Math.abs(interaction.curY - interaction.startY);
    if (w > 4 && h > 4) {
      const ann = {
        id: uid(),
        classId: activeClassId,
        x: x1 / canvas.width,
        y: y1 / canvas.height,
        w: w / canvas.width,
        h: h / canvas.height,
      };
      currentAnnotations.push(ann);
      selectedAnnotationId = ann.id;
      await persistAnnotations(currentImageId, currentAnnotations);
      renderAnnotationList();
      renderSelectedBoxPanel();
      renderImageList();
    }
  } else if (interaction.type === "move" || interaction.type === "resize") {
    await persistAnnotations(currentImageId, currentAnnotations);
  }

  interaction = null;
  drawCanvas();
});

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ---------- Import ----------

importInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  importInput.value = "";
  if (file) await importAnnotationsZip(file);
});

function getOrCreateClassByName(name) {
  let cls = classes.find((c) => c.name === name);
  if (!cls) {
    cls = { id: uid(), name, color: CLASS_COLORS[classes.length % CLASS_COLORS.length] };
    classes.push(cls);
    return { cls, created: true };
  }
  return { cls, created: false };
}

async function importAnnotationsZip(file) {
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch (err) {
    alert("Zip dosyası okunamadı: " + err.message);
    return;
  }

  let matched = 0;
  let skipped = 0;
  let classesAdded = 0;

  if (zip.file("annotations.json")) {
    const coco = JSON.parse(await zip.file("annotations.json").async("string"));
    const catIdToClassId = new Map();
    for (const cat of coco.categories || []) {
      const { cls, created } = getOrCreateClassByName(cat.name);
      if (created) classesAdded++;
      catIdToClassId.set(cat.id, cls.id);
    }
    await persistClasses();

    const byImage = new Map();
    for (const ann of coco.annotations || []) {
      if (!byImage.has(ann.image_id)) byImage.set(ann.image_id, []);
      byImage.get(ann.image_id).push(ann);
    }

    for (const img of coco.images || []) {
      const meta = imageMeta.find((m) => m.name === img.file_name);
      if (!meta) {
        skipped++;
        continue;
      }
      matched++;
      const existing = (await idbGet(`ann:${meta.id}`)) || [];
      for (const a of byImage.get(img.id) || []) {
        const [x, y, w, h] = a.bbox;
        existing.push({
          id: uid(),
          classId: catIdToClassId.get(a.category_id),
          x: x / img.width,
          y: y / img.height,
          w: w / img.width,
          h: h / img.height,
        });
      }
      await idbSet(`ann:${meta.id}`, existing);
      if (meta.id === currentImageId) currentAnnotations = existing;
    }
  } else if (zip.file("classes.txt")) {
    const classNames = (await zip.file("classes.txt").async("string"))
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const indexToClassId = classNames.map((name) => {
      const { cls, created } = getOrCreateClassByName(name);
      if (created) classesAdded++;
      return cls.id;
    });
    await persistClasses();

    const labelPaths = Object.keys(zip.files).filter((p) => p.startsWith("labels/") && p.endsWith(".txt"));
    for (const path of labelPaths) {
      const baseName = path.slice("labels/".length, -".txt".length);
      const meta = imageMeta.find((m) => stripExt(m.name) === baseName);
      if (!meta) {
        skipped++;
        continue;
      }
      matched++;
      const text = await zip.file(path).async("string");
      const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      const existing = (await idbGet(`ann:${meta.id}`)) || [];
      for (const line of lines) {
        const parts = line.split(/\s+/).map(Number);
        const [clsIdx, cx, cy, w, h] = parts;
        const classId = indexToClassId[clsIdx];
        if (classId === undefined) continue;
        existing.push({ id: uid(), classId, x: cx - w / 2, y: cy - h / 2, w, h });
      }
      await idbSet(`ann:${meta.id}`, existing);
      if (meta.id === currentImageId) currentAnnotations = existing;
    }
  } else {
    alert("Tanınmayan zip biçimi. YOLO (classes.txt + labels/) ya da COCO (annotations.json) formatında bir dosya seçin.");
    return;
  }

  renderClassList();
  renderImageList();
  renderAnnotationList();
  renderSelectedBoxPanel();
  drawCanvas();
  alert(`İçe aktarma tamamlandı: ${matched} görsel eşleşti, ${skipped} görsel atlandı, ${classesAdded} yeni sınıf eklendi.`);
}

// ---------- Export ----------

exportBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  exportMenu.hidden = !exportMenu.hidden;
});

document.addEventListener("click", () => {
  exportMenu.hidden = true;
});

exportMenu.addEventListener("click", (e) => {
  e.stopPropagation();
});

document.querySelectorAll("#export-menu button").forEach((btn) => {
  btn.addEventListener("click", async () => {
    exportMenu.hidden = true;
    if (imageMeta.length === 0) {
      alert("Dışa aktarmadan önce en az bir görsel ekleyin.");
      return;
    }
    if (btn.dataset.format === "yolo") {
      await exportYOLO();
    } else {
      await exportCOCO();
    }
  });
});

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function stripExt(name) {
  const idx = name.lastIndexOf(".");
  return idx === -1 ? name : name.slice(0, idx);
}

async function exportYOLO() {
  const zip = new JSZip();
  const imagesDir = zip.folder("images");
  const labelsDir = zip.folder("labels");

  for (const meta of imageMeta) {
    const blob = await idbGet(`blob:${meta.id}`);
    const anns = (await idbGet(`ann:${meta.id}`)) || [];
    imagesDir.file(meta.name, blob);

    const lines = [];
    for (const ann of anns) {
      const classIndex = classes.findIndex((c) => c.id === ann.classId);
      if (classIndex === -1) continue;
      const cx = ann.x + ann.w / 2;
      const cy = ann.y + ann.h / 2;
      lines.push(`${classIndex} ${cx.toFixed(6)} ${cy.toFixed(6)} ${ann.w.toFixed(6)} ${ann.h.toFixed(6)}`);
    }
    labelsDir.file(`${stripExt(meta.name)}.txt`, lines.join("\n"));
  }

  zip.file("classes.txt", classes.map((c) => c.name).join("\n"));

  const blob = await zip.generateAsync({ type: "blob" });
  triggerDownload(blob, "yolo-dataset.zip");
}

async function exportCOCO() {
  const zip = new JSZip();
  const imagesDir = zip.folder("images");

  const cocoImages = [];
  const cocoAnnotations = [];
  const cocoCategories = classes.map((c, i) => ({ id: i + 1, name: c.name }));
  let annId = 1;

  for (let i = 0; i < imageMeta.length; i++) {
    const meta = imageMeta[i];
    const blob = await idbGet(`blob:${meta.id}`);
    const anns = (await idbGet(`ann:${meta.id}`)) || [];
    imagesDir.file(meta.name, blob);

    const imageId = i + 1;
    cocoImages.push({ id: imageId, file_name: meta.name, width: meta.width, height: meta.height });

    for (const ann of anns) {
      const classIndex = classes.findIndex((c) => c.id === ann.classId);
      if (classIndex === -1) continue;
      const x = ann.x * meta.width;
      const y = ann.y * meta.height;
      const w = ann.w * meta.width;
      const h = ann.h * meta.height;
      cocoAnnotations.push({
        id: annId++,
        image_id: imageId,
        category_id: classIndex + 1,
        bbox: [x, y, w, h],
        area: w * h,
        iscrowd: 0,
      });
    }
  }

  const coco = { images: cocoImages, annotations: cocoAnnotations, categories: cocoCategories };
  zip.file("annotations.json", JSON.stringify(coco, null, 2));

  const blob = await zip.generateAsync({ type: "blob" });
  triggerDownload(blob, "coco-dataset.zip");
}

init();
