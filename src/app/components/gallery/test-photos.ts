import { Photo } from './gallery-utils';

/** Small shared fixture for the gallery specs. */
export const makePhoto = (id: string, extra: Partial<Photo> = {}): Photo => ({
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

export const PHOTOS: Photo[] = [
	makePhoto('fox', {
		dateTaken: '2024-05-01T10:20:30',
		fNumber: 2.8,
		exposureTime: 1 / 250,
		iso: 400,
		focalLength: 85,
		camera: 'TestCam T1',
		lens: '85mm F1.8',
		tags: ['wildlife', 'nature'],
	}),
	makePhoto('tiny', {
		dateTaken: '2023-12-24T18:00:00',
		fNumber: 8,
		iso: 1600,
		tags: ['miniatures'],
	}),
	makePhoto('bird', {
		dateTaken: '2024-06-15T07:00:00',
		fNumber: 5.6,
		iso: 200,
		tags: ['wildlife'],
	}),
];
