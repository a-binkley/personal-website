import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decodeEventKey, derivedKeys, isSupportedOriginal, photoId } from '../src/keys';

test('decodeEventKey undoes S3 event encoding', () => {
	assert.equal(decodeEventKey('originals/My+Photo%281%29.jpg'), 'originals/My Photo(1).jpg');
	assert.equal(decodeEventKey('originals/plus%2Bsign.jpg'), 'originals/plus+sign.jpg');
});

test('only jpegs under originals/ are processed', () => {
	assert.equal(isSupportedOriginal('originals/a.jpg'), true);
	assert.equal(isSupportedOriginal('originals/sub/A.JPEG'), true);
	assert.equal(isSupportedOriginal('originals/a.png'), false);
	assert.equal(isSupportedOriginal('thumbs/a.jpg'), false);
	assert.equal(isSupportedOriginal('a.jpg'), false);
});

test('photoId is deterministic, URL-safe and collision-resistant', () => {
	const id = photoId('originals/Trip 2024/IMG_0001.JPG');
	assert.match(id, /^[a-z0-9-]+$/);
	assert.equal(id, photoId('originals/Trip 2024/IMG_0001.JPG'));
	assert.notEqual(photoId('originals/A B.jpg'), photoId('originals/a-b.jpg'));
});

test('photoId handles names with no usable characters', () => {
	assert.match(photoId('originals/日本.jpg'), /^photo-[0-9a-f]{8}$/);
});

test('derivedKeys live outside originals/', () => {
	assert.deepEqual(derivedKeys('x-1'), {
		thumb: 'thumbs/x-1.jpg',
		display: 'display/x-1.jpg',
		meta: 'meta/x-1.json',
	});
});
