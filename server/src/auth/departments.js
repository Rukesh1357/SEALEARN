// Department -> channel scope. A non-executive user only sees incidents/failures whose
// channel falls in their department's list; executives (full permission) see everything.
// Every one of the platform's 12 channels is covered by exactly one department below, so
// department scoping is a strict partition of the incident stream, not an approximation.
export const DEPARTMENTS = [
  { name: 'Front Desk Customer Support', channels: ['Customer Support', 'Chat'] },
  { name: 'Social & Digital Care', channels: ['Social Media', 'Email'] },
  { name: 'CRM & Loyalty', channels: ['CRM'] },
  { name: 'L2 Infra', channels: ['ServiceNow', 'Monitoring Tools'] },
  { name: 'DevOps / Application', channels: ['DevOps', 'Jira'] },
  { name: 'IT Service Management', channels: ['ITSM'] },
  { name: 'Security Operations', channels: ['Security Operations'] },
  { name: 'Supply Chain & SAP Ops', channels: ['SAP'] },
];

export const DEPARTMENT_NAMES = DEPARTMENTS.map((d) => d.name);

export function channelsForDepartment(deptName) {
  return DEPARTMENTS.find((d) => d.name === deptName)?.channels || [];
}
