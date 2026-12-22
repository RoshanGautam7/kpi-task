// Mirrors the server's rules so most mistakes are caught before uploading.
// The server checks again, including the file's contents.
export const ACCEPTED =
  '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.zip';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function fileProblem(file) {
  const extension = `.${file.name.split('.').pop().toLowerCase()}`;
  if (!ACCEPTED.split(',').includes(extension)) return 'This kind of file is not allowed';
  if (file.size > MAX_FILE_BYTES) return 'Files can be up to 10 MB';
  if (file.size === 0) return 'The file is empty';
  return null;
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Hands a downloaded file to the browser under its own name. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
