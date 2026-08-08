import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { FIRST_NAMES, LAST_NAMES } from './retailData.js';
import { DEPARTMENT_NAMES } from '../auth/departments.js';

// Five full-permission executive accounts, per the exact names/spelling requested.
const EXECUTIVES = ['Divya', 'Aravind', 'Rukesh', 'Subu', 'Vaishnavi'];

// Three named department leads whose login scopes to exactly their department's channels.
const DEPT_LEADS = [
  { name: 'Ravi', department: 'L2 Infra' },
  { name: 'Murali', department: 'Front Desk Customer Support' },
  { name: 'Aadesh', department: 'DevOps / Application' },
];

function initials(fullName) {
  const parts = fullName.trim().split(/\s+/);
  return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function hash(pw) {
  return bcrypt.hashSync(pw, 10);
}

export function seedUsers(totalCount = 1000) {
  db.exec(`DELETE FROM users; DELETE FROM sessions; DELETE FROM password_resets;`);
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, role, department, avatar_initials, created_at)
    VALUES (@id, @username, @password_hash, @full_name, @role, @department, @avatar_initials, @created_at)
  `);

  function insertUser(username, fullName, role, department) {
    insert.run({
      id: uuid(), username, password_hash: hash(username), full_name: fullName, role,
      department: department || null, avatar_initials: initials(fullName), created_at: now,
    });
  }

  // Username == password for every seeded account, exactly as specified.
  for (const name of EXECUTIVES) insertUser(name, name, 'executive', null);
  for (const { name, department } of DEPT_LEADS) insertUser(name, name, 'staff', department);

  const usedUsernames = new Set([...EXECUTIVES, ...DEPT_LEADS.map((d) => d.name)].map((n) => n.toLowerCase()));
  const remaining = totalCount - EXECUTIVES.length - DEPT_LEADS.length;
  let created = 0;
  let attempt = 0;
  while (created < remaining && attempt < remaining * 20) {
    attempt += 1;
    const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const fullName = `${first} ${last}`;
    let username = `${first}.${last}`.toLowerCase();
    if (usedUsernames.has(username)) username = `${username}${created + 1}`;
    if (usedUsernames.has(username)) continue;
    usedUsernames.add(username);
    // Evenly cycled across every department so channel coverage is balanced.
    const department = DEPARTMENT_NAMES[created % DEPARTMENT_NAMES.length];
    insertUser(username, fullName, 'staff', department);
    created += 1;
  }

  return { total: EXECUTIVES.length + DEPT_LEADS.length + created, executives: EXECUTIVES.length, departmentLeads: DEPT_LEADS.length, synthetic: created };
}
