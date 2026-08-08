import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setAuthToken } from './api.js';

const TOKEN_KEY = 'jackfurniture-auth-token';

const AuthContext = createContext({
  user: null, departmentChannels: null, loading: true,
  login: async () => {}, logout: () => {}, refreshUser: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [departmentChannels, setDepartmentChannels] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) { setUser(null); setLoading(false); return; }
    setAuthToken(token);
    try {
      const { user: u, departmentChannels: dc } = await api.me();
      setUser(u);
      setDepartmentChannels(dc);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setAuthToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshUser(); }, [refreshUser]);

  async function login(username, password) {
    const { token, user: u, departmentChannels: dc } = await api.login(username, password);
    localStorage.setItem(TOKEN_KEY, token);
    setAuthToken(token);
    setUser(u);
    setDepartmentChannels(dc);
  }

  function logout() {
    api.logout().catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    setAuthToken(null);
    setUser(null);
    setDepartmentChannels(null);
  }

  return (
    <AuthContext.Provider value={{ user, departmentChannels, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
