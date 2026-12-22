'use strict';

const http = require('node:http');
const { randomInt } = require('node:crypto');
const { Server } = require('socket.io');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const MAX_ROOM_PLAYERS = 32;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map();

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ service: 'ZDE Online Server', status: 'ok', activeRooms: rooms.size }));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 32 * 1024,
  pingInterval: 25000,
  pingTimeout: 20000,
});

function cleanText(value, maxLength) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
}

function cleanColor(value) {
  const color = String(value ?? '').trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '#4c8dff';
}

function cleanNumber(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(-50000, Math.min(50000, number));
}

function makeRoomCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    skin: player.skin,
    slot: player.slot,
    position: { ...player.position },
    rotationY: player.rotationY,
  };
}

function sendRoster(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return;
  io.to(roomCode).emit('players:list', [...room.players.values()].map(publicPlayer));
}

function leaveRoom(socket) {
  const roomCode = socket.data.roomCode;
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  socket.data.roomCode = null;
  if (!room) return;

  const player = room.players.get(socket.id);
  room.players.delete(socket.id);
  socket.leave(roomCode);
  if (player) io.to(roomCode).emit('player:left', { id: socket.id, name: player.name });

  if (room.players.size === 0) {
    rooms.delete(roomCode);
  } else {
    sendRoster(roomCode);
  }
}

io.on('connection', (socket) => {
  socket.data.roomCode = null;
  socket.data.lastChatAt = 0;

  socket.on('room:enter', (payload = {}, acknowledge = () => {}) => {
    try {
      if (socket.data.roomCode) leaveRoom(socket);

      const mode = payload.mode === 'create' ? 'create' : 'join';
      const name = cleanText(payload.name, 24);
      const skin = cleanColor(payload.skin);
      if (!name) {
        acknowledge({ ok: false, error: 'A player name is required.' });
        return;
      }

      let roomCode;
      let room;
      if (mode === 'create') {
        roomCode = makeRoomCode();
        const requestedLimit = Number.parseInt(payload.maxPlayers, 10);
        const limit = Number.isFinite(requestedLimit)
          ? Math.max(2, Math.min(MAX_ROOM_PLAYERS, requestedLimit))
          : 5;
        room = { code: roomCode, limit, players: new Map() };
        rooms.set(roomCode, room);
      } else {
        roomCode = cleanText(payload.code, 12).toUpperCase().replace(/[^A-Z0-9-]/g, '');
        room = rooms.get(roomCode);
        if (!room) {
          acknowledge({ ok: false, error: 'Room not found. Check the server code.' });
          return;
        }
      }

      if (room.players.size >= room.limit) {
        if (mode === 'create') rooms.delete(roomCode);
        acknowledge({ ok: false, error: 'This server is full.' });
        return;
      }

      const player = {
        id: socket.id,
        name,
        skin,
        slot: room.players.size,
        position: { x: 0, y: 0, z: 0 },
        rotationY: 0,
      };
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      room.players.set(socket.id, player);

      acknowledge({
        ok: true,
        roomCode,
        self: publicPlayer(player),
        players: [...room.players.values()].map(publicPlayer),
      });

      socket.to(roomCode).emit('player:joined', publicPlayer(player));
      sendRoster(roomCode);
    } catch (error) {
      console.error('room:enter failed:', error);
      acknowledge({ ok: false, error: 'The server could not enter this room.' });
    }
  });

  socket.on('player:update', (payload = {}) => {
    const roomCode = socket.data.roomCode;
    const room = roomCode && rooms.get(roomCode);
    const player = room?.players.get(socket.id);
    if (!player) return;

    const position = payload.position || {};
    player.position = {
      x: cleanNumber(position.x),
      y: cleanNumber(position.y),
      z: cleanNumber(position.z),
    };
    player.rotationY = cleanNumber(payload.rotationY);
    socket.to(roomCode).emit('player:update', {
      id: socket.id,
      position: player.position,
      rotationY: player.rotationY,
    });
  });

  socket.on('chat:send', (payload = {}) => {
    const roomCode = socket.data.roomCode;
    const room = roomCode && rooms.get(roomCode);
    const player = room?.players.get(socket.id);
    if (!player) return;

    const now = Date.now();
    if (now - socket.data.lastChatAt < 350) return;
    socket.data.lastChatAt = now;

    const message = cleanText(payload.text, 240);
    if (!message) return;
    io.to(roomCode).emit('chat:message', { name: player.name, text: message });
  });

  socket.on('room:leave', () => leaveRoom(socket));
  socket.on('disconnect', () => leaveRoom(socket));
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`ZDE Online Server listening on http://localhost:${PORT}`);
  console.log('For public access, deploy this Node.js service and set its URL in ZDE Online System.');
});
