import { Injectable } from '@angular/core';

import { GALLERY_CDN_URL } from '../../constants';
import { Manifest, Photo, toPhoto } from '../components/gallery/gallery-utils';

@Injectable({
	providedIn: 'root',
})
export class GalleryService {
	/** Loads the gallery index and resolves every photo's image paths against the CDN. */
	public async fetchPhotos(): Promise<Photo[]> {
		const response = await fetch(`${GALLERY_CDN_URL}/manifest.json`);
		if (!response.ok) {
			throw new Error(`Gallery manifest request failed: ${response.status}`);
		}
		const manifest = (await response.json()) as Manifest;
		if (!Array.isArray(manifest.photos)) {
			throw new Error('Gallery manifest has an unexpected shape');
		}
		return manifest.photos.map((entry) => toPhoto(entry, GALLERY_CDN_URL));
	}
}
