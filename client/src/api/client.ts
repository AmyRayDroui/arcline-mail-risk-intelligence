import type { EmailDetail, EmailListItem, EmailListResponse, GraphResponse, ProcessingStatus } from '@mri/shared';

export type ClientErrorCode =
  | 'NETWORK'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'UNSUPPORTED_FILE'
  | 'FILE_TOO_LARGE'
  | 'NO_TEXT_FOUND'
  | 'DUPLICATE'
  | 'INTERNAL';

export class ApiRequestError extends Error {
  readonly code: ClientErrorCode;
  readonly details?: unknown;

  constructor(code: ClientErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.details = details;
  }
}

const NETWORK_MESSAGE = 'Cannot reach the server. Check that it is running, then try again.';
const FALLBACK_MESSAGE = 'Something went wrong on the server. Try again.';

const isApiErrorBody = (
  value: unknown,
): value is { error: { code: ClientErrorCode; message: string; details?: unknown } } => {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const err = (value as { error: unknown }).error;
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    'message' in err &&
    typeof (err as { code: unknown }).code === 'string' &&
    typeof (err as { message: unknown }).message === 'string'
  );
};

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new ApiRequestError('NETWORK', NETWORK_MESSAGE);
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (isApiErrorBody(payload)) {
      throw new ApiRequestError(payload.error.code, payload.error.message, payload.error.details);
    }
    if (response.status === 404) {
      throw new ApiRequestError('NOT_FOUND', 'This email is not in the mailbox.');
    }
    throw new ApiRequestError('INTERNAL', FALLBACK_MESSAGE);
  }

  if (payload === null) {
    throw new ApiRequestError('INTERNAL', FALLBACK_MESSAGE);
  }

  return payload as T;
}

export const fetchEmails = (): Promise<EmailListResponse> =>
  request<EmailListResponse>('/api/emails');

export const fetchEmailDetail = (id: string): Promise<EmailDetail> =>
  request<EmailDetail>(`/api/emails/${encodeURIComponent(id)}`);

export const addEmailText = (text: string): Promise<EmailListItem> =>
  request<EmailListItem>('/api/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

export const addEmailFile = (file: File): Promise<EmailListItem> => {
  const form = new FormData();
  form.append('file', file);
  return request<EmailListItem>('/api/emails/upload', {
    method: 'POST',
    body: form,
  });
};

export const reanalyzeEmail = (id: string): Promise<EmailListItem> =>
  request<EmailListItem>(`/api/emails/${encodeURIComponent(id)}/reanalyze`, {
    method: 'POST',
  });

export const fetchGraph = (): Promise<GraphResponse> =>
  request<GraphResponse>('/api/graph');

export const isPendingStatus = (status: ProcessingStatus): boolean =>
  status === 'queued' || status === 'processing';
