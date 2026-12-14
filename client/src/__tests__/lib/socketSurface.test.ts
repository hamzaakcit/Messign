import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Engage tenants may open the socket for Email Studio progress
 * (`email-studio:join` / `email-studio:progress`). The server still marks
 * `engageTenant` and refuses Company-OS chat/presence handlers (ADR-017).
 */

const fake = vi.hoisted(() => {
  const socket: {
    connected: boolean;
    auth: unknown;
    connect: ReturnType<typeof vi.fn>;
    emit: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    once: ReturnType<typeof vi.fn>;
    off: ReturnType<typeof vi.fn>;
  } = {
    connected: false,
    auth: {},
    connect: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    off: vi.fn(),
  };
  socket.once.mockImplementation((event: string, cb: () => void) => {
    if (event === 'connect') {
      socket.connect.mockImplementationOnce(() => {
        socket.connected = true;
        cb();
      });
    }
    return socket;
  });
  return { socket };
});
vi.mock('socket.io-client', () => ({ io: vi.fn(() => fake.socket) }));
// The global test setup stubs the socket helper; this file tests the real one.
vi.unmock('@/lib/socket');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
  fake.socket.connected = false;
  // Re-bind once after clearAllMocks wiped implementations.
  fake.socket.once.mockImplementation((event: string, cb: () => void) => {
    if (event === 'connect') {
      fake.socket.connect.mockImplementationOnce(() => {
        fake.socket.connected = true;
        cb();
      });
    }
    return fake.socket;
  });
});

async function connectOn(surface: string): Promise<void> {
  vi.stubEnv('VITE_PRODUCT_SURFACE', surface);
  vi.resetModules();
  fake.socket.connected = false;
  const { connectSocket } = await import('@/lib/socket');
  connectSocket('u1');
}

describe('connectSocket by surface', () => {
  it('connects on the workspace and shared builds', async () => {
    for (const surface of ['workspace', 'all']) {
      fake.socket.connect.mockClear();
      fake.socket.once.mockClear();
      fake.socket.emit.mockClear();
      fake.socket.connected = false;
      await connectOn(surface);
      expect(fake.socket.connect, surface).toHaveBeenCalledTimes(1);
      expect(fake.socket.once, surface).toHaveBeenCalledWith('connect', expect.any(Function));
    }
  });

  it('connects on the engage build for Email Studio progress', async () => {
    await connectOn('engage');
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
    expect(fake.socket.once).toHaveBeenCalledWith('connect', expect.any(Function));
    expect(fake.socket.emit).toHaveBeenCalledWith('user:join');
  });

  it('connects for a tenant session on a shared build so Email Studio can receive progress', async () => {
    vi.stubEnv('VITE_PRODUCT_SURFACE', 'all');
    vi.resetModules();
    fake.socket.connected = false;
    const { setSessionSurface } = await import('@/lib/productSurface');
    const { connectSocket } = await import('@/lib/socket');
    setSessionSurface('engage');
    connectSocket('u1');
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
    setSessionSurface(null);
  });
});
