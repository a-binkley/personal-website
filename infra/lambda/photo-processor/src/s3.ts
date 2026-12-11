/** The only part of the S3 client this Lambda needs; lets tests substitute an in-memory fake. */
export interface S3Like {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	send(command: any): Promise<any>;
}
