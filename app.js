// app.js
// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
  });
}

// Install banner (PWA)
let deferredPrompt;
const installBanner = document.getElementById('installBanner');
const btnInstall = document.getElementById('btnInstall');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBanner.classList.add('show');
});
btnInstall?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBanner.classList.remove('show');
});

const video = document.getElementById('video');
const btnStart = document.getElementById('btnStart');
const btnStop  = document.getElementById('btnStop');
const resultEl = document.getElementById('result');

const badgeBD = document.getElementById('badgeBD');
const badgeZX = document.getElementById('badgeZXing');

let stream;
let rafId;
let usingZXing = false;
let zxingCodeReader;

function setBadgeState(el, ok) {
  el.style.background = ok ? '#065f46' : '#7c2d12';
  el.style.color = '#fff';
  el.textContent = el.id === 'badgeBD' ? (ok ? 'BarcodeDetector OK' : 'BarcodeDetector N/A') :
                   el.id === 'badgeZXing' ? (ok ? 'ZXing fallback OK' : 'ZXing N/A') : el.textContent;
}

setBadgeState(badgeBD, 'BarcodeDetector' in window);
setBadgeState(badgeZX, !!window.ZXing);

async function openCamera() {
  stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      focusMode: 'continuous'
    },
    audio: false
  });
  video.srcObject = stream;
  await video.play();
}

async function stopCamera() {
  if (rafId) cancelAnimationFrame(rafId);
  if (zxingCodeReader) {
    await zxingCodeReader.reset();
    zxingCodeReader = null;
  }
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
}

async function startBarcodeDetectorLoop() {
  const detector = new BarcodeDetector({
    formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','codabar','itf']
  });

  const tick = async () => {
    try {
      const codes = await detector.detect(video);
      if (codes && codes.length) {
        const raw = codes[0].rawValue;
        resultEl.textContent = raw;
        await stopCamera();
        return;
      }
    } catch (err) {
      console.warn('Detector error:', err);
    }
    rafId = requestAnimationFrame(tick);
  };
  tick();
}

async function startZXingLoop() {
  usingZXing = true;
  const { BrowserMultiFormatReader } = window.ZXing;
  zxingCodeReader = new BrowserMultiFormatReader();
  try {
    const deviceId = null; // auto-select back camera
    await zxingCodeReader.decodeFromVideoDevice(deviceId, 'video', (res, err) => {
      if (res) {
        resultEl.textContent = res.getText();
        stopCamera();
      }
      // ignore err frames
    });
  } catch (e) {
    console.error(e);
  }
}

btnStart.addEventListener('click', async () => {
  resultEl.textContent = '스캔 중...';
  await openCamera();
  if ('BarcodeDetector' in window) {
    startBarcodeDetectorLoop();
  } else if (window.ZXing) {
    startZXingLoop();
  } else {
    resultEl.textContent = '이 브라우저는 바코드 인식을 지원하지 않습니다.';
  }
});

btnStop.addEventListener('click', async () => {
  resultEl.textContent = '정지됨';
  await stopCamera();
});
