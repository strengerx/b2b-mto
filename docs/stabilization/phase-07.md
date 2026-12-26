# Phase 7 — Authentication and user management
**Priority:** P0/P1
**Objective:** Complete account lifecycle functionality and resolve authentication inconsistencies.

## 7.1 Define account states
Recommended account states:

Register → pending verification → verify → active. Deactivate or reactivate between active and inactive states. Delete and restore according to the account policy below.

Restoring an account to inactive status is a proposed conservative default. Existing product requirements may justify a different policy.

## 7.2 Complete update schemas
Create separate schemas for:

- Registration.
- Profile update.
- Administrative user update.
- Password change.
- Activation.
- Deactivation.
- Password recovery.
- Password reset.
- Email verification.
Ordinary profile updates must expose only permitted profile fields.

## 7.3 Correct role handling
The service currently references a nonexistent `super_admin` role according to the audit.

Implementation tasks:

- Review the actual role constants.
- Remove invalid references.
- Centralize role comparisons.
- Define administrator management permissions.
- Decide whether administrators may modify their own roles.
- Prevent accidental removal of the last eligible administrator if the application requires continuous administrative access.
Avoid introducing additional roles without a business requirement.

## 7.4 Expose missing account endpoints
Proposed routes:

Method | Endpoint | Permission
--- | --- | ---
GET | `/users/me` | Authenticated
PATCH | `/users/me` | Authenticated
PATCH | `/users/me/password` | Authenticated
PATCH | `/users/:id/activate` | Admin
PATCH | `/users/:id/deactivate` | Admin
DELETE | `/users/:id` | Admin
POST | `/users/:id/restore` | Admin
POST | `/auth/forgot-password` | Public
POST | `/auth/reset-password` | Recovery authorization
POST | `/auth/verify-email` | Verification authorization
POST | `/auth/resend-verification` | Account policy

## 7.5 Complete password management
Implement the password-change workflow with:

- Current password confirmation.
- New password validation.
- Password confirmation checks.
- Existing password storage service.
- Defined session invalidation policy.
- Appropriate user notification.
- Consistent responses.

## 7.6 Complete account recovery and email verification
Implement the workflows using established authentication libraries and delivery services.

Requirements:

- Time-limited recovery and verification links.
- Single-use completion.
- Consistent recovery request responses.
- Email delivery failure handling.
- Automatic expiry handling.
- Session lifecycle updates following successful recovery.
- Test email provider for automated tests.
If email verification is mandatory, define a migration policy for existing users before enabling enforcement.

## 7.7 Review session lifecycle
Document and verify the behavior of:

- Login.
- Logout.
- Refresh.
- Refresh rotation.
- Password changes.
- Password resets.
- Deactivation.
- Deletion.
- Restoration.
- Role changes.
- Existing access token expiry.
The existing README says previously issued access tokens remain valid until expiry. Decide whether this delay is acceptable for privileged and deactivated accounts.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
USR-01 | Valid profile update | Successful
USR-02 | Invalid profile payload | Rejected
USR-03 | Ordinary profile role modification | Rejected
USR-04 | Administrator updates eligible user | Successful
USR-05 | Invalid role | Rejected
USR-06 | Deactivate active user | Successful
USR-07 | Activate inactive user | Successful
USR-08 | Delete active user | Correct lifecycle transition
USR-09 | Restore deleted user | Correct approved state
USR-10 | Remove last eligible administrator | Rejected if policy applies
AUTH-01 | Correct password change | Successful
AUTH-02 | Incorrect current password | Rejected
AUTH-03 | Successful password recovery | Password updated
AUTH-04 | Expired recovery link | Rejected
AUTH-05 | Reused recovery link | Rejected
AUTH-06 | Successful email verification | Account verified
AUTH-07 | Expired verification link | Rejected
AUTH-08 | Inactive account login | Rejected
AUTH-09 | Deleted account refresh | Rejected
AUTH-10 | Logout | Session terminated according to policy
AUTH-11 | Refresh rotation | Expected session state
AUTH-12 | Password reset | Existing sessions handled according to policy
AUTH-13 | Email delivery failure | Recoverable state
AUTH-14 | Deactivated account with existing session | Policy consistently enforced

