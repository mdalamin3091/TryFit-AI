import fs from 'fs/promises';
import path from 'path';
import { getTryOnProvider } from '../src/modules/try-on/providers';

async function main(): Promise<void> {
  const provider = getTryOnProvider();
  const uploads = path.join(process.cwd(), 'uploads');

  // A .webp garment shot on a model — the combination most likely to expose a
  // provider bug (non-PNG input plus the non-default photo type).
  const out = await provider.generate({
    personPath: path.join(uploads, 'presets', 'person2.png'),
    garmentPath: path.join(uploads, 'products', 'garment2.webp'),
    category: 'tops',
    photoType: 'model',
  });

  const dest = path.join(uploads, 'results', 'provider-smoke.png');
  await fs.writeFile(dest, out);
  console.log(`${provider.name} wrote ${dest} (${out.length} bytes)`);
}

void main();
