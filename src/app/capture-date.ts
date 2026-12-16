/**
 * Reads when a photo was taken from the EXIF data of a JPEG file.
 */

const APP1 = 0xffe1;
const START_OF_SCAN = 0xffda;
/** "Exif", the name that opens an EXIF segment. */
const EXIF_NAME = 0x45786966;
const TAG_DATE_TIME = 0x0132;
const TAG_EXIF_IFD = 0x8769;
const TAG_DATE_TIME_ORIGINAL = 0x9003;
const TAG_DATE_TIME_DIGITIZED = 0x9004;
/** "YYYY:MM:DD HH:MM:SS" */
const DATE_LENGTH = 19;
const DATE_PATTERN = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

/** The offset of the TIFF data inside the EXIF segment, or -1 without one. */
function findTiff(view: DataView): number {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
    return -1;
  }
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if (marker === START_OF_SCAN) {
      return -1;
    }
    const isExif =
      marker === APP1 &&
      offset + 10 <= view.byteLength &&
      view.getUint32(offset + 4) === EXIF_NAME;
    if (isExif) {
      return offset + 10;
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return -1;
}

/** The entries of one directory, as tag to the offset of its value field. */
function readDirectory(
  view: DataView,
  offset: number,
  isLittleEndian: boolean
): Map<number, number> {
  const entries = new Map<number, number>();
  if (offset + 2 > view.byteLength) {
    return entries;
  }
  const count = view.getUint16(offset, isLittleEndian);
  for (let index = 0; index < count; index++) {
    const entry = offset + 2 + index * 12;
    if (entry + 12 > view.byteLength) {
      break;
    }
    entries.set(view.getUint16(entry, isLittleEndian), entry + 8);
  }
  return entries;
}

/**
 * The capture date of a JPEG in milliseconds since the epoch, or `undefined`
 * when the data holds none. EXIF stores local time without a zone, so it is
 * read in the zone of the device.
 *
 * @param data - The start of the file. The EXIF data sits in its first 128 KB.
 */
export function exifCaptureDate(data: ArrayBuffer): number | undefined {
  const view = new DataView(data);
  const tiff = findTiff(view);
  if (tiff < 0 || tiff + 8 > view.byteLength) {
    return undefined;
  }
  const isLittleEndian = view.getUint16(tiff) === 0x4949;
  const uint32 = (offset: number) => view.getUint32(offset, isLittleEndian);
  const dateAt = (valueField: number | undefined): number | undefined => {
    if (valueField == null) {
      return undefined;
    }
    // A value longer than four bytes is stored elsewhere, and the field
    // holds its offset.
    const start = tiff + uint32(valueField);
    if (start + DATE_LENGTH > view.byteLength) {
      return undefined;
    }
    let text = '';
    for (let index = 0; index < DATE_LENGTH; index++) {
      text += String.fromCharCode(view.getUint8(start + index));
    }
    const match = DATE_PATTERN.exec(text);
    if (match == null) {
      return undefined;
    }
    const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day, hour, minute, second);
    // `Date` rolls a part outside its range over, so the zeros of a camera
    // with an unset clock become a day in 1899. Such a text is no date.
    const isCalendarDay =
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day;
    return isCalendarDay && hour < 24 && minute < 60 && second < 60
      ? date.getTime()
      : undefined;
  };

  const main = readDirectory(view, tiff + uint32(tiff + 4), isLittleEndian);
  const exifField = main.get(TAG_EXIF_IFD);
  const exif =
    exifField == null
      ? new Map<number, number>()
      : readDirectory(view, tiff + uint32(exifField), isLittleEndian);
  return (
    dateAt(exif.get(TAG_DATE_TIME_ORIGINAL)) ??
    dateAt(exif.get(TAG_DATE_TIME_DIGITIZED)) ??
    dateAt(main.get(TAG_DATE_TIME))
  );
}
