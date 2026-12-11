import sharp from 'sharp';

export const KEYWORDS_XMP = (keywords: string[]): string =>
	`<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:subject><rdf:Bag>${keywords
		.map((k) => `<rdf:li>${k}</rdf:li>`)
		.join('')}</rdf:Bag></dc:subject></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

export interface FixtureOptions {
	width?: number;
	height?: number;
	/** EXIF orientation flag; 6 = the pixels are stored rotated and must be turned 90 degrees to display. */
	orientation?: number;
	keywords?: string[];
	withExif?: boolean;
}

/** A synthetic JPEG with known EXIF/XMP, so tests do not need real photos. */
export async function makeJpeg(options: FixtureOptions = {}): Promise<Buffer> {
	const { width = 800, height = 600, orientation, keywords, withExif = true } = options;
	let image = sharp({ create: { width, height, channels: 3, background: '#446688' } });
	if (withExif) {
		image = image.withExif({
			IFD0: { Make: 'TestCam', Model: 'TestCam T1' },
			IFD2: {
				DateTimeOriginal: '2024:05:01 10:20:30',
				FNumber: '2.8',
				ExposureTime: '1/250',
				ISOSpeedRatings: '400',
				FocalLength: '85',
				LensModel: '85mm F1.8',
			},
		});
	}
	if (keywords) image = image.withXmp(KEYWORDS_XMP(keywords));
	if (orientation) image = image.withMetadata({ orientation });
	return image.jpeg().toBuffer();
}
