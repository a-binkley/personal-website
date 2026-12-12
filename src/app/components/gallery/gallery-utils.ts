/** One photo as published in manifest.json by the photo-processor Lambda (infra/lambda/photo-processor). */
export interface PhotoEntry {
	id: string;
	/** Path relative to the CDN root, e.g. `thumbs/<id>.jpg` */
	thumb: string;
	display: string;
	thumbWidth: number;
	thumbHeight: number;
	width: number;
	height: number;
	/** Local capture time, `YYYY-MM-DDTHH:mm:ss` (EXIF stores no timezone) */
	dateTaken?: string;
	fNumber?: number;
	/** Seconds, e.g. 0.004 for 1/250 */
	exposureTime?: number;
	iso?: number;
	/** Millimetres */
	focalLength?: number;
	camera?: string;
	lens?: string;
	tags: string[];
}

export interface Manifest {
	version: number;
	generatedAt: string;
	photos: PhotoEntry[];
}

/** A manifest entry with absolute image URLs, ready to render. */
export interface Photo extends PhotoEntry {
	thumbUrl: string;
	displayUrl: string;
}

export type NumericField = 'fNumber' | 'exposureTime' | 'iso' | 'focalLength';
export type SortField = 'dateTaken' | NumericField;
export type SortDirection = 'asc' | 'desc';

export interface Range {
	min?: number;
	max?: number;
}

export interface GalleryFilters {
	/** Inclusive, `YYYY-MM-DD` */
	dateFrom?: string;
	dateTo?: string;
	ranges: Record<NumericField, Range>;
	/** A photo matches if it has any of these tags. */
	tags: string[];
}

export interface SortOption {
	field: SortField;
	direction: SortDirection;
}

export interface TagCount {
	tag: string;
	count: number;
}

export const NUMERIC_FIELDS: NumericField[] = [
	'fNumber',
	'exposureTime',
	'iso',
	'focalLength',
];

export const DEFAULT_SORT: SortOption = {
	field: 'dateTaken',
	direction: 'desc',
};

/** Relative tolerance so that typing 1/3 still matches a stored 0.33333. */
const TOLERANCE = 1e-4;

export function toPhoto(entry: PhotoEntry, baseUrl: string): Photo {
	const base = baseUrl.replace(/\/+$/, '');
	return {
		...entry,
		tags: entry.tags ?? [],
		thumbUrl: `${base}/${entry.thumb}`,
		displayUrl: `${base}/${entry.display}`,
	};
}

export function emptyFilters(): GalleryFilters {
	return {
		ranges: { fNumber: {}, exposureTime: {}, iso: {}, focalLength: {} },
		tags: [],
	};
}

function rangeActive(range: Range): boolean {
	return range.min !== undefined || range.max !== undefined;
}

/** Number of filter groups in use (date, each numeric field, tags), for the badge on the Filter button. */
export function activeFilterCount(filters: GalleryFilters): number {
	const dates = filters.dateFrom || filters.dateTo ? 1 : 0;
	const ranges = NUMERIC_FIELDS.filter((field) =>
		rangeActive(filters.ranges[field]),
	).length;
	return dates + ranges + (filters.tags.length > 0 ? 1 : 0);
}

function inRange(value: number | undefined, range: Range): boolean {
	if (!rangeActive(range)) return true;
	if (value === undefined) return false;
	if (range.min !== undefined) {
		if (value < range.min - Math.abs(range.min) * TOLERANCE) return false;
	}
	if (range.max !== undefined) {
		if (value > range.max + Math.abs(range.max) * TOLERANCE) return false;
	}
	return true;
}

function matchesDate(photo: Photo, filters: GalleryFilters): boolean {
	if (!filters.dateFrom && !filters.dateTo) return true;
	if (!photo.dateTaken) return false;
	const day = photo.dateTaken.slice(0, 10);
	if (filters.dateFrom && day < filters.dateFrom) return false;
	if (filters.dateTo && day > filters.dateTo) return false;
	return true;
}

export function applyFilters(
	photos: Photo[],
	filters: GalleryFilters,
): Photo[] {
	return photos.filter(
		(photo) =>
			matchesDate(photo, filters) &&
			NUMERIC_FIELDS.every((field) =>
				inRange(photo[field], filters.ranges[field]),
			) &&
			(filters.tags.length === 0 ||
				photo.tags.some((tag) => filters.tags.includes(tag))),
	);
}

