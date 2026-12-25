'use strict';

const DB_NAME = 'kandai-reaction-db';
const STORE = 'assets';
const DEFAULT_TITLE = 'КАНДАЙ РЕАКЦИЯ БОЛГОН?';
let db;
let isAdmin = false;
let currentVideoUrl = null;
let backgroundRemoved = false;

const $ = id => document.getElementById(id);

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => { db = request.result; resolve(db); };
    request.onerror = () => reject(request.error);
  });
}

function getAsset(key) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function putAsset(key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Операция отменена'));
  });
}

function delAsset(key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Операция отменена'));
  });
}

function readSettings() {
  try { return JSON.parse(localStorage.getItem('kr-settings') || '{}'); }
  catch { return {}; }
}

function saveSettings(settings) {
  localStorage.setItem('kr-settings', JSON.stringify(settings));
}

function renderTitle() {
  const settings = readSettings();
  $('mainTitle').textContent = settings.title || DEFAULT_TITLE;
  document.body.style.backgroundImage = settings.background
    ? `linear-gradient(#090914bb,#090914dd),url("${settings.background}")`
    : '';
  document.body.style.backgroundSize = settings.background ? 'cover' : '';
  document.body.style.backgroundPosition = settings.background ? 'center' : '';
}

async function renderGrid() {
  const grid = $('numberGrid');
  grid.replaceChildren();
  for (let number = 1; number <= 10; number += 1) {
    const blob = await getAsset(`video-${number}`);
    const settings = readSettings();
    const button = document.createElement('button');
    const label = (settings.labels && settings.labels[number - 1]) || '';
    button.type = 'button';
    button.className = `number-btn${blob ? '' : ' empty'}`;
    button.textContent = label || String(number);
    button.setAttribute('aria-label', `Открыть номер ${number}${label ? ': ' + label : ''}`);
    button.addEventListener('click', () => openVideo(number));
    grid.append(button);
  }
}

async function openVideo(number) {
  $('home').classList.add('hidden');
  $('player').classList.remove('hidden');
  const settings = readSettings();
  const customLabel = settings.labels && settings.labels[number - 1];
  $('playerLabel').textContent = customLabel ? `${number}. ${customLabel}` : `ВИДЕО № ${number}`;

  const video = $('videoPlayer');
  const empty = $('emptyVideo');
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (currentVideoUrl) {
    URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = null;
  }

  const blob = await getAsset(`video-${number}`);
  if (blob) {
    empty.classList.add('hidden');
    video.classList.remove('hidden');
    currentVideoUrl = URL.createObjectURL(blob);
    video.src = currentVideoUrl;
    video.play().catch(() => {});
  } else {
    video.classList.add('hidden');
    empty.classList.remove('hidden');
  }
}

function goHome() {
  const video = $('videoPlayer');
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (currentVideoUrl) {
    URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = null;
  }
  $('player').classList.add('hidden');
  $('home').classList.remove('hidden');
}

function openAdmin() {
  $('adminModal').classList.remove('hidden');
  $('loginBox').classList.toggle('hidden', isAdmin);
  $('adminPanel').classList.toggle('hidden', !isAdmin);
  if (isAdmin) loadAdmin();
}

function closeAdmin() {
  $('adminModal').classList.add('hidden');
  $('loginError').textContent = '';
  $('saveStatus').textContent = '';
}

async function buildAdminRows() {
  const root = $('videoSettings');
  root.replaceChildren();
  const settings = readSettings();

  for (let number = 1; number <= 10; number += 1) {
    const row = document.createElement('div');
    row.className = 'video-row';

    const num = document.createElement('div');
    num.className = 'video-number';
    num.textContent = number;

    const wrap = document.createElement('div');
    wrap.className = 'video-fields';

    const label = document.createElement('label');
    label.textContent = `Видео для кнопки № ${number}`;

    const captionLabel = document.createElement('label');
    captionLabel.textContent = 'Подпись кнопки (необязательно)';
    captionLabel.className = 'caption-label';

    const caption = document.createElement('input');
    caption.type = 'text';
    caption.maxLength = 24;
    caption.placeholder = `Например: Раунд ${number}`;
    caption.value = (settings.labels && settings.labels[number - 1]) || '';
    caption.dataset.captionNumber = number;

    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';
    file.dataset.number = number;

    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = 'Видео не загружено';

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-video';
    remove.textContent = 'Удалить видео';
    remove.disabled = true;
    remove.addEventListener('click', async () => {
      await delAsset(`video-${number}`);
      name.textContent = 'Видео удалено';
      remove.disabled = true;
      file.value = '';
    });

    const existing = await getAsset(`video-${number}`);
    if (existing) {
      name.textContent = `Загружено • ${(existing.size / 1024 / 1024).toFixed(1)} МБ`;
      remove.disabled = false;
    }

    file.addEventListener('change', () => {
      const selected = file.files && file.files[0];
      if (selected) name.textContent = `Выбрано: ${selected.name} • ${(selected.size / 1024 / 1024).toFixed(1)} МБ`;
    });

    actions.append(remove);
    wrap.append(label, file, name, captionLabel, caption, actions);
    row.append(num, wrap);
    root.append(row);
  }
}

