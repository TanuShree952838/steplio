/* Image upload and drag-and-drop on the home prompt box. */
// -----------------------------------------------------------------------
// 7. IMAGE UPLOAD
// -----------------------------------------------------------------------
const fileInput = document.getElementById('image-file-input');
const omnibox = document.getElementById('omnibox-card');
fileInput.addEventListener('change', (e) => { if (e.target.files?.[0]) processImageFile(e.target.files[0]); });
omnibox.addEventListener('dragover', (e) => { e.preventDefault(); omnibox.classList.add('border-m3-blue'); });
omnibox.addEventListener('dragleave', () => { omnibox.classList.remove('border-m3-blue'); });
omnibox.addEventListener('drop', (e) => {
  e.preventDefault();
  omnibox.classList.remove('border-m3-blue');
  if (e.dataTransfer?.files?.[0]) processImageFile(e.dataTransfer.files[0]);
});

function processImageFile(file) {
  hideError();
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    showError('Unsupported image format', 'Upload a PNG, JPEG, or WebP screenshot or photo.');
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    showError('Image too large', 'Keep uploaded images under 8 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const url = String(reader.result || '');
    state.imageB64 = url.split(',')[1] || '';
    state.imageName = file.name;
    document.getElementById('image-preview-img').src = url;
    document.getElementById('image-preview-name').textContent = file.name;
    document.getElementById('image-preview-size').textContent = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    document.getElementById('image-preview-wrap').classList.remove('hidden');
  };
  reader.onerror = () => { clearUploadedImage(); showError('Could not read that image', 'Try a different PNG, JPEG or WebP file.'); };
  reader.readAsDataURL(file);
}

function clearUploadedImage() {
  state.imageB64 = null;
  state.imageName = '';
  fileInput.value = '';
  document.getElementById('image-preview-img').src = '';
  document.getElementById('image-preview-wrap').classList.add('hidden');
}
