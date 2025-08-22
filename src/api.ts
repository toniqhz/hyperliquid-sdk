import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { MAINNET_API_URL } from './utils/constants';
import { ClientError, ServerError } from './utils/error';

export class API {
  protected baseUrl: string;
  protected client: AxiosInstance;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || MAINNET_API_URL;
    this.client = axios.create({
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  async post(urlPath: string, payload: any = {}): Promise<any> {
    const url = `${this.baseUrl}${urlPath}`;
    // console.log('Sending request to:', url);
    // console.log('Payload:', JSON.stringify(payload, null, 2));
    try {
      const response = await this.client.post(url, payload);
      // console.log('Response status:', response.status);
      // console.log('Response data:', JSON.stringify(response.data, null, 2));
      return response.data;
    } catch (error) {
      // console.error('API request failed:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', JSON.stringify(error.response.data, null, 2));
        console.error('Request payload:', JSON.stringify(error.config?.data, null, 2));
      }
      this._handleApiError(error);
    }
  }

  private _handleApiError(error: any): never {
    if (axios.isAxiosError(error) && error.response) {
      const { status, data, headers } = error.response;

      if (status >= 400 && status < 500) {
        if (data && typeof data === 'object') {
          throw new ClientError(
            status,
            data.code,
            data.msg,
            headers as Record<string, string>,
            data.data
          );
        } else {
          throw new ClientError(
            status,
            undefined,
            error.message,
            headers as Record<string, string>
          );
        }
      } else {
        throw new ServerError(status, error.message);
      }
    }

    // For non-Axios errors, rethrow as is
    throw error;
  }
}