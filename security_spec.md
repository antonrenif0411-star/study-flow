# StudyFlow Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`tasks`, `notes`, `courses`, `stats`, `tutorThreads`) MUST belong to the authenticated, email-verified user (`request.auth.uid == userId`).
2. Every subcollection write (`create`, `update`) requires the parent `/users/{userId}` document to exist (`Master Gate`).
3. `ownerId` and `createdAt` are immutable once created. `createdAt` and `updatedAt` MUST match `request.time` (`serverTimestamp()`).
4. Document IDs (`userId`, `taskId`, `noteId`, `courseId`, `statId`, `threadId`) MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
5. No PII (`email`, `phone`, `address`) is stored in publicly listable documents; user documents disallow `list` queries and restrict `get` to `isOwner(userId)`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: `get /users/user-1/tasks/t1` with `auth == null` -> Denied.
2. **Unverified email write**: `create /users/user-1` with `auth.uid == 'user-1'` and `email_verified == false` -> Denied.
3. **Cross-user read (PII/data leak)**: `get /users/user-2/tasks/t1` as `user-1` -> Denied.
4. **Cross-user list scraping**: `list /users` as `user-1` -> Denied.
5. **Identity spoofing**: `create /users/user-1/tasks/t1` with `ownerId: "user-2"` as `user-1` -> Denied.
6. **Shadow / ghost field injection**: `create /users/user-1/tasks/t1` with valid fields plus `isAdmin: true` -> Denied via `hasOnly()`.
7. **Orphaned subcollection write**: `create /users/user-1/tasks/t1` when `/users/user-1` does not exist -> Denied via `userExists(userId)`.
8. **ID poisoning**: `create /users/user-1/tasks/bad$id!@#` -> Denied via `isValidId()`.
9. **Resource exhaustion (oversized string)**: `create /users/user-1/tasks/t1` with `title` of 5000 chars -> Denied via `title.size() <= 160`.
10. **Array overflow / type poisoning**: `create /users/user-1/tasks/t1` with `subtasks` array of 50 items or non-map element `[123]` -> Denied via `subtasks.size() <= 25 && subtasks[0] is map`.
11. **Timestamp spoofing / immutability breach**: `update /users/user-1/tasks/t1` attempting to modify `createdAt` or `ownerId`, or supplying client-forged `updatedAt` != `request.time` -> Denied.
12. **Out-of-bounds grade score**: `create /users/user-1/courses/c1` with `score: 150` or `credits: 99` -> Denied.
