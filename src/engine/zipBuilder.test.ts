import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipBytes, computeCrc32Bytes } from './zipBuilder';

test('buildZipBytes produces a valid Store-mode ZIP archive with PK headers, CRC32, and EOCD', () => {
  const sampleText = 'rootProject.name = "VigiaGuard"\ninclude(":app")\n';
  const zip = buildZipBytes([
    { path: 'android-app/settings.gradle.kts', content: sampleText },
    { path: 'android-app/empty.txt', content: '' },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

  // Verify PKZIP signatures
  assert.equal(view.getUint32(0, true), 0x04034b50);

  // Locate EOCD at end (22 bytes since comment length is 0)
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  // Verify first entry uses Store (0) and matches original UTF-8 text and CRC32
  const method = view.getUint16(8, true);
  const storedCrc = view.getUint32(14, true);
  const size = view.getUint32(18, true);
  const nameLen = view.getUint16(26, true);
  const dataStart = 30 + nameLen;
  const payload = zip.subarray(dataStart, dataStart + size);

  assert.equal(method, 0);
  assert.equal(new TextDecoder().decode(payload), sampleText);
  assert.equal(storedCrc, computeCrc32Bytes(new TextEncoder().encode(sampleText)));
});
