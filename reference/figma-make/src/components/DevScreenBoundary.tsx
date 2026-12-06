import { Component, type ErrorInfo, type ReactNode } from 'react'

export default class DevScreenBoundary extends Component<{ screen: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[Evalune development screen: ${this.props.screen}]`, error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <section role="alert" className="min-h-screen bg-canvas p-8 text-ink">
      <h1 className="text-section font-semibold">Unable to load {this.props.screen}</h1>
      <p className="mt-2 text-muted">Development diagnostic: check the browser console for the component stack, then reload to retry.</p>
      <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-line bg-surface p-4 font-mono text-[13px]">{this.state.error.message}</pre>
      <button className="mt-4 rounded-md bg-ever px-4 py-2 text-white" onClick={() => window.location.reload()}>Reload screen</button>
    </section>
  }
}
