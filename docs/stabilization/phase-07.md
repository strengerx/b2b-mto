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

- [ ] All profile and account update routes have validation.
- [ ] No undefined role constants remain.
- [ ] Password change is available through the API.
- [ ] Activation and deactivation are functional.
- [ ] Account recovery is complete.
- [ ] Email verification is complete.
- [ ] Existing users have a documented migration path.
- [ ] Session invalidation behavior is documented and tested.
- [ ] Account lifecycle tests pass.
- [ ] Account management permissions are consistent.

---
