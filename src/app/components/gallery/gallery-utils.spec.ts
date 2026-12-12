import {
	activeFilterCount,
	applyFilters,
	countTags,
	describePhoto,
	DEFAULT_SORT,
	emptyFilters,
	formatAperture,
	formatDateTaken,
	formatExposure,
	formatFocalLength,
	fromDayString,
	GalleryFilters,
	isValidNumeric,
	parseNumeric,
	parseSortKey,
	Photo,
	sortKey,
	sortPhotos,
	toDayString,
	toPhoto,
} from './gallery-utils';

const photo = (id: string, extra: Partial<Photo> = {}): Photo => ({
	id,
	thumb: `thumbs/${id}.jpg`,
	display: `display/${id}.jpg`,
	thumbUrl: `https://cdn.test/thumbs/${id}.jpg`,
	displayUrl: `https://cdn.test/display/${id}.jpg`,
	thumbWidth: 400,
	thumbHeight: 300,
	width: 3000,
	height: 2250,
	tags: [],
	...extra,
});

const SAMPLE: Photo[] = [
	photo('fox', {
		dateTaken: '2024-05-01T10:20:30',
		fNumber: 2.8,
		exposureTime: 1 / 250,
		iso: 400,
		focalLength: 85,
		tags: ['wildlife', 'nature'],
	}),
	photo('tiny', {
		dateTaken: '2023-12-24T18:00:00',
		fNumber: 8,
		exposureTime: 1 / 60,
		iso: 1600,
		focalLength: 35,
		tags: ['miniatures'],
	}),
	photo('bird', {
		dateTaken: '2024-06-15T07:00:00',
		fNumber: 5.6,
		exposureTime: 1 / 2000,
		iso: 200,
		focalLength: 400,
		tags: ['wildlife'],
	}),
	photo('scan', { tags: [] }), // no EXIF at all
];

const ids = (photos: Photo[]): string[] => photos.map((p) => p.id);

