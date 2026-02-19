export function createNetworkLayer() {
  const socket = io();
  let serverTimeOffset = 0;
  let pingMs = 0;

  function sendInput(payload) {
    socket.emit('player:input', payload);
  }

  socket.on('server:pong', ({ clientSentAt, serverNow }) => {
    const now = performance.now();
    pingMs = now - clientSentAt;
    serverTimeOffset = serverNow - Date.now();
  });

  setInterval(() => {
    socket.emit('server:ping', { clientSentAt: performance.now() });
  }, 2000);

  return {
    socket,
    sendInput,
    getPing: () => pingMs,
    getServerNow: () => Date.now() + serverTimeOffset,
  };
}
