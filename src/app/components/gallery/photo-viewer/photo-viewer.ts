import { CdkTrapFocus } from '@angular/cdk/a11y';
import { isPlatformBrowser } from '@angular/common';
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	ElementRef,
	HostListener,
	inject,
	input,
	output,
	PLATFORM_ID,
	signal,
	viewChild,
} from '@angular/core';

import {
	aspectRatio,
	describePhoto,
	formatAperture,
	formatDateTaken,
	formatExposure,
	formatFocalLength,
	Photo,
} from '../gallery-utils';

interface InfoRow {
	label: string;
	value: string;
}

/** Minimum horizontal travel, in px, for a touch gesture to count as a swipe. */
const SWIPE_DISTANCE = 50;

@Component({
	selector: 'app-photo-viewer',
	imports: [CdkTrapFocus],
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './photo-viewer.html',
	styleUrl: './photo-viewer.scss',
})
export class PhotoViewerComponent {
	/** The photos to move through (already filtered and sorted). */
	public readonly photos = input.required<Photo[]>();
	/** Index of the photo on show. */
	public readonly index = input.required<number>();
	public readonly closed = output<void>();
	/** Emits the index the viewer wants to move to. */
	public readonly navigate = output<number>();

	protected readonly showInfo = signal(false);
	protected readonly photo = computed(() => this.photos()[this.index()]);
	protected readonly hasPrevious = computed(() => this.index() > 0);
	protected readonly hasNext = computed(() => this.index() < this.photos().length - 1);

	protected readonly infoRows = computed<InfoRow[]>(() => {
		const photo = this.photo();
		if (!photo) return [];
		const rows: (InfoRow | undefined)[] = [
			photo.dateTaken ? { label: 'Taken', value: formatDateTaken(photo.dateTaken) } : undefined,
			photo.camera ? { label: 'Camera', value: photo.camera } : undefined,
			photo.lens ? { label: 'Lens', value: photo.lens } : undefined,
			photo.focalLength !== undefined
				? { label: 'Focal length', value: formatFocalLength(photo.focalLength) }
				: undefined,
			photo.fNumber !== undefined
				? { label: 'Aperture', value: formatAperture(photo.fNumber) }
				: undefined,
			photo.exposureTime !== undefined
				? { label: 'Shutter', value: formatExposure(photo.exposureTime) }
				: undefined,
			photo.iso !== undefined ? { label: 'ISO', value: String(photo.iso) } : undefined,
			photo.tags.length ? { label: 'Tags', value: photo.tags.join(', ') } : undefined,
		];
		return rows.filter((row): row is InfoRow => !!row);
	});

	protected readonly ratio = aspectRatio;
	protected readonly describe = describePhoto;

	private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
	private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
	private touchStartX: number | null = null;
	private firstCenter = true;
	/** Where the last step is heading. Lets quick repeated key presses keep moving before the parent catches up. */
	private pendingIndex: number | null = null;

	constructor() {
		// Keep the current thumbnail centred in the carousel, and warm the cache for the neighbours.
		effect(() => {
			const index = this.index();
			const photos = this.photos();
			this.pendingIndex = null;
			if (!this.isBrowser) return;
			setTimeout(() => this.centerCurrent());
			for (const neighbour of [photos[index - 1], photos[index + 1]]) {
				if (neighbour) new Image().src = neighbour.displayUrl;
			}
		});
	}

	@HostListener('document:keydown', ['$event'])
	protected onKeydown(event: KeyboardEvent): void {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		switch (event.key) {
			case 'Escape':
				this.closed.emit();
				break;
			case 'ArrowLeft':
				this.step(-1);
				break;
			case 'ArrowRight':
				this.step(1);
				break;
			case 'i':
			case 'I':
				this.toggleInfo();
				break;
			default:
				return;
		}
		event.preventDefault();
	}

	protected step(delta: number): void {
		const target = (this.pendingIndex ?? this.index()) + delta;
		if (target < 0 || target >= this.photos().length) return;
		this.pendingIndex = target;
		this.navigate.emit(target);
	}

	protected toggleInfo(): void {
		this.showInfo.update((open) => !open);
	}

	protected onTouchStart(event: TouchEvent): void {
		this.touchStartX = event.changedTouches[0]?.clientX ?? null;
	}

	protected onTouchEnd(event: TouchEvent): void {
		if (this.touchStartX === null) return;
		const delta = (event.changedTouches[0]?.clientX ?? this.touchStartX) - this.touchStartX;
		this.touchStartX = null;
		if (Math.abs(delta) >= SWIPE_DISTANCE) this.step(delta < 0 ? 1 : -1);
	}

	/** Not a security measure (anything shown can be saved), just discourages casual right-click saving. */
	protected preventDefault(event: Event): void {
		event.preventDefault();
	}

	private centerCurrent(): void {
		const strip = this.strip()?.nativeElement;
		const current = strip?.querySelector<HTMLElement>('[aria-current="true"]');
		if (!strip || !current) return;
		const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		strip.scrollTo({
			left: current.offsetLeft + current.offsetWidth / 2 - strip.clientWidth / 2,
			behavior: this.firstCenter || reduceMotion ? 'auto' : 'smooth',
		});
		this.firstCenter = false;
	}
}
