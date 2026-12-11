import { S3Like } from '../src/s3';

interface StoredObject {
	body: Buffer;
	etag: string;
}

interface Command {
	constructor: { name: string };
	input: Record<string, unknown> & { Key?: string };
}

const s3Error = (name: string, status: number): Error =>
	Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } });

/** Minimal in-memory S3 that understands just the commands the Lambda sends, including conditional writes. */
export class FakeS3 implements S3Like {
	readonly objects = new Map<string, StoredObject>();
	/** Called before every put, so a test can simulate another writer getting in first. */
	beforePut?: (key: string) => void;
	private counter = 0;

	put(key: string, body: Buffer | string): void {
		this.objects.set(key, { body: Buffer.from(body), etag: `"etag-${++this.counter}"` });
	}

	keys(): string[] {
		return [...this.objects.keys()].sort();
	}

	text(key: string): string {
		const object = this.objects.get(key);
		if (!object) throw new Error(`No object ${key}`);
		return object.body.toString('utf8');
	}

	async send(command: Command): Promise<unknown> {
		const input = command.input;
		const key = input['Key'] as string;
		switch (command.constructor.name) {
			case 'GetObjectCommand': {
				const object = this.objects.get(key);
				if (!object) throw s3Error('NoSuchKey', 404);
				return {
					ContentLength: object.body.length,
					Body: {
						transformToByteArray: async () => new Uint8Array(object.body),
						transformToString: async () => object.body.toString('utf8'),
					},
				};
			}
			case 'HeadObjectCommand': {
				const object = this.objects.get(key);
				if (!object) throw s3Error('NotFound', 404);
				return { ETag: object.etag };
			}
			case 'PutObjectCommand': {
				this.beforePut?.(key);
				const existing = this.objects.get(key);
				if (input['IfNoneMatch'] === '*' && existing) throw s3Error('PreconditionFailed', 412);
				if (input['IfMatch'] && existing?.etag !== input['IfMatch']) throw s3Error('PreconditionFailed', 412);
				this.put(key, input['Body'] as Buffer | string);
				return {};
			}
			case 'DeleteObjectsCommand': {
				const objects = (input['Delete'] as { Objects: { Key: string }[] }).Objects;
				for (const { Key } of objects) this.objects.delete(Key);
				return {};
			}
			case 'ListObjectsV2Command': {
				const prefix = input['Prefix'] as string;
				return {
					Contents: this.keys()
						.filter((k) => k.startsWith(prefix))
						.map((Key) => ({ Key })),
					IsTruncated: false,
				};
			}
			default:
				throw new Error(`FakeS3 does not support ${command.constructor.name}`);
		}
	}
}
