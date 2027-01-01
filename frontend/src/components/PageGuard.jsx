import React from 'react';
import Detour from './Detour';

const KEY = 'wanderly_reloaded_at';
const isMissingFile = (error) => /dynamically imported module|module script|Importing a module|Unable to preload|ChunkLoad/i.test(String(error?.message || error));

/** Keeps a page that fails from leaving the screen empty. */
export default class PageGuard extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    // After an update the old page asks for files that are gone. Reloading once fetches the new ones.
    if (!isMissingFile(error) || !navigator.onLine) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 20000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      window.location.reload();
    } catch {
      // Without storage we cannot tell a first try from a second, so leave it to the button.
    }
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.path !== this.props.path) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Detour
        title="This page did not open"
        text={navigator.onLine ? 'Something went wrong on our side. Trying again usually fixes it.' : 'You seem to be offline. Check your connection, then try again.'}
        onRetry={() => window.location.reload()}
      />
    );
  }
}
