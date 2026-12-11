import sharp, { Sharp } from 'sharp';

/** Long-edge sizes in pixels. */
export const THUMB_SIZE = 400;
export const DISPLAY_SIZE = 3000;

export interface Rendition {
	buffer: Buffer;
	width: number;
	height: number;
}

export interface Renditions {
	thumb: Rendition;
	display: Rendition;
}

async function render(
	pipeline: Sharp,
	size: number,
	quality: number,
): Promise<Rendition> {
	const { data, info } = await pipeline
		.resize({
			width: size,
			height: size,
			fit: 'inside',
			withoutEnlargement: true,
		})
		.jpeg({ quality, mozjpeg: true, progressive: true })
		.toBuffer({ resolveWithObject: true });
	return { buffer: data, width: info.width, height: info.height };
}

/**
 * Makes the two served renditions from an original. The EXIF orientation is applied to the pixels and all
 * metadata (including GPS) is dropped; sharp also converts the colour profile to sRGB.
 */
export async function renderImages(original: Buffer): Promise<Renditions> {
	const base = sharp(original, { failOn: 'error' }).rotate();
	const [thumb, display] = await Promise.all([
		render(base.clone(), THUMB_SIZE, 75),
		render(base.clone(), DISPLAY_SIZE, 85),
	]);
	return { thumb, display };
}
