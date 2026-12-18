(() => {
  const FRAME_COUNT = 96;
  const DAMPING = 8.5;
  const frameUrl = (index) =>
    `./frames/ezgif-frame-${String(index + 1).padStart(3, '0')}.jpg`;

  const canvas = document.getElementById('frame-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });

  const frames = new Array(FRAME_COUNT).fill(null);
  let canvasWidth = 0;
  let canvasHeight = 0;

  let targetProgress = 0;
  let currentProgress = 0;
  let lastDrawnExactFrame = -1;
  let rafId = 0;
  let lastTimestamp = 0;

  function getScrollProgress() {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) return 0;
    return Math.min(1, Math.max(0, window.scrollY / maxScroll));
  }

  const FRAME_WIDTH = 1920;
  const FRAME_HEIGHT = 1080;
  const WATERMARK_X = 1835;
  const WATERMARK_Y = 995;

  function positionWhatsAppOverWatermark(dpr) {
    const waBtn = document.querySelector('.whatsapp-float');
    if (!waBtn) return;

    const scale = Math.max(canvasWidth / FRAME_WIDTH, canvasHeight / FRAME_HEIGHT);
    const offsetX = (canvasWidth - FRAME_WIDTH * scale) * 0.5;
    const offsetY = (canvasHeight - FRAME_HEIGHT * scale) * 0.5;

    const wmCssX = (offsetX + WATERMARK_X * scale) / dpr;
    const wmCssY = (offsetY + WATERMARK_Y * scale) / dpr;

    const btnW = waBtn.offsetWidth || 68;
    const btnH = waBtn.offsetHeight || 68;
    const halfW = btnW * 0.5;
    const halfH = btnH * 0.5;
    const margin = 12;

    const clampedX = Math.min(window.innerWidth - halfW - margin, Math.max(halfW + margin, wmCssX));
    const clampedY = Math.min(window.innerHeight - halfH - margin, Math.max(halfH + margin, wmCssY));

    waBtn.style.left = `${clampedX - halfW}px`;
    waBtn.style.top = `${clampedY - halfH}px`;
    waBtn.style.right = 'auto';
    waBtn.style.bottom = 'auto';
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasWidth = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvasHeight = Math.max(1, Math.floor(window.innerHeight * dpr));
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    positionWhatsAppOverWatermark(dpr);
    lastDrawnExactFrame = -1;
    scheduleRender();
  }

  function drawImageCover(img, alpha) {
    const imgWidth = img.width || img.naturalWidth;
    const imgHeight = img.height || img.naturalHeight;
    if (!imgWidth || !imgHeight) return;

    const scale = Math.max(canvasWidth / imgWidth, canvasHeight / imgHeight);
    const drawWidth = imgWidth * scale;
    const drawHeight = imgHeight * scale;
    const offsetX = (canvasWidth - drawWidth) * 0.5;
    const offsetY = (canvasHeight - drawHeight) * 0.5;

    ctx.globalAlpha = alpha;
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
  }

  function findNearestLoadedFrame(targetIndex) {
    if (frames[targetIndex]) return frames[targetIndex];
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      if (targetIndex - offset >= 0 && frames[targetIndex - offset]) {
        return frames[targetIndex - offset];
      }
      if (targetIndex + offset < FRAME_COUNT && frames[targetIndex + offset]) {
        return frames[targetIndex + offset];
      }
    }
    return null;
  }

  function renderFrame(exactFrame) {
    const indexA = Math.min(FRAME_COUNT - 1, Math.max(0, Math.floor(exactFrame)));
    const indexB = Math.min(FRAME_COUNT - 1, indexA + 1);
    const blend = exactFrame - indexA;

    const frameA = findNearestLoadedFrame(indexA);
    if (!frameA) return;

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    drawImageCover(frameA, 1);

    if (blend > 0.002 && indexB !== indexA && frames[indexB]) {
      drawImageCover(frames[indexB], blend);
    }

    ctx.globalAlpha = 1;
    lastDrawnExactFrame = exactFrame;
  }

  function tick(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - lastTimestamp) / 1000));
    lastTimestamp = timestamp;

    const diff = targetProgress - currentProgress;
    if (Math.abs(diff) < 0.00005) {
      currentProgress = targetProgress;
    } else {
      const factor = 1 - Math.exp(-DAMPING * dt);
      currentProgress += diff * factor;
    }

    const exactFrame = currentProgress * (FRAME_COUNT - 1);
    if (Math.abs(exactFrame - lastDrawnExactFrame) > 0.0005) {
      renderFrame(exactFrame);
    }

    if (currentProgress !== targetProgress) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
      lastTimestamp = 0;
    }
  }

  function scheduleRender() {
    if (!rafId) {
      lastTimestamp = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  async function loadFrame(index) {
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = frameUrl(index);
      await img.decode();

      if (typeof createImageBitmap === 'function') {
        frames[index] = await createImageBitmap(img);
      } else {
        frames[index] = img;
      }

      const currentExact = currentProgress * (FRAME_COUNT - 1);
      if (Math.abs(index - currentExact) <= 1.5 || lastDrawnExactFrame < 0) {
        lastDrawnExactFrame = -1;
        scheduleRender();
      }
    } catch {
      // Ignore transient decode issues; nearest loaded frame acts as fallback.
    }
  }

  function preloadAllFrames() {
    loadFrame(0);
    for (let i = 1; i < FRAME_COUNT; i++) {
      loadFrame(i);
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      targetProgress = getScrollProgress();
      scheduleRender();
    },
    { passive: true }
  );

  window.addEventListener('resize', resizeCanvas, { passive: true });
  window.addEventListener(
    'pageshow',
    () => {
      targetProgress = getScrollProgress();
      currentProgress = targetProgress;
      lastDrawnExactFrame = -1;
      scheduleRender();
    },
    { passive: true }
  );

  targetProgress = getScrollProgress();
  currentProgress = targetProgress;
  resizeCanvas();
  preloadAllFrames();
})();
