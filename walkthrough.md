# Security Summary

**Reviewed Files**: 48
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unpublished Template Access | `src/server/app.ts` | 484 | Customers could pass an unpublished `templateId` query parameter to single-QR preview and PDF export routes. | Medium | Fixed | Added a server-side check requiring admin role when `isPublished` is false on preview and PDF export routes. |
| Private Network URL Filtering | `src/lib/validation/qr.ts` | 52 | URL validation blocked `127.0.0.1` and standard private IPv4 ranges, leaving IPv4-mapped IPv6 (`::ffff:`), `127.0.0.2`, `0.0.0.0/8`, CGNAT `100.64.0.0/10`, `.localhost`, and IPv6 link-local/ULA addresses unchecked. | Medium | Fixed | Normalized bracketed/IPv4-mapped IPv6 hosts and rejected full loopback, unspecified, CGNAT, `.localhost`, and IPv6 local address ranges. |
| Spreadsheet Formula Injection | `src/server/services/print-export.ts` | 314 | Exported CSV cells such as batch codes and owner identifiers starting with `=`, `+`, `-`, `@`, tab, or carriage return were written directly into batch CSV files. | Medium | Fixed | Prefixed leading formula trigger characters with a single quote (`'`) and quoted cells containing carriage returns. |
| Host Header & Download Filename Validation | `src/server/app.ts` | 85 | Forwarded host and protocol headers were trusted directly when building QR target URLs and `Content-Disposition` filenames were unescaped. | Medium | Fixed | Restricted protocols to `http`/`https`, validated host headers against a strict hostname pattern with safe fallback, and sanitized download filenames. |
| SVG Script Sandbox & Response Headers | `server.ts` | 14 | Express exposed `x-powered-by`, lacked baseline browser hardening headers, and SVG export responses had no inline script sandbox policy. | Low | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-DNS-Prefetch-Control` headers, and enforced a restrictive `Content-Security-Policy` on SVG endpoints. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/server/db/index.ts`, `src/server/middleware/auth.ts` | Database URLs, Firebase Admin credentials, and super-admin configuration are read strictly from server environment variables (`process.env`) and never exposed to client bundles. |
| Database Queries | `src/server/services/qr-codes.ts` | All PostgreSQL queries use Drizzle ORM parameterized query builders with bound values rather than concatenated SQL strings. |
| Session & Role Enforcement | `src/server/middleware/auth.ts` | Protected routes verify Firebase ID tokens server-side and assign administrative roles solely from server-configured identity checks rather than client input. |
| Activation Credentials & Rate Limits | `src/server/security/crypto.ts`, `src/server/security/rate-limit.ts` | One-time activation codes are hashed with salted `scrypt` and compared in constant time, backed by sliding-window rate limiters on activation and batch creation endpoints. |
| Dependency Audit | `package.json`, `bun.lock` | Reviewed lockfile dependencies (`bun audit`); direct `esbuild` version (`0.25.12`) is patched, while remaining transitive advisories belong only to dev migration tooling (`drizzle-kit`) and unused Firestore RPC dependencies. |

## PoC Verification

### Unpublished Template Access on Single-QR Preview and PDF Export

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authorization Check |
| Impact | Medium |
| Affected File | `src/server/app.ts:484` |
| Test Scenario | Authenticated customer requests `GET /api/qr-codes/12/export.pdf?templateId=9` where template `9` has `isPublished: false` |

#### How It Was Fixed
Single-QR SVG preview, single-card PDF export, and A4 sheet PDF export now verify `req.profile!.role !== 'admin' && !tpl.isPublished` before rendering or exporting the template.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Customer request arrives at `GET /api/qr-codes/:id/export.pdf` with `?templateId=9` | `requireAuth` authenticates customer profile |
| 2 | Ownership check runs via `getQrByIdForUser` and template `9` is loaded via `getTemplateById(9)` | Unpublished template record retrieved |
| 3 | Authorization guard at `src/server/app.ts:526-533` sees `role === 'customer'` and `!tpl.isPublished` | Request stops with HTTP `400` (`Compatible published print template not found.`) |

#### Conclusion
**Fix Verified** - Customers can no longer preview or export draft/unpublished templates via query parameter tampering.

---

### Private Network URL Filtering Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incomplete Destination Host Validation |
| Impact | Medium |
| Affected File | `src/lib/validation/qr.ts:52` |
| Test Scenario | `validateDestinationUrl('https://[::ffff:127.0.0.1]/admin', 'custom_url')` and `validateDestinationUrl('https://100.64.0.1/cgnat', 'custom_url')` |

