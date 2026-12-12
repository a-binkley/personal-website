import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';

import {
	activeFilterCount,
	countTags,
	emptyFilters,
	fromDayString,
	GalleryFilters,
	isValidNumeric,
	NumericField,
	parseNumeric,
	Photo,
	toDayString,
} from '../gallery-utils';

interface RangeField {
	field: NumericField;
	label: string;
	hint: string;
}

type Bound = 'min' | 'max';
type RangeText = Record<NumericField, Record<Bound, string>>;

const blankText = (): RangeText => ({
	fNumber: { min: '', max: '' },
	exposureTime: { min: '', max: '' },
	iso: { min: '', max: '' },
	focalLength: { min: '', max: '' },
});

@Component({
	selector: 'app-gallery-filters',
	imports: [
		ButtonModule,
		CheckboxModule,
		DatePickerModule,
		FormsModule,
		InputTextModule,
	],
	standalone: true,
	templateUrl: './gallery-filters.html',
	styleUrl: './gallery-filters.scss',
})
export class GalleryFiltersComponent {
	/** All photos in the gallery: used for tag totals and the date picker's bounds. */
	public readonly photos = input.required<Photo[]>();
	public readonly filters = model.required<GalleryFilters>();

	public readonly rangeFields: RangeField[] = [
		{ field: 'fNumber', label: 'F-stop', hint: 'e.g. 2.8' },
		{ field: 'exposureTime', label: 'Exposure (seconds)', hint: '1/250 or 0.004' },
		{ field: 'iso', label: 'ISO', hint: 'e.g. 400' },
		{ field: 'focalLength', label: 'Focal length (mm)', hint: 'e.g. 85' },
	];

	/** What is typed in each box. Kept separately so half-typed or invalid text is not lost. */
	protected readonly text = signal<RangeText>(blankText());
	protected dateRange: Date[] | null = null;

	protected readonly tagCounts = computed(() => countTags(this.photos()));
	protected readonly activeCount = computed(() => activeFilterCount(this.filters()));

	protected readonly dateBounds = computed(() => {
		const days = this.photos()
			.map((photo) => photo.dateTaken?.slice(0, 10))
			.filter((day): day is string => !!day)
			.sort();
		return {
			min: days.length ? fromDayString(days[0]) : undefined,
			max: days.length ? fromDayString(days[days.length - 1]) : undefined,
		};
	});

	protected onRange(field: NumericField, bound: Bound, event: Event): void {
		const value = (event.target as HTMLInputElement).value;
		this.text.update((text) => ({
			...text,
			[field]: { ...text[field], [bound]: value },
		}));
		const parsed = parseNumeric(value);
		this.filters.update((filters) => ({
			...filters,
			ranges: {
				...filters.ranges,
				[field]: { ...filters.ranges[field], [bound]: parsed },
			},
		}));
	}

	protected isInvalid(field: NumericField, bound: Bound): boolean {
		return !isValidNumeric(this.text()[field][bound]);
	}

	protected onDates(range: (Date | null)[] | null): void {
		this.dateRange = (range?.filter((d): d is Date => !!d) as Date[]) ?? null;
		const [from, to] = range ?? [];
		this.filters.update((filters) => ({
			...filters,
			dateFrom: from ? toDayString(from) : undefined,
			dateTo: to ? toDayString(to) : undefined,
		}));
	}

	protected onTags(tags: string[] | null): void {
		this.filters.update((filters) => ({ ...filters, tags: tags ?? [] }));
	}

	protected clear(): void {
		this.text.set(blankText());
		this.dateRange = null;
		this.filters.set(emptyFilters());
	}
}
