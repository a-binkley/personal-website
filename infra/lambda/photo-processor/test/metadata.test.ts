import assert from 'node:assert/strict';
import { test } from 'node:test';

import { extractMetadata, normalizeTags } from '../src/metadata';
import { makeJpeg } from './fixtures';

test('reads the fields the gallery filters on', async () => {
	const meta = await extractMetadata(await makeJpeg({ keywords: ['Wildlife', 'nature'] }));
	assert.equal(meta.dateTaken, '2024-05-01T10:20:30');
	assert.equal(meta.fNumber, 2.8);
	assert.equal(meta.exposureTime, 0.004);
	assert.equal(meta.iso, 400);
	assert.equal(meta.focalLength, 85);
	assert.equal(meta.camera, 'TestCam T1');
	assert.equal(meta.lens, '85mm F1.8');
	assert.deepEqual(meta.tags, ['nature', 'wildlife']);
});

test('a photo with no metadata still works', async () => {
	const meta = await extractMetadata(await makeJpeg({ withExif: false }));
	assert.deepEqual(meta.tags, []);
	assert.equal(meta.fNumber, undefined);
	assert.equal(meta.dateTaken, undefined);
});

test('garbage input does not throw', async () => {
	const meta = await extractMetadata(Buffer.from('not an image'));
	assert.deepEqual(meta.tags, []);
});

test('normalizeTags lowercases, trims, de-duplicates and drops internal tags', () => {
	assert.deepEqual(
		normalizeTags([' Wildlife', 'wildlife', 'darktable|format|jpg', 'animals|birds'], 'Miniatures; nature'),
		['miniatures', 'nature', 'wildlife'],
	);
});
