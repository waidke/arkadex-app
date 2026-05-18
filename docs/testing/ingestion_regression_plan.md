# Ingestion Regression Test Plan (T2.4)

**Status**: Phase A In Progress (A4 — Lokal headed execution)
**Last Updated**: 2026-05-18
**Owner**: QA/Principal QA Engineer

---

## 1. Overview & Scope

This document describes the **T2.4 Ingestion Regression Test Suite** — a comprehensive E2E test covering the bulk import workflow for Pokémon Trading Card Game cards and sets in the ArkaDex Lean CMS.

### Test Pipeline

The regression suite validates:
- **Happy path flows**: Card and set import with dry-run and commit
- **Edge cases**: Boundary conditions (500 vs 501 rows), idempotency (UPSERT semantics)
- **Fail-fast validation**: Critical errors (missing set reference)
- **Partial import**: Mixed valid/invalid rows
- **UI guards**: Button state transitions, modal cancellation
- **Security**: Unauthenticated redirect enforcement

### Governance

- **File**: `tests/e2e/F-03.spec.ts`
- **Framework**: Playwright Test (Chromium)
- **Tech Stack**: TypeScript, Next.js, Supabase
- **Merge Gate**: M3 (Hybrid CI + Doc requirement)
- **Approval Criteria**: See [DoD Verification](#dod-verification) at end of this document

---

## 2. Test Inventory (10-Case Suite)

| ID Phase 0 | ID Skeleton | Title | Type | Status | Notes |
|---|---|---|---|---|---|
| HP-01 | AC-01 | Happy path cards: dry-run → commit → success-panel | UI E2E | Pending | First in serial block |
| HP-02 | AC-02 | Happy path sets: switch mode → dry-run → commit | UI E2E | Pending | Verifies mode toggle |
| EC-01 | EC-01 | Idempotency: double commit, overwriteCount=1 | DB/System | Pending | Second in serial block, requires AC-01 |
| EC-02A | EC-02A | Boundary: exactly 500 rows → dry-run allowed | Boundary | Pending | At-limit validation |
| EC-02B | AC-07 | Boundary: 501 rows → hard-limit error inline | Boundary | Pending | Over-limit rejection |
| EC-03 | AC-04 | Critical error: missing set → commit disabled | Fail-Fast | Pending | Prevents orphan data |
| EC-04 | AC-05 | Partial import: 1 valid + 1 invalid → stats visible | Partial | Pending | Mixed results |
| AC-03 | AC-03 | UI Guard: btn-commit disabled until dry-run complete | UI State | Pending | Button gate logic |
| AC-03ext | AC-03ext | UI Guard: cancel modal → preview restored | UI State | Pending | Modal cancellation |
| AC-06 | AC-06 | Security: unauthenticated → redirect to / | Security | Pending | Auth enforcement |

---

## 3. Auth & Fixture Setup

### Mock Session (globalSetup)

The test suite uses a mock authenticated session configured in `playwright/globalSetup.ts`. This session:
- Simulates admin-tier authentication
- Loads user storage state: `playwright/.auth/admin.json`
- Does NOT mock the API; database writes are **real** via Supabase `service_role` key

### Seed Data (SV1S Set)

Before tests run, the suite verifies the `SV1S` (Scarlet & Violet starter set) exists in the database:
- If missing, insert a seed record with `code='SV1S'`, `name='SV1S Test Set'`, `total_cards=999`
- Used by AC-01, EC-01, AC-07, EC-02A test cases
- If not seeded beforeAll, those tests will fail with "set not found"

### Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase instance URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Client-side auth key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Backend write authorization |
| `PLAYWRIGHT_TEST_BASE_URL` | No (default: http://localhost:3000) | App baseURL |
| `E2E_ADMIN_EMAIL` | Yes | Test user email (for seed/cleanup) |

All must be present in `.env.local` or CI secrets.

### CSV Fixtures

Test data generated programmatically:
- `CARDS_CSV_VALID`: Single valid card (SV1S:001/190)
- `CARDS_CSV_MISSING_SET`: Card with non-existent set code (triggers critical error)
- `CARDS_CSV_MIXED`: 1 valid + 1 invalid (missing `card_name`) → tests partial import
- `SETS_CSV_VALID`: Single valid set (SETE2E)
- `buildHardLimitCsv()`: 501 rows → exceeds limit
- `buildAtLimitCsv()`: Exactly 500 rows → at boundary

---

## 4. Run Instructions

### Local Development

**Prerequisites**:
1. Node.js 20+, npm installed
2. Dev server running: `npm run dev` (or Playwright auto-starts it)
3. Supabase local instance (or remote): `supabase start` (if using local)
4. `.env.local` populated with Supabase credentials and admin email
5. Set `SV1S` exists in `sets` table (or will be seeded)

**Run all tests (headless)**:
```bash
npm run test:e2e
```
Or directly:
```bash
npx playwright test tests/e2e/F-03.spec.ts
```

**Run headed (browser visible)**:
```bash
npx playwright test tests/e2e/F-03.spec.ts --headed
```

**Run specific test**:
```bash
npx playwright test tests/e2e/F-03.spec.ts -g "AC-01"
```

**Debug mode (stepping)**:
```bash
npx playwright test tests/e2e/F-03.spec.ts --debug
```

**View HTML report** (after run):
```bash
npx playwright show-report
```

### CI/CD Execution

The E2E test is triggered automatically in GitHub Actions after successful deployment:
- **Trigger**: `deployment_status` webhook with `state=success`
- **Runner**: Ubuntu latest, Node 20
- **Base URL**: Set from Vercel deployment URL
- **Env vars**: Sourced from GitHub Secrets (configured in repository settings)

See [CI Wiring](#5-ci-wiring) for configuration details.

---

## 5. CI Wiring

### Workflow File

**Location**: `.github/workflows/ci.yml`

**E2E Job Configuration**:
```yaml
e2e-test:
  name: E2E Playwright Test
  runs-on: ubuntu-latest
  if: github.event_name == 'deployment_status' && github.event.deployment_status.state == 'success'
  steps:
    - name: Checkout Code
      uses: actions/checkout@v4
    
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: 20
        cache: 'npm'
    
    - name: Install Dependencies
      run: npm ci
    
    - name: Install Playwright Browsers
      run: npx playwright install --with-deps
    
    - name: Run Playwright Tests
      run: npm run test:e2e
      env:
        PLAYWRIGHT_TEST_BASE_URL: ${{ github.event.deployment_status.target_url }}
        NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.SUPABASE_ANON_KEY }}
        SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
        E2E_ADMIN_EMAIL: ${{ secrets.E2E_ADMIN_EMAIL }}
```

### GitHub Secrets Required

| Secret | Description |
|---|---|
| `SUPABASE_URL` | Supabase project instance URL |
| `SUPABASE_ANON_KEY` | Public auth key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side write key (keep private) |
| `E2E_ADMIN_EMAIL` | Test user email for seeding/cleanup |

All configured in **Settings → Secrets and variables → Repository secrets**.

### Branch Protection

Once Phase A passes (5× consecutive CI runs), the E2E step should be added as a **required status check**:

1. Go to **Settings → Branches → Branch protection rules → main**
2. Add required status check: **E2E Playwright Test**
3. Require status checks to pass before merging

This ensures no merge to main without passing ingestion regression tests.

---

## 6. M3 Merge-Gate Enforcement

### Hybrid Mechanism

The M3 merge-gate uses a **hybrid approach**:

1. **CI Enforcement** (Technical):
   - GitHub branch protection: E2E job is required status check
   - Prevents merge if tests fail or are skipped
   
2. **Documentation Requirement** (Process):
   - Entry added to `docs/breakdowns/M3-utility.md` under "Entry Criteria"
   - Developers and reviewers must acknowledge T2.4 completion before code review approval

### Verification Checklist for M3 Entry

- [ ] T2.4 regression suite passing in CI (5× consecutive runs)
- [ ] `docs/testing/ingestion_regression_plan.md` present and accurate
- [ ] All 10 test cases pass locally (`npm run test:e2e`)
- [ ] No `test.only` flags left in code
- [ ] EC-01 serial ordering documented in code comment
- [ ] Seed/cleanup hooks properly configured for CI idempotency

### M3 Utility Reference

Addition to `docs/breakdowns/M3-utility.md`:
```markdown
### Entry Criteria
- [ ] T2.4 regression suite green — see [Ingestion Regression Plan](../testing/ingestion_regression_plan.md)
  - All 10 E2E test cases passing
  - CI integration verified (5× consecutive successful runs)
```

---

## 7. Troubleshooting

### Common Issues

#### Test Hangs on `page.goto('/admin/bulk-upload')`
- **Cause**: Dev server not running or not accessible at `PLAYWRIGHT_TEST_BASE_URL`
- **Fix**: Start dev server (`npm run dev`) before running tests, or increase `webServer.timeout` in `playwright.config.ts`

#### "Set SV1S not found" Error in AC-01 or EC-01
- **Cause**: Seed data not inserted before test runs
- **Fix**: Manually insert into Supabase: `INSERT INTO sets (code, name, total_cards) VALUES ('SV1S', 'SV1S Test Set', 999)`
  Or implement beforeAll seed hook (see A3 in exec plan)

#### EC-01 Fails: "overwriteCount != 1"
- **Cause**: UPSERT logic on backend not returning correct metadata
- **Fix**: Verify backend endpoint returns `{ overwriteCount: 1, insertCount: 0 }` for duplicate commit
  Check database that card `001/190` still has only 1 row (no duplication)

#### Flaky Selector Not Found
- **Cause**: Using `page.waitForTimeout()` instead of `expect().toBeVisible()`
- **Fix**: Replace all `waitForTimeout` with proper Playwright expectations:
  ```typescript
  // Bad:
  await page.waitForTimeout(1000);
  
  // Good:
  await expect(page.locator('[data-testid="preview-table"]')).toBeVisible();
  ```

#### CI Job Timeout
- **Cause**: E2E tests taking > 10 min (default GitHub Actions timeout)
- **Fix**: Increase job timeout in workflow YAML or optimize slow locator waits

---

## 8. DoD Verification

### Phase A Checklist (Execute)

| Criterion | Verification Method |
|---|---|
| All 9 test cases present | `grep -E "^  test\('" tests/e2e/F-03.spec.ts | wc -l` → `9` (or more if AC-03ext present) |
| EC-01 in serial block | `grep -A 2 "test.describe.serial" tests/e2e/F-03.spec.ts` → shows EC-01 inside |
| 9/9 tests pass locally | `npm run test:e2e` → "9 passed in Xs" |
| DB write verified (AC-01) | Query: `SELECT COUNT(*) FROM cards WHERE card_number='001/190'` → `1` |
| EC-01 overwriteCount=1 | Second commit's dry-run response contains `"overwriteCount":1` in response body |
| 5× consecutive CI pass | Check Actions tab: 5 latest E2E runs all green |
| No `test.only` | `grep -r "test\.only" tests/e2e/` → 0 matches |
| Seed/cleanup hooks present | `grep -E "beforeAll|afterAll" tests/e2e/F-03.spec.ts` → both present |

### Phase B Checklist (Document + Gate)

| Criterion | Verification Method |
|---|---|
| Regression plan doc exists | `ls docs/testing/ingestion_regression_plan.md` → file present |
| 6+ sections present | Review: Overview, Inventory, Auth Setup, Run Instructions, CI Wiring, M3 Gate |
| References are correct | Check links to `T2.4-scope-preflight.md`, ADR-004, etc. are valid |
| CI required check configured | GitHub Settings → Branch protection → Status checks list → "E2E Playwright Test" present |
| M3 entry added | `grep "T2.4" docs/breakdowns/M3-utility.md` → found |
| QA sign-off | Team lead verifies doc accuracy vs. actual test behavior |

---

## References

- **Scope Reference**: [`T2.4-scope-preflight.md`](../../T2.4-scope-preflight.md)
- **Architecture Decision**: [ADR-004: E2E Test Strategy](../../ADR-004.md)
- **M2 Completion**: [M2 Content](../breakdowns/M2-content.md) → Critical Path ✅
- **M3 Merge Gate**: [M3 Utility](../breakdowns/M3-utility.md)
- **Playwright Docs**: [playwright.dev](https://playwright.dev)

---

**Document Status**: DRAFT (Phase A in execution)
**Next Step**: Phase A completion → CI verification → Phase B documentation finalization
