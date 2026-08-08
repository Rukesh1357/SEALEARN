import { getSession, getUserById, sanitizeUser } from '../auth/authRepo.js';
import { channelsForDepartment } from '../auth/departments.js';

export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const session = getSession(token);
  if (!session) return res.status(401).json({ error: 'Not authenticated' });
  const user = getUserById(session.user_id);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  req.user = sanitizeUser(user);
  req.sessionToken = token;
  // null = unrestricted (executive); array = the only channels this user may see.
  req.departmentChannels = req.user.role === 'executive' ? null : channelsForDepartment(req.user.department);
  next();
}
