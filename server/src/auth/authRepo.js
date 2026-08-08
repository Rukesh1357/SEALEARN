import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';

const SESSION_TTL_MS = 12 * 3600 * 1000; // 12h
const RESET_TTL_MS = 30 * 60 * 1000; // 30 min

export function findUserByUsername(username) {
  return db.prepare(`SELECT * FROM users WHERE username = ? COLLATE NOCASE`).get(username);
}
export function getUserById(id) {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
}
export function verifyPassword(user, password) {
  return !!user && bcrypt.compareSync(password, user.password_hash);
}
export function createSession(userId) {
  const token = uuid();
  const now = new Date();
  db.prepare(`INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
    .run(token, userId, now.toISOString(), new Date(now.getTime() + SESSION_TTL_MS).toISOString());
  return token;
}
export function getSession(token) {
  if (!token) return null;
  const row = db.prepare(`SELECT * FROM sessions WHERE token = ?`).get(token);
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }
  return row;
}
export function deleteSession(token) {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}
export function setPassword(userId, newPassword) {
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hash, userId);
}
export function createPasswordReset(userId) {
  const token = uuid();
  const now = new Date();
  db.prepare(`INSERT INTO password_resets (token, user_id, created_at, expires_at, used) VALUES (?, ?, ?, ?, 0)`)
    .run(token, userId, now.toISOString(), new Date(now.getTime() + RESET_TTL_MS).toISOString());
  return token;
}
export function consumePasswordReset(token) {
  const row = db.prepare(`SELECT * FROM password_resets WHERE token = ?`).get(token);
  if (!row || row.used || new Date(row.expires_at) < new Date()) return null;
  db.prepare(`UPDATE password_resets SET used = 1 WHERE token = ?`).run(token);
  return row;
}
export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...rest } = user;
  return rest;
}
