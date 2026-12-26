/**
 * Phase 0 Security Rules Verification Specification for KlaSynth Firestore Rules.
 * Intended to be run against the Firebase Local Emulator Suite with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated song read',
    operation: 'get',
    path: '/users/userA/songs/song-1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email profile create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: {
      ownerId: 'userA',
      displayName: 'Studio',
      lastDevice: 'Ordinateur',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant song read',
    operation: 'get',
    path: '/users/userA/songs/song-1',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId',
    operation: 'create',
    path: '/users/userA/songs/song-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userB',
      songId: 'song-1',
      name: 'Spoofed',
      scaleId: 'a-minor',
      bpm: 100,
      reverb: 30,
      filter: 100,
      quickSlots: ['piano', 'guitar', 'violin', 'ukulele', 'drums', 'stylophone'],
      trackVolumes: {},
      trackFx: {},
      chainSections: false,
      events: [],
      deviceLabel: 'Ordinateur',
      updatedAtMs: 1700000000000,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field on user profile',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      displayName: 'Studio',
      lastDevice: 'Ordinateur',
      isAdmin: true,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable createdAt tampering on update',
    operation: 'update',
    path: '/users/userA/songs/song-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Forged client timestamp',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      displayName: 'Studio',
      lastDevice: 'Ordinateur',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned song create without parent user document',
    operation: 'create',
    path: '/users/userOrphan/songs/song-1',
    auth: { uid: 'userOrphan', email_verified: true },
    payload: {
      ownerId: 'userOrphan',
      songId: 'song-1',
      name: 'Orphan Song',
      scaleId: 'a-minor',
      bpm: 100,
      reverb: 30,
      filter: 100,
      quickSlots: ['piano', 'guitar', 'violin', 'ukulele', 'drums', 'stylophone'],
      trackVolumes: {},
      trackFx: {},
      chainSections: false,
      events: [],
      deviceLabel: 'Téléphone',
      updatedAtMs: 1700000000000,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID poisoning with invalid characters',
    operation: 'create',
    path: '/users/userA/songs/invalid$song..id',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      songId: 'invalid$song..id',
      name: 'Bad ID',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized songName string',
    operation: 'update',
    path: '/users/userA/workspace/current',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      songName: 'A'.repeat(5000),
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized events array (> 512)',
    operation: 'update',
    path: '/users/userA/workspace/current',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      events: Array.from({ length: 600 }, (_, i) => ({ id: `e-${i}`, step: i % 16 })),
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value poisoning bpm out of range',
    operation: 'update',
    path: '/users/userA/workspace/current',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      bpm: 9999,
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
];