function loadAdmin() {
  const settings = readSettings();
  $('titleInput').value = settings.title || DEFAULT_TITLE;
  $('backgroundInput').value = '';
  backgroundRemoved = false;
  buildAdminRows().catch(error => {
    $('saveStatus').textContent = `Не удалось загрузить настройки: ${error.message}`;
  });
}

$('adminOpen').addEventListener('click', openAdmin);
$('adminClose').addEventListener('click', closeAdmin);
$('backBtn').addEventListener('click', goHome);

$('loginBtn').addEventListener('click', () => {
  const savedPassword = localStorage.getItem('kr-admin-password') || '1234';
  if ($('adminPassword').value === savedPassword) {
    isAdmin = true;
    $('loginBox').classList.add('hidden');
    $('adminPanel').classList.remove('hidden');
    $('loginError').textContent = '';
    $('adminPassword').value = '';
    loadAdmin();
  } else {
    $('loginError').textContent = 'Неверный пароль. Попробуй ещё раз.';
  }
});

$('adminPassword').addEventListener('keydown', event => {
  if (event.key === 'Enter') $('loginBtn').click();
});

$('logoutBtn').addEventListener('click', () => {
  isAdmin = false;
  $('adminPanel').classList.add('hidden');
  $('loginBox').classList.remove('hidden');
  $('adminPassword').value = '';
});

$('removeBackgroundBtn').addEventListener('click', () => {
  backgroundRemoved = true;
  $('backgroundInput').value = '';
  $('saveStatus').textContent = 'Фоновая картинка будет удалена после сохранения.';
});

$('fullscreenBtn').addEventListener('click', async () => {
  const target = $('player');
  try {
    if (!document.fullscreenElement) await target.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    $('playerLabel').textContent += ' • Полный экран недоступен в этом браузере';
  }
});

$('saveBtn').addEventListener('click', async () => {
  const saveButton = $('saveBtn');
  saveButton.disabled = true;
  $('saveStatus').textContent = 'Сохраняю…';

  try {
    const settings = readSettings();
    settings.title = $('titleInput').value.trim() || DEFAULT_TITLE;
    settings.labels = Array.from(
      document.querySelectorAll('[data-caption-number]'),
      input => input.value.trim()
    );

    const backgroundFile = $('backgroundInput').files[0];
    if (backgroundFile) {
      if (backgroundFile.size > 5 * 1024 * 1024) {
        throw new Error('Картинка слишком большая. Максимум 5 МБ.');
      }
      settings.background = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Не удалось прочитать картинку.'));
        reader.readAsDataURL(backgroundFile);
      });
    } else if (backgroundRemoved) {
      delete settings.background;
    }

    const inputs = [...document.querySelectorAll('#videoSettings input[type="file"]')];
    for (const input of inputs) {
      const file = input.files && input.files[0];
      if (!file) continue;
      const number = input.dataset.number;
      if (file.size > 500 * 1024 * 1024) {
        throw new Error(`Видео №${number} больше 500 МБ.`);
      }
      await putAsset(`video-${number}`, file);
    }

    saveSettings(settings);
    renderTitle();
    await renderGrid();
    $('saveStatus').textContent = 'Изменения сохранены на этом устройстве!';
    await buildAdminRows();
  } catch (error) {
    $('saveStatus').textContent = `Ошибка: ${error.message}`;
  } finally {
    saveButton.disabled = false;
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('player').classList.contains('hidden')) goHome();
});

(async () => {
  try {
    await openDB();
    renderTitle();
    await renderGrid();
  } catch (error) {
    console.error(error);
    $('mainTitle').textContent = 'Не удалось загрузить игру. Обнови страницу.';
  }
})();
