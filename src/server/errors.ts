export class HttpError extends Error {
  readonly statusCode: number;
  readonly headers?: Record<string, string>;

  constructor(message: string, statusCode: number, headers?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.headers = headers;
  }
}
