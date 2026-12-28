const video = document.getElementById('video');
const message = document.getElementById('message');
const shutter = document.getElementById('shutter');
const switchButton = document.getElementById('switch');
const result = document.getElementById('result');
const thumb = document.getElementById('thumb');
const saveButton = document.getElementById('save');
const zoomSlider = document.getElementById('zoom');
const zoomLabel = document.getElementById('zoomLabel');

let facingMode = 'environment'; // 'environment' = 背面, 'user' = 前面
let stream = null;
let starting = false;
let photo = null; // 直前に撮った写真 (File)
let zoom = 1;
const MAX_ZOOM = 5;

// プレビューの拡大。撮影で切り出す範囲(中央の 1/zoom)だけを残して引き伸ばす
function updatePreview() {
  const { clientWidth: width, clientHeight: height, videoWidth, videoHeight } = video;
  const fit = Math.min(width / videoWidth, height / videoHeight) || 0;
  const x = Math.max(0, (width - (videoWidth * fit) / zoom) / 2);
  const y = Math.max(0, (height - (videoHeight * fit) / zoom) / 2);
  video.style.clipPath = zoom > 1 && fit ? `inset(${y}px ${x}px)` : '';
  // 前面カメラのプレビューは鏡のように左右反転する
  const mirror = video.classList.contains('mirror') ? -1 : 1;
  video.style.transform = `scale(${mirror * zoom}, ${zoom})`;
}

function setZoom(value) {
  zoom = Math.min(MAX_ZOOM, Math.max(1, value));
  zoomSlider.value = zoom;
  zoomLabel.textContent = `${zoom.toFixed(1)}×`;
  updatePreview();
}

function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  shutter.disabled = true;
}

async function startCamera() {
  if (starting) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    message.textContent = 'このブラウザではカメラを使えません。HTTPSのページをSafariやChromeで開いてください。';
    return;
  }
  starting = true;
  switchButton.disabled = true;
  stopCamera(); // 多くのスマホは2つのカメラを同時に開けない
  message.textContent = 'カメラを起動しています…';
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode, width: { ideal: 4096 }, height: { ideal: 2160 } },
    });
    video.srcObject = stream;
    await video.play();
    video.classList.toggle('mirror', facingMode === 'user');
    setZoom(1);
    message.textContent = '';
    shutter.disabled = false;
  } catch (error) {
    stopCamera();
    message.textContent = error.name === 'NotAllowedError'
      ? 'カメラの使用が許可されていません。ブラウザの設定で許可して、再読み込みしてください。'
      : `カメラを起動できませんでした(${error.name})`;
  } finally {
    starting = false;
    switchButton.disabled = false;
  }
}

// 映像の1コマをcanvasに写して画像にする。音は鳴らない
function takePhoto() {
  if (!video.videoWidth) return;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth / zoom);
  canvas.height = Math.round(video.videoHeight / zoom);
  const x = (video.videoWidth - canvas.width) / 2;
  const y = (video.videoHeight - canvas.height) / 2;
  // 拡大中は中央を切り出す。保存する画像は反転しない
  canvas.getContext('2d').drawImage(video, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

  canvas.toBlob((blob) => {
    if (!blob) {
      message.textContent = '撮影に失敗しました。';
      return;
    }
    const stamp = new Date().toLocaleString('sv-SE').replace(/\D/g, '');
    photo = new File([blob], `photo-${stamp}.jpg`, { type: 'image/jpeg' });
    URL.revokeObjectURL(thumb.src);
    thumb.src = URL.createObjectURL(photo);
    result.hidden = false;
  }, 'image/jpeg', 0.92);

  video.parentElement.animate([{ opacity: 0.3 }, { opacity: 1 }], 150);
}

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function savePhoto() {
  if (!photo) return;
  // スマホは共有シートから「写真」アプリに保存できる。PCはダウンロードする
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.canShare?.({ files: [photo] })) {
    try {
      await navigator.share({ files: [photo] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // ユーザーがキャンセルした
    }
  }
  download(photo);
}

zoomSlider.addEventListener('input', () => setZoom(Number(zoomSlider.value)));
video.addEventListener('resize', updatePreview); // 端末を回すと映像の縦横が変わる
window.addEventListener('resize', updatePreview);

// 2本指で広げる・つまむ操作
let pinch = null; // 操作を始めたときの指の間隔と倍率
const distance = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
video.parentElement.addEventListener('touchstart', (event) => {
  if (event.touches.length === 2) pinch = { distance: distance(event.touches), zoom };
});
video.parentElement.addEventListener('touchmove', (event) => {
  if (pinch && event.touches.length === 2) setZoom((pinch.zoom * distance(event.touches)) / pinch.distance);
});
video.parentElement.addEventListener('touchend', () => { pinch = null; });

shutter.addEventListener('click', takePhoto);
saveButton.addEventListener('click', savePhoto);
switchButton.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
});

// 画面を離れたらカメラを止め、戻ったら再開する
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCamera();
  else startCamera();
});

startCamera();