describe('gallery-utils', () => {
	describe('toPhoto', () => {
		it('resolves image paths against the CDN, tolerating a trailing slash', () => {
			const entry = { ...photo('a'), thumbUrl: undefined, displayUrl: undefined };
			const result = toPhoto(entry as never, 'https://cdn.test/');
			expect(result.thumbUrl).toBe('https://cdn.test/thumbs/a.jpg');
			expect(result.displayUrl).toBe('https://cdn.test/display/a.jpg');
		});
	});

	describe('applyFilters', () => {
		it('returns everything for empty filters', () => {
			expect(applyFilters(SAMPLE, emptyFilters()).length).toBe(4);
		});

		it('filters by date range, inclusive of both days', () => {
			const filters: GalleryFilters = {
				...emptyFilters(),
				dateFrom: '2024-05-01',
				dateTo: '2024-06-15',
			};
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['fox', 'bird']);
		});

		it('supports an open-ended date range', () => {
			const filters = { ...emptyFilters(), dateTo: '2024-01-01' };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['tiny']);
		});

		it('filters by min and max on each numeric field and drops photos without the value', () => {
			const filters = emptyFilters();
			filters.ranges.iso = { min: 300 };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['fox', 'tiny']);

			filters.ranges.fNumber = { max: 5 };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['fox']);

			filters.ranges.focalLength = { min: 100 };
			expect(applyFilters(SAMPLE, filters)).toEqual([]);
		});

		it('matches exposure typed as a fraction against the stored decimal', () => {
			const filters = emptyFilters();
			filters.ranges.exposureTime = { min: 1 / 250, max: 1 / 250 };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['fox']);
		});

		it('treats several tags as "any of"', () => {
			const filters = { ...emptyFilters(), tags: ['miniatures', 'nature'] };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['fox', 'tiny']);
		});

		it('combines different filters with AND', () => {
			const filters = { ...emptyFilters(), tags: ['wildlife'] };
			filters.ranges.iso = { max: 250 };
			expect(ids(applyFilters(SAMPLE, filters))).toEqual(['bird']);
		});
	});

	describe('activeFilterCount', () => {
		it('counts groups, not individual values', () => {
			expect(activeFilterCount(emptyFilters())).toBe(0);
			const filters: GalleryFilters = {
				...emptyFilters(),
				dateFrom: '2024-01-01',
				dateTo: '2024-02-01',
				tags: ['a', 'b'],
			};
			filters.ranges.iso = { min: 100, max: 200 };
			expect(activeFilterCount(filters)).toBe(3);
		});
	});

	describe('sortPhotos', () => {
		it('sorts by date, newest first by default', () => {
			expect(ids(sortPhotos(SAMPLE, DEFAULT_SORT))).toEqual(['bird', 'fox', 'tiny', 'scan']);
		});

		it('keeps photos without the value last in both directions', () => {
			const asc = sortPhotos(SAMPLE, { field: 'dateTaken', direction: 'asc' });
			expect(ids(asc)).toEqual(['tiny', 'fox', 'bird', 'scan']);
		});

		it('sorts numeric fields', () => {
			expect(ids(sortPhotos(SAMPLE, { field: 'iso', direction: 'asc' }))).toEqual([
				'bird',
				'fox',
				'tiny',
				'scan',
			]);
			expect(ids(sortPhotos(SAMPLE, { field: 'exposureTime', direction: 'desc' }))).toEqual([
				'tiny',
				'fox',
				'bird',
				'scan',
			]);
		});

		it('does not mutate its input', () => {
			const copy = [...SAMPLE];
			sortPhotos(SAMPLE, DEFAULT_SORT);
			expect(SAMPLE).toEqual(copy);
		});
	});

	describe('countTags', () => {
		it('counts photos per tag, most used first', () => {
			expect(countTags(SAMPLE)).toEqual([
				{ tag: 'wildlife', count: 2 },
				{ tag: 'miniatures', count: 1 },
				{ tag: 'nature', count: 1 },
			]);
		});
	});

	describe('parseNumeric', () => {
		it('parses numbers, fractions and decorated values', () => {
			expect(parseNumeric('2.8')).toBe(2.8);
			expect(parseNumeric('400')).toBe(400);
			expect(parseNumeric(' 1/250 ')).toBe(0.004);
			expect(parseNumeric('f/2.8')).toBe(2.8);
			expect(parseNumeric('85mm')).toBe(85);
			expect(parseNumeric('0.5 s')).toBe(0.5);
			expect(parseNumeric('.5')).toBe(0.5);
		});

		it('returns undefined for empty or invalid text', () => {
			for (const text of ['', '  ', 'abc', '1/0', '-5', '1e3', '1/', '2.8.1']) {
				expect(parseNumeric(text)).withContext(text).toBeUndefined();
			}
		});

		it('validates: empty is fine, garbage is not', () => {
			expect(isValidNumeric('')).toBeTrue();
			expect(isValidNumeric('1/250')).toBeTrue();
			expect(isValidNumeric('nope')).toBeFalse();
		});
	});

	describe('formatting', () => {
		it('formats exposure as a fraction below one second', () => {
			expect(formatExposure(0.004)).toBe('1/250 s');
			expect(formatExposure(1 / 3)).toBe('1/3 s');
			expect(formatExposure(2)).toBe('2 s');
			expect(formatExposure(1.3)).toBe('1.3 s');
		});

		it('formats aperture and focal length', () => {
			expect(formatAperture(2.8)).toBe('ƒ/2.8');
			expect(formatAperture(8)).toBe('ƒ/8');
			expect(formatFocalLength(85)).toBe('85 mm');
			expect(formatFocalLength(23.9)).toBe('24 mm');
		});

		it('formats the capture date without timezone shifts', () => {
			expect(formatDateTaken('2024-05-01T10:20:30')).toBe('May 1, 2024 at 10:20 AM');
			expect(formatDateTaken('garbage')).toBe('garbage');
		});

		it('round-trips calendar days', () => {
			expect(toDayString(fromDayString('2024-02-29'))).toBe('2024-02-29');
		});

		it('describes photos by their tags', () => {
			expect(describePhoto(photo('a', { tags: ['x', 'y'] }))).toBe('Photo: x, y');
			expect(describePhoto(photo('b'))).toBe('Photo');
		});
	});

	describe('sort keys', () => {
		it('round-trips and falls back to the default', () => {
			const sort = { field: 'iso', direction: 'asc' } as const;
			expect(parseSortKey(sortKey(sort))).toEqual(sort);
			expect(parseSortKey('nonsense')).toEqual(DEFAULT_SORT);
			expect(parseSortKey('hacked:asc')).toEqual(DEFAULT_SORT);
		});
	});
});
