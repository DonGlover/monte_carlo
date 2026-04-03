/**
 * Minimal Electron mock for testing IPC handlers.
 * Captures handler registrations so tests can invoke them directly.
 */
const handlers = new Map<string, (...args: any[]) => any>();

export const ipcMain = {
  handle(channel: string, handler: (_event: any, ...args: any[]) => any) {
    handlers.set(channel, handler);
  },
};

/** Invoke a registered IPC handler (simulates renderer → main call). */
export function invokeHandler(channel: string, ...args: any[]): any {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`No handler registered for channel: ${channel}`);
  return handler(null, ...args);
}

/** Clear all registered handlers (call in afterEach). */
export function clearHandlers(): void {
  handlers.clear();
}

// Re-export stubs for other Electron imports handlers might need
export const app = {
  getPath: () => '',
};

export const BrowserWindow = {};
