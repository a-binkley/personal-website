import {
	GetObjectCommand,
	HeadObjectCommand,
	ListObjectsV2Command,
	PutObjectCommand,
} from '@aws-sdk/client-s3';

import { PhotoExif } from './metadata';
import { MANIFEST_KEY, META_PREFIX } from './keys';
import { S3Like } from './s3';

/** One photo as stored in `meta/<id>.json` and listed in the manifest. Paths are relative to the CDN root. */
export interface PhotoEntry extends PhotoExif {
	id: string;
	thumb: string;
	display: string;
	thumbWidth: number;
	thumbHeight: number;
	width: number;
	height: number;
}

export interface Manifest {
	version: 1;
	generatedAt: string;
	photos: PhotoEntry[];
}

const MAX_ATTEMPTS = 6;
const READ_CONCURRENCY = 10;

const isPreconditionFailure = (error: unknown): boolean => {
	const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
	return (
		e?.name === 'PreconditionFailed' ||
		e?.name === 'ConditionalRequestConflict' ||
		e?.$metadata?.httpStatusCode === 412 ||
		e?.$metadata?.httpStatusCode === 409
	);
};

const isNotFound = (error: unknown): boolean => {
	const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
	return e?.name === 'NotFound' || e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
};

async function currentManifestEtag(s3: S3Like, bucket: string): Promise<string | undefined> {
	try {
		const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: MANIFEST_KEY }));
		return head.ETag as string | undefined;
	} catch (error) {
		if (isNotFound(error)) return undefined;
		throw error;
	}
}

async function listMetaKeys(s3: S3Like, bucket: string): Promise<string[]> {
	const keys: string[] = [];
	let token: string | undefined;
	do {
		const page = await s3.send(
			new ListObjectsV2Command({ Bucket: bucket, Prefix: META_PREFIX, ContinuationToken: token }),
		);
		for (const object of (page.Contents ?? []) as { Key?: string }[]) {
			if (object.Key?.endsWith('.json')) keys.push(object.Key);
		}
		token = page.IsTruncated ? (page.NextContinuationToken as string | undefined) : undefined;
	} while (token);
	return keys;
}

async function readEntry(s3: S3Like, bucket: string, key: string): Promise<PhotoEntry | undefined> {
	try {
		const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
		const text = await object.Body.transformToString();
		return JSON.parse(text) as PhotoEntry;
	} catch (error) {
		if (isNotFound(error)) return undefined; // deleted since we listed
		throw error;
	}
}

async function readAll(s3: S3Like, bucket: string, keys: string[]): Promise<PhotoEntry[]> {
	const entries: PhotoEntry[] = [];
	for (let i = 0; i < keys.length; i += READ_CONCURRENCY) {
		const batch = await Promise.all(keys.slice(i, i + READ_CONCURRENCY).map((key) => readEntry(s3, bucket, key)));
		for (const entry of batch) if (entry) entries.push(entry);
	}
	return entries;
}

/** Newest first; photos with no date go last, in a stable order. */
export function sortPhotos(photos: PhotoEntry[]): PhotoEntry[] {
	return [...photos].sort((a, b) => {
		if (a.dateTaken && b.dateTaken && a.dateTaken !== b.dateTaken) return a.dateTaken < b.dateTaken ? 1 : -1;
		if (a.dateTaken && !b.dateTaken) return -1;
		if (!a.dateTaken && b.dateTaken) return 1;
		return a.id < b.id ? -1 : 1;
	});
}

/**
 * Rebuilds `manifest.json` from every `meta/*.json` sidecar. The write is conditional on the manifest not
 * having changed since we looked at it, so two uploads finishing at the same moment cannot drop each other:
 * the loser re-lists (now including the winner's photo) and tries again.
 */
export async function rebuildManifest(s3: S3Like, bucket: string, now: Date = new Date()): Promise<Manifest> {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		const etag = await currentManifestEtag(s3, bucket);
		const photos = sortPhotos(await readAll(s3, bucket, await listMetaKeys(s3, bucket)));
		const manifest: Manifest = { version: 1, generatedAt: now.toISOString(), photos };

		try {
			await s3.send(
				new PutObjectCommand({
					Bucket: bucket,
					Key: MANIFEST_KEY,
					Body: JSON.stringify(manifest),
					ContentType: 'application/json',
					CacheControl: 'public, max-age=300',
					...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
				}),
			);
			return manifest;
		} catch (error) {
			if (!isPreconditionFailure(error) || attempt === MAX_ATTEMPTS) throw error;
			console.log(`Manifest changed while rebuilding (attempt ${attempt}); retrying`);
		}
	}
	throw new Error('unreachable');
}
