import { TestBed } from '@angular/core/testing';

import { GALLERY_CDN_URL } from '../../constants';
import { GalleryService } from './gallery';

const entry = {
	id: 'fox-1',
	thumb: 'thumbs/fox-1.jpg',
	display: 'display/fox-1.jpg',
	thumbWidth: 400,
	thumbHeight: 300,
	width: 3000,
	height: 2250,
	tags: ['wildlife'],
};

describe('GalleryService', () => {
	let service: GalleryService;
	let fetchSpy: jasmine.Spy;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(GalleryService);
		fetchSpy = spyOn(window, 'fetch');
	});

	it('loads the manifest and builds absolute image URLs', async () => {
		fetchSpy.and.resolveTo(
			new Response(JSON.stringify({ version: 1, generatedAt: 'now', photos: [entry] })),
		);

		const photos = await service.fetchPhotos();

		expect(fetchSpy).toHaveBeenCalledWith(`${GALLERY_CDN_URL}/manifest.json`);
		expect(photos.length).toBe(1);
		expect(photos[0].thumbUrl).toBe(`${GALLERY_CDN_URL}/thumbs/fox-1.jpg`);
		expect(photos[0].displayUrl).toBe(`${GALLERY_CDN_URL}/display/fox-1.jpg`);
	});

	it('rejects when the request fails', async () => {
		fetchSpy.and.resolveTo(new Response('nope', { status: 403 }));
		await expectAsync(service.fetchPhotos()).toBeRejectedWithError(/403/);
	});

	it('rejects a manifest with the wrong shape', async () => {
		fetchSpy.and.resolveTo(new Response(JSON.stringify({ photos: 'not-a-list' })));
		await expectAsync(service.fetchPhotos()).toBeRejectedWithError(/unexpected shape/);
	});
});
