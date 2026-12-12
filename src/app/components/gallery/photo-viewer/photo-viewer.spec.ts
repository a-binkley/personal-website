import { ComponentFixture, TestBed } from '@angular/core/testing';

import { makePhoto, PHOTOS } from '../test-photos';
import { PhotoViewerComponent } from './photo-viewer';

describe('PhotoViewerComponent', () => {
	let fixture: ComponentFixture<PhotoViewerComponent>;
	let navigated: number[];
	let closed: number;

	const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
	const q = <T extends HTMLElement>(selector: string): T => el().querySelector<T>(selector)!;
	const setIndex = (index: number): void => {
		fixture.componentRef.setInput('index', index);
		fixture.detectChanges();
	};
	const press = (key: string): void => {
		document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
		fixture.detectChanges();
	};

	beforeEach(async () => {
		await TestBed.configureTestingModule({ imports: [PhotoViewerComponent] }).compileComponents();
		fixture = TestBed.createComponent(PhotoViewerComponent);
		navigated = [];
		closed = 0;
		fixture.componentInstance.navigate.subscribe((i) => navigated.push(i));
		fixture.componentInstance.closed.subscribe(() => closed++);
		fixture.componentRef.setInput('photos', PHOTOS);
		fixture.componentRef.setInput('index', 1);
		fixture.detectChanges();
	});

	it('shows the large version of the current photo and its position', () => {
		expect(q<HTMLImageElement>('img.main').src).toBe(PHOTOS[1].displayUrl);
		expect(q('.counter').textContent).toContain('2 / 3');
	});

	it('marks only the current photo in the carousel', () => {
		const thumbs = el().querySelectorAll('.thumb');
		expect(thumbs.length).toBe(3);
		expect(thumbs[1].getAttribute('aria-current')).toBe('true');
		expect(thumbs[0].getAttribute('aria-current')).toBeNull();
	});

	it('moves with the chevrons and disables them at the ends', () => {
		q('.next').click();
		q('.previous').click(); // back from the photo the first click was heading to
		expect(navigated).toEqual([2, 1]);

		setIndex(0);
		expect(q<HTMLButtonElement>('.previous').disabled).toBeTrue();
		setIndex(2);
		expect(q<HTMLButtonElement>('.next').disabled).toBeTrue();
	});

	it('jumps to a photo clicked in the carousel', () => {
		el().querySelectorAll<HTMLElement>('.thumb')[2].click();
		expect(navigated).toEqual([2]);
	});

	it('supports the keyboard', () => {
		press('ArrowRight');
		press('ArrowLeft');
		expect(navigated).toEqual([2, 1]);
		press('Escape');
		expect(closed).toBe(1);
	});

	it('keeps moving on fast repeated key presses before the parent has updated the index', () => {
		setIndex(0);
		press('ArrowRight');
		press('ArrowRight');
		press('ArrowRight'); // already heading to the last photo
		expect(navigated).toEqual([1, 2]);
	});

	it('does not navigate past either end with the keyboard', () => {
		setIndex(0);
		press('ArrowLeft');
		setIndex(2);
		press('ArrowRight');
		expect(navigated).toEqual([]);
	});

	it('closes from the close button and the backdrop', () => {
		q('[aria-label="Close"]').click();
		q('.backdrop').click();
		expect(closed).toBe(2);
	});

	it('toggles the details panel with the button and the i key', () => {
		setIndex(0);
		expect(el().querySelector('.info')).toBeNull();

		q('[aria-label="Photo details"]').click();
		fixture.detectChanges();
		const text = q('.info').textContent ?? '';
		for (const expected of ['May 1, 2024', 'TestCam T1', '85mm F1.8', '85 mm', 'ƒ/2.8', '1/250 s', '400', 'wildlife, nature']) {
			expect(text).withContext(expected).toContain(expected);
		}
		expect(q('[aria-label="Photo details"]').getAttribute('aria-pressed')).toBe('true');

		press('i');
		expect(el().querySelector('.info')).toBeNull();
	});

	it('explains when a photo has no camera data', () => {
		fixture.componentRef.setInput('photos', [makePhoto('plain')]);
		setIndex(0);
		q('[aria-label="Photo details"]').click();
		fixture.detectChanges();
		expect(q('.info').textContent).toContain('No camera data');
	});

	it('moves on a horizontal swipe', () => {
		const stage = q('.stage');
		const touch = (type: string, x: number): TouchEvent =>
			new TouchEvent(type, {
				changedTouches: [new Touch({ identifier: 1, target: stage, clientX: x, clientY: 0 })],
			});
		stage.dispatchEvent(touch('touchstart', 300));
		stage.dispatchEvent(touch('touchend', 100)); // swipe left -> next
		stage.dispatchEvent(touch('touchstart', 100));
		stage.dispatchEvent(touch('touchend', 300)); // swipe right -> previous
		stage.dispatchEvent(touch('touchstart', 100));
		stage.dispatchEvent(touch('touchend', 120)); // too short
		expect(navigated).toEqual([2, 1]);
	});

	it('blocks the context menu on the photo', () => {
		const event = new MouseEvent('contextmenu', { cancelable: true, bubbles: true });
		q('img.main').dispatchEvent(event);
		expect(event.defaultPrevented).toBeTrue();
	});
});
