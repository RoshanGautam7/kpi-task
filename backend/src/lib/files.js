// Which uploads are accepted. The list is an allow-list, so programs and scripts
// are refused, and the content must match what the extension claims. The type a
// browser reports is never trusted.
import { ValidationError } from './errors.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const PNG = [0x89, 0x50, 0x4e, 0x47];
const JPEG = [0xff, 0xd8, 0xff];
const GIF = [0x47, 0x49, 0x46, 0x38];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const PDF = [0x25, 0x50, 0x44, 0x46];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLD_OFFICE = [0xd0, 0xcf, 0x11, 0xe0];
const TEXT = null;

const office = 'application/vnd.openxmlformats-officedocument';
const open = 'application/vnd.oasis.opendocument';

const TYPES = {
  png: ['image/png', PNG],
  jpg: ['image/jpeg', JPEG],
  jpeg: ['image/jpeg', JPEG],
  gif: ['image/gif', GIF],
  webp: ['image/webp', RIFF],
  pdf: ['application/pdf', PDF],
  txt: ['text/plain', TEXT],
  md: ['text/markdown', TEXT],
  csv: ['text/csv', TEXT],
  doc: ['application/msword', OLD_OFFICE],
  xls: ['application/vnd.ms-excel', OLD_OFFICE],
  ppt: ['application/vnd.ms-powerpoint', OLD_OFFICE],
  docx: [`${office}.wordprocessingml.document`, ZIP],
  xlsx: [`${office}.spreadsheetml.sheet`, ZIP],
  pptx: [`${office}.presentationml.presentation`, ZIP],
  odt: [`${open}.text`, ZIP],
  ods: [`${open}.spreadsheet`, ZIP],
  odp: [`${open}.presentation`, ZIP],
  zip: ['application/zip', ZIP],
};

const refuse = (message) => new ValidationError([{ field: 'body', message }]);

/** Returns the content type to store, or throws if the file is not acceptable. */
export function inspectFile(name, data) {
  if (!data?.length) throw refuse('The file is empty');
  const type = TYPES[name.split('.').pop().toLowerCase()];
  if (!type || !name.includes('.')) throw refuse('This kind of file is not allowed');
  const [contentType, signature] = type;
  const matches = signature
    ? signature.every((byte, index) => data[index] === byte)
    : !data.includes(0);
  if (!matches) throw refuse('The file does not match its name');
  return contentType;
}
