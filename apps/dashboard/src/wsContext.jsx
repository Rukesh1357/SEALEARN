import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { WS_URL } from './api.js';

const WsContext = createContext({ connected: false, subscribe: () => () => {} });

export function WsProvider({ children }) {
  const [connected, setConnected] = useState(false);
  const listenersRef = useRef(new Set());

  useEffect(() => {
    let ws;
    let retryTimer;
    let closedByUs = false;

    function connect() {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!closedByUs) retryTimer = setTimeout(connect, 2500);
      };
      ws.onerror = () => ws.close();
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          listenersRef.current.forEach((fn) => fn(msg));
        } catch { /* ignore */ }
      };
    }
    connect();
    return () => {
      closedByUs = true;
      clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  function subscribe(fn) {
    listenersRef.current.add(fn);
    return () => listenersRef.current.delete(fn);
  }

  return <WsContext.Provider value={{ connected, subscribe }}>{children}</WsContext.Provider>;
}

export function useWs() {
  return useContext(WsContext);
}

export function useWsSubscription(handler) {
  const { subscribe } = useWs();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => subscribe((msg) => handlerRef.current(msg)), [subscribe]);
}
