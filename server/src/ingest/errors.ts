import type { ApiErrorCode } from '@mri/shared';

export class IngestError extends Error {
  constructor(readonly code: ApiErrorCode, message: string) { super(message); this.name = 'IngestError'; }
}