#### How It Was Fixed
`isPrivateOrLoopbackHost` strips IPv6 brackets and `::ffff:` prefixes before checking the full `127.0.0.0/8`, `0.0.0.0/8`, CGNAT `100.64.0.0/10`, `.localhost`, and IPv6 local/link-local ranges.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `validateDestinationUrl` (`src/lib/validation/qr.ts:115`) | Parsed as `https:` URL with hostname `[::ffff:127.0.0.1]` |
| 2 | Reaches `isPrivateOrLoopbackHost` (`src/lib/validation/qr.ts:52-56`) | Strips `[` / `]` and `::ffff:`, normalizing host to `127.0.0.1` |
| 3 | Matches `/^127\./.test(lower)` (`src/lib/validation/qr.ts:71`) | Returns `{ valid: false, error: 'Private or local network URLs are not permitted.' }` |

#### Conclusion
**Fix Verified** - IPv4-mapped IPv6, carrier-grade NAT, unspecified, and link-local addresses are rejected before storage or redirection.

---

### Spreadsheet Formula Injection in Batch CSV Exports

#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted CSV Cell Content |
| Impact | Medium |
| Affected File | `src/server/services/print-export.ts:314` |
| Test Scenario | Batch item with `ownerUid: '=CMD|"/C calc"!A0'` and `batchCode: '+SUM(1,2)'` exported via `generateBatchInventoryCsv` |

#### How It Was Fixed
`csvCell` checks for leading formula trigger characters (`=`, `+`, `-`, `@`, `\t`, `\r`) and prefixes them with a literal apostrophe (`'`), while also quoting cells containing commas, quotes, newlines, or carriage returns.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `generateBatchInventoryCsv` formats each QR record (`src/server/services/print-export.ts:328`) | Passes `ownerUid` and `batchCode` into `csvCell` |
| 2 | `csvCell` matches `/^[=+\-@\t\r]/` (`src/server/services/print-export.ts:316`) | Prepends `'` so value becomes `'=CMD|"/C calc"!A0` |
| 3 | Quoting check runs (`src/server/services/print-export.ts:317-324`) | Emits `"'=CMD|""/C calc""!A0"` treated strictly as plain text |

#### Conclusion
**Fix Verified** - Leading formula characters are neutralized so exported CSV files cannot execute formulas when opened in spreadsheet software.

---

### Host Header Origin Spoofing & Download Filename Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Request Header Reflection |
| Impact | Medium |
| Affected File | `src/server/app.ts:85` |
| Test Scenario | Request arrives with forged `X-Forwarded-Host: attacker.tld/evil?` and `X-Forwarded-Proto: javascript` |

#### How It Was Fixed
`resolvePublicOrigin` allows only `https` or `http` schemes and validates the forwarded host strictly against `/^[a-zA-Z0-9.-]+(:\d{1,5})?$/`, falling back to `localhost:3000`. All download routes wrap filenames with `safeDownloadFilename`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with crafted headers reaches `resolvePublicOrigin(req)` (`src/server/app.ts:85`) | Extracts first `x-forwarded-proto` and `x-forwarded-host` values |
| 2 | Protocol check (`src/server/app.ts:93`) and host regex (`src/server/app.ts:98`) run | Rejects `javascript` scheme (`http` chosen) and rejects `attacker.tld/evil?` (`localhost:3000` chosen) |
| 3 | Download endpoints pass filenames through `safeDownloadFilename` (`src/server/app.ts:102`) | Strips quotes, slashes, and control characters from `Content-Disposition` |

#### Conclusion
**Fix Verified** - Poisoned forwarding headers and special characters cannot inject paths into generated QR target URLs or response headers.

---

### SVG Script Execution Sandbox & Baseline Security Headers

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Browser Hardening Headers |
| Impact | Low |
| Affected File | `server.ts:14` |
| Test Scenario | Browser loads `/api/qr-codes/12/preview.svg` or checks API/HTML response headers |

#### How It Was Fixed
Disabled Express `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `X-DNS-Prefetch-Control` across all responses, and set `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:` on SVG endpoints while keeping iframe preview compatibility intact.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Any HTTP request enters Express in `server.ts:14-22` | `x-powered-by` stripped and baseline headers attached |
| 2 | SVG download/preview hits `src/server/app.ts:435` or `502` | Restrictive SVG `Content-Security-Policy` attached |
| 3 | Response reaches browser | Browser blocks MIME sniffing and disables scripts inside SVG documents |

#### Conclusion
**Fix Verified** - Baseline security headers protect all HTTP responses and isolate rendered SVG previews from script execution.
