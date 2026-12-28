const video = document.getElementById('video');
const message = document.getElementById('message');
const shutter = document.getElementById('shutter');
const switchButton = document.getElementById('switch');
const result = document.getElementById('result');
const thumb = document.getElementById('thumb');
const saveButton = document.getElementById('save');

let facingMode = 'environment'; // 'environment' = 背面, 'user' = 前面
let stream = null;
let starting = false;
let photo = null; // 直前に撮った写真 (File)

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
    // 前面カメラのプレビューは鏡のように左右反転する
    video.classList.toggle('mirror', facingMode === 'user');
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
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0); // 保存する画像は反転しない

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

  video.animate([{ opacity: 0.3 }, { opacity: 1 }], 150);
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
