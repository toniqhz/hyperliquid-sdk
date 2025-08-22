export class ClientError extends Error {
  statusCode: number;
  code?: string;
  errorData?: any;
  headers?: Record<string, string>;

  constructor(statusCode: number, code?: string, message?: string, headers?: Record<string, string>, errorData?: any) {
    super(message || `Client error: ${statusCode}`);
    this.name = 'ClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.headers = headers;
    this.errorData = errorData;
  }
}

export class ServerError extends Error {
  statusCode: number;

  constructor(statusCode: number, message?: string) {
    super(message || `Server error: ${statusCode}`);
    this.name = 'ServerError';
    this.statusCode = statusCode;
  }
}