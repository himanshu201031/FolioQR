import * as copy from './content';

const FACES = ['400 1em "Outfit"', '500 1em "Outfit"', '600 1em "Outfit"', '700 1em "Outfit"'];
const TEXT = JSON.stringify(copy);

export function fontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) {
    return Promise.resolve();
  }
  const loads = Promise.all(
    FACES.map((face) => document.fonts.load(face, TEXT).catch(() => []))
  );
  const cap = new Promise((resolve) => window.setTimeout(resolve, 3000));
  return Promise.race([loads, cap]).then(() => undefined);
}
