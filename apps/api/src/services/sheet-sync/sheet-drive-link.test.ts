import { describe, expect, it } from 'vitest';
import { driveFileId, parseImageSource } from './sheet-drive-link';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';

describe('parseImageSource', () => {
  it('turns a Drive view link into a stable source and a download URL', () => {
    const source = parseImageSource(`https://drive.google.com/file/d/${ID}/view?usp=sharing`);
    expect(source).toEqual({
      url: `https://drive.google.com/file/d/${ID}/view`,
      fetchUrl: `https://drive.google.com/uc?export=download&id=${ID}`,
      driveId: ID,
    });
  });

  it('reads open?id= and uc?id= links and the same id with another suffix', () => {
    expect(driveFileId(`https://drive.google.com/open?id=${ID}`)).toBe(ID);
    expect(driveFileId(`https://drive.google.com/uc?export=download&id=${ID}`)).toBe(ID);
    expect(parseImageSource(`https://drive.google.com/file/d/${ID}/view`)?.url).toBe(parseImageSource(`https://drive.google.com/file/d/${ID}/edit?usp=drive_link`)?.url);
  });

  it('accepts an https image link and unwraps =IMAGE()', () => {
    expect(parseImageSource('https://cdn.example.com/a.jpg')).toEqual({ url: 'https://cdn.example.com/a.jpg', fetchUrl: 'https://cdn.example.com/a.jpg' });
    expect(parseImageSource('=IMAGE("https://cdn.example.com/a.jpg")')?.url).toBe('https://cdn.example.com/a.jpg');
  });

  it('rejects http, blank, and plain text', () => {
    expect(parseImageSource('http://cdn.example.com/a.jpg')).toBeUndefined();
    expect(parseImageSource('')).toBeUndefined();
    expect(parseImageSource('ảnh sẽ có sau')).toBeUndefined();
  });
});
