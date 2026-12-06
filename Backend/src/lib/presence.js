export class PresenceStore {
  constructor(ttlMs = 60_000, sweepIntervalMs = 15_000) {
    this.ttlMs = ttlMs;
    this.users = new Map();
    this.subscribers = new Set();

    this._timer = setInterval(() => {
      this.sweep();
    }, sweepIntervalMs);

    if (typeof this._timer.unref === 'function') {
      this._timer.unref();
    }
  }

  touch(user, currentPath = '/') {
    if (!user || !user.id) return;
    const now = Date.now();
    this.users.set(user.id, {
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      studentCode: user.studentCode ?? null,
      role: user.role,
      currentPath: currentPath || '/',
      lastSeenAt: new Date(now).toISOString(),
      _ts: now,
    });
    this._broadcast();
  }

  remove(userId) {
    if (!userId) return;
    const deleted = this.users.delete(userId);
    if (deleted) {
      this._broadcast();
    }
  }

  sweep(now = Date.now()) {
    let changed = false;
    for (const [userId, entry] of this.users.entries()) {
      if (now - entry._ts > this.ttlMs) {
        this.users.delete(userId);
        changed = true;
      }
    }
    if (changed) {
      this._broadcast();
    }
    return changed;
  }

  isOnline(userId) {
    if (!userId) return false;
    const entry = this.users.get(userId);
    if (!entry) return false;
    if (Date.now() - entry._ts > this.ttlMs) {
      this.users.delete(userId);
      this._broadcast();
      return false;
    }
    return true;
  }

  getSnapshot() {
    const list = Array.from(this.users.values())
      .sort((a, b) => b._ts - a._ts)
      .map(({ _ts, ...publicEntry }) => publicEntry);

    return {
      onlineCount: list.length,
      users: list,
    };
  }

  subscribe(res) {
    this.subscribers.add(res);
    const payload = `data: ${JSON.stringify(this.getSnapshot())}\n\n`;
    try {
      res.write(payload);
    } catch {
      this.subscribers.delete(res);
      return;
    }

    const heartbeatTimer = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        cleanup();
      }
    }, 25_000);

    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }

    const cleanup = () => {
      clearInterval(heartbeatTimer);
      this.subscribers.delete(res);
    };

    res.on?.('close', cleanup);
  }

  _broadcast() {
    if (this.subscribers.size === 0) return;
    const payload = `data: ${JSON.stringify(this.getSnapshot())}\n\n`;
    for (const res of Array.from(this.subscribers)) {
      try {
        res.write(payload);
      } catch {
        this.subscribers.delete(res);
      }
    }
  }

  clear() {
    this.users.clear();
  }
}

export const presenceStore = new PresenceStore(60_000);
