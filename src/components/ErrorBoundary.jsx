'use client';

import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="m-6 rounded-lg border border-busy/30 bg-busy-tint p-5 text-sm text-busy">
          <p className="font-display text-base font-bold">Something went wrong in this view</p>
          <p className="mt-1">{String(this.state.error?.message || this.state.error)}</p>
          <button className="btn-ghost mt-3" onClick={() => { localStorage.removeItem('campusgrid.v2'); location.reload(); }}>
            Clear cached state &amp; reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
