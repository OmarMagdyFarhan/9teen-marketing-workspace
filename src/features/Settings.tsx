import { useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, Download, FileDown, HardDrive, RotateCcw, Upload } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { downloadRecoverySnapshot, downloadWorkspaceBackup, findOrphanEvidence, workspaceImport } from '../domain/storage';
import type { RecoveryInfo, WorkspaceState } from '../domain/types';

interface SettingsProps {
  workspace: WorkspaceState;
  recovery: RecoveryInfo;
  storageStatus: 'saved' | 'saving' | 'error';
  storageConflict: boolean;
  onImport: (raw: string) => string | null;
  onReset: (recoveryCopyDownloaded: boolean) => void;
}

interface ImportPreview {
  raw: string;
  fileName: string;
  state: WorkspaceState;
  orphanCount: number;
}

export default function SettingsView({ workspace, recovery, storageStatus, storageConflict, onImport, onReset }: SettingsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const importButtonRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'info' | 'success' | 'error'>('info');
  const [busy, setBusy] = useState(false);
  const [includeRecovery, setIncludeRecovery] = useState(false);
  const [pendingImport, setPendingImport] = useState<ImportPreview | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  function showMessage(value: string, kind: 'info' | 'success' | 'error' = 'info') {
    setMessage(value);
    setMessageKind(kind);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    showMessage('');
    try {
      const raw = await file.text();
      const state = workspaceImport(raw);
      setPendingImport({ raw, fileName: file.name, state, orphanCount: findOrphanEvidence(state).length });
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const duplicateMessageErrors: Record<string, string> = {
        'This backup contains duplicate message IDs. Resolve the collision in a copy of the file before importing.': 'This backup contains duplicate message IDs. Resolve the collision in a copy of the file before importing.',
        'This backup contains duplicate Reader IDs. Resolve the collision in a copy of the file before importing.': 'This backup contains duplicate Reader IDs. Resolve the collision in a copy of the file before importing.',
        'This backup contains duplicate awareness-level IDs. Resolve the collision in a copy of the file before importing.': 'This backup contains duplicate awareness-level IDs. Resolve the collision in a copy of the file before importing.',
      };
      if (reason === 'This backup uses an unsupported schema version.') {
        showMessage(reason, 'error');
      } else if (duplicateMessageErrors[reason]) {
        showMessage(duplicateMessageErrors[reason], 'error');
      } else {
        showMessage("This file isn't a valid Voiceflow backup.", 'error');
      }
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  function exportBackup(suffix = '') {
    const downloaded = downloadWorkspaceBackup(workspace, suffix);
    showMessage(downloaded
      ? ('Workspace backup downloaded.')
      : ('The backup download could not start. Try again.'), downloaded ? 'success' : 'error');
  }

  function exportRecovery() {
    const downloaded = downloadRecoverySnapshot(recovery);
    if (downloaded) {
      setIncludeRecovery(true);
      showMessage('Raw recovery snapshot downloaded.', 'success');
    } else {
      showMessage('The recovery snapshot could not be downloaded.', 'error');
    }
  }

  async function confirmImport() {
    if (!pendingImport) return;
    if (storageConflict) {
      setPendingImport(null);
      showMessage('Resolve the workspace sync conflict before importing a backup.', 'error');
      return;
    }
    setBusy(true);
    if (!downloadWorkspaceBackup(workspace, 'pre-import')) {
      setBusy(false);
      showMessage('The pre-import backup could not be downloaded; the workspace was not replaced.', 'error');
      setPendingImport(null);
      return;
    }
    const result = onImport(pendingImport.raw);
    const finalMessage = result || ('Backup validated and imported.');
    const failed = /isn't a valid|not a Voiceflow workspace backup|unsupported schema|sync conflict/i.test(finalMessage);
    showMessage(finalMessage, failed ? 'error' : 'success');
    setPendingImport(null);
    setBusy(false);
  }

  const incomingLevelCount = pendingImport?.state.readers.reduce((total, reader) => total + reader.levels.length, 0) || 0;
  const currentLevelCount = workspace.readers.reduce((total, reader) => total + reader.levels.length, 0);
  const resetNeedsRecoveryDownload = Boolean(recovery.raw && !recovery.stored && !includeRecovery);
  const importDescription = pendingImport
    ? (`Replace the current workspace with “${pendingImport.fileName}”? Current: ${workspace.messages.length} messages, ${workspace.readers.length} Readers, ${currentLevelCount} levels. Incoming: ${pendingImport.state.messages.length} messages, ${pendingImport.state.readers.length} Readers, ${incomingLevelCount} levels. A backup download starts before replacement.`)
    : '';

  return <div>
    <div className="page-head"><div><p className="page-eyebrow">PRIVACY · RECOVERY · PORTABILITY</p><h1 className="page-title">Workspace settings</h1><p className="page-description">Your data is stored locally in this browser. It is not synced to the cloud.</p></div></div>
    <div className="settings-stack">
      <section className="panel"><div className="panel-body settings-row"><div><h2><HardDrive size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 7 }} />Storage health</h2><p>{storageStatus === 'error' || recovery.message ? (recovery.message || ('LocalStorage could not be written.')) : ('This workspace runs in this browser only; there is no cloud sync or database.')}</p>{recovery.sourceKey && <p className="metadata">Recovery source: <code>{recovery.sourceKey}</code></p>}</div><span className={`health-state ${storageStatus === 'error' || recovery.message ? 'health-warning' : ''}`}><i />{storageStatus === 'saving' ? ('Saving') : storageStatus === 'error' || recovery.message ? ('Needs attention') : ('Healthy')}</span></div></section>
      {storageConflict && <div className="notice warning" role="alert">Resolve the conflict using Reload latest or Keep mine and overwrite above before importing a backup.</div>}
      <section className="panel"><div className="panel-body settings-row"><div><h2><FileDown size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 7 }} />Full workspace backup</h2><p>{`${workspace.messages.length} messages · ${workspace.readers.length} Readers · all levels, strategies, and evidence links`}</p></div><div className="page-actions"><button className="btn" onClick={() => exportBackup()}><Download size={14} />Export JSON</button><button ref={importButtonRef} className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={busy || storageConflict}><Upload size={14} />{busy ? ('Importing…') : ('Import backup')}</button><input ref={inputRef} className="settings-file-input" type="file" accept="application/json,.json" onChange={handleFile} /></div></div></section>
      <section className="panel"><div className="panel-body settings-row"><div><h2><AlertTriangle size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 7 }} />Raw recovery snapshot</h2><p>{recovery.raw ? ('Unreadable data was detected. Download its snapshot before continuing.') : ('No pending recovery snapshot.')}</p>{recovery.message && <p className="unmatched-warning">{recovery.message}</p>}{includeRecovery && <p className="metadata">Recovery snapshot downloaded in this session.</p>}</div><button className="btn" disabled={!recovery.raw} onClick={exportRecovery}><Download size={14} />Download snapshot</button></div></section>
      {message && <div className={`notice ${messageKind === 'error' ? 'error' : messageKind === 'success' ? 'success' : 'info'}`} role={messageKind === 'error' ? 'alert' : 'status'} aria-live="polite">{message}</div>}
      <section className="panel danger-panel"><div className="panel-body settings-row"><div><h2>Reset workspace data</h2><p>Deletes local messages, Readers, and strategies only after explicit confirmation.</p>{resetNeedsRecoveryDownload && <p className="unmatched-warning">Unreadable data could not be preserved in browser storage. Download its raw recovery snapshot before resetting; reset stays disabled until then.</p>}</div><button className="btn btn-danger" disabled={resetNeedsRecoveryDownload} onClick={() => setShowResetConfirm(true)}><RotateCcw size={14} />Delete all data</button></div></section>
      <div className="notice info"><span>i</span><div>Exports include theme settings. Keep a copy somewhere safe; local data does not move between devices automatically.</div></div>
    </div>
    {pendingImport && <ConfirmDialog
      title="Import this backup?"
      description={importDescription}
      confirmLabel="Replace workspace"
      cancelLabel="Cancel"
      danger
      restoreFocusRef={importButtonRef}
      onCancel={() => setPendingImport(null)}
      onConfirm={confirmImport}
    >
      {pendingImport.orphanCount > 0 && <div className="notice warning" role="status">{`This backup contains ${pendingImport.orphanCount} evidence references to missing messages. They will be preserved and not silently removed.`}</div>}
    </ConfirmDialog>}
    {showResetConfirm && <ConfirmDialog
      title="Delete workspace data?"
      description={`This will delete local messages, Readers, and strategies from this browser. This cannot be undone.${recovery.raw && !recovery.stored ? ' The raw recovery snapshot was downloaded first.' : ''}`}
      confirmLabel="Delete all data"
      cancelLabel="Cancel"
      danger
      onCancel={() => setShowResetConfirm(false)}
      onConfirm={() => { setShowResetConfirm(false); onReset(Boolean(recovery.raw && !recovery.stored && includeRecovery)); }}
    />}
  </div>;
}
