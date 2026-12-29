import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultMemberFilters, memberDirectoryScope, memberFilterQuery, parseMemberFilters, selectDirectoryMembers, type MemberRow, type MemberFilters } from '../app/lib/member-directory';

const today = '2026-12-29';
function member(id: string, firstName: string, zoneId: string | null, extra: Partial<MemberRow> = {}): MemberRow {
  return { id, firstName, lastName: 'Family', fullName: `${firstName} Family`, zoneId, zoneName: zoneId ? `Zone ${zoneId}` : null, status: 'active', phoneNumber: null, zoneIdentifier: null, lastAttendance: null, ...extra };
}
const options = (extra: Partial<MemberFilters> = {}) => ({ ...defaultMemberFilters, ...extra });

test('serial numbers restart for each zone after filtering and sorting, including unassigned members', () => {
  const rows = [member('b2','Zoe','B'),member('a2','Zoe','A'),member('a1','Ada','A'),member('b1','Ada','B'),member('u','Unassigned',null)];
  const originalIds = rows.map(row => row.id);
  assert.deepEqual(selectDirectoryMembers(rows, options(), today).map(row => [row.id,row.serialNumber]), [['a1',1],['a2',2],['b1',1],['b2',2],['u',1]]);
  assert.deepEqual(selectDirectoryMembers(rows, options({ sort:'first-desc' }), today).map(row => [row.id,row.serialNumber]), [['a2',1],['a1',2],['b2',1],['b1',2],['u',1]]);
  assert.deepEqual(selectDirectoryMembers(rows, options({ search:'Zoe' }), today).map(row => [row.id,row.serialNumber]), [['a2',1],['b2',1]]);
  assert.deepEqual(selectDirectoryMembers(rows, options({ zoneId:'unassigned' }), today).map(row => row.id), ['u']);
  assert.deepEqual(rows.map(row => row.id), originalIds, 'sorting must not mutate the shared member list');
});

test('zone, status, attendance and multi-word name filters combine without requiring middle names', () => {
  const rows = [
    member('match','John','A',{lastName:'Smith',fullName:'John Michael Smith',lastAttendance:today}),
    member('inactive','John','A',{fullName:'John Smith',status:'inactive',lastAttendance:today}),
    member('other-zone','John','B',{fullName:'John Smith',lastAttendance:today}),
    member('old','John','A',{fullName:'John Smith',lastAttendance:'2026-01-01'}),
  ];
  const filters = options({ zoneId:'A', status:'active', attendance:'last-7', search:'Smith John' });
  const result = selectDirectoryMembers(rows, filters, today);
  assert.deepEqual(result.map(row => [row.id,row.serialNumber]), [['match',1]]);
  assert.deepEqual(selectDirectoryMembers(rows, options({ status:'inactive' }), today).map(row => row.id), ['inactive']);
});

test('attendance recency uses inclusive church dates across months; overdue includes never-attended members', () => {
  const rows = [
    member('today','Today','A',{lastAttendance:today}), member('seven','Seven','A',{lastAttendance:'2026-12-23'}),
    member('eight','Eight','A',{lastAttendance:'2026-12-22'}), member('thirty','Thirty','A',{lastAttendance:'2026-11-30'}),
    member('old','Old','A',{lastAttendance:'2026-11-29'}), member('never','Never','A'),
    member('future','Future','A',{lastAttendance:'2026-12-30'}),
  ];
  const ids = (attendance:MemberFilters['attendance']) => selectDirectoryMembers(rows, options({attendance}), today).map(row=>row.id).sort();
  assert.deepEqual(ids('last-7'), ['seven','today']);
  assert.deepEqual(ids('last-30'), ['eight','seven','thirty','today']);
  assert.deepEqual(ids('absent-30'), ['never','old']);
  assert.deepEqual(ids('never'), ['never']);
});

test('surname sorts both directions, puts missing surnames last, and produces deterministic ties', () => {
  const rows = [member('z','Ada','A',{lastName:'Zulu'}),member('a','Zoe','A',{lastName:'Abel'}),member('none','Aaron','A',{lastName:''})];
  assert.deepEqual(selectDirectoryMembers(rows, options({sort:'surname-asc'}), today).map(row=>row.id), ['a','z','none']);
  assert.deepEqual(selectDirectoryMembers(rows, options({sort:'surname-desc'}), today).map(row=>row.id), ['z','a','none']);
  assert.deepEqual(selectDirectoryMembers([member('2','Ada','A'),member('1','ada','A')], options(), today).map(row=>row.id), ['1','2']);
});

test('filter URLs round-trip all choices and preserve unrelated parameters; invalid choices reset safely', () => {
  const filters = options({search:'Ada & John',zoneId:'A',status:'inactive',attendance:'never',sort:'surname-desc'});
  const query = memberFilterQuery(filters, 'source=dashboard');
  assert.equal(new URLSearchParams(query).get('source'), 'dashboard');
  assert.deepEqual(parseMemberFilters(Object.fromEntries(new URLSearchParams(query)), ['A']), filters);
  assert.deepEqual(parseMemberFilters({zoneId:'other',status:'invalid',attendance:'invalid',sort:'invalid'}, ['A']), defaultMemberFilters);
  assert.equal(memberFilterQuery(defaultMemberFilters, query), 'source=dashboard');
});

test('directory access keeps zonal staff scoped and denies unassigned zonal staff and non-staff', () => {
  assert.deepEqual(memberDirectoryScope({role:'zonal_leader',zoneId:'A'}), {allowed:true,zoneId:'A'});
  assert.equal(memberDirectoryScope({role:'zonal_leader',zoneId:null}).allowed, false);
  assert.equal(memberDirectoryScope({role:'member',zoneId:'A'}).allowed, false);
  assert.equal(memberDirectoryScope(null).allowed, false);
  assert.deepEqual(memberDirectoryScope({role:'admin',zoneId:null}), {allowed:true,zoneId:null});
});
