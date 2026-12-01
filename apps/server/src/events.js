// Live updates over server-sent events. Each app keeps one stream open and
// reloads what it shows when something relevant changes.

export function createHub() {
  const clients = new Set();

  const ping = setInterval(() => {
    for (const c of clients) c.res.write(': ping\n\n');
  }, 25_000);
  ping.unref();

  function attach(req, res, user, role) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const client = { res, userId: user.id, role };
    clients.add(client);
    req.on('close', () => clients.delete(client));
  }

  function write(client, event) {
    client.res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  return {
    attach,
    /** To specific users (any app they have open). */
    toUsers(userIds, event) {
      const ids = new Set(userIds.filter(Boolean));
      for (const c of clients) if (ids.has(c.userId)) write(c, event);
    },
    toRole(role, event) {
      for (const c of clients) if (c.role === role) write(c, event);
    },
    toAll(event) {
      for (const c of clients) write(c, event);
    },
    count: () => clients.size,
    close() {
      clearInterval(ping);
      for (const c of clients) c.res.end();
      clients.clear();
    },
  };
}
