import { Component, type ErrorInfo, type ReactNode } from 'react';

interface WorkspaceErrorBoundaryProps {
  onExport: () => boolean;
  children: ReactNode;
}

interface WorkspaceErrorBoundaryState {
  failed: boolean;
  exportFailed: boolean;
}

export class WorkspaceErrorBoundary extends Component<WorkspaceErrorBoundaryProps, WorkspaceErrorBoundaryState> {
  state: WorkspaceErrorBoundaryState = { failed: false, exportFailed: false };

  static getDerivedStateFromError(): Partial<WorkspaceErrorBoundaryState> {
    return { failed: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Keep the recovery screen generic; do not surface exception text or customer content.
  }

  private exportWorkspace = () => {
    this.setState({ exportFailed: !this.props.onExport() });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="workspace-error-boundary" role="alert" aria-live="assertive">
      <section className="panel error-boundary-card">
        <p className="page-eyebrow">WORKSPACE RECOVERY</p>
        <h1>The workspace could not be displayed</h1>
        <p>Error details are hidden for privacy. Export the current workspace before reloading.</p>
        {this.state.exportFailed && <p className="error-text">The download could not start. Check your browser permissions.</p>}
        <div className="page-actions">
          <button className="btn btn-primary" type="button" onClick={this.exportWorkspace}>Export workspace</button>
          <button className="btn" type="button" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </section>
    </main>;
  }
}
