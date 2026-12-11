import {
	DeleteObjectsCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client,
} from '@aws-sdk/client-s3';
import type { S3Event } from 'aws-lambda';

import { renderImages } from './images';
import { decodeEventKey, derivedKeys, isSupportedOriginal, photoId } from './keys';
import { PhotoEntry, rebuildManifest } from './manifest';
import { extractMetadata } from './metadata';
import { S3Like } from './s3';

/** Safety limit so one wrong upload cannot exhaust the function's memory. */
const MAX_ORIGINAL_BYTES = 120 * 1024 * 1024;
const IMAGE_CACHE_CONTROL = 'public, max-age=86400';

/** Event for rebuilding the manifest by hand: `aws lambda invoke --payload '{"rebuild":true}' ...` */
export interface RebuildEvent {
	rebuild: true;
}

async function processUpload(s3: S3Like, bucket: string, key: string): Promise<void> {
	const id = photoId(key);
	const keys = derivedKeys(id);

	const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
	if ((object.ContentLength ?? 0) > MAX_ORIGINAL_BYTES) {
		console.warn(`Skipping ${key}: ${object.ContentLength} bytes exceeds the limit`);
		return;
	}
	const original = Buffer.from(await object.Body.transformToByteArray());

	const [{ thumb, display }, exif] = await Promise.all([renderImages(original), extractMetadata(original)]);

	const entry: PhotoEntry = {
		id,
		thumb: keys.thumb,
		display: keys.display,
		thumbWidth: thumb.width,
		thumbHeight: thumb.height,
		width: display.width,
		height: display.height,
		...exif,
	};

	await Promise.all([
		s3.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: keys.thumb,
				Body: thumb.buffer,
				ContentType: 'image/jpeg',
				CacheControl: IMAGE_CACHE_CONTROL,
			}),
		),
		s3.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: keys.display,
				Body: display.buffer,
				ContentType: 'image/jpeg',
				CacheControl: IMAGE_CACHE_CONTROL,
			}),
		),
	]);
	// The sidecar goes last: the manifest only lists photos whose images already exist.
	await s3.send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: keys.meta,
			Body: JSON.stringify(entry),
			ContentType: 'application/json',
		}),
	);
	console.log(`Processed ${key} -> ${id}`);
}

async function processDelete(s3: S3Like, bucket: string, key: string): Promise<void> {
	const keys = derivedKeys(photoId(key));
	await s3.send(
		new DeleteObjectsCommand({
			Bucket: bucket,
			Delete: { Objects: [{ Key: keys.meta }, { Key: keys.thumb }, { Key: keys.display }], Quiet: true },
		}),
	);
	console.log(`Removed renditions for ${key}`);
}

export async function processEvent(event: S3Event | RebuildEvent, s3: S3Like, bucket: string): Promise<void> {
	if ('rebuild' in event) {
		await rebuildManifest(s3, bucket);
		return;
	}

	let changed = false;
	for (const record of event.Records) {
		const key = decodeEventKey(record.s3.object.key);
		if (!isSupportedOriginal(key)) {
			console.log(`Ignoring ${key}`);
			continue;
		}
		if (record.eventName.startsWith('ObjectCreated')) {
			await processUpload(s3, bucket, key);
			changed = true;
		} else if (record.eventName.startsWith('ObjectRemoved')) {
			await processDelete(s3, bucket, key);
			changed = true;
		}
	}
	if (changed) await rebuildManifest(s3, bucket);
}

let client: S3Client | undefined;

export async function handler(event: S3Event | RebuildEvent): Promise<void> {
	const bucket = process.env['BUCKET_NAME'];
	if (!bucket) throw new Error('BUCKET_NAME is not set');
	client ??= new S3Client({});
	await processEvent(event, client, bucket);
}
