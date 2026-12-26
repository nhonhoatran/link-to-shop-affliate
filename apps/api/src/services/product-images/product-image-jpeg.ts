import sharp from 'sharp';

// Decompression-bomb guard; a technical safety limit, not a business value.
const MAX_INPUT_PIXELS = 100_000_000;
const SAMPLE_EDGE = 16;
// Largest difference of one sampled value, measured on the 38 shop pictures: at most 12 between two encodings of a
// picture, at least 19 after a light tint and 62 after adding a small logo. An average hides such local edits.
const MAX_SAME_PICTURE_DIFFERENCE = 15;

const open = (input: Buffer) => sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' });

/** JPEG files are kept byte for byte, so their checksum still matches a copy uploaded earlier. */
export const toJpeg = async (input: Buffer, quality: number): Promise<Buffer> => {
  const image = open(input);
  if ((await image.metadata()).format === 'jpeg') {
    await image.stats();
    return input;
  }
  return image.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
};

const sample = async (input: Buffer) => {
  const { width, height } = await open(input).metadata();
  const pixels = await open(input)
    // Turns off sharp's shrink-on-load, which samples JPEG and WebP differently.
    .extract({ left: 0, top: 0, width, height })
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .resize(SAMPLE_EDGE, SAMPLE_EDGE, { fit: 'fill' })
    .raw()
    .toBuffer();
  return { width, height, pixels };
};

/** Two encodings of one picture differ byte for byte, so the pictures themselves are compared. */
export const isSamePicture = async (left: Buffer, right: Buffer): Promise<boolean> => {
  const [a, b] = await Promise.all([sample(left), sample(right)]);
  if (a.width !== b.width || a.height !== b.height || a.pixels.length !== b.pixels.length) return false;
  return a.pixels.every((value, index) => Math.abs(value - b.pixels[index]!) <= MAX_SAME_PICTURE_DIFFERENCE);
};
