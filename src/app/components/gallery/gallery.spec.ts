import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { GalleryService } from '../../services/gallery';
import { GalleryComponent } from './gallery';
import { emptyFilters, Photo } from './gallery-utils';
import { PHOTOS } from './test-photos';

describe('GalleryComponent', () => {
	let harness: RouterTestingHarness;
	let component: GalleryComponent;
	let fetchPhotos: jasmine.Spy<() => Promise<Photo[]>>;

	const el = (): HTMLElement => harness.routeNativeElement as HTMLElement;
	const tileIds = (): string[] =>
		Array.from(el().querySelectorAll<HTMLImageElement>('.tile img')).map(
			(img) => /thumbs\/(.+)\.jpg/.exec(img.src)![1],
		);
	const open = async (url = '/gallery'): Promise<void> => {
		component = await harness.navigateByUrl(url, GalleryComponent);
		await harness.fixture.whenStable();
		harness.detectChanges();
	};
	const settle = async (): Promise<void> => {
		await harness.fixture.whenStable();
		harness.detectChanges();
	};

	beforeEach(async () => {
		fetchPhotos = jasmine.createSpy('fetchPhotos').and.resolveTo(PHOTOS);
		TestBed.configureTestingModule({
			providers: [
				provideRouter([{ path: 'gallery', component: GalleryComponent }]),
				provideLocationMocks(),
				provideNoopAnimations(),
				{ provide: GalleryService, useValue: { fetchPhotos } },
			],
		});
		harness = await RouterTestingHarness.create();
	});

	it('shows thumbnails newest first', async () => {
		await open();
		expect(tileIds()).toEqual(['bird', 'fox', 'tiny']);
		expect(el().querySelector('.result-count')?.textContent).toContain('3 of 3 photos');
	});

	it('has Filter and Sort buttons between the header and the grid', async () => {
		await open();
		const order = Array.from(el().querySelectorAll('h1, .toolbar, .grid')).map((n) => n.tagName + '.' + n.className);
		expect(order[0]).toBe('H1.');
		expect(order[1]).toContain('toolbar');
		expect(order[2]).toContain('grid');
		const labels = Array.from(el().querySelectorAll('.toolbar button')).map((b) => b.textContent?.trim());
		expect(labels).toEqual(['Filter', 'Sort']);
	});

	it('shows a message when the gallery cannot be loaded', async () => {
		spyOn(console, 'error');
		fetchPhotos.and.rejectWith(new Error('boom'));
		await open();
		expect(el().querySelector('p-message')?.textContent).toContain('Error loading the gallery');
		expect(el().querySelector('.grid')).toBeNull();
	});

	it('says so when there are no photos yet', async () => {
		fetchPhotos.and.resolveTo([]);
		await open();
		expect(el().textContent).toContain('No photos yet');
	});

	it('applies filters and offers a way back from an empty result', async () => {
		await open();
		component.filters.update((f) => ({ ...f, tags: ['wildlife'] }));
		harness.detectChanges();
		expect(tileIds()).toEqual(['bird', 'fox']);
		expect(el().querySelector('.result-count')?.textContent).toContain('2 of 3');

		const filters = emptyFilters();
		filters.ranges.iso = { min: 5000 };
		component.filters.set(filters);
		harness.detectChanges();
		expect(el().textContent).toContain('No photos match these filters');

		el().querySelector<HTMLElement>('.empty button')!.click();
		harness.detectChanges();
		expect(tileIds().length).toBe(3);
	});

	it('re-sorts when a sort option is chosen', async () => {
		await open();
		component.onSort('iso:asc');
		harness.detectChanges();
		expect(tileIds()).toEqual(['bird', 'fox', 'tiny']);
		component.onSort('fNumber:desc');
		harness.detectChanges();
		expect(tileIds()).toEqual(['tiny', 'bird', 'fox']);
	});

	it('opens the viewer from a tile, records it in the URL, and closes it with Escape', async () => {
		// The real app starts the router's browser-history listener at bootstrap; tests must do it themselves.
		TestBed.inject(Router).initialNavigation();
		await open();
		el().querySelectorAll<HTMLElement>('.tile-button')[1].click();
		await settle();

		expect(TestBed.inject(Router).url).toContain('photo=fox');
		expect(el().ownerDocument.querySelector('app-photo-viewer')).not.toBeNull();
		expect(el().ownerDocument.querySelector<HTMLImageElement>('img.main')!.src).toContain('display/fox.jpg');

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		await settle();
		await new Promise((resolve) => setTimeout(resolve));
		await settle();

		expect(TestBed.inject(Router).url).not.toContain('photo=');
		expect(el().ownerDocument.querySelector('app-photo-viewer')).toBeNull();
	});

	it('moves between photos in the current sort order', async () => {
		await open();
		el().querySelectorAll<HTMLElement>('.tile-button')[0].click();
		await settle();

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
		await settle();
		expect(TestBed.inject(Router).url).toContain('photo=fox');
	});

	it('opens a shared link straight to the photo once loaded', async () => {
		await open('/gallery?photo=tiny');
		expect(el().ownerDocument.querySelector<HTMLImageElement>('img.main')!.src).toContain('display/tiny.jpg');
	});

	it('ignores a link to a photo that does not exist', async () => {
		await open('/gallery?photo=nope');
		expect(el().ownerDocument.querySelector('app-photo-viewer')).toBeNull();
		expect(tileIds().length).toBe(3);
	});
});
