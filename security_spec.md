# KlaSynth Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths deny read and write (`match /{document=**} { allow read, write: if false; }`).
2. **Strict Ownership & Email Verification**: Only authenticated, email-verified users (`request.auth != null && request.auth.token.email_verified == true`) can read or write inside `/users/{userId}` where `userId == request.auth.uid`.
3. **Master Gate Relational Integrity**: Subcollections `/users/{userId}/workspace/{workspaceId}` and `/users/{userId}/songs/{songId}` require that the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
4. **No PII Storage**: User documents never store email, phone, or physical address.
5. **Immutable Origin & Strict Timestamps**: `ownerId`, `songId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Volumetric Bounds & Type Safety**: Every string has `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, `quickSlots` has exact size 6 with string check, `events` is bounded to `<= 512` items, `trackVolumes`/`trackFx` maps are bounded to `<= 35` entries, and numeric sliders stay within musical bounds (`bpm` 60..165, `reverb`/`filter` 0..100).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/userA/songs/song1` with `auth = null`.
2. **Unverified Email Write**: Create `/users/userA` with `auth = { uid: 'userA', token: { email_verified: false } }`.
3. **Cross-Tenant Read**: `userB` reads `/users/userA/songs/song1`.
4. **Identity Spoofing**: `userA` creates `/users/userA/songs/song1` with `ownerId: 'userB'`.
5. **Shadow Ghost Field**: `userA` creates `/users/userA` with extra field `isAdmin: true`.
6. **Immutable Field Tampering**: `userA` updates `/users/userA/songs/song1` changing `createdAt` or `ownerId`.
7. **Forged Client Timestamp**: `userA` writes `updatedAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
8. **Orphaned Subcollection Write**: `userA` creates `/users/userA/songs/song1` when parent `/users/userA` does not exist.
9. **ID Poisoning**: `userA` writes `/users/userA/songs/bad$id..with..spaces` or a 300-character document ID.
10. **Denial-of-Wallet Oversized String**: `userA` sets `songName` to a 5,000-character string.
11. **Oversized Events Array**: `userA` pushes 600 events into `workspace/current.events` (> 512 limit).
12. **Value Poisoning on Update**: `userA` updates `bpm` to `"fast"` (string) or `9999` (out of range).