## Acceptance criteria

- [x] All profile and account update routes have validation.
- [x] No undefined role constants remain.
- [x] Password change is available through the API.
- [x] Activation and deactivation are functional.
- [x] Account recovery is complete.
- [x] Email verification is complete.
- [x] Existing users have a documented migration path.
- [x] Session invalidation behavior is documented and tested.
- [x] Account lifecycle tests pass.
- [x] Account management permissions are consistent.

---

## Verification record

**Complete** on fix/phase-07-users-auth, implementation fe31a2f. All ten acceptance checks verified. [API, session policy and deployment instructions](../../README.md#accounts-and-recovery-phase-7).

### Decisions and rollout

- New registrations are pending CLIENT accounts. Changed email addresses require fresh verification. Legacy accounts without the flag remain eligible under the previous active/non-deleted rules. Missing account and JWT versions count as zero; no blanket logout or bulk rewrite is required.
- ADMIN is the only management role. No self-role changes. A transactional revision serializes changes that could remove the last eligible admin, including a change to an unverified address. Restore returns inactive; activation is explicit and never verifies an email.
- Password changes require current credentials and matching new password fields. Registration, change and reset validate the bcrypt byte limit. The existing password save hook hashes once. Password changes and resets send a notification after commit.
- Security-sensitive transitions increment the account version, revoke refresh sessions and remove pending actions in the same transaction. Both access and refresh check the live account and version. Name edits do not revoke sessions. Logout ends the current refresh session; clients discard the access token, which otherwise expires normally. Database revocation failures no longer report successful logout.
- Recovery links expire in 30 minutes; verification links expire in 24 hours. Purpose, expiry, version and single use are checked transactionally. Only digests are stored in MongoDB. GET does not consume a link. The browser removes the fragment before submitting a confirmation.
- Configure PUBLIC_ORIGIN, MAIL_FROM and RESEND_API_KEY in production. Startup creates action indexes, including TTL cleanup. Development defaults to a private local mail directory, tests use an in-memory mailbox, and delivery failures permit a fresh request. No real provider messages were sent and no existing project data was modified.

### Regression evidence

- All five initial [account lifecycle groups](../../tests/accounts.lifecycle.test.js) failed before implementation, reproducing missing routes, allowed self-role edits and missing delivery support.
- USR-01 through USR-10: [profile and account integration](../../tests/users.integration.test.js), [access matrix](../../tests/access.test.js) and lifecycle checks cover strict validation, role permissions, activation, deactivation, deletion, inactive restoration and competing administrator removals. This closes USR-002.
- AUTH-01 through AUTH-07 and AUTH-12 through AUTH-14: correct and incorrect current credentials, recovery and verification, purpose isolation, expiry, concurrent replay, replacement sessions, changed addresses, legacy records and recovery from failed delivery. This closes AUTH-001 and AUTH-002.
- AUTH-08 through AUTH-11: [cookie sessions](../../tests/auth.sessions.test.js) and lifecycle checks cover inactive login, deleted refresh, logout including a simulated database failure, CSRF and competing refresh rotations.
- [Mail transport tests](../../tests/account.mail.test.js) verified request shape and redacted error reporting using mocked HTTP. [Environment tests](../../tests/environment.test.js) enforce production mail settings and HTTPS. Both confirmation pages were exercised in a browser against a disposable replica set with test mail. Verification and password reset succeeded, and the token was removed from the address bar.
- Final npm run lint: clean. Final npm test: **345/345 passed across 18 files**. Separate npm test -- --config tests/phase-00.config.js: **4/4 passed**. Existing Node 26 warning remains tracked as DOC-003.

Next: [Phase 8](phase-08.md).