/** Sorts by the chosen field; photos missing that value always go last. Ties keep a stable order by id. */
export function sortPhotos(photos: Photo[], sort: SortOption): Photo[] {
	const direction = sort.direction === 'asc' ? 1 : -1;
	return [...photos].sort((a, b) => {
		const left = a[sort.field];
		const right = b[sort.field];
		if (left === undefined && right === undefined) return byId(a, b);
		if (left === undefined) return 1;
		if (right === undefined) return -1;
		if (left < right) return -direction;
		if (left > right) return direction;
		return byId(a, b);
	});
}

function byId(a: Photo, b: Photo): number {
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Photos per tag across the whole gallery, most used first. */
export function countTags(photos: Photo[]): TagCount[] {
	const counts = new Map<string, number>();
	for (const photo of photos) {
		for (const tag of new Set(photo.tags)) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	return [...counts.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Parses what someone types into a min/max box: `2.8`, `400`, `0.004`, or a fraction such as `1/250`.
 * Common decorations (`f/`, `s`, `mm`) are tolerated. Returns undefined for empty or invalid text.
 */
export function parseNumeric(text: string): number | undefined {
	const cleaned = text
		.trim()
		.replace(/^[fƒ]\s*\/?\s*/i, '')
		.replace(/\s*(mm|s|sec)$/i, '');
	if (!cleaned) return undefined;
	const fraction = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(cleaned);
	if (fraction) {
		const denominator = Number(fraction[2]);
		return denominator === 0 ? undefined : Number(fraction[1]) / denominator;
	}
	if (!/^\d*\.?\d+$/.test(cleaned) && !/^\d+\.$/.test(cleaned)) {
		return undefined;
	}
	const value = Number(cleaned);
	return Number.isFinite(value) ? value : undefined;
}

/** True when the box is empty or holds something parseNumeric understands. */
export function isValidNumeric(text: string): boolean {
	return text.trim() === '' || parseNumeric(text) !== undefined;
}

const trim = (value: number, digits: number): string =>
	String(Number(value.toFixed(digits)));

export function formatExposure(seconds: number): string {
	if (seconds >= 1) return `${trim(seconds, 1)} s`;
	return `1/${Math.round(1 / seconds)} s`;
}

export function formatAperture(fNumber: number): string {
	return `ƒ/${trim(fNumber, 1)}`;
}

export function formatFocalLength(mm: number): string {
	return `${trim(mm, 0)} mm`;
}

/** `2024-05-01T10:20:30` -> "May 1, 2024, 10:20 AM", without any timezone conversion. */
export function formatDateTaken(dateTaken: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(dateTaken);
	if (!match) return dateTaken;
	const [, year, month, day, hour, minute] = match.map(Number);
	return new Intl.DateTimeFormat('en-US', {
		dateStyle: 'long',
		timeStyle: 'short',
	}).format(new Date(year, month - 1, day, hour, minute));
}

/** Local calendar day as `YYYY-MM-DD` (what the date filter compares against). */
export function toDayString(date: Date): string {
	const pad = (n: number): string => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDayString(day: string): Date {
	const [year, month, date] = day.split('-').map(Number);
	return new Date(year, month - 1, date);
}

export function aspectRatio(photo: Photo): number {
	return photo.thumbHeight > 0 ? photo.thumbWidth / photo.thumbHeight : 1.5;
}

/** Alt text: there are no captions, so describe by tags when there are any. */
export function describePhoto(photo: Photo): string {
	return photo.tags.length > 0 ? `Photo: ${photo.tags.join(', ')}` : 'Photo';
}

export interface SortChoice {
	label: string;
	value: string;
}

const SORT_LABELS: Record<SortField, [string, string]> = {
	dateTaken: ['Date taken (newest first)', 'Date taken (oldest first)'],
	fNumber: ['F-stop (high to low)', 'F-stop (low to high)'],
	exposureTime: ['Exposure (longest first)', 'Exposure (shortest first)'],
	iso: ['ISO (high to low)', 'ISO (low to high)'],
	focalLength: ['Focal length (long to short)', 'Focal length (short to long)'],
};

export const SORT_CHOICES: SortChoice[] = (
	Object.keys(SORT_LABELS) as SortField[]
).flatMap((field) => [
	{ label: SORT_LABELS[field][0], value: `${field}:desc` },
	{ label: SORT_LABELS[field][1], value: `${field}:asc` },
]);

export const sortKey = (sort: SortOption): string =>
	`${sort.field}:${sort.direction}`;

export function parseSortKey(key: string): SortOption {
	const [field, direction] = key.split(':');
	return field in SORT_LABELS && (direction === 'asc' || direction === 'desc')
		? { field: field as SortField, direction }
		: DEFAULT_SORT;
}
