import { ComponentFixture, TestBed } from '@angular/core/testing';

import { emptyFilters } from '../gallery-utils';
import { PHOTOS } from '../test-photos';
import { GalleryFiltersComponent } from './gallery-filters';

describe('GalleryFiltersComponent', () => {
	let fixture: ComponentFixture<GalleryFiltersComponent>;
	let component: GalleryFiltersComponent;

	const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
	const type = (label: string, value: string): void => {
		const input = el().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
		input.value = value;
		input.dispatchEvent(new Event('input'));
		fixture.detectChanges();
	};

	beforeEach(async () => {
		await TestBed.configureTestingModule({ imports: [GalleryFiltersComponent] }).compileComponents();
		fixture = TestBed.createComponent(GalleryFiltersComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('photos', PHOTOS);
		fixture.componentRef.setInput('filters', emptyFilters());
		fixture.detectChanges();
	});

	it('offers a min and max box for each numeric field and a date picker', () => {
		for (const label of ['F-stop', 'Exposure (seconds)', 'ISO', 'Focal length (mm)']) {
			expect(el().querySelector(`input[aria-label="${label} minimum"]`)).withContext(label).not.toBeNull();
			expect(el().querySelector(`input[aria-label="${label} maximum"]`)).withContext(label).not.toBeNull();
		}
		expect(el().querySelector('p-datepicker')).not.toBeNull();
	});

	it('shows every tag with its total count', () => {
		const labels = Array.from(el().querySelectorAll('.tag-list label')).map((l) =>
			l.textContent?.replace(/\s+/g, ' ').trim(),
		);
		expect(labels).toEqual(['wildlife (2)', 'miniatures (1)', 'nature (1)']);
	});

	it('turns typed values into filters, including fractions', () => {
		type('ISO minimum', '300');
		type('Exposure (seconds) maximum', '1/250');
		expect(component.filters().ranges.iso.min).toBe(300);
		expect(component.filters().ranges.iso.max).toBeUndefined();
		expect(component.filters().ranges.exposureTime.max).toBe(0.004);
	});

	it('flags text it cannot read and does not filter on it', () => {
		type('ISO minimum', 'lots');
		expect(component.filters().ranges.iso.min).toBeUndefined();
		const input = el().querySelector<HTMLInputElement>('input[aria-label="ISO minimum"]')!;
		expect(input.getAttribute('aria-invalid')).toBe('true');
	});

	it('updates the tag filter when a box is ticked', () => {
		el().querySelector<HTMLInputElement>('.tag-list input[type="checkbox"]')!.click();
		fixture.detectChanges();
		expect(component.filters().tags).toEqual(['wildlife']);
	});

	it('clears everything, including the typed text', () => {
		type('ISO minimum', '300');
		component.filters.update((f) => ({ ...f, tags: ['nature'] }));
		fixture.detectChanges();

		el().querySelector<HTMLElement>('.actions button')!.click();
		fixture.detectChanges();

		expect(component.filters()).toEqual(emptyFilters());
		expect(el().querySelector<HTMLInputElement>('input[aria-label="ISO minimum"]')!.value).toBe('');
	});
});
