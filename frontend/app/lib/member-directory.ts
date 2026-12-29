import { churchDate, shiftDate } from './church-date';
import { matchesPersonSearch } from './person-search';

export type MemberRow = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phoneNumber: string | null;
  zoneIdentifier: string | null;
  zoneId: string | null;
  zoneName: string | null;
  status: 'active' | 'inactive';
  lastAttendance: string | null;
};
export const memberSortOptions = [
  { value: 'first-asc', label: 'First name · A–Z' },
  { value: 'first-desc', label: 'First name · Z–A' },
  { value: 'surname-asc', label: 'Surname · A–Z' },
  { value: 'surname-desc', label: 'Surname · Z–A' },
] as const;
export const attendanceFilterOptions = [
  { value: 'all', label: 'Any attendance' },
  { value: 'last-7', label: 'Attended in last 7 days' },
  { value: 'last-30', label: 'Attended in last 30 days' },
  { value: 'absent-30', label: 'No attendance in last 30 days' },
  { value: 'never', label: 'Never attended' },
] as const;
export type MemberFilters = {
  search: string;
  zoneId: string;
  status: 'all' | 'active' | 'inactive';
  attendance: typeof attendanceFilterOptions[number]['value'];
  sort: typeof memberSortOptions[number]['value'];
};
export const defaultMemberFilters: MemberFilters = { search: '', zoneId: '', status: 'all', attendance: 'all', sort: 'first-asc' };
export type MemberQuery = { q?: string; zoneId?: string; status?: string; attendance?: string; sort?: string };
export function parseMemberFilters(query: MemberQuery, zoneIds: string[]): MemberFilters {
  return {
    search: typeof query.q === 'string' ? query.q : '',
    zoneId: zoneIds.includes(query.zoneId ?? '') || query.zoneId === 'unassigned' ? query.zoneId! : '',
    status: query.status === 'active' || query.status === 'inactive' ? query.status : 'all',
    attendance: attendanceFilterOptions.some(option => option.value === query.attendance) ? query.attendance as MemberFilters['attendance'] : 'all',
    sort: memberSortOptions.some(option => option.value === query.sort) ? query.sort as MemberFilters['sort'] : 'first-asc',
  };
}
/** Pure scope calculation: a missing zonal assignment must never mean all zones. */
export function memberDirectoryScope(profile: { role: string; zoneId: string | null } | null | undefined) {
  if (!profile || !['admin', 'secretariat', 'zonal_leader'].includes(profile.role)) return { allowed: false, zoneId: null };
  if (profile.role === 'zonal_leader') return { allowed: Boolean(profile.zoneId), zoneId: profile.zoneId };
  return { allowed: true, zoneId: null };
}
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
export function selectDirectoryMembers(members: readonly MemberRow[], filters: MemberFilters, today = churchDate()) {
  const last7 = shiftDate(today, -6);
  const last30 = shiftDate(today, -29);
  const filtered = members.filter(member => {
    if (filters.zoneId && (filters.zoneId === 'unassigned' ? member.zoneId !== null : member.zoneId !== filters.zoneId)) return false;
    if (filters.status !== 'all' && member.status !== filters.status) return false;
    if (!matchesPersonSearch(filters.search, member.fullName, member.firstName, member.lastName, member.phoneNumber, member.zoneIdentifier)) return false;
    const date = member.lastAttendance;
    if (filters.attendance === 'never' && date !== null) return false;
    if (filters.attendance === 'last-7' && (!date || date < last7 || date > today)) return false;
    if (filters.attendance === 'last-30' && (!date || date < last30 || date > today)) return false;
    if (filters.attendance === 'absent-30' && date && date >= last30) return false;
    return true;
  });
  const surname = filters.sort.startsWith('surname');
  const direction = filters.sort.endsWith('desc') ? -1 : 1;
  filtered.sort((a, b) => {
    // Keep zones together in A–Z order; names sort independently inside each zone.
    if (a.zoneId !== b.zoneId) {
      if (!a.zoneId) return 1;
      if (!b.zoneId) return -1;
      return collator.compare(a.zoneName ?? '', b.zoneName ?? '') || a.zoneId.localeCompare(b.zoneId);
    }
    const first = (surname ? a.lastName : a.firstName).trim();
    const second = (surname ? b.lastName : b.firstName).trim();
    // Missing surnames stay at the end for both directions.
    if (!first && second) return 1;
    if (first && !second) return -1;
    return direction * (collator.compare(first, second) || collator.compare(surname ? a.firstName : a.lastName, surname ? b.firstName : b.lastName) || collator.compare(a.fullName, b.fullName)) || a.id.localeCompare(b.id);
  });
  const counters = new Map<string | null, number>();
  return filtered.map(member => {
    const serialNumber = (counters.get(member.zoneId) ?? 0) + 1;
    counters.set(member.zoneId, serialNumber);
    return { ...member, serialNumber };
  });
}
/** Keep all filter choices in a shareable URL without dropping unrelated parameters. */
export function memberFilterQuery(filters: MemberFilters, current = '') {
  const params = new URLSearchParams(current);
  for (const key of ['q', 'zoneId', 'status', 'attendance', 'sort']) params.delete(key);
  if (filters.search) params.set('q', filters.search);
  if (filters.zoneId) params.set('zoneId', filters.zoneId);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.attendance !== 'all') params.set('attendance', filters.attendance);
  if (filters.sort !== 'first-asc') params.set('sort', filters.sort);
  return params.toString();
}
