# Lumina Wellness Clinical Intake CMS — Security Specification

## 1. Data Invariants
1. Every intake submission document ID (`{submissionId}`) MUST equal `refCode` and match `^[a-zA-Z0-9_-]+$` (`<= 32` chars).
2. Unauthenticated public visitors may ONLY `create` a new `intake_submissions/{submissionId}` record with initial `status == "new"`, empty `clinicalNotes`, empty `assignedDoctor`, `whatsappSent == false`, and server timestamps (`request.time`).
3. Unauthenticated or non-admin users are strictly blocked from `get`, `list`, `update`, or `delete` on `intake_submissions`, `notes`, or `admins` to protect patient PII and clinical history.
4. CMS access (`read`, `list`, `update`, `delete`, adding clinical notes, managing admins) requires verified Firebase Google Authentication (`request.auth.token.email_verified == true`) and either the bootstrapped owner email (`fatunsed@gmail.com`) or an active `/admins/{uid}` record.
5. Immutable fields (`refCode`, `createdAt`) cannot be altered on updates; `updatedAt` must always equal `request.time`.

## 2. Adversarial Payload Audit Cases ("Dirty Dozen")
1. **Unauthenticated PII Read**: Unauthenticated `get` or `list` on `/intake_submissions` -> `PERMISSION_DENIED`.
2. **Non-Admin Authenticated Read**: Random signed-in Google user reads `/intake_submissions/{id}` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: User with `email: "fatunsed@gmail.com"` and `email_verified: false` reads `/intake_submissions` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Create**: Public `create` payload includes `isAdmin: true` or `extraField: "hack"` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Status Bypass on Create**: Public `create` attempts `status: "approved"` instead of `"new"` -> `PERMISSION_DENIED`.
6. **Pre-Injected Clinical Notes**: Public `create` sets `clinicalNotes: "Approved by doctor"` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery on Create**: Public `create` passes client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Public `create` uses a 200-char or invalid-character document ID -> `PERMISSION_DENIED`.
9. **Resource Exhaustion / 1MB String**: Public `create` sends 50KB `medsList` string -> `PERMISSION_DENIED`.
10. **Array Overflow / Bad Array Element**: Public `create` sends `conditions: [123]` or 20 items -> `PERMISSION_DENIED`.
11. **Self-Privilege Escalation**: Non-admin user tries to create `/admins/{myUid}` -> `PERMISSION_DENIED`.
12. **Immutable RefCode/CreatedAt Tampering on Update**: Admin update tries to change `refCode` or `createdAt` -> `PERMISSION_DENIED`.
