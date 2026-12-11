import exifr from 'exifr';

/** The subset of EXIF the gallery filters on or shows, plus tags. All fields are optional: not every photo has them. */
export interface PhotoExif {
	/** Local capture time as `YYYY-MM-DDTHH:mm:ss` (EXIF stores no timezone). */
	dateTaken?: string;
	/** f-number, e.g. 2.8 */
	fNumber?: number;
	/** Exposure time in seconds, e.g. 0.004 for 1/250 */
	exposureTime?: number;
	iso?: number;
	/** Focal length in mm */
	focalLength?: number;
	camera?: string;
	lens?: string;
	/** Lowercased, de-duplicated keywords from IPTC/XMP. */
	tags: string[];
}

type Raw = Record<string, unknown>;

const num = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const str = (value: unknown): string | undefined => {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed || undefined;
};

function toList(value: unknown): string[] {
	if (Array.isArray(value)) return value.flatMap(toList);
	if (typeof value === 'string') return value.split(/[;,]/);
	return [];
}

/** Darktable and Lightroom also write internal bookkeeping tags such as `darktable|format|jpg`. */
function isInternalTag(tag: string): boolean {
	return tag.startsWith('darktable') || tag.includes('|');
}

export function normalizeTags(...sources: unknown[]): string[] {
	const seen = new Set<string>();
	for (const source of sources) {
		for (const item of toList(source)) {
			const tag = item.trim().toLowerCase();
			if (tag && !isInternalTag(tag)) seen.add(tag);
		}
	}
	return [...seen].sort();
}

/**
 * exifr builds a Date from the EXIF wall-clock time using the process timezone, so we read it back with the
 * local getters to recover exactly what the camera wrote, whatever timezone this runs in.
 */
function formatDate(value: unknown): string | undefined {
	if (!(value instanceof Date) || Number.isNaN(value.getTime())) return undefined;
	const pad = (n: number, length = 2): string => String(n).padStart(length, '0');
	const date = `${pad(value.getFullYear(), 4)}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
	const time = `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
	return `${date}T${time}`;
}

function joinCamera(make?: string, model?: string): string | undefined {
	if (make && model) return model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`;
	return model ?? make;
}

/** Reads EXIF + IPTC + XMP from the original file. Never throws: a photo without metadata is still a valid photo. */
export async function extractMetadata(original: Buffer): Promise<PhotoExif> {
	let raw: Raw | undefined;
	try {
		raw = (await exifr.parse(original, {
			tiff: true,
			exif: true,
			xmp: true,
			iptc: true,
			gps: false,
			interop: false,
			ifd1: false,
			mergeOutput: true,
			reviveValues: true,
		})) as Raw | undefined;
	} catch (error) {
		console.warn('Could not read metadata, continuing without it', error);
	}
	if (!raw) return { tags: [] };

	return {
		dateTaken: formatDate(raw['DateTimeOriginal']) ?? formatDate(raw['CreateDate']),
		fNumber: num(raw['FNumber']),
		exposureTime: num(raw['ExposureTime']),
		iso: num(raw['ISO']),
		focalLength: num(raw['FocalLength']),
		camera: joinCamera(str(raw['Make']), str(raw['Model'])),
		lens: str(raw['LensModel']),
		tags: normalizeTags(raw['Keywords'], raw['subject']),
	};
}
