import { Router } from 'express';
import {
  findUserByUsername, verifyPassword, createSession, deleteSession, getUserById, sanitizeUser,
  setPassword, createPasswordReset, consumePasswordReset,
} from '../auth/authRepo.js';
import { requireAuth } from '../middleware/auth.js';
import { channelsForDepartment } from '../auth/departments.js';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });
  const user = findUserByUsername(username.trim());
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const token = createSession(user.id);
  const departmentChannels = user.role === 'executive' ? null : channelsForDepartment(user.department);
  res.json({ token, user: sanitizeUser(user), departmentChannels });
});

authRouter.post('/logout', requireAuth, (req, res) => {
  deleteSession(req.sessionToken);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user, departmentChannels: req.departmentChannels });
});

// No email infrastructure in this environment — the reset token is handed back directly
// in the response (the UI walks the user through it as an explicit two-step flow) rather
// than silently pretending an email was sent.
authRouter.post('/forgot-password', (req, res) => {
  const { username } = req.body || {};
  const user = username ? findUserByUsername(username.trim()) : null;
  if (!user) return res.json({ ok: true, resetToken: null });
  const token = createPasswordReset(user.id);
  res.json({ ok: true, resetToken: token });
});

authRouter.post('/reset-password', (req, res) => {
  const { resetToken, newPassword } = req.body || {};
  if (!resetToken || !newPassword) return res.status(400).json({ error: 'resetToken and newPassword are required.' });
  if (newPassword.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  const record = consumePasswordReset(resetToken);
  if (!record) return res.status(400).json({ error: 'Reset code is invalid or has expired.' });
  setPassword(record.user_id, newPassword);
  res.json({ ok: true });
});

authRouter.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword are required.' });
  if (newPassword.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  const fullUser = getUserById(req.user.id);
  if (!verifyPassword(fullUser, currentPassword)) return res.status(401).json({ error: 'Current password is incorrect.' });
  setPassword(fullUser.id, newPassword);
  res.json({ ok: true });
});
