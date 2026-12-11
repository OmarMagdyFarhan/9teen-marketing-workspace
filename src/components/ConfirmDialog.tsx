import { useRef, type ReactNode, type RefObject } from 'react';
import { AccessibleDialog } from './AccessibleDialog';

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  children?: ReactNode;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
  restoreFocusRef,
  children,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = 'confirm-dialog-title';
  const descriptionId = 'confirm-dialog-description';

  return (
    <AccessibleDialog
      labelledBy={titleId}
      describedBy={descriptionId}
      onRequestClose={onCancel}
      initialFocusRef={cancelRef}
      restoreFocusRef={restoreFocusRef}
    >
      <div className="modal-head"><h2 id={titleId}>{title}</h2></div>
      <div className="modal-body">
        <p id={descriptionId} className="confirm-dialog-description">{description}</p>
        {children}
      </div>
      <div className="modal-foot">
        <button ref={cancelRef} type="button" className="btn" onClick={onCancel}>
          {cancelLabel || ('Cancel')}
        </button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
          {confirmLabel || ('Confirm')}
        </button>
      </div>
    </AccessibleDialog>
  );
}
