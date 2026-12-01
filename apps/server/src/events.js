// Live updates over server-sent events. Each app keeps one stream open and
// reloads what it shows when something relevant changes. Events carry only a
// type and an id; the app then asks the normal, permission-checked API.
// Streams close when their session ends (sign-out, expiry, suspension).

const MAX_STREAMS_PER_USER = 5;

export function createHub({ alive = () => true } = {}) {
  const clients = new Set();

  // A named 'ping' event, not a comment: browsers hide comments from the page,
  // and the apps use the ping to notice a connection that died quietly.
  const ping = setInterval(() => {
    for (const c of clients) {
      if (!alive(c.session)) end(c);
      else c.res.write('event: ping\ndata: {}\n\n');
    }
  }, 25_000);
  ping.unref();

  function end(c) {
    clients.delete(c);
    c.res.end();
  }

  function attach(req, res, user, role, session) {
    const mine = [...clients].filter((c) => c.userId === user.id && c.role === role);
    if (mine.length >= MAX_STREAMS_PER_USER) end(mine[0]);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const client = { res, userId: user.id, role, session };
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
    /** Closes a session's stream, or every stream of a user when no session is given. */
    drop(userId, session) {
      for (const c of clients) if (c.userId === userId && (!session || c.session === session)) end(c);
    },
    count: () => clients.size,
    close() {
      clearInterval(ping);
      for (const c of clients) c.res.end();
      clients.clear();
    },
  };
}
