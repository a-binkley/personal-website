import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';

import { renderImages } from '../src/images';
import { makeJpeg } from './fixtures';

test('large landscape is scaled to 3000px / 400px on the long edge', async () => {
	const { thumb, display } = await renderImages(
		await makeJpeg({ width: 4000, height: 3000 }),
	);
	assert.deepEqual([display.width, display.height], [3000, 2250]);
	assert.deepEqual([thumb.width, thumb.height], [400, 300]);
});

test('portrait is scaled by its long edge', async () => {
	const { thumb, display } = await renderImages(
		await makeJpeg({ width: 3000, height: 4000 }),
	);
	assert.deepEqual([display.width, display.height], [2250, 3000]);
	assert.deepEqual([thumb.width, thumb.height], [300, 400]);
});

test('small images are never enlarged', async () => {
	const { thumb, display } = await renderImages(
		await makeJpeg({ width: 300, height: 200 }),
	);
	assert.deepEqual([display.width, display.height], [300, 200]);
	assert.deepEqual([thumb.width, thumb.height], [300, 200]);
});

test('EXIF orientation is applied to the pixels', async () => {
	// Stored 800x600 with orientation 6 means it displays as 600x800 (portrait).
	const { display } = await renderImages(
		await makeJpeg({ width: 800, height: 600, orientation: 6 }),
	);
	assert.deepEqual([display.width, display.height], [600, 800]);
});

test('served renditions carry no metadata', async () => {
	const { thumb, display } = await renderImages(
		await makeJpeg({ keywords: ['secret'] }),
	);
	for (const { buffer } of [thumb, display]) {
		const meta = await sharp(buffer).metadata();
		assert.equal(meta.format, 'jpeg');
		assert.equal(meta.exif, undefined);
		assert.equal(meta.xmp, undefined);
	}
});
