# Follow-up audit | 26 December 2026

**Scope.** The review covered the API and operational documentation at [a6e046a](https://github.com/strengerx/b2b-mto/commit/a6e046a3b08a0305c2da600579f90213db180cf1). [GitHub Actions](https://github.com/strengerx/b2b-mto/actions/runs/51940011967) passed verification on that revision. Isolated checks covered category moves, renames, cycle detection and the shape of nested updates. The reviewer could not clone locally because certificate validation failed. The full integration suite, performance benchmarks and live infrastructure were not independently rerun or inspected.

The previous missing integrity and popularity methods now exist. Descendant paths are rebuilt during moves and renames. See the [original phase evidence](stabilization/README.md). This follow-up records new observations and risks. The [defect register](stabilization/defects.md#follow-up-review) tracks disposition and the [roadmap](roadmap.md) defines acceptance.

## P1 | Data integrity and rollout

### B2B-01 Nested PATCH can discard sibling fields

Isolated service checks produced whole-object updates for brand and category SEO. Brand social links follow the same update path. Confirm persisted results with MongoDB before closing.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/shared/services/BaseService.js#L94) · [Phase 11](roadmap.md#phase-11)

### B2B-02 Readiness omits required indexes

Production disables automatic model indexing. Startup prepares account-action indexes, while a writable database can still lack unique or search indexes. Inspect the target before rollout.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/config/mongoose.js#L18) · [Phase 12](roadmap.md#phase-12)

### B2B-03 Account writes and verification creation can diverge

Registration and email changes persist before verification creation. A subsequent failure can leave a pending account despite an error response. Check account state and use resend.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/module/users/users.service.js#L46) · [Phase 13](roadmap.md#phase-13)

## P2 | Reliability and scale

### B2B-04 Product reads build catalog-wide visibility filters

Even detail reads collect visible category IDs and active brand IDs. Measure scale and memory cost before choosing an optimization.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/module/products/products.service.js#L22) · [Phase 15](roadmap.md#phase-15)

### B2B-05 Mail delivery lacks durable retries

Delivery runs asynchronously. A process exit or provider failure can lose a message. Use resend for verification or request another reset.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/module/auth/mail.js#L28) · [Phase 13](roadmap.md#phase-13)

### B2B-06 Refresh-session retention is undefined

The expiry field has an ordinary index. Verify any external cleanup before introducing a retention policy. Logical expiration and physical deletion are separate.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/module/auth/tokens/rft.model.js#L19) · [Phase 14](roadmap.md#phase-14)

### B2B-07 Hierarchy edits can serialize unrelated work

Some edits read all category rows under a shared revision lock. Benchmark contention while preserving cycle and depth checks.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/module/categories/categories.service.js) · [Phase 15](roadmap.md#phase-15)

### B2B-08 Page rows and totals can reflect different instants

List reads fetch rows and count separately. Concurrent writes may change totals. Avoid treating a paginated browse as a consistent export.

[Reviewed source](https://github.com/strengerx/b2b-mto/blob/a6e046a3b08a0305c2da600579f90213db180cf1/src/shared/services/BaseService.js) · [Phase 15](roadmap.md#phase-15)

## P3 | Engineering proposals

These are options for review. They have no demonstrated failure attached.

- **B2B-09** Review duplicated visibility rules ([Phase 15](roadmap.md#phase-15)).
- **B2B-10** Track performance regressions automatically ([Phase 15](roadmap.md#phase-15)).
- **B2B-11** Add structured API performance metrics ([Phase 16](roadmap.md#phase-16)).
- **B2B-12** Review service return conventions ([Phase 16](roadmap.md#phase-16)).
- **B2B-13** Simplify decorative source comments ([Phase 16](roadmap.md#phase-16)).
- **B2B-14** Evaluate cursor pagination for deep lists ([Phase 15](roadmap.md#phase-15)).
- **B2B-15** Evaluate JSDoc or incremental typing ([Phase 16](roadmap.md#phase-16)).

No owner, deadline or release authorization was assigned by this audit.
