// app.js (path-agnostic for GH Pages)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Place sw.js beside index.html and scope to current directory
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(console.error);
  });
}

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
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
    audio: false
  });
  video.srcObject = stream;
  await video.play();
}

async function stopCamera() {
  if (rafId) cancelAnimationFrame(rafId);
  if (zxingCodeReader) {
    try { await zxingCodeReader.reset(); } catch {}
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
  const waitForZXing = () => new Promise((resolve, reject) => {
    const started = Date.now();
    (function poll(){
      if (window.ZXing && window.ZXing.BrowserMultiFormatReader) return resolve();
      if (Date.now()-started > 8000) return reject(new Error('ZXing load timeout'));
      setTimeout(poll, 100);
    })();
  });
  try {
    await waitForZXing();
    const { BrowserMultiFormatReader } = window.ZXing;
    zxingCodeReader = new BrowserMultiFormatReader();
    const deviceId = null;
    await zxingCodeReader.decodeFromVideoDevice(deviceId, 'video', (res, err) => {
      if (res) {
        resultEl.textContent = res.getText();
        stopCamera();
      }
    });
  } catch (e) {
    console.error(e);
    resultEl.textContent = 'ZXing 로더를 불러오지 못했습니다.';
  }
}

btnStart.addEventListener('click', async () => {
  try {
    resultEl.textContent = '스캔 중... (권한 팝업을 허용하세요)';
    await openCamera();
    if ('BarcodeDetector' in window) {
      startBarcodeDetectorLoop();
    } else {
      startZXingLoop();
    }
  } catch (err) {
    console.error(err);
    resultEl.textContent = '카메라를 열 수 없습니다. 브라우저 권한/HTTPS를 확인하세요.';
  }
});

btnStop.addEventListener('click', async () => {
  resultEl.textContent = '정지됨';
  await stopCamera();
});
