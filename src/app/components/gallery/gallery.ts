import { Location } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { map } from 'rxjs';

import { GalleryService } from '../../services/gallery';
import { NavComponent } from '../shared/nav/nav';
import { GalleryFiltersComponent } from './gallery-filters/gallery-filters';
import {
	activeFilterCount,
	applyFilters,
	aspectRatio,
	DEFAULT_SORT,
	describePhoto,
	emptyFilters,
	GalleryFilters,
	parseSortKey,
	Photo,
	SORT_CHOICES,
	sortKey,
	SortOption,
	sortPhotos,
} from './gallery-utils';
import { PhotoViewerComponent } from './photo-viewer/photo-viewer';

enum LoadingStatus {
	LOADING = 'Loading',
	READY = 'Ready',
	ERROR = 'Error',
}

@Component({
	selector: 'app-gallery',
	imports: [
		ButtonModule,
		FormsModule,
		GalleryFiltersComponent,
		MessageModule,
		NavComponent,
		PhotoViewerComponent,
		ProgressSpinnerModule,
		SelectModule,
	],
	standalone: true,
	templateUrl: './gallery.html',
	styleUrl: './gallery.scss',
})
export class GalleryComponent implements OnInit {
	public readonly lsEnum = LoadingStatus;
	public readonly sortChoices = SORT_CHOICES;
	public readonly ratio = aspectRatio;
	public readonly describe = describePhoto;

	public readonly status = signal(LoadingStatus.LOADING);
	public readonly photos = signal<Photo[]>([]);
	public readonly filters = signal<GalleryFilters>(emptyFilters());
	public readonly sort = signal<SortOption>(DEFAULT_SORT);
	public readonly showFilters = signal(false);
	public readonly showSort = signal(false);

	/** What the grid and the viewer show: filtered, then sorted. */
	public readonly visible = computed(() =>
		sortPhotos(applyFilters(this.photos(), this.filters()), this.sort()),
	);
	public readonly activeFilters = computed(() => activeFilterCount(this.filters()));
	public readonly sortValue = computed(() => sortKey(this.sort()));

	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);
	private readonly location = inject(Location);
	private readonly gallerySvc = inject(GalleryService);

	/** The open photo lives in the URL (`?photo=<id>`), so the back button closes it and links can be shared. */
	private readonly selectedId = toSignal(
		this.route.queryParamMap.pipe(map((params) => params.get('photo'))),
		{ initialValue: null },
	);
	public readonly selectedIndex = computed(() => {
		const id = this.selectedId();
		return id ? this.visible().findIndex((photo) => photo.id === id) : -1;
	});

	/** True when this page pushed the history entry for the open photo, so closing can pop it. */
	private pushedEntry = false;
	private opener?: HTMLElement;

	ngOnInit(): void {
		this.gallerySvc
			.fetchPhotos()
			.then((photos) => {
				this.photos.set(photos);
				this.status.set(LoadingStatus.READY);
			})
			.catch((error) => {
				console.error(error);
				this.status.set(LoadingStatus.ERROR);
			});
	}

	public toggleFilters(): void {
		this.showFilters.update((open) => !open);
	}

	public toggleSort(): void {
		this.showSort.update((open) => !open);
	}

	public onSort(key: string): void {
		this.sort.set(parseSortKey(key));
	}

	public clearFilters(): void {
		this.filters.set(emptyFilters());
	}

	public open(photo: Photo, event: Event): void {
		this.opener = event.currentTarget as HTMLElement;
		this.pushedEntry = true;
		void this.router.navigate([], {
			relativeTo: this.route,
			queryParams: { photo: photo.id },
			queryParamsHandling: 'merge',
		});
	}

	/** Moving between photos replaces the history entry, so Back still goes straight to the grid. */
	public goTo(index: number): void {
		const photo = this.visible()[index];
		if (!photo) return;
		void this.router.navigate([], {
			relativeTo: this.route,
			queryParams: { photo: photo.id },
			queryParamsHandling: 'merge',
			replaceUrl: true,
		});
	}

	public close(): void {
		const opener = this.opener;
		if (this.pushedEntry) {
			this.pushedEntry = false;
			this.location.back();
		} else {
			void this.router.navigate([], {
				relativeTo: this.route,
				queryParams: { photo: null },
				queryParamsHandling: 'merge',
				replaceUrl: true,
			});
		}
		// Return keyboard focus to the tile that opened the viewer.
		setTimeout(() => opener?.focus());
	}
}
