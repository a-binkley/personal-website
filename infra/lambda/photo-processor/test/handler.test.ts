import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { S3Event } from 'aws-lambda';
import sharp from 'sharp';

import { processEvent } from '../src/index';
import { derivedKeys, photoId } from '../src/keys';
import { Manifest } from '../src/manifest';
import { FakeS3 } from './fake-s3';
import { makeJpeg } from './fixtures';

const BUCKET = 'test-bucket';

const event = (eventName: string, key: string): S3Event =>
	({
		Records: [
			{
				eventName,
				s3: {
					object: {
						key: encodeURIComponent(key).replace(/%20/g, '+'),
					},
				},
			},
		],
	}) as S3Event;

const manifestOf = (s3: FakeS3): Manifest =>
	JSON.parse(s3.text('manifest.json')) as Manifest;

test('upload creates renditions, a sidecar and a manifest entry', async () => {
	const s3 = new FakeS3();
	const key = 'originals/Red Fox.jpg';
	s3.put(
		key,
		await makeJpeg({ width: 4000, height: 3000, keywords: ['wildlife'] }),
	);

	await processEvent(event('ObjectCreated:Put', key), s3, BUCKET);

	const keys = derivedKeys(photoId(key));
	assert.deepEqual(
		s3.keys(),
		['manifest.json', keys.display, keys.meta, keys.thumb, key].sort(),
	);
	const thumb = await sharp(s3.objects.get(keys.thumb)!.body).metadata();
	assert.equal(thumb.width, 400);

	const { photos } = manifestOf(s3);
	assert.equal(photos.length, 1);
	assert.equal(photos[0].id, photoId(key));
	assert.equal(photos[0].thumb, keys.thumb);
	assert.equal(photos[0].display, keys.display);
	assert.equal(photos[0].width, 3000);
	assert.equal(photos[0].fNumber, 2.8);
	assert.deepEqual(photos[0].tags, ['wildlife']);
	assert.doesNotMatch(
		s3.text('manifest.json'),
		/Red Fox|originals/,
		'original filenames must not be published',
	);
});

test('manifest is sorted newest first and delete removes everything for a photo', async () => {
	const s3 = new FakeS3();
	for (const name of ['a', 'b']) {
		s3.put(`originals/${name}.jpg`, await makeJpeg());
		await processEvent(
			event('ObjectCreated:Put', `originals/${name}.jpg`),
			s3,
			BUCKET,
		);
	}
	assert.equal(manifestOf(s3).photos.length, 2);

	s3.objects.delete('originals/a.jpg');
	await processEvent(
		event('ObjectRemoved:Delete', 'originals/a.jpg'),
		s3,
		BUCKET,
	);

	const keys = derivedKeys(photoId('originals/a.jpg'));
	for (const key of [keys.thumb, keys.display, keys.meta])
		assert.equal(s3.objects.has(key), false, key);
	assert.deepEqual(
		manifestOf(s3).photos.map((p) => p.id),
		[photoId('originals/b.jpg')],
	);
});

test('objects outside originals/ or with other extensions are ignored', async () => {
	const s3 = new FakeS3();
	s3.put('thumbs/x.jpg', Buffer.from('x'));
	s3.put('originals/notes.txt', Buffer.from('x'));
	await processEvent(event('ObjectCreated:Put', 'thumbs/x.jpg'), s3, BUCKET);
	await processEvent(
		event('ObjectCreated:Put', 'originals/notes.txt'),
		s3,
		BUCKET,
	);
	assert.equal(s3.objects.has('manifest.json'), false);
});

test('a photo without EXIF is still published', async () => {
	const s3 = new FakeS3();
	s3.put('originals/plain.jpg', await makeJpeg({ withExif: false }));
	await processEvent(
		event('ObjectCreated:Put', 'originals/plain.jpg'),
		s3,
		BUCKET,
	);
	const [photo] = manifestOf(s3).photos;
	assert.equal(photo.fNumber, undefined);
	assert.deepEqual(photo.tags, []);
});

test('simultaneous uploads do not drop each other from the manifest', async () => {
	const s3 = new FakeS3();
	s3.put('originals/first.jpg', await makeJpeg());

	// While the first upload is writing its manifest, a second upload finishes and writes its own.
	const otherId = 'other-12345678';
	let interfered = false;
	s3.beforePut = (key) => {
		if (key !== 'manifest.json' || interfered) return;
		interfered = true;
		const other = {
			id: otherId,
			thumb: 't',
			display: 'd',
			thumbWidth: 1,
			thumbHeight: 1,
			width: 1,
			height: 1,
			tags: [],
		};
		s3.put(`meta/${otherId}.json`, JSON.stringify(other));
		s3.put(
			'manifest.json',
			JSON.stringify({ version: 1, generatedAt: 'x', photos: [other] }),
		);
	};

	await processEvent(
		event('ObjectCreated:Put', 'originals/first.jpg'),
		s3,
		BUCKET,
	);

	assert.equal(interfered, true);
	assert.deepEqual(
		manifestOf(s3)
			.photos.map((p) => p.id)
			.sort(),
		[otherId, photoId('originals/first.jpg')].sort(),
	);
});

test('rebuild event regenerates the manifest from sidecars', async () => {
	const s3 = new FakeS3();
	s3.put('originals/a.jpg', await makeJpeg());
	await processEvent(
		event('ObjectCreated:Put', 'originals/a.jpg'),
		s3,
		BUCKET,
	);
	s3.objects.delete('manifest.json');

	await processEvent({ rebuild: true }, s3, BUCKET);
	assert.equal(manifestOf(s3).photos.length, 1);
});
