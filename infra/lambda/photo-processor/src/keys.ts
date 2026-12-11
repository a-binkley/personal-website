import { createHash } from 'node:crypto';

/** Bucket layout. Only `thumbs/`, `display/` and `manifest.json` are ever served by CloudFront. */
export const ORIGINALS_PREFIX = 'originals/';
export const THUMBS_PREFIX = 'thumbs/';
export const DISPLAY_PREFIX = 'display/';
export const META_PREFIX = 'meta/';
export const MANIFEST_KEY = 'manifest.json';

const SUPPORTED_EXTENSIONS = ['.jpg', '.jpeg'];

export interface DerivedKeys {
	thumb: string;
	display: string;
	meta: string;
}

/** S3 event notifications URL-encode object keys and turn spaces into `+`. */
export function decodeEventKey(rawKey: string): string {
	return decodeURIComponent(rawKey.replace(/\+/g, ' '));
}

export function isSupportedOriginal(key: string): boolean {
	const lower = key.toLowerCase();
	return key.startsWith(ORIGINALS_PREFIX) && SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * Deterministic, URL-safe id for an original. The same key always yields the same id, so deletes can
 * find what uploads created. The hash suffix keeps "A B.jpg" and "a-b.jpg" from colliding.
 */
export function photoId(originalKey: string): string {
	const relative = originalKey.slice(ORIGINALS_PREFIX.length).replace(/\.[^./]+$/, '');
	const slug =
		relative
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'photo';
	const hash = createHash('sha1').update(originalKey).digest('hex').slice(0, 8);
	return `${slug}-${hash}`;
}

export function derivedKeys(id: string): DerivedKeys {
	return {
		thumb: `${THUMBS_PREFIX}${id}.jpg`,
		display: `${DISPLAY_PREFIX}${id}.jpg`,
		meta: `${META_PREFIX}${id}.json`,
	};
}
