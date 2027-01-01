import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ApiRequestError } from '../../api/client.ts';
import { useAddEmailFile, useAddEmailText } from '../../api/queries.ts';
import btnStyles from '../../components/Button.module.css';
import styles from './AddEmailDialog.module.css';

const ALLOWED_EXTENSIONS = ['.txt', '.eml', '.pdf'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface DialogError {
  message: string;
  duplicateId: string | null;
}

const getDuplicateId = (error: unknown): string | null => {
  if (!(error instanceof ApiRequestError) || error.code !== 'DUPLICATE') return null;
  if (typeof error.details === 'object' && error.details !== null && 'id' in error.details) {
    const id = (error.details as { id: unknown }).id;
    return typeof id === 'string' ? id : null;
  }
  return null;
};

const hasAllowedExtension = (filename: string): boolean => {
  const lower = filename.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
};

interface AddEmailDialogProps {
  open: boolean;
  onClose: () => void;
  onAdded: (emailId: string) => void;
  onOpenExisting: (emailId: string) => void;
}

export function AddEmailDialog({
  open,
  onClose,
  onAdded,
  onOpenExisting,
}: AddEmailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<DialogError | null>(null);

  const addTextMutation = useAddEmailText();
  const addFileMutation = useAddEmailFile();
  const busy = addTextMutation.isPending || addFileMutation.isPending;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const clearState = () => {
    setText('');
    setSelectedFile(null);
    setError(null);
    setDragging(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    setError(null);
    setDragging(false);
    onClose();
  };

  const submitFile = (file: File) => {
    if (!hasAllowedExtension(file.name)) {
      setError({ message: 'Only .txt, .eml and .pdf files can be added.', duplicateId: null });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError({ message: 'The file is larger than 5 MB.', duplicateId: null });
      return;
    }

    setSelectedFile(file);
    setError(null);
    addFileMutation.mutate(file, {
      onSuccess: (created) => {
        clearState();
        onAdded(created.id);
      },
      onError: (err) => {
        setError({
          message: err instanceof Error ? err.message : 'Something went wrong on the server. Try again.',
          duplicateId: getDuplicateId(err),
        });
      },
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim()) {
      setError({ message: 'Paste the text of an email first.', duplicateId: null });
      return;
    }

    setError(null);
    addTextMutation.mutate(text, {
      onSuccess: (created) => {
        clearState();
        onAdded(created.id);
      },
      onError: (err) => {
        setError({
          message: err instanceof Error ? err.message : 'Something went wrong on the server. Try again.',
          duplicateId: getDuplicateId(err),
        });
      },
    });
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) submitFile(file);
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="add-email-title"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          handleClose();
        }
      }}
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.header}>
          <h2 id="add-email-title" className={styles.title}>
            Add email
          </h2>
        </div>

        <div className={styles.label}>
          <label htmlFor="add-email-text">Paste the email</label>
          <textarea
            id="add-email-text"
            className={styles.textarea}
            placeholder="From, To and Subject lines are optional"
            value={text}
            onChange={(event) => setText(event.target.value)}
            disabled={busy}
          />
        </div>

        <div
          className={`${styles.dropzone} ${dragging ? styles.dropActive : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <p className={styles.hint}>
            or choose a file: .txt, .eml or .pdf, up to 5 MB
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.eml,.pdf"
            className={styles.fileInput}
            aria-label="Choose email file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) submitFile(file);
            }}
          />
          <button
            type="button"
            className={btnStyles.btn}
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            Choose file
          </button>
          {selectedFile ? (
            <span className={styles.selectedFile}>{selectedFile.name}</span>
          ) : null}
        </div>

        {error ? (
          <div className={styles.errorBox} role="alert">
            <p>{error.message}</p>
            {error.duplicateId ? (
              <button
                type="button"
                className={btnStyles.btn}
                onClick={() => {
                  const id = error.duplicateId!;
                  clearState();
                  onOpenExisting(id);
                }}
              >
                Open it
              </button>
            ) : null}
          </div>
        ) : null}

        <div className={styles.actions}>
          <button
            type="submit"
            className={`${btnStyles.btn} ${btnStyles.main}`}
            disabled={busy}
          >
            {busy ? 'Adding…' : 'Add email'}
          </button>
          <button
            type="button"
            className={btnStyles.btn}
            onClick={handleClose}
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
