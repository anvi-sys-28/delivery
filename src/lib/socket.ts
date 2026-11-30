import { io, type Socket } from "socket.io-client";
import { API_BASE_URL } from "./api";
import { useAuthStore } from "@/stores/auth.store";

let socket: Socket | null = null;

export function getSocket(): Socket {
  const token = useAuthStore.getState().accessToken;
  if (socket?.connected && socket.auth && (socket.auth as { token?: string }).token === token) return socket;
  if (socket) socket.disconnect();
  socket = io(API_BASE_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
